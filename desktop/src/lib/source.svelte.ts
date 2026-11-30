/**
 * 「选择音源与音质」弹窗的状态机。
 *
 * 为什么要弹窗：跨源匹配不可能 100% 准。酷我里同一首歌常有翻唱、Live、同名不同曲，
 * 只给一个「自动匹配」的结果会把歌下错。这里把候选（带置信度）和每个平台真实能取到的
 * 音质一起摆出来，用户自己挑完再下载/收藏。
 */
import { api, type Quality, type QualityCapability, type SourceCandidate, type Track } from './api';
import { isBlocked } from './api';
import { player } from './player.svelte';
import { requestDownload } from './download.svelte';
import { ensureFavorite, toggleFavorite } from './favorite.svelte';
import { showToast } from './toast.svelte';
import { t } from './i18n.svelte';

export type SourceAction = 'download' | 'favorite';

export interface SourceProvider {
  id: string;
  name: string;
  qualities: Quality[];
}

const keyOf = (track: Track) => `${track.provider}:${track.id}`;

/** 探测缓存：同一首短时间内会员态/档位不会变，弹窗反复打开不必重复探 */
const probeCache = new Map<string, { at: number; available: Quality[] | null }>();
const PROBE_TTL_MS = 120_000;

export const sourceUi = $state({
  open: false,
  loading: false,
  err: '',
  track: null as Track | null,
  action: 'download' as SourceAction,
  providers: [] as SourceProvider[],
  caps: [] as QualityCapability[],
  /** 当前音源 */
  provider: '',
  /** provider → 候选（自身平台只有它自己） */
  candidates: {} as Record<string, SourceCandidate[]>,
  /** provider → 选中的候选 key */
  chosen: {} as Record<string, string>,
  /** track key → 真实能取到的档位（null 表示没探出结论） */
  available: {} as Record<string, Quality[] | null>,
  /** track key → 选中的音质 */
  quality: {} as Record<string, Quality>,
  probing: {} as Record<string, boolean>,
});

export function chosenTrack(): Track | null {
  const list = sourceUi.candidates[sourceUi.provider] ?? [];
  const key = sourceUi.chosen[sourceUi.provider];
  return list.find((c) => keyOf(c.track) === key)?.track ?? list[0]?.track ?? null;
}

export function labelOf(q: Quality): string {
  return sourceUi.caps.find((c) => c.value === q)?.label ?? q;
}

/** 当前候选的音质项：能取到的、以及为什么不能取 */
export function qualityItems(): { value: Quality; label: string; disabled: boolean }[] {
  const track = chosenTrack();
  if (!track) return [];
  const caps = new Map(sourceUi.caps.map((c) => [c.value, c]));
  const own = sourceUi.providers.find((p) => p.id === track.provider)?.qualities ?? [];
  const got = sourceUi.available[keyOf(track)] ?? null;
  const fromTrack = track.available_qualities?.length ? track.available_qualities : null;
  const known = got ?? fromTrack;
  return own.map((q) => ({
    value: q,
    label: caps.get(q)?.label ?? q,
    disabled: isBlocked(track.availability) || (known ? !known.includes(q) : caps.get(q)?.available === false)
  }));
}

export function closeSourceDialog(force = false) {
  if (sourceUi.loading && !force) return;
  sourceUi.open = false;
}

/** 探一次这首在该平台真实能取到的档位，并给一个默认音质 */
async function probe(track: Track) {
  const key = keyOf(track);
  if (key in sourceUi.available) return;
  const hit = probeCache.get(key);
  if (hit && Date.now() - hit.at < PROBE_TTL_MS) {
    sourceUi.available[key] = hit.available;
    return;
  }
  sourceUi.probing[key] = true;
  try {
    const res = await api.trackQualities(track);
    sourceUi.available[key] = res.known ? res.available : null;
    probeCache.set(key, { at: Date.now(), available: sourceUi.available[key] });
  } catch {
    sourceUi.available[key] = null;
  } finally {
    sourceUi.probing[key] = false;
  }
  const list = qualityItems();
  const usable = list.filter((i) => !i.disabled).map((i) => i.value);
  const prefer = player.quality && usable.includes(player.quality) ? player.quality : (usable.includes('super') ? 'super' : usable[0]);
  if (prefer) sourceUi.quality[key] = prefer;
}

export async function openSourceDialog(
  track: Track,
  action: SourceAction,
  opts: { onFavorite?: (track: Track, fav: boolean) => void } = {}
) {
  sourceUi.open = true;
  sourceUi.loading = true;
  sourceUi.err = '';
  sourceUi.track = track;
  sourceUi.action = action;
  sourceUi.provider = track.provider;
  sourceUi.candidates = {};
  sourceUi.chosen = {};
  sourceUi.available = {};
  sourceUi.quality = {};
  sourceUi.probing = {};
  (sourceUi as { onFavorite?: (t: Track, f: boolean) => void }).onFavorite = opts.onFavorite;

  try {
    const [providers, caps] = await Promise.all([api.providers(), api.qualityCapabilities()]);
    // 曲目自己的平台排第一个：多数情况下用户就是原平台直接下
    sourceUi.providers = providers
      .map((p) => ({ id: p.id, name: p.name, qualities: p.qualities }))
      .sort((a, b) => Number(b.id === track.provider) - Number(a.id === track.provider));
    sourceUi.caps = caps;

    const lists = await Promise.all(
      sourceUi.providers.map(async (p) => {
        if (p.id === track.provider) return { id: p.id, list: [{ track, score: 1 }] as SourceCandidate[] };
        const list = await api.sourceCandidates(track, p.id, 8).catch(() => []);
        return { id: p.id, list };
      })
    );
    for (const { id, list } of lists) {
      sourceUi.candidates[id] = list;
      if (list[0]) sourceUi.chosen[id] = keyOf(list[0].track);
    }
  } catch (e) {
    sourceUi.err = String(e);
  } finally {
    sourceUi.loading = false;
  }

  const first = chosenTrack();
  if (first) await probe(first);
}

export async function selectProvider(id: string) {
  sourceUi.provider = id;
  const track = chosenTrack();
  if (track) await probe(track);
}

export async function selectCandidate(id: string) {
  sourceUi.chosen[sourceUi.provider] = id;
  const track = chosenTrack();
  if (track) await probe(track);
}

export async function confirmSource() {
  const track = chosenTrack();
  const origin = sourceUi.track;
  if (!track || !origin) return;
  const q = sourceUi.quality[keyOf(track)];
  if (!q) return;
  const action = sourceUi.action;
  closeSourceDialog(true);
  if (action === 'download') {
    void requestDownload([track], q);
    return;
  }
  try {
    await toggleFavorite(track, q);
    // 换了平台的同一首歌：原曲目的红心也跟着亮（后端按歌名 + 歌手认）
    if (track.provider !== origin.provider) await ensureFavorite(origin);
    (sourceUi as { onFavorite?: (t: Track, f: boolean) => void }).onFavorite?.(origin, true);
    showToast(t('已收藏到网盘'));
  } catch (e) {
    showToast(String(e));
  }
}

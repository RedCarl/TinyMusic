<script lang="ts">
  import { HugeiconsIcon } from '@hugeicons/svelte';
  import { fmtDuration } from '../lib/api';
  import { icons, ICON_SIZE } from '../lib/icons';
  import {
    sourceUi,
    closeSourceDialog,
    chosenTrack,
    qualityItems,
    selectProvider,
    selectCandidate,
    confirmSource
  } from '../lib/source.svelte';
  import ErrorNotice from './ErrorNotice.svelte';
  import { t } from '../lib/i18n.svelte';

  const keyOf = (track: { provider: string; id: string }) => `${track.provider}:${track.id}`;
  const origin = $derived(sourceUi.track);
  const list = $derived(sourceUi.candidates[sourceUi.provider] ?? []);
  const current = $derived(chosenTrack());
  const qualities = $derived(qualityItems());
  const currentKey = $derived(current ? keyOf(current) : '');
  const quality = $derived(currentKey ? sourceUi.quality[currentKey] : undefined);
  const probing = $derived(!!currentKey && !!sourceUi.probing[currentKey]);
  const canConfirm = $derived(!!current && !sourceUi.loading && !probing && !!quality);
  const actionLabel = $derived(sourceUi.action === 'download' ? t('下载') : t('喜欢'));

  function close() {
    closeSourceDialog();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }
</script>

<svelte:window onkeydown={onKey} />

{#if sourceUi.open}
  <div
    class="modal-mask"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) close();
    }}
  >
    <div class="modal" role="dialog" aria-modal="true" aria-label={t('选择音源与音质')}>
      <div class="modal-head">
        <div>
          <h2>{sourceUi.action === 'download' ? t('下载：选择音源与音质') : t('喜欢：选择音源与音质')}</h2>
          <p class="hint">
            {#if origin}{origin.title}{#if origin.artist} · {origin.artist}{/if}{/if}
          </p>
        </div>
        <button class="icon" onclick={close} aria-label={t('关闭')}>
          <HugeiconsIcon icon={icons.close} size={ICON_SIZE.inline} />
        </button>
      </div>

      {#if sourceUi.loading}
        <p class="hint pad">{t('正在匹配各个音源…')}</p>
      {:else}
        <div class="seg" role="tablist">
          {#each sourceUi.providers as p (p.id)}
            <button
              class="seg-btn"
              class:on={sourceUi.provider === p.id}
              role="tab"
              aria-selected={sourceUi.provider === p.id}
              onclick={() => void selectProvider(p.id)}
            >
              {p.name}
              <em>{t('{n} 个结果', { n: (sourceUi.candidates[p.id] ?? []).length })}</em>
            </button>
          {/each}
        </div>

        <div class="field">
          <div class="lbl">{t('曲目')}</div>
          <div class="list">
            {#if list.length === 0}
              <p class="hint pad">{t('这个音源没找到对应的歌，换一个音源试试')}</p>
            {/if}
            {#each list as cand (keyOf(cand.track))}
              <label class="row" class:on={sourceUi.chosen[sourceUi.provider] === keyOf(cand.track)}>
                <input
                  type="radio"
                  name="source-candidate"
                  checked={sourceUi.chosen[sourceUi.provider] === keyOf(cand.track)}
                  onchange={() => void selectCandidate(keyOf(cand.track))}
                />
                <span class="row-main">
                  <strong>{cand.track.title}</strong>
                  <em>{cand.track.artist || t('未知歌手')}</em>
                </span>
                <span class="row-side">
                  <span class="dur">{fmtDuration(cand.track.duration_sec)}</span>
                  {#if cand.score < 1}
                    <span class="score" class:low={cand.score < 0.75}>
                      {t('匹配 {n}%', { n: Math.round(cand.score * 100) })}
                    </span>
                  {/if}
                </span>
              </label>
            {/each}
          </div>
        </div>

        <div class="field">
          <div class="lbl">{t('音质')}{#if probing}<em class="probing">{t('检测中…')}</em>{/if}</div>
          <div class="list">
            {#each qualities as q (q.value)}
              <label class="row" class:on={quality === q.value} class:off={q.disabled}>
                <input
                  type="radio"
                  name="source-quality"
                  checked={quality === q.value}
                  disabled={q.disabled}
                  onchange={() => { if (currentKey) sourceUi.quality[currentKey] = q.value; }}
                />
                <span class="row-main"><strong>{q.label}</strong></span>
                {#if q.disabled}<span class="row-side"><span class="score low">{t('该档位不可用')}</span></span>{/if}
              </label>
            {/each}
          </div>
        </div>
      {/if}

      {#if sourceUi.err}<ErrorNotice text={sourceUi.err} compact />{/if}

      <div class="modal-actions">
        <button class="mini" onclick={close}>{t('取消')}</button>
        <button class="primary" onclick={() => void confirmSource()} disabled={!canConfirm}>
          <HugeiconsIcon icon={sourceUi.action === 'download' ? icons.download : icons.favorite} size={ICON_SIZE.inline} />
          {actionLabel}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .pad {
    padding: 12px 0;
  }

  .seg {
    display: flex;
    gap: 8px;
    padding: 2px 0 10px;
  }

  .seg-btn {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 9px 12px;
    border-radius: var(--btn-radius);
    background-color: var(--bg2);
    color: var(--fg2);
    font-size: 13px;
    text-align: left;
    transition: background-color 140ms ease-out;
  }

  .seg-btn:hover {
    background-color: color-mix(in oklch, var(--bg2), var(--fg) 5%);
  }

  .seg-btn.on {
    background-color: color-mix(in oklch, var(--bg2), var(--fg) 10%);
    color: var(--fg);
  }

  .seg-btn em {
    color: var(--fg3);
    font-size: 11px;
    font-style: normal;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 190px;
    overflow: auto;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--r-md);
    background-color: var(--bg2);
    cursor: pointer;
  }

  .row:hover {
    background-color: color-mix(in oklch, var(--bg2), var(--fg) 5%);
  }

  .row.on {
    background-color: color-mix(in oklch, var(--bg2), var(--fg) 10%);
  }

  .row.off {
    opacity: 0.55;
    cursor: default;
  }

  .row input {
    accent-color: var(--accent, #ff2d55);
  }

  .row-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .row-main strong {
    overflow: hidden;
    color: var(--fg);
    font-size: 12px;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-main em {
    overflow: hidden;
    color: var(--fg3);
    font-size: 11px;
    font-style: normal;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-side {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--fg3);
    font-size: 11px;
  }

  .score {
    padding: 1px 6px;
    border-radius: var(--chip-radius);
    background-color: color-mix(in oklch, var(--bg3), var(--fg) 6%);
    font-size: 10px;
  }

  .score.low {
    color: var(--warn-fg, #e0a030);
  }

  .probing {
    margin-left: 6px;
    color: var(--fg3);
    font-style: normal;
    font-size: 11px;
  }
</style>

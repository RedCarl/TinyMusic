<script lang="ts">
  import { HugeiconsIcon } from '@hugeicons/svelte';
  import { icons, ICON_SIZE } from '../lib/icons';
  import type { FailedDownload } from '../lib/api';
  import {
    failureUi,
    anyBusy,
    closeFailures,
    retryFailures,
    dismissFailure,
    dismissAllFailures,
  } from '../lib/downloadFailures.svelte';
  import { copyText } from '../lib/toast.svelte';
  import ErrorNotice from './ErrorNotice.svelte';
  import { t } from '../lib/i18n.svelte';

  const items = $derived(failureUi.items);
  const busy = $derived(anyBusy());

  const PART_LABEL: Record<string, string> = {
    audio: '音频',
    lyrics: '歌词',
    cover: '封面',
  };

  function partLabel(part: string): string {
    const label = PART_LABEL[part];
    return label ? t(label) : part;
  }

  function targetLabel(f: FailedDownload): string {
    return f.target === 's3' ? t('网盘') : t('本地');
  }

  /** 一条记录里第一个错误，够用来判断原因 */
  function firstError(f: FailedDownload): string {
    return f.parts[0]?.error ?? '';
  }

  function isBusy(f: FailedDownload): boolean {
    return failureUi.busy.includes(f.id);
  }

  function copy(f: FailedDownload) {
    const text = f.parts.map((p) => `${partLabel(p.part)}: ${p.error}`).join('\n');
    void copyText(text || firstError(f), t('已复制错误信息'));
  }

  function close() {
    if (busy) return;
    closeFailures();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }
</script>

<svelte:window onkeydown={onKey} />

{#if failureUi.open && items.length}
  <div
    class="modal-mask"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) close();
    }}
  >
    <div class="modal" role="dialog" aria-modal="true" aria-label={t('下载失败的歌曲')}>
      <div class="modal-head">
        <div>
          <h2>{t('{n} 首没下完整', { n: items.length })}</h2>
          <p class="hint">
            {t('音频 / 歌词 / 封面每项都自动重试过 5 次。可以只补失败的部分，成功后这条记录会自动消失。')}
          </p>
        </div>
        <button class="icon" onclick={close} aria-label={t('关闭')} disabled={busy}>
          <HugeiconsIcon icon={icons.close} size={ICON_SIZE.inline} />
        </button>
      </div>

      <div class="fail-list">
        {#each items as f (f.id)}
          <article class="fail-row" class:busy={isBusy(f)}>
            <div class="fail-main">
              <div class="fail-title">
                <span class="ft" title={f.track.title}>{f.track.title}</span>
                {#if f.track.artist}
                  <span class="fa" title={f.track.artist}>{f.track.artist}</span>
                {/if}
              </div>

              <div class="fail-meta">
                <span class="tag">{targetLabel(f)}</span>
                {#if f.playlist}
                  <span class="tag pl" title={f.playlist}>{f.playlist}</span>
                {/if}
                <span class="dot" aria-hidden="true">·</span>
                <span class="parts">
                  {#each f.parts as p}
                    <span class="part" class:audio={p.part === 'audio'} title={p.error}>
                      {partLabel(p.part)}
                    </span>
                  {/each}
                </span>
                <span class="fail-word">{t('失败')}</span>
              </div>

              {#if firstError(f)}
                <div class="fail-err" title={firstError(f)}>{firstError(f)}</div>
              {/if}
            </div>

            <div class="fail-side">
              {#if firstError(f)}
                <button
                  class="act"
                  onclick={() => copy(f)}
                  title={t('复制完整错误信息')}
                  aria-label={t('复制完整错误信息')}
                  disabled={busy}
                >
                  <HugeiconsIcon icon={icons.copy} size={ICON_SIZE.inline} />
                </button>
              {/if}
              <button
                class="mini"
                onclick={() => dismissFailure(f.id)}
                disabled={busy}
                title={t('不再提示，保留已经下好的部分')}
              >
                {t('忽略')}
              </button>
              <button
                class="mini primary"
                onclick={() => retryFailures([f.id])}
                disabled={busy}
              >
                {isBusy(f) ? t('重试中…') : t('重试')}
              </button>
            </div>
          </article>
        {/each}
      </div>

      {#if failureUi.error}
        <div class="fail-msg"><ErrorNotice text={failureUi.error} compact /></div>
      {:else if busy}
        <div class="fail-status">
          <span class="spin"><HugeiconsIcon icon={icons.loading} size={ICON_SIZE.inline} /></span>
          {t('正在重试，失败的部分会在这里更新…')}
        </div>
      {/if}

      <div class="modal-actions">
        <button class="mini" onclick={dismissAllFailures} disabled={busy}>{t('全部忽略')}</button>
        <button
          class="primary"
          onclick={() => retryFailures(items.map((f) => f.id))}
          disabled={busy}
        >
          <HugeiconsIcon icon={icons.refresh} size={ICON_SIZE.inline} />
          {busy ? t('重试中…') : t('全部重试')}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .modal {
    width: min(640px, 100%);
  }

  .fail-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 46vh;
    margin-top: 14px;
    padding: 0 18px;
    overflow: auto;
  }

  /* 一张卡片三行：标题 / 上下文 / 原因；操作固定在最右侧一列，纵向居中 */
  .fail-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 16px;
    align-items: center;
    padding: 11px 12px 12px 14px;
    border-radius: var(--r-md);
    background-color: var(--bg2);
    box-shadow: var(--pane-shadow);
    transition: opacity 160ms ease-out;
  }

  .fail-row.busy {
    opacity: 0.55;
  }

  .fail-main {
    min-width: 0;
  }

  .fail-title {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  .ft {
    flex: 0 1 auto;
    overflow: hidden;
    color: var(--fg);
    font-size: 13px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fa {
    flex: 0 1 auto;
    overflow: hidden;
    color: var(--fg3);
    font-size: 11.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fail-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 7px;
    color: var(--fg3);
    font-size: 10.5px;
  }

  .tag {
    flex: none;
    padding: 1px 7px;
    border-radius: var(--chip-radius);
    background-color: var(--glass-control);
    box-shadow: var(--control-shadow);
    font-size: 10px;
  }

  .tag.pl {
    overflow: hidden;
    max-width: 40%;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    color: var(--fg3);
    opacity: 0.6;
  }

  .parts {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .part {
    padding: 1px 7px;
    border-radius: 999px;
    background-color: var(--warn-bg);
    box-shadow: inset 0 0 0 1px var(--warn-border);
    color: var(--warn);
    font-size: 10px;
  }

  .part.audio {
    color: var(--danger);
  }

  .fail-word {
    color: var(--fg2);
  }

  /* 原因单独一行：单行省略，完整内容在 title 里；不要整块红框，和卡片抢视觉 */
  .fail-err {
    margin-top: 6px;
    overflow: hidden;
    max-width: 100%;
    color: var(--danger);
    font-size: 11px;
    line-height: 1.5;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: 0.85;
  }

  .fail-side {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  /* 复制是弱操作，只留图标，别和「忽略 / 重试」抢宽度 */
  .act {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: var(--btn-radius);
    color: var(--fg3);
  }

  .act:hover:not(:disabled) {
    background-color: var(--glass-control);
    color: var(--fg2);
  }

  .fail-msg {
    padding: 10px 18px 0;
  }

  .fail-status {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 11px 18px 0;
    color: var(--fg3);
    font-size: 11.5px;
  }

  .spin {
    display: grid;
    place-items: center;
    animation: spin 900ms linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>

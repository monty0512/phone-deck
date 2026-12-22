<script lang="ts">
  import Music from '@tabler/icons-svelte/icons/music';
  import X from '@tabler/icons-svelte/icons/x';
  import type { Snapshot } from '../../shared/types.ts';
  import { coverColors, type Colors } from './cover.ts';
  import { coverSwipe } from './coverswipe.ts';
  import type { T } from './i18n.ts';
  import Level from './Level.svelte';
  import Lyrics from './Lyrics.svelte';
  import Progress from './Progress.svelte';
  import Transport from './Transport.svelte';

  /** The song on the whole screen: its cover, its words and its controls, over its own colours. */
  interface Props { s: Snapshot; lyrics: boolean; now: number; t: T; act: (path: string, body: object) => Promise<unknown>; enable: () => void; onclose: () => void }
  let { s, lyrics, now, t, act, enable, onclose }: Props = $props();
  const m = $derived(s.media);
  const src = $derived(m?.cover ? `/api/cover?v=${m.cover}` : '');
  let colors = $state<Colors | null>(null);
  const send = (action: string) => void act('/api/media', { action });
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<div class="music" role="dialog" aria-modal="true" aria-label={t('musicFull')} style:--accent={colors?.accent} style:--text={colors?.text} style:--muted={colors?.muted} style:--line={colors?.line} style:background={colors?.bg}>
  <button class="x" aria-label={t('close')} onclick={onclose}><X size="1.5em" /></button>
  {#if m}
    <div class="left">
      <div class="cover" role="button" tabindex="0" aria-label={t('close')} use:coverSwipe={{ next: () => send('next'), previous: () => send('previous'), tap: onclose }}>
        {#key src}{#if src}<img {src} alt="" draggable="false" onload={async (e) => (colors = await coverColors(e.currentTarget as HTMLImageElement))} onerror={() => (colors = null)} />{:else}<Music size="4rem" />{/if}{/key}
      </div>
      <div class="song"><b>{m.title || '—'}</b><span>{[m.artist, m.album].filter(Boolean).join(' · ')}</span></div>
      {#if m.length > 0}<Progress {s} {now} {t} {act} />{/if}
      <Transport {m} {now} {t} {act} />
      <Level {s} {now} {t} {act} />
    </div>
    <div class="right"><Lyrics title="" on={lyrics} {s} {now} {t} {act} {enable} bare /></div>
  {:else}<p class="none">{t('nothingPlaying')}</p>{/if}
</div>

<style>
  .music { position: fixed; inset: 0; z-index: 30; background: var(--backdrop, var(--bg)); color: var(--text); --play: #15121a; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 4vw; animation: up .28s ease; overflow: hidden;
    padding: calc(env(safe-area-inset-top) + 16px) calc(env(safe-area-inset-right) + 24px) calc(env(safe-area-inset-bottom) + 14px) calc(env(safe-area-inset-left) + 24px); }
  .x { position: absolute; z-index: 1; top: calc(env(safe-area-inset-top) + 8px); right: calc(env(safe-area-inset-right) + 10px); width: 48px; height: 48px; display: grid; place-items: center; border: 0; border-radius: 50%; background: rgb(255 255 255 / .1); color: var(--text); }
  .left { min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
  .left :global(.transport) { justify-content: center; }
  .left :global(.volume) { flex: none; }
  .cover { flex: 0 1 26rem; min-height: 5rem; display: grid; place-items: center; }
  .cover img { max-width: 100%; max-height: 100%; min-height: 0; height: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 14px; box-shadow: 0 14px 40px rgb(0 0 0 / .45); }
  .song { flex: none; display: flex; flex-direction: column; text-align: center; min-width: 0; }
  .song b { font-size: 1.25rem; font-weight: 650; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .song span { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .right { container: cell / size; min-height: 0; display: flex; flex-direction: column; padding: 44px 0 4px; }
  .none { grid-column: 1 / -1; place-self: center; color: var(--muted); }
  @media (orientation: portrait) { .music { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 6fr) minmax(0, 5fr); gap: 10px; } .right { padding: 0; } .cover { margin-top: 36px; } }
  @keyframes up { from { transform: translateY(24px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .music { animation: none; } }
</style>

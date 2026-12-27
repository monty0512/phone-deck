<script lang="ts">
  import Music from '@tabler/icons-svelte/icons/music';
  import type { Placed } from '../../shared/layout.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import { coverColors, type Colors } from './cover.ts';
  import { coverSwipe } from './coverswipe.ts';
  import Level from './Level.svelte';
  import Progress from './Progress.svelte';
  import Transport from './Transport.svelte';
  import { sourceApp } from './source.ts';
  import type { T } from './i18n.ts';
  import { lookOf } from './looks.ts';
  import MediaBig from './MediaBig.svelte';

  interface Props { w: Placed; s: Snapshot; t: T; now: number; wide: boolean; lyrics?: boolean; enable?: () => void; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null> }
  let { w, s, t, now, wide, act, lyrics = false, enable = () => {} }: Props = $props();

  const m = $derived(s.media);
  const src = $derived(m?.cover ? `/api/cover?v=${m.cover}` : '');
  let colors = $state<Colors | null>(null);
  // The widget's own background, when someone chose one, wins over the cover's.
  const tint = $derived(!w.background && !w.plain && src ? colors : null);

  // With room it shows more than the song: how, is its form.
  let boxW = $state(0), boxH = $state(0), /** Ten letters high: with large text it needs more room. */ ten = $state(160);
  const upright = $derived(boxH > boxW * 1.1);
  const big = $derived(upright ? boxW >= 280 && boxH >= Math.max(430, ten * 2.69) : boxW >= 500 && boxH >= 205);

  const app = $derived(sourceApp(m?.source, s.audio?.apps ?? []));
  const send = (action: string) => void act('/api/media', { action });
  async function load(e: Event) { colors = await coverColors(e.target as HTMLImageElement); }
</script>

<div class="media" class:tinted={tint} class:wide style:--accent={tint?.accent} style:--text={tint?.text} style:--muted={tint?.muted} style:--line={tint?.line}>
  {#if tint}<i class="tint" style:background={tint.bg}></i>{/if}
  <i class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}></i><i class="box ten" bind:clientWidth={ten}></i>
  {#if m && big}
    <MediaBig {w} look={lookOf('media', w.look)} {s} {t} {now} {src} {lyrics} {upright} low={boxH < 350} {act} {enable} onload={load} onlost={() => (colors = null)} />
  {:else if m}
    <div class="now">
      <div class="cover" role="button" tabindex="0" aria-label={t('musicFull')} use:coverSwipe={{ next: () => send('next'), previous: () => send('previous'), tap: () => dispatchEvent(new Event('music-open')) }}>
        {#key src}
          {#if src}<img {src} alt="" draggable="false" onload={load} onerror={() => (colors = null)} />{:else}<span class="art"><Music /></span>{/if}
        {/key}
      </div>
      {#key m.title}
        <div class="song">
          <span class="from">{w.title || app.name || t(m.playing ? 'playing' : 'paused')}</span>
          <b>{m.title || '—'}</b>
          <span class="by">{[m.artist, m.album].filter(Boolean).join(' · ')}</span>
        </div>
      {/key}
    </div>
    {#if m.length > 0}<div class="extra"><Progress {s} {now} {t} {act} /></div>{/if}
    <div class="controls">
      <Transport {m} {now} {t} {act} />
      <Level {s} {now} {t} {act} />
    </div>
  {:else}
    <span class="label"><Music size="1.1em" />{w.title || t('w_media')}</span>
    <span class="empty"><Music /><b>{t('nothingPlaying')}</b><span class="note">{t('musicEmpty')}</span></span>
  {/if}
</div>

<style>
  .media { display: contents; color: var(--text); }
  :global(.cell:has(> .media, > .inside > .media)) { justify-content: safe center; gap: 14px; }
  .media > :not(.tint, .box) { position: relative; }
  /* Rounded by itself too: a chosen card, and Android 11 for a moment, do not cut what goes past their corners. */
  :global(.cell > .inside:has(> .media)), .media, .tint { border-radius: inherit; }
  .tint { position: absolute; inset: 0; animation: fade .6s ease; }
  .box { position: absolute; inset: 0; visibility: hidden; pointer-events: none; }
  .ten { right: auto; width: 10rem; }
  @keyframes fade { from { opacity: 0; } }
  .now { display: flex; gap: 14px; align-items: center; min-width: 0; }
  .cover { flex: none; position: relative; width: 4.4rem; height: 4.4rem; cursor: pointer; }
  img, .art { width: 100%; height: 100%; border-radius: calc(var(--radius) * .7); object-fit: cover; flex: none; background: var(--line); box-shadow: 0 6px 18px rgb(0 0 0 / .35); animation: fade .4s ease; }
  .art { display: grid; place-items: center; color: var(--muted); }
  .song { display: flex; flex-direction: column; min-width: 0; gap: 1px; animation: fade .4s ease; }
  @media (prefers-reduced-motion: reduce) { .song, img, .art, .tint { animation: none; } }
  .song > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* The song's name takes two lines instead of being cut. */
  .song b { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .from { font-size: .72rem; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
  .song b { font-size: 1.25rem; font-weight: 650; line-height: 1.25; }
  .by { color: var(--muted); font-size: .92rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; }
  .tinted { --play: #15121a; }
  /* Narrow: the controls in the middle and the volume on its own line. */
  .media:not(.wide) .controls { justify-content: center; }
  .media:not(.wide) :global(.volume) { flex-basis: 100%; }
  .media:not(.wide) .cover { width: 3.2rem; height: 3.2rem; }
  .media:not(.wide) .song b { font-size: 1.05rem; }
  .media:not(.wide) :global(.transport) { gap: 6px; }
  /* A phone widget one row tall: smaller cover and buttons, the song and the controls stay. */
  /* On a phone the cover and the title grow with the widget. */
  @container cell (min-width: 1px) {
    /* Shuffle and repeat send the volume to a line of its own. */
    .cover, .media:not(.wide) .cover { width: clamp(2.8rem, min(27cqh, 38cqw), 13rem); height: clamp(2.8rem, min(27cqh, 38cqw), 13rem); }
    .song b, .media:not(.wide) .song b { font-size: clamp(1rem, 7cqmin, 1.7rem); }
    .by { font-size: clamp(.85rem, 5cqmin, 1.2rem); }
  }
  /* Not so tall: with a wider letter the name takes two lines, and the volume still fits. */
  @container cell (max-height: 19rem) {
    .media:not(.wide) :global(.transport .main) { width: 2.9rem; height: 2.9rem; }
    .media:not(.wide) .controls { gap: 2px 18px; margin-top: -6px; }
    .media:not(.wide) .song b { line-height: 1.15; }
  }
  @container cell (max-height: 9.5rem) { .cover, .media:not(.wide) .cover { width: 2.8rem; height: 2.8rem; } .media :global(.transport .main) { width: 2.7rem; height: 2.7rem; } .song b { font-size: 1rem; -webkit-line-clamp: 1; line-clamp: 1; } .from { display: none; } }
  /* One row tall: beside the buttons, only where it sounds; with more room the volume too. */
  @container cell (max-height: 9.5rem) and (max-width: 23rem) {
    .media :global(.volume), .media:not(.wide) :global(.volume) { flex: none; min-width: 0; } .media :global(.volume > :not(.device)) { display: none; } .controls { flex-wrap: nowrap; gap: 4px; } .media :global(.transport) { gap: 8px; }
  }
  @container cell (max-height: 9.5rem) and (max-width: 16rem) { .media :global(.volume) { display: none; } }
  /* Too narrow for the five buttons. */
  @container cell (max-width: 13.5rem) { .media :global(.transport .mode) { display: none; } }
  /* One column: the volume is a line across, with no number, and its button does not go over the edge. */
  @container cell (max-width: 13rem) { .media :global(.volume) { min-width: 0; gap: 4px; } .media :global(.volume .n) { display: none; } .media :global(.transport) { gap: 0; } .controls { gap: 4px; } .from { display: none; } :global(.cell:has(> .media, > .inside > .media)) { gap: 8px; } }
  .empty { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; color: var(--text); overflow: hidden; }
  .empty > :global(svg) { width: 2.4rem; height: 2.4rem; color: var(--accent); flex: none; }
  @container cell (max-height: 9.5rem) { .empty > :global(svg) { display: none; } }
</style>

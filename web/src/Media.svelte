<script lang="ts">
  import Pause from '@tabler/icons-svelte/icons/player-pause-filled';
  import Play from '@tabler/icons-svelte/icons/player-play-filled';
  import Back from '@tabler/icons-svelte/icons/player-skip-back-filled';
  import Forward from '@tabler/icons-svelte/icons/player-skip-forward-filled';
  import Speaker from '@tabler/icons-svelte/icons/volume';
  import Quiet from '@tabler/icons-svelte/icons/volume-off';
  import Music from '@tabler/icons-svelte/icons/music';
  import type { Placed } from '../../shared/layout.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import { coverColors, type Colors } from './cover.ts';
  import { sourceApp } from './source.ts';
  import type { T } from './i18n.ts';

  interface Props { w: Placed; s: Snapshot; t: T; now: number; wide: boolean; act: (path: string, body: object) => Promise<unknown> }
  let { w, s, t, now, wide, act }: Props = $props();

  const m = $derived(s.media);
  const src = $derived(m?.cover ? `/api/cover?v=${m.cover}` : '');
  let colors = $state<Colors | null>(null);
  // The widget's own background, when someone chose one, wins over the cover's.
  const tint = $derived(!w.background && !w.plain ? colors : null);

  // The app that is playing, and its own volume in the mixer when it has one.
  const app = $derived(sourceApp(m?.source, s.audio?.apps ?? []));
  let mine = $state<{ volume: number; until: number } | null>(null);
  // The app's own volume; when Windows doesn't say which mixer line is playing, the general one.
  const level = $derived(app.audio ? { target: `app:${app.audio.id}`, volume: app.audio.volume, muted: app.audio.muted, name: app.name }
    : s.audio?.master ? { target: 'master', volume: s.audio.master.volume, muted: s.audio.master.muted, name: t('master') } : null);
  const volume = $derived(mine && now < mine.until ? mine.volume : level?.volume ?? 0);

  // Readings come every two seconds; between them the song keeps moving.
  let held = $state<{ at: number; until: number } | null>(null);
  const position = $derived.by(() => {
    if (!m) return 0;
    if (held && now < held.until) return held.at;
    return Math.min(m.length, m.at + (m.playing ? Math.max(0, now - s.t) : 0));
  });
  const clock = (ms: number) => { const sec = Math.floor(ms / 1000); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };

  function seek(e: Event) {
    const at = Number((e.target as HTMLInputElement).value);
    held = { at, until: Date.now() + 3000 };
    void act('/api/media', { action: 'seek', at });
  }
  // One request at a time; while it travels only the newest value waits.
  let sending = false, next: number | null = null;
  async function slide(e: Event) {
    const target = level?.target;
    if (!target) return;
    next = Number((e.target as HTMLInputElement).value);
    mine = { volume: next, until: Date.now() + 2500 };
    if (sending) return;
    sending = true;
    while (next !== null) {
      const value = next;
      next = null;
      await act('/api/audio', { target, volume: value });
    }
    sending = false;
  }
  async function load(e: Event) { colors = await coverColors(e.target as HTMLImageElement); }
</script>

<div class="media" class:tinted={tint} class:wide style:--accent={tint?.accent} style:--text={tint?.text} style:--muted={tint?.muted} style:--line={tint?.line}>
  {#if tint}<i class="tint" style:background={tint.bg}></i>{/if}
  {#if m}
    <div class="now">
      {#key src}
        {#if src}<img {src} alt="" onload={load} onerror={() => (colors = null)} />{:else}<span class="art"><Music /></span>{/if}
      {/key}
      {#key m.title}
        <div class="song">
          <span class="from">{w.title || app.name || t(m.playing ? 'playing' : 'paused')}</span>
          <b>{m.title || '—'}</b>
          <span class="by">{[m.artist, m.album].filter(Boolean).join(' · ')}</span>
        </div>
      {/key}
    </div>
    {#if m.length > 0}
      <div class="time extra">
        <input type="range" min="0" max={m.length} step="1000" value={position} disabled={!m.seek} aria-label={t('position')} onchange={seek} style:--done="{(position / m.length) * 100}%" />
        <span class="split"><span>{clock(position)}</span><span>{clock(m.length)}</span></span>
      </div>
    {/if}
    <div class="controls">
      <div class="transport">
        <button aria-label={t('previous')} onclick={() => act('/api/media', { action: 'previous' })}><Back /></button>
        <button class="main" aria-label={t('playPause')} onclick={() => act('/api/media', { action: 'toggle' })}>{#if m.playing}<Pause />{:else}<Play />{/if}</button>
        <button aria-label={t('next')} onclick={() => act('/api/media', { action: 'next' })}><Forward /></button>
      </div>
      {#if level}
        <label class="volume">
          {#if level.muted || volume === 0}<Quiet size="1.2em" />{:else}<Speaker size="1.2em" />{/if}
          <input type="range" min="0" max="100" step="1" value={volume} aria-label={t('appVolume').replace('{app}', level.name)} oninput={slide} style:--done="{volume}%" />
          <span class="n">{volume}</span>
        </label>
      {/if}
    </div>
  {:else}
    <span class="label"><Music size="1.1em" />{w.title || t('w_media')}</span>
    <span class="note">{t('nothingPlaying')}</span>
  {/if}
</div>

<style>
  .media { display: contents; color: var(--text); }
  :global(.cell:has(> .media, > .inside > .media)) { justify-content: safe center; gap: 14px; }
  .media > :not(.tint) { position: relative; }
  .tint { position: absolute; inset: 0; animation: fade .6s ease; }
  @keyframes fade { from { opacity: 0; } }
  .now { display: flex; gap: 14px; align-items: center; min-width: 0; }
  img, .art { width: 4.4rem; height: 4.4rem; border-radius: calc(var(--radius) * .7); object-fit: cover; flex: none; background: var(--line); box-shadow: 0 6px 18px rgb(0 0 0 / .35); animation: fade .4s ease; }
  .art { display: grid; place-items: center; color: var(--muted); }
  .song { display: flex; flex-direction: column; min-width: 0; gap: 1px; animation: fade .4s ease; }
  @media (prefers-reduced-motion: reduce) { .song, img, .art, .tint { animation: none; } }
  .song > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* The song's name takes two lines instead of being cut. */
  .song b { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .from { font-size: .72rem; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
  .song b { font-size: 1.25rem; font-weight: 650; line-height: 1.25; }
  .by { color: var(--muted); font-size: .92rem; }
  .time { display: flex; flex-direction: column; gap: 2px; }
  .split { display: flex; justify-content: space-between; color: var(--muted); font-size: .75rem; font-variant-numeric: tabular-nums; }
  input { appearance: none; width: 100%; height: 20px; margin: 0; background: none; touch-action: none; }
  input::-webkit-slider-runnable-track { height: 5px; border-radius: 3px; background: linear-gradient(to right, var(--text) var(--done), color-mix(in srgb, var(--text) 18%, transparent) var(--done)); }
  input::-moz-range-track { height: 5px; border-radius: 3px; background: linear-gradient(to right, var(--text) var(--done), color-mix(in srgb, var(--text) 18%, transparent) var(--done)); }
  input::-webkit-slider-thumb { appearance: none; width: 15px; height: 15px; margin-top: -5px; border-radius: 50%; background: var(--text); border: 0; box-shadow: 0 1px 4px rgb(0 0 0 / .4); }
  input::-moz-range-thumb { width: 15px; height: 15px; border-radius: 50%; background: var(--text); border: 0; }
  input:disabled::-webkit-slider-thumb { visibility: hidden; }
  input:disabled::-moz-range-thumb { visibility: hidden; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; }
  .transport { display: flex; align-items: center; gap: 14px; }
  .transport button { background: none; border: 0; color: var(--text); padding: 6px; border-radius: 50%; display: grid; place-items: center; transition: transform .12s ease, opacity .12s; }
  .transport button:active { transform: scale(.88); opacity: .8; }
  .transport :global(svg) { width: 1.6rem; height: 1.6rem; }
  .transport .main { width: 3.4rem; height: 3.4rem; background: var(--text); color: var(--card); box-shadow: 0 4px 14px rgb(0 0 0 / .35); }
  .tinted .transport .main { color: #15121a; }
  .transport .main :global(svg) { width: 1.5rem; height: 1.5rem; }
  .volume { flex: 1; min-width: 9rem; display: flex; align-items: center; gap: 10px; color: var(--muted); }
  .n { min-width: 1.6em; text-align: right; font-size: .85rem; font-variant-numeric: tabular-nums; }
  /* Narrow: the controls in the middle and the volume on its own line. */
  .media:not(.wide) .controls { justify-content: center; }
  .media:not(.wide) .volume { flex-basis: 100%; }
  .media:not(.wide) img, .media:not(.wide) .art { width: 3.2rem; height: 3.2rem; }
  .media:not(.wide) .song b { font-size: 1.05rem; }
  .media:not(.wide) .transport { gap: 6px; }
  /* A phone widget one row tall: smaller cover and buttons, the song and the controls stay. */
  /* On a phone the cover and the title grow with the widget. */
  @container cell (min-width: 1px) {
    img, .art { width: clamp(2.8rem, 34cqh, 8rem); height: clamp(2.8rem, 34cqh, 8rem); }
    .song b, .media:not(.wide) .song b { font-size: clamp(1rem, 7cqmin, 1.7rem); }
    .by { font-size: clamp(.85rem, 5cqmin, 1.2rem); }
  }
  @container cell (max-height: 9.5rem) { img, .art { width: 2.8rem; height: 2.8rem; } .transport .main { width: 2.7rem; height: 2.7rem; } .volume { display: none; } .song b { font-size: 1rem; -webkit-line-clamp: 1; line-clamp: 1; } .from { display: none; } }
  @container screen (min-width: 600px) and (min-height: 600px) { img, .art { width: 6rem; height: 6rem; } .song b { font-size: 1.45rem; } }
</style>

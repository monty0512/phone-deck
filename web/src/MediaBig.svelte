<script lang="ts">
  import Music from '@tabler/icons-svelte/icons/music';
  import type { Look, Placed } from '../../shared/layout.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import { coverSwipe } from './coverswipe.ts';
  import type { T } from './i18n.ts';
  import Level from './Level.svelte';
  import { looksOf, stageLook } from './looks.ts';
  import Lyrics from './Lyrics.svelte';
  import Player from './Player.svelte';
  import Progress from './Progress.svelte';
  import Transport from './Transport.svelte';
  import Visualizer from './Visualizer.svelte';

  /** The music with room: beside its words, a large cover, over how it sounds, or as a record that turns. */
  interface Props { w: Placed; look: Look; s: Snapshot; t: T; now: number; src: string; lyrics: boolean; /** Taller than wide. */ upright: boolean; low: boolean; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; enable: () => void; onload: (e: Event) => void; onlost: () => void }
  let { w, look, s, t, now, src, lyrics, upright, low, act, enable, onload, onlost }: Props = $props();
  const m = $derived(s.media!), heard = $derived(!!s.levels && !s.levels.problem);
  const send = (action: string) => void act('/api/media', { action });
  /** How the sound is drawn: what was chosen with the song on the whole screen. */
  const kept = (() => { try { return localStorage.getItem('musicLook') ; } catch { return null; } })();
  const drawn = (looksOf('visualizer').find(([x]) => x === kept)?.[0] ?? '') as Look;
  const behind = $derived(stageLook(w));
  let none = $state(false);
</script>

{#snippet cover()}
  <div class="cover" class:turning={look === 'vinyl' && m.playing} role="button" tabindex="0" aria-label={t('musicFull')} use:coverSwipe={{ next: () => send('next'), previous: () => send('previous'), tap: () => dispatchEvent(new Event('music-open')) }}>
    {#key src}{#if src}<img {src} alt="" draggable="false" {onload} onerror={onlost} />{:else}<span class="art"><Music size="2.6rem" /></span>{/if}{/key}
  </div>
{/snippet}
{#snippet song()}<div class="song"><b>{m.title || '—'}</b><span>{[m.artist, m.album].filter(Boolean).join(' · ')}</span></div>{/snippet}
{#snippet bar()}{#if m.length > 0}<Progress {s} {now} {t} {act} />{/if}{/snippet}

<div class="big {look === 'cover' ? 'large' : look || 'whole'}" class:upright class:low>
  {#if look === 'stage'}
    {#if heard}<div class="behind"><Visualizer bare title="" look={behind} {s} {t} /></div>{/if}
    <div class="front">{@render cover()}{@render song()}</div>
    {@render bar()}
    <div class="under"><Transport {m} {now} {t} {act} /><Level {s} {now} {t} {act} /></div>
  {:else}
    {#if look}{@render cover()}{/if}
    <div class="side">
      {#if look}{@render song()}{:else}<div class="head">{@render cover()}{@render song()}</div>{/if}
      {#if look === 'vinyl' && lyrics}<div class="line" class:none><Lyrics bare title="" on {s} {now} {t} onnone={(x) => (none = x)} /></div>{/if}
      {@render bar()}
      <Transport {m} {now} {t} {act} />
      <Level {s} {now} {t} {act} />
    </div>
    {#if !look}<div class="more"><Player look={drawn} id={w.id} {lyrics} {s} {now} {t} {act} {enable} /></div>{/if}
  {/if}
</div>

<style>
  .big { position: relative; flex: 1; align-self: stretch; min-width: 0; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 5fr) minmax(0, 6fr); gap: clamp(14px, 4cqw, 40px); }
  .side { min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
  .side :global(.volume) { flex: none; }
  .cover { position: relative; display: grid; place-items: center; min-width: 0; min-height: 0; cursor: pointer; }
  .head { flex: 0 1 26rem; min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
  .head > .cover { flex: 0 1 26rem; min-height: 3.4rem; }
  img, .art { height: 100%; max-width: 100%; min-height: 0; aspect-ratio: 1; object-fit: cover; border-radius: calc(var(--radius) * .7); background: var(--line); box-shadow: 0 8px 26px rgb(0 0 0 / .35); }
  .art { display: grid; place-items: center; color: var(--muted); }
  .song { flex: none; min-width: 0; display: flex; flex-direction: column; text-align: center; }
  .song b { font-size: clamp(1.1rem, 6cqmin, 1.6rem); font-weight: 650; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .song span { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .side :global(.transport) { justify-content: center; }
  .more { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .low .side { gap: 6px; }
  /* Not so tall: the song beside its cover. */
  .low:not(.upright) .head { flex: 1 1 0; flex-direction: row; align-items: center; justify-content: flex-start; gap: 14px; }
  .low:not(.upright) .head > .cover { flex: none; height: min(100%, 7.5rem); aspect-ratio: 1; }
  .low:not(.upright) .head > .song { flex: 1; text-align: left; }

  .big.large, .vinyl { grid-template-columns: auto minmax(0, 1fr); align-items: stretch; }
  .big.large > .cover, .vinyl > .cover { height: 100%; aspect-ratio: 1; }
  .big.large .song, .vinyl .song { text-align: left; }
  .big.large .song b, .vinyl .song b { font-size: clamp(1.2rem, 9cqmin, 2.4rem); }
  .big.large .side :global(.transport), .vinyl .side :global(.transport) { justify-content: flex-start; }
  .big.large .side, .vinyl .side { gap: 14px; }

  /* The record: its grooves, and the cover as its label. */
  .vinyl > .cover { border-radius: 50%; background: repeating-radial-gradient(circle, #17161a 0 3px, #232127 3px 5px); box-shadow: 0 8px 26px rgb(0 0 0 / .4); }
  .vinyl > .cover :is(img, .art) { animation: turn 7s linear infinite paused; }
  .vinyl > .turning :is(img, .art) { animation-play-state: running; }
  .vinyl > .cover :is(img, .art) { height: 46%; border-radius: 50%; box-shadow: none; }
  .vinyl > .cover::after { content: ''; position: absolute; width: 4%; aspect-ratio: 1; border-radius: 50%; background: #17161a; }
  @keyframes turn { to { transform: rotate(1turn); } }
  /* Only the line being sung. */
  .line { flex: none; height: 3.2em; display: flex; overflow: hidden; }
  .line.none { visibility: hidden; height: 0; }
  .line :global(:is(.near, .foot)) { display: none; }
  .line :global(.now) { font-size: 1.15rem; font-weight: 600; }

  .stage { position: relative; display: flex; flex-direction: column; justify-content: flex-end; gap: 12px; }
  .behind { position: absolute; inset: 0 0 1.6rem; display: flex; opacity: .5; pointer-events: none; mask-image: linear-gradient(#000 30%, rgb(0 0 0 / .25) 75%); }
  .under { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 22px; }
  .front { position: relative; display: flex; align-items: center; gap: 16px; min-width: 0; }
  .front .cover { flex: none; width: clamp(4rem, 26cqh, 9rem); height: clamp(4rem, 26cqh, 9rem); }
  .front .song { flex: 1; text-align: left; text-shadow: 0 1px 8px rgb(0 0 0 / .5); }

  .upright { grid-template: minmax(0, 6fr) minmax(0, 5fr) / minmax(0, 1fr); }
  .upright:is(.large, .vinyl) { grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); }
  .upright:is(.large, .vinyl) > .cover { height: auto; width: min(100%, 52cqh); align-self: center; justify-self: center; }
  .upright:is(.large, .vinyl) .song { text-align: center; }
  .upright:is(.large, .vinyl) .side :global(.transport) { justify-content: center; }
  .upright .under > :global(.transport) { flex-basis: 100%; justify-content: center; }
  /* Not so tall: everything closer, so nothing is left out. */
  .low.stage { gap: 6px; } .low.big .side { gap: 6px; } .low:not(.upright) :global(.transport .main) { width: 2.8rem; height: 2.8rem; } .low :global(.volume button) { padding-block: 2px; }
  @media (prefers-reduced-motion: reduce) { .vinyl > .cover :is(img, .art) { animation: none; } }
</style>

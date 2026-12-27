<script lang="ts">
  import Sliders from '@tabler/icons-svelte/icons/adjustments-horizontal';
  import Microphone from '@tabler/icons-svelte/icons/microphone';
  import MicrophoneOff from '@tabler/icons-svelte/icons/microphone-off';
  import VolumeOn from '@tabler/icons-svelte/icons/volume';
  import VolumeOff from '@tabler/icons-svelte/icons/volume-off';
  import type { Audio, Volume } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import Sound from './Sound.svelte';

  interface Props { title: string; audio: Audio | null; problem?: string | null; t: T; now: number; act: (path: string, body: object) => Promise<{ ok: boolean } | null> }
  let { title, audio, problem = null, t, now, act }: Props = $props();

  let height = $state(0), width = $state(0);
  // What the finger last chose wins for a moment, so an older reading cannot make the slider jump back.
  let mine = $state<Record<string, { volume?: number; muted?: boolean; until: number }>>({});
  const shown = (id: string, v: Volume): Volume => {
    const m = mine[id];
    return m && m.until > now ? { volume: m.volume ?? v.volume, muted: m.muted ?? v.muted } : v;
  };
  const rows = $derived.by(() => {
    if (!audio) return [];
    const { master, mic, apps } = audio;
    return [
      ...(master ? [{ id: 'master', name: t('master'), ...shown('master', master) }] : []),
      ...(mic && !(width && width < 208) ? [{ id: 'mic', name: t('mic'), ...shown('mic', mic) }] : []),
      ...apps.map((a) => ({ name: a.name, ...shown(`app:${a.id}`, a), id: `app:${a.id}` })),
    ];
  });

  // Narrow, the microphone is the sign at the top.
  // One column, whatever the number of apps, so nothing changes place when one opens or closes. Only a strip
  // too short for that has more, and those depend on its width alone. Rows shrink to fit, and slide when too thin.
  const fit = $derived.by(() => {
    const cols = height < 130 ? Math.min(3, Math.max(1, Math.floor(width / 240))) : 1;
    const all = height / Math.max(1, Math.ceil(rows.length / cols));
    const row = all >= 24 ? all : height / Math.max(1, Math.floor(height / 28));
    return { cols, slides: all < 24, row: Math.floor(Math.min(row, 64)) };
  });

  function hold(id: string, change: Partial<Volume>) {
    const m = mine[id];
    mine[id] = { ...(m && m.until > now ? m : {}), ...change, until: Date.now() + 2500 };
  }

  // One request at a time per slider; while it travels only the newest value waits.
  const sending = new Set<string>(), next = new Map<string, number>();
  async function slide(target: string, volume: number) {
    hold(target, { volume });
    next.set(target, volume);
    if (sending.has(target)) return;
    sending.add(target);
    while (next.has(target)) {
      const value = next.get(target)!;
      next.delete(target);
      await act('/api/audio', { target, volume: value });
    }
    sending.delete(target);
  }
  function mute(target: string, muted: boolean) {
    hold(target, { muted });
    void act('/api/audio', { target, muted });
  }
</script>

<span class="label split">
  <span class="label"><Sliders size="1.1em" /><b>{title || t('mixer')}</b></span>
  <span class="out"><Sound kind="input" {audio} {t} {act} brief /><Sound kind="output" {audio} {t} {act} brief={width > 0 && width < 208} /></span>
</span>
<div class="rows" style:--n={rows.length} bind:clientHeight={height} bind:clientWidth={width}>
 <div class="in" class:slides={fit.slides} class:roomy={width / fit.cols >= 300} style:--h="{fit.row}px" style:grid-template-columns="repeat({fit.cols}, minmax(0, 1fr))">
  {#each rows as r (r.id)}
    <div class="row" class:muted={r.muted}>
      <span>{r.name}</span>
      <input type="range" min="0" max="100" aria-label="{t('volume')}: {r.name}" value={r.volume} style:--p="{r.volume}%" oninput={(e) => slide(r.id, Number(e.currentTarget.value))} />
      <button class="row-mute" aria-label="{t('mute')}: {r.name}" aria-pressed={r.muted} onclick={() => mute(r.id, !r.muted)}>
        {#if r.id === 'mic'}{#if r.muted}<MicrophoneOff />{:else}<Microphone />{/if}{:else if r.muted}<VolumeOff />{:else}<VolumeOn />{/if}
      </button>
    </div>
  {:else}<span class="note">{problem ? `${t('audioFailed')} ${problem}` : t(audio ? 'unavailable' : 'loading')}</span>{/each}
 </div>
</div>

<style>
  @container cell (max-width: 13rem) { .out.out { max-width: none; gap: 0; margin: -10px -8px -8px 0; } .out :global(.device) { width: 36px; border: 0; background: none; } .in .row.row { gap: 6px; } .in .row.row > span { width: 34%; } .rows .in .row button { padding: 0 4px; } }
  .label b { font-weight: inherit; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @container cell (max-width: 13rem) { .split > .label { min-width: 0; flex: 1 1 0; overflow: hidden; } .out.out { flex: none; margin-right: -5px; } }
  @container cell (max-width: 10rem) { .split > .label :global(svg) { display: none; } }
  .out { min-width: 0; max-width: 64%; display: flex; gap: 6px; }
  .rows { flex: 1 1 0; position: relative; min-height: calc(var(--n) * 1.7rem); }
  :global(html.phone .split) .rows, :global(.grid.phone) .rows { min-height: 0; }
  .in { position: absolute; inset: 0; display: grid; grid-auto-rows: var(--h); align-content: space-evenly; column-gap: 18px; overflow: clip; scrollbar-width: none; }
  .in.slides { overflow-y: auto; align-content: start; overscroll-behavior-y: contain; scroll-snap-type: y mandatory; }
  .row { display: flex; align-items: center; gap: 10px; height: var(--h); min-width: 0; scroll-snap-align: start; }
  .row > span { width: min(5.6rem, 34%); font-size: clamp(.68rem, calc(var(--h) * .42), .9rem); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: none; }
  .roomy .row > span { width: min(9rem, 40%); }
  .rows .in .row button { background: none; border: 0; min-height: 0; height: var(--h); padding: 0 8px; margin: 0 -6px 0 0; display: flex; align-items: center; border-radius: calc(8px * var(--round)); flex: none; outline-offset: -2px; }
  .rows .in .row button:not(:focus-visible) { outline: none; }
  .row button :global(svg) { height: min(24px, calc(var(--h) * .75)); }
  .muted button { color: var(--danger); }
  /* pan-y: dragging the slider must not also turn the page. */
  input { flex: 1; min-width: 0; appearance: none; background: none; margin: 0; touch-action: pan-y; cursor: pointer; --fill: var(--accent); }
  .rows .in .row input { min-height: 0; height: var(--h); --thumb: min(22px, calc(var(--h) * .7)); }
  .muted input { --fill: var(--muted); }
  input::-webkit-slider-runnable-track { height: 8px; border-radius: 4px; background: linear-gradient(to right, var(--fill) var(--p), var(--line) var(--p)); }
  input::-moz-range-track { height: 8px; border-radius: 4px; background: linear-gradient(to right, var(--fill) var(--p), var(--line) var(--p)); }
  input::-webkit-slider-thumb { appearance: none; width: var(--thumb); height: var(--thumb); margin-top: calc((8px - var(--thumb)) / 2); border-radius: 50%; background: var(--fill); border: 3px solid var(--card); }
  input::-moz-range-thumb { width: calc(var(--thumb) - 4px); height: calc(var(--thumb) - 4px); border-radius: 50%; background: var(--fill); border: 3px solid var(--card); }
</style>

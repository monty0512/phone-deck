<script lang="ts">
  import Bright from '@tabler/icons-svelte/icons/sun';
  import Mic from '@tabler/icons-svelte/icons/microphone';
  import MicOff from '@tabler/icons-svelte/icons/microphone-off';
  import VolumeOn from '@tabler/icons-svelte/icons/volume';
  import VolumeOff from '@tabler/icons-svelte/icons/volume-off';
  import { onMount } from 'svelte';
  import type { ScreenInfo } from '../../shared/desk.ts';
  import type { Snapshot, Volume } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import { appOf, turned } from './knob.ts';
  import { whileSeen } from './seen.ts';
  import { tap } from './signal.ts';

  /** A knob: turning it changes how loud the PC, one app or the microphone is, or how bright the screen; its middle silences. */
  interface Props { title: string; source: string; s: Snapshot; t: T; now: number; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null> }
  let { title, source, s, t, now, act }: Props = $props();

  let root = $state<HTMLElement>(), dial = $state<HTMLElement>();
  let screens = $state.raw<ScreenInfo[] | null>(null);
  const light = $derived(source === 'light');
  onMount(() => whileSeen(root!, () => { if (light) void api<{ list: ScreenInfo[] | null }>('GET', '/api/screens').then((r) => { screens = r.list ?? []; }, () => {}); }, 15_000));
  const screen = $derived(screens?.find((x) => x.primary && x.brightness >= 0) ?? screens?.find((x) => x.brightness >= 0));

  const app = $derived(appOf(source));
  const playing = $derived(app && (s.audio?.apps.find((a) => a.id === app.id) ?? s.audio?.apps.find((a) => a.name === app.name)));
  const read = $derived.by((): (Volume & { target: string }) | null => {
    if (light) return screen ? { target: '', volume: screen.brightness, muted: false } : null;
    if (app) return playing ? { target: `app:${playing.id}`, volume: playing.volume, muted: playing.muted } : null;
    const v = source === 'mic' ? s.audio?.mic : s.audio?.master;
    return v ? { target: source === 'mic' ? 'mic' : 'master', volume: v.volume, muted: v.muted } : null;
  });
  // What the finger chose wins for a moment over an older reading.
  let mine = $state<{ volume?: number; muted?: boolean; until: number }>({ until: 0 });
  const fresh = $derived(mine.until > now);
  const value = $derived(Math.round((fresh ? mine.volume : undefined) ?? read?.volume ?? 0));
  const muted = $derived((fresh ? mine.muted : undefined) ?? read?.muted ?? false);
  const hold = (change: { volume?: number; muted?: boolean }) => { mine = { ...(fresh ? mine : {}), ...change, until: Date.now() + (light ? 4000 : 2500) }; };

  // One request at a time; while it travels only the newest value waits.
  let sending = false, next: number | null = null;
  async function put(volume: number) {
    const target = read?.target, id = screen?.id;
    if (target === undefined) return;
    const loud = muted;
    next = volume; hold({ volume, ...(loud && { muted: false }) });
    if (sending) return;
    sending = true;
    // Turning it is asking to hear it.
    if (loud) await act('/api/audio', { target, muted: false });
    while (next !== null) { const v: number = next; next = null; await (light ? act('/api/screens', { id, brightness: v }) : act('/api/audio', { target, volume: v })); }
    sending = false;
  }
  function mute() {
    if (light || !read) return;
    tap();
    const to = !muted;
    hold({ muted: to });
    void act('/api/audio', { target: read.target, muted: to });
  }

  // ---- The finger: it turns from where it is, so touching it never jumps ----
  let held: { pointer: number; x: number; y: number; angle: number | null; at: number; moved: boolean } | null = null;
  let turning = $state(false);
  function angleAt(e: PointerEvent): number | null {
    const r = dial!.getBoundingClientRect(), x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    // So near the middle an angle says nothing.
    return Math.hypot(x, y) < r.width * .12 ? null : Math.atan2(y, x) * 180 / Math.PI;
  }
  function down(e: PointerEvent) {
    if (e.button > 0 || held || !read) return;
    held = { pointer: e.pointerId, x: e.clientX, y: e.clientY, angle: angleAt(e), at: value, moved: false };
  }
  function move(e: PointerEvent) {
    if (!held || e.pointerId !== held.pointer) return;
    if (!held.moved) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 6) return;
      held.moved = turning = true;
      try { dial!.setPointerCapture(e.pointerId); } catch { /* a finger of the tutorial */ }
    }
    const angle = angleAt(e), was = held.angle;
    held.angle = angle;
    if (angle === null || was === null) return;
    const before = Math.round(held.at);
    held.at = turned(held.at, was, angle);
    const to = Math.round(held.at);
    if (to === before) return;
    // A soft click every ten, and at both ends.
    if (Math.floor(to / 10) !== Math.floor(before / 10) || to === 0 || to === 100) tap();
    void put(to);
  }
  function up(e: PointerEvent) {
    if (!held || e.pointerId !== held.pointer) return;
    const still = !held.moved && e.type === 'pointerup' && angleNear(e);
    held = null; turning = false;
    if (still) mute();
  }
  /** The middle, where the number is. */
  function angleNear(e: PointerEvent): boolean {
    const r = dial!.getBoundingClientRect();
    return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * .36;
  }
  function key(e: KeyboardEvent) {
    const by = ({ ArrowUp: 2, ArrowRight: 2, ArrowDown: -2, ArrowLeft: -2, PageUp: 10, PageDown: -10 } as Record<string, number>)[e.key];
    const to = by ? value + by : e.key === 'Home' ? 0 : e.key === 'End' ? 100 : null;
    if (to !== null) { e.preventDefault(); if (read) void put(Math.max(0, Math.min(100, to))); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mute(); }
  }

  const name = $derived(title || (light ? t('brightness') : app ? playing?.name ?? app.name : source === 'mic' ? t('mic') : t('volume')));
  const under = $derived(!read ? (light && screens === null ? '' : t(app ? 'knobSilent' : light ? 'knobNoLight' : 'knobNone')) : muted ? t('muted')
    : light || app ? '' : (source === 'mic' ? s.audio?.mics : s.audio?.outputs)?.find((x) => x.current)?.name ?? '');
  const Icon = $derived(light ? Bright : source === 'mic' ? (muted ? MicOff : Mic) : muted ? VolumeOff : VolumeOn);
</script>

<svelte:window onpointerup={up} onpointercancel={up} />
<div class="knob" class:muted class:off={!read} class:turning bind:this={root}>
  <div class="fit">
    <div class="dial" bind:this={dial} role="slider" tabindex="0" aria-label={name} aria-valuemin="0" aria-valuemax="100" aria-valuenow={value} aria-valuetext={!read ? under || name : muted ? t('muted') : `${value}%`} aria-disabled={!read}
      onpointerdown={down} onpointermove={move} onkeydown={key} oncontextmenu={(e) => e.preventDefault()}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class="track" cx="50" cy="50" r="43" pathLength="360" stroke-dasharray="270 360" transform="rotate(135 50 50)" />
        {#if value > 0 && read}<circle class="done" cx="50" cy="50" r="43" pathLength="360" stroke-dasharray="{value * 2.7} 360" transform="rotate(135 50 50)" />{/if}
        <circle class="body" cx="50" cy="50" r="33" />
        {#if read}<line class="mark" x1="50" y1="21" x2="50" y2="27" transform="rotate({value * 2.7 - 135} 50 50)" />{/if}
      </svg>
      <span class="mid"><b>{read ? value : '—'}</b><Icon /></span>
    </div>
  </div>
  <span class="words"><span class="name">{name}</span>{#if under}<small>{under}</small>{/if}</span>
</div>

<style>
  :global(.cell.cell.cell:has(> .knob)), :global(.cell.cell.cell:has(> .inside > .knob)) { padding: 8px 10px; }
  .knob { flex: 1; min-width: 0; min-height: 0; container: knob / size; position: relative; --ink: var(--accent); }
  .muted { --ink: var(--danger); }
  .fit { position: absolute; inset: 0 0 min(2.6rem, 26cqh); display: grid; place-items: center; }
  .dial { --side: min(100cqw, 100cqh - min(2.6rem, 26cqh)); width: var(--side); height: var(--side); position: relative; touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; border-radius: 50%; }
  .turning .dial { cursor: grabbing; }
  .off .dial { cursor: default; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  svg circle { fill: none; stroke-width: 7; stroke-linecap: round; }
  .track { stroke: var(--line); }
  .done { stroke: var(--ink); }
  .muted .done { opacity: .45; }
  svg .body { fill: color-mix(in srgb, var(--text) 8%, transparent); stroke: none; }
  .turning .body { fill: color-mix(in srgb, var(--ink) 20%, transparent); }
  .mark { stroke: var(--ink); stroke-width: 4; stroke-linecap: round; }
  .mid { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; }
  .mid b { font-weight: 600; font-size: calc(var(--side) * .25); line-height: 1; font-variant-numeric: tabular-nums; }
  .mid > :global(svg) { position: static; inset: auto; width: calc(var(--side) * .15); height: calc(var(--side) * .15); color: var(--ink); }
  .muted .mid b, .off .mid b { opacity: .5; }
  .words { position: absolute; inset: auto 0 0; height: min(2.6rem, 26cqh); display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.2; text-align: center; pointer-events: none; }
  .words > * { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name { font-size: .88rem; font-weight: 600; }
  .words small { color: var(--muted); font-size: .76rem; }
  .muted .words small { color: var(--danger); }
  /* One cell: what it moves is said by its picture, and its name only where it fits. */
  @container knob (max-height: 8.5rem) { .words small { display: none; } .name { font-size: clamp(.66rem, 14cqh, .8rem); font-weight: 500; color: var(--muted); } .words { height: min(1.3rem, 22cqh); } .fit { inset-block-end: min(1.3rem, 22cqh); } .dial { --side: min(100cqw, 100cqh - min(1.3rem, 22cqh)); } }
  /* The smallest: the knob takes it all, and its picture says what it is. */
  @container knob (max-height: 6rem) or (max-width: 6rem) {
    .mark { display: none; } .mid b { font-size: calc(var(--side) * .32); } .mid > :global(svg) { position: absolute; inset: auto auto 0 50%; transform: translateX(-50%); width: calc(var(--side) * .24); height: calc(var(--side) * .24); }
  }
  @container knob (max-height: 6rem) { .words { display: none; } .fit { inset: 0; } .dial { --side: min(100cqw, 100cqh); } }
  /* Wider than tall: the words go beside it. */
  @container knob (min-aspect-ratio: 8 / 5) {
    .fit { inset: 0 auto 0 0; width: 100cqh; } .dial { --side: min(100cqh, 50cqw); }
    .words { display: flex; inset: 0 0 0 calc(100cqh + 12px); height: auto; align-items: flex-start; text-align: left; } .words small { display: block; } .name { font-size: clamp(.8rem, 15cqh, 1.15rem); color: var(--text); font-weight: 600; }
  }
</style>

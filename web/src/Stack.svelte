<script lang="ts">
  import { untrack } from 'svelte';
  import { turns, type Placed } from '../../shared/layout.ts';
  import type { Proc } from '../../shared/types.ts';
  import Cell from './Cell.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import { cardStyle } from './theme.ts';

  /** Several widgets in one place. Up and down goes from one to the next; the dots do too, for the widgets that slide themselves. */
  interface Props {
    w: Placed; shape: Shape; live: Live; t: T; now: number; armed: string; /** The editor chooses which one is seen. */ showing?: string;
    sure: (key: string) => boolean; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>;
    say: (text: string) => void; onkill: (p: Proc) => void;
  }
  let { w, shape, live, t, now, armed, showing = '', sure, act, say, onkill }: Props = $props();

  const list = $derived(w.stack ?? []);
  let on = $state(0);
  const at = $derived(showing ? Math.max(0, list.findIndex((x) => x.id === showing)) : Math.min(on, Math.max(0, list.length - 1)));
  let root = $state<HTMLElement>();
  let drag = $state<number | null>(null);
  /** Those seen once stay as they were left; the rest do not work until then. */
  let opened = $state.raw(new Set<string>());
  $effect(() => {
    const near = drag === null ? [at] : [at - 1, at, at + 1], fresh = near.map((i) => list[i]?.id).filter((id): id is string => !!id && !untrack(() => opened).has(id));
    if (fresh.length) opened = new Set([...untrack(() => opened), ...fresh]);
  });

  // By itself, unless someone has just used it.
  const rest = 60_000;
  let since = $state(Date.now()), used = 0;
  const go = (i: number) => { on = Math.max(0, Math.min(list.length - 1, i)); since = Date.now(); };
  $effect(() => {
    const every = turns.includes(w.turn ?? 0) ? (w.turn ?? 0) * 1000 : 0;
    if (!every || showing || list.length < 2 || now - since < every) return;
    untrack(() => { if (now - used > rest && drag === null && !root?.contains(document.activeElement)) go((at + 1) % list.length); });
  });

  /** Whatever slides up and down inside a widget keeps the finger. */
  function keeps(from: HTMLElement): boolean {
    if (from.closest('input[type="range"], [role="slider"], textarea, .arranging')) return true;
    for (let e: HTMLElement | null = from; e && e !== root; e = e.parentElement)
      if (e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return true;
    return false;
  }
  $effect(() => {
    const node = root;
    if (!node) return;
    let start: { x: number; y: number; at: number; free: boolean } | null = null, mine = false;
    const down = (e: TouchEvent) => {
      used = Date.now();
      mine = false;
      start = e.touches.length === 1 && list.length > 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now(), free: !keeps(e.target as HTMLElement) } : null;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
      if (!mine) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
        if (!start.free || Math.abs(dy) < Math.abs(dx) * 1.2) { start = null; return; }
        mine = true;
      }
      e.preventDefault();
      // Past the first or the last it gives a little and comes back.
      drag = (dy > 0 && at === 0) || (dy < 0 && at === list.length - 1) ? dy * .25 : dy;
    };
    const up = () => {
      if (mine && drag !== null) {
        const fast = Math.abs(drag) / Math.max(1, Date.now() - start!.at) > .35, far = Math.abs(drag) > node.clientHeight * .28;
        if ((fast && Math.abs(drag) > 24) || far) go(at + (drag < 0 ? 1 : -1));
      }
      drag = null; start = null; mine = false; used = Date.now();
    };
    node.addEventListener('touchstart', down, { passive: true });
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', up);
    node.addEventListener('touchcancel', up);
    return () => { node.removeEventListener('touchstart', down); node.removeEventListener('touchmove', move); node.removeEventListener('touchend', up); node.removeEventListener('touchcancel', up); };
  });
</script>

<div class="stacked" bind:this={root}>
  <div class="track" class:held={drag !== null} style:transform="translateY(calc({-at * 100}% + {drag ?? 0}px))">
    {#each list as x, i (x.id)}
      <div class="cell layer" data-type={x.type} class:plain={x.plain} class:many={list.length > 1} style="{cardStyle(x)};top:{i * 100}%" inert={i !== at}>
        {#if opened.has(x.id)}<Cell w={{ ...x, w: w.w, h: w.h, narrow: w.narrow, up: w.up }} {shape} {live} {t} {now} {armed} {sure} {act} {say} {onkill} />{/if}
      </div>
    {:else}<div class="cell layer"><span class="note">{t('stackEmpty')}</span></div>{/each}
  </div>
  {#if list.length > 1}
    <div class="dots" role="group" aria-label={t('w_stack')}>
      {#each list as x, i (x.id)}<button aria-label="{i + 1} / {list.length}" aria-current={i === at ? 'true' : undefined} onclick={() => { used = Date.now(); go(i); }}><i></i></button>{/each}
    </div>
  {/if}
</div>

<style>
  .stacked { flex: 1; min-height: 0; position: relative; overflow: hidden; border-radius: inherit; }
  /* The place itself is only a hole: each widget brings its own card. */
  :global(.cell.cell.cell:has(> .stacked)), :global(.cell.cell.cell:has(> .inside > .stacked)) { padding: 0; border-color: transparent; background: none; }
  :global(.inside:has(> .stacked)) { border-radius: inherit; }
  .track { position: absolute; inset: 0; transition: transform .32s cubic-bezier(.2, .8, .3, 1); }
  .track.held { transition: none; }
  .layer.layer { position: absolute; left: 0; right: 0; height: 100%; min-height: 0; animation: none; }
  .layer.layer.many { padding-right: 26px; }
  .dots { position: absolute; right: 0; top: 0; bottom: 0; width: 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; }
  .dots button { pointer-events: auto; width: 24px; height: 22px; min-height: 0 !important; flex: 0 1 22px; padding: 0; border: 0; background: none; display: grid; place-items: center; }
  .dots i { width: 6px; height: 6px; border-radius: 3px; background: var(--muted); opacity: .5; transition: height .2s, background .2s; }
  .dots [aria-current] i { height: 13px; background: var(--accent); opacity: 1; }
  @media (prefers-reduced-motion: reduce) { .track { transition: none; } }
</style>

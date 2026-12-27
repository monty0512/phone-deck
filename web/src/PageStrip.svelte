<script lang="ts">
  import Dots from '@tabler/icons-svelte/icons/dots';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import { onDestroy, untrack } from 'svelte';
  import type { Form, Page } from '../../shared/layout.ts';
  import { hideBin, overBin, showBin } from './bin.svelte.ts';
  import type { T } from './i18n.ts';
  import { pageName } from './layout.ts';
  import { pageIcon } from './pageicons.ts';
  import { away, lap } from './wheel.ts';

  /** The sections along the bottom, as a carousel without an end: the one on screen in the middle and bigger, the others smaller to its sides.
   *  A tap goes to one, a finger along it turns it, and holding one lifts it, to leave it in another place. */
  interface Props {
    pages: Page[]; form: Form; current: number; at: number; of: number; t: T;
    /** Goes to a page (or one of the screens it is split into); `now` skips the sliding movement. */
    go: (page: number, screen: number, now: boolean) => void;
    /** Which section is in the middle, with the part of the way to the next; it goes on counting past the last. Without it, this turns by itself to the current one. */ turn?: number;
    /** A finger turns it: the screen goes along, and `done` leaves it there. */ spin?: (to: number, done: boolean) => void;
    /** Puts a page in another's place. Without it, they stay as they are. */ move?: (from: string, to: string) => void;
    /** Takes one away whole: its icon was left in the bin. */ drop?: (id: string) => void;
    /** While editing: a tap on the one in view opens what can be done with it, and there is a + at the end. */ more?: () => void; add?: () => void;
    /** The one in the middle says its name, where nothing else does. */ named?: boolean;
    /** With a mouse, pulling an icon moves it at once. */ pull?: boolean;
  }
  let { pages, form, current, at, of, t, go, turn, spin, move: order, drop, more, add, named = false, pull = false }: Props = $props();

  let row = $state<HTMLElement>(), room = $state(0);
  let start: { x: number; y: number; pointer: number; from: number } | null = null, slid = false, lifting = false;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Where it is ----
  let own = $state(untrack(() => Math.max(0, current))), turning = $state(false);
  const here = $derived(turning || turn === undefined ? own : turn);
  let frame = 0;
  function turnTo(to: number) {
    cancelAnimationFrame(frame);
    if (calm()) { own = to; return; }
    const step = () => { own += (to - own) * .2; if (Math.abs(to - own) < .004) own = to; else frame = requestAnimationFrame(step); };
    step();
  }
  $effect(() => {
    const n = pages.length, i = Math.max(0, current);
    untrack(() => { if (turn !== undefined || turning || !n) return; const by = away(i, own, n); if (Math.abs(by) > .004) turnTo(own + by); });
  });
  onDestroy(() => cancelAnimationFrame(frame));

  // ---- How each one looks from there ----
  const step = $derived(room < 430 ? 52 : room < 700 ? 58 : 66);
  let tag = $state(0);
  /** Which one, where it was taken, how far it has gone, how wide each place is and how far the row moves so it stays under the finger. */
  let held = $state<{ id: string; from: number; to: number; dx: number; slot: number; x: number; shift: number; still: boolean } | null>(null);
  /** For a moment, on taking one and on leaving it, they glide to their places. */
  let glide = $state(false), gliding: ReturnType<typeof setTimeout> | undefined;
  function settle() { glide = true; clearTimeout(gliding); gliding = setTimeout(() => (glide = false), 260); }
  const spot = (i: number, h: NonNullable<typeof held>) => (i - (pages.length - 1) / 2) * h.slot + h.shift;
  /** While one is held they are all in a row, making room for it. */
  const aside = (i: number) => (!held ? 0 : i === held.from ? held.dx : i > held.from && i <= held.to ? -held.slot : i < held.from && i >= held.to ? held.slot : 0);
  const places = $derived(pages.map((_, i) => {
    if (held) return { x: spot(i, held) + aside(i), y: held.from === i && !held.still ? -8 : 0, size: held.from === i && !held.still ? 1.35 : 1, seen: 1, near: i === held.from };
    const d = away(i, here, pages.length), a = Math.abs(d), most = named ? 1.15 : 1.5;
    const x = Math.sign(d) * (a * step - a * a * 3 + Math.min(1, a) * (named ? Math.max(0, tag / 2 - 20) : 0));
    // Those that come round appear at one end as they leave by the other.
    const [low, high] = lap(pages.length), ends = Math.min(1, (d - low) / .5, (high - d) / .5, a > 6 ? 0 : 1, (room / 2 - 12 - Math.abs(x)) / 12);
    return { x, y: 0, size: a < 1 ? most - (most - 1.08) * a : Math.max(.92, 1.14 - a * .06), seen: Math.max(0, ends) * (a < 1 ? 1 - .1 * a : Math.max(.72, 1 - .1 * a)), near: a < .5 };
  }));

  // ---- Held for a moment, one comes loose and the others make room ----
  const holdFor = 350;
  let timer: ReturnType<typeof setTimeout> | undefined, landing: ReturnType<typeof setTimeout> | undefined, last = 0, lastY = 0;
  onDestroy(() => { clearTimeout(timer); clearTimeout(landing); clearTimeout(gliding); if (held) hideBin(); });
  /** Pulled up off the bar, it goes with the finger. */
  let loose = $state.raw<{ x: number; y: number; near: boolean } | null>(null);
  const portal = (node: HTMLElement) => { document.body.append(node); return { destroy: () => node.remove() }; };
  $effect(() => { if (held && pages[held.from]?.id !== held.id) held = null; });
  const middle = () => { const r = row!.getBoundingClientRect(); return r.left + r.width / 2; };
  function lift(pointer: number) {
    const from = under(last), id = pages[from]?.id;
    if (!start || !id) return;
    slid = true;
    try { row!.setPointerCapture(pointer); } catch { /* a finger of the tutorial */ }
    navigator.vibrate?.(20);
    const n = pages.length, slot = Math.min(46, room / n), free = Math.max(0, (room - n * slot) / 2), was = places[from].x;
    settle();
    held = { id, from, to: from, dx: 0, slot, x: last, shift: Math.max(-free, Math.min(free, was - (from - (n - 1) / 2) * slot)), still: false };
    if (drop) showBin(pageName(pages[from], t));
    carry(last, lastY);
  }
  function carry(x: number, y: number) {
    if (!held || held.still) return;
    if (drop) {
      const near = overBin(x, y);
      loose = y < row!.getBoundingClientRect().top - 26 ? { x, y, near } : null;
      if (loose) { held.dx = 0; held.to = held.from; return; }
    }
    const { from, slot } = held, by = x - held.x, far = (by < 0 ? from : pages.length - 1 - from) * slot;
    // Where the icon could not stay under the finger, it goes a little faster: both ends are always within reach.
    const left = by < 0 ? held.x - 24 : innerWidth - 24 - held.x, gone = by * Math.max(1, far / Math.max(1, left)), dx = Math.max(-far, Math.min(far, gone)), to = from + Math.round(dx / slot);
    if (to !== held.to) navigator.vibrate?.(10);
    held.dx = dx; held.to = to;
  }
  function letGo(keep: boolean) {
    if (!held || held.still) return;
    const out = keep && !!loose?.near;
    loose = null; hideBin();
    if (out) { const { id } = held; settle(); held = null; drop!(id); return; }
    const { id, from } = held, to = keep ? held.to : from, there = pages[to].id;
    // It settles in its place; only then does the order change, with nothing left to move.
    held.still = true; held.to = to; held.dx = (to - from) * held.slot;
    landing = setTimeout(() => { settle(); held = null; if (to !== from) order?.(id, there); }, calm() ? 0 : 140);
  }

  /** The name over the finger, whole on the screen. */
  let said = $state(0);
  const inside = (x: number) => { const most = Math.max(0, room / 2 - said / 2 - 6); return Math.max(-most, Math.min(most, x)); };

  /** The icon nearest to a point. */
  function under(x: number): number {
    const from = x - middle();
    return places.reduce((best, p, i) => (p.seen > 0 && Math.abs(p.x - from) < Math.abs(places[best].x - from) ? i : best), Math.max(0, current));
  }

  // ---- A finger turns it ----
  let pace = 0, when = 0;
  const wrap = (k: number) => ((k % pages.length) + pages.length) % pages.length;
  function slideTo(x: number) {
    const now = performance.now(), was = Math.round(own), next = start!.from - (x - start!.x) / step;
    pace = pace * .6 + ((next - own) / Math.max(8, now - when)) * .4; when = now;
    own = next;
    if (Math.round(own) !== was) { navigator.vibrate?.(10); if (!spin) go(wrap(Math.round(own)), 0, true); }
    spin?.(own, false);
  }
  function stop() {
    // A quick one goes a little further.
    const to = Math.round(own + (performance.now() - when < 60 ? Math.max(-1.6, Math.min(1.6, pace * 140)) : 0));
    turning = false;
    if (spin) spin(to, true); else { go(wrap(to), 0, true); turnTo(to); }
  }
  function down(e: PointerEvent) {
    slid = false;
    if (e.button > 0 || start || held) return;
    start = { x: e.clientX, y: e.clientY, pointer: e.pointerId, from: here };
    last = e.clientX; lastY = e.clientY;
    clearTimeout(timer);
    if (order && pages.length > 1) timer = setTimeout(() => lift(e.pointerId), holdFor);
  }
  function move(e: PointerEvent) {
    if (!start || e.pointerId !== start.pointer) return;
    last = e.clientX; lastY = e.clientY;
    if (held) { carry(e.clientX, e.clientY); return; }
    const mouse = pull && e.pointerType === 'mouse';
    if (!turning && Math.abs(e.clientX - start.x) < 8 && !(mouse && Math.abs(e.clientY - start.y) >= 8)) return;
    clearTimeout(timer);
    if (mouse && order && pages.length > 1) {
      if (lifting) return;
      lifting = true; setTimeout(() => (lifting = false), 100);
      last = start.x; lift(e.pointerId); carry(e.clientX, e.clientY); return;
    }
    if (pages.length < 2) return;
    if (!slid) { slid = true; try { row!.setPointerCapture(e.pointerId); } catch { /* a finger of the tutorial */ } }
    if (!turning) { cancelAnimationFrame(frame); own = start.from = here; start.x = e.clientX; pace = 0; when = performance.now(); turning = true; }
    slideTo(e.clientX);
  }
  function up(e: PointerEvent) {
    if (!start || e.pointerId !== start.pointer) return;
    clearTimeout(timer);
    start = null;
    if (turning) stop();
    letGo(e.type === 'pointerup');
    // Only the click that comes with this one is not a tap.
    if (slid) setTimeout(() => { if (!start) slid = false; }, 60);
  }
  function tap(i: number) {
    if (slid) return;
    // Tapping the page already shown goes through the screens it is split into.
    if (i === current && more) { more(); return; }
    if (i === current) { if (of > 1) go(i, (at + 1) % of, false); return; }
    go(i, 0, false);
  }
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} />
<nav aria-label={t('allPages')} class:editing={add}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="row" bind:this={row} bind:clientWidth={room} class:lifting={held} class:glide={glide || held} onpointerdown={down} oncontextmenu={(e) => e.preventDefault()}>
    {#each pages as p, i (p.id)}
      {@const Icon = pageIcon(p, form)}
      {@const s = places[i]}
      <button data-goes={p.id} aria-label={i === current && more ? t('pageMenu', { name: pageName(p, t) }) : pageName(p, t)} aria-current={i === current ? 'page' : undefined} class:near={s.near} class:held={held?.from === i && !held.still} class:gone={loose && held?.from === i} class:away={s.seen < .02}
        style="transform:translate(calc(-50% + {s.x.toFixed(1)}px),{s.y}px);opacity:{loose && held?.from === i ? 0 : s.seen.toFixed(2)};--size:{s.size.toFixed(3)};z-index:{Math.round(s.size * 10)}" onclick={() => tap(i)}>
        <Icon size="1.3em" />
        {#if named && i === current && !held && !turning}<span class="called" bind:offsetWidth={null, (w) => (tag = (w ?? 0) + 44)}>{pageName(p, t)}{#if more}<Dots size="1.1em" />{/if}</span>{/if}
      </button>
    {/each}
    {#if of > 1 && !held && !turning}<span class="screens" aria-hidden="true">{#each { length: of } as _, k}<i class:on={k === at}></i>{/each}</span>{/if}
    {#if held}<i class="gap" style="width:{held.slot}px;transform:translateX({spot(held.to, held) - held.slot / 2}px)"></i>{/if}
    {#if held && !held.still && !loose}<span class="bubble" bind:offsetWidth={said} style="transform:translateX(calc(-50% + {inside(spot(held.from, held) + held.dx)}px))">{pageName(pages[held.from], t)}</span>{/if}
  </div>
  {#if add}<button class="plus" aria-label={t('editorAdd')} title={t('editorAdd')} onclick={add}><Plus size="1.3em" /></button>{/if}
</nav>
{#if loose && held}{@const Icon = pageIcon(pages[held.from], form)}<div class="loose" class:near={loose.near} use:portal style="transform:translate({loose.x}px,{loose.y}px)" aria-hidden="true"><span><Icon size="1.2em" />{pageName(pages[held.from], t)}</span></div>{/if}

<style>
  nav { position: relative; display: flex; justify-content: center; height: 38px; flex: none; padding: 0 10px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  nav.editing { height: 44px; align-items: center; }
  .plus.plus { position: absolute; left: auto; right: 10px; top: 3px; width: 38px; height: 38px; border-radius: 50%; background: var(--accent); color: var(--on-accent); }
  .editing .row { margin: 0 46px; }
  .row { position: relative; flex: 1; min-width: 0; align-self: stretch; touch-action: none; }
  button { position: absolute; left: 50%; top: 0; bottom: 0; box-sizing: border-box; min-width: 44px; padding: 0; border: 0; background: none; color: color-mix(in srgb, var(--text) 78%, var(--muted)); display: flex; align-items: center; justify-content: center; font: inherit; }
  .row > button > :global(svg:first-child) { flex: none; transform: scale(var(--size, 1)); }
  /* The touch area reaches a little above the icons. */
  .row > button::before { content: ''; position: absolute; inset: -8px 0 0; }
  .row > .near { color: var(--accent); }
  .away { visibility: hidden; }
  .glide > button { transition: transform .16s, opacity .16s; }
  .glide > button > :global(svg:first-child) { transition: transform .16s; }
  .lifting > button { min-width: 0; width: 34px; }
  .lifting > .held.held { z-index: 20 !important; transition: none; }
  .gap { position: absolute; left: 50%; top: 3px; bottom: 3px; box-sizing: border-box; border: 1.5px dashed color-mix(in srgb, var(--accent) 70%, transparent); border-radius: calc(10px * var(--round)); pointer-events: none; transition: transform .12s; }
  /* Where the screen has no other place for it, the one in the middle says its name. */
  .called { display: flex; align-items: center; gap: 6px; margin-left: 10px; padding-right: 2px; font-size: .86rem; font-weight: 600; white-space: nowrap; }
  button:has(.called) { padding: 0 14px; }
  button:has(.called)::after { content: ''; position: absolute; inset: 3px 0; border-radius: var(--pill); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .screens { position: absolute; bottom: 1px; left: 50%; transform: translateX(-50%); display: flex; gap: 3px; pointer-events: none; }
  .screens i { width: 4px; height: 4px; border-radius: 50%; background: var(--muted); opacity: .6; }
  .screens i.on { background: var(--accent); opacity: 1; }
  .loose { position: fixed; z-index: 62; left: 0; top: 0; pointer-events: none; }
  .loose span { display: flex; align-items: center; gap: 8px; width: max-content; transform: translate(-50%, -60%); padding: 9px 18px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; box-shadow: 0 6px 20px rgb(0 0 0 / .4); transition: transform .15s, opacity .15s; }
  .loose.near span { transform: translate(-50%, 62px) scale(.8); opacity: .85; }
  .bubble { position: absolute; left: 50%; bottom: calc(100% + 16px); pointer-events: none; z-index: 25; white-space: nowrap; font-weight: 600; background: var(--accent); color: var(--on-accent); border-radius: var(--pill); padding: 6px 16px; }
  @media (prefers-reduced-motion: reduce) { .glide > button, .glide > button > :global(svg:first-child), .gap { transition: none; } }
</style>

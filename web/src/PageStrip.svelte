<script lang="ts">
  import Dots from '@tabler/icons-svelte/icons/dots';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import { onDestroy, tick } from 'svelte';
  import type { Form, Page } from '../../shared/layout.ts';
  import { hideBin, overBin, showBin } from './bin.svelte.ts';
  import type { T } from './i18n.ts';
  import { pageName } from './layout.ts';
  import { pageIcon } from './pageicons.ts';

  /** The pages along the bottom. A tap goes to one; sliding a finger along it runs through them, as on a photo carousel;
   *  holding one lifts it, to leave it in another place. */
  interface Props {
    pages: Page[]; form: Form; current: number; at: number; of: number; t: T;
    /** Goes to a page (or one of the screens it is split into); `now` skips the sliding movement. */
    go: (page: number, screen: number, now: boolean) => void;
    /** Puts a page in another's place. Without it, they stay as they are. */ move?: (from: string, to: string) => void;
    /** Takes one away whole: its icon was left in the bin. */ drop?: (id: string) => void;
    /** While editing: a tap on the one in view opens what can be done with it, and there is a + at the end. */ more?: () => void; add?: () => void;
    /** With a mouse, pulling an icon moves it at once. */ pull?: boolean;
  }
  let { pages, form, current, at, of, t, go, move: order, drop, more, add, pull = false }: Props = $props();

  let row = $state<HTMLElement>();
  let start: { x: number; y: number; pointer: number } | null = null, lifting = false;
  let sliding = $state(-1);
  let bubble = $state(0);
  let slid = false;
  /** With more pages than icons fit, only those near the one shown keep theirs; the rest are dots. */
  let room = $state(0);
  /** Which one, where it is over, how far it has gone, how wide each place is and how far the bar moves so it stays under the finger. */
  let held = $state<{ id: string; from: number; to: number; dx: number; slot: number; x: number; shift: number; still: boolean } | null>(null);
  const focus = $derived(sliding >= 0 ? sliding : Math.max(0, current));
  const many = $derived(!held && room > 0 && pages.length * 30 > room);
  const reach = $derived(many ? Math.max(1, Math.floor((room - pages.length * 5) / 34 / 2) - 1) : Infinity);

  // ---- The icons turn like a carousel: the section on screen goes to the middle, as far as all of them stay in sight ----
  let long = $state(0), stood = $state(0);
  const turned = $derived.by(() => {
    if (many || held || pages.length < 2) return 0;
    const slack = Math.max(0, (room - long) / 2), go = ((pages.length - 1) / 2 - Math.max(0, current)) * 46;
    return Math.round(Math.max(-slack, Math.min(slack, go)));
  });
  /** With a finger running along them they stay where they were. */
  const shift = $derived(held ? held.shift : sliding >= 0 ? stood : turned);

  // ---- Held for a moment, one comes loose and the others make room ----
  const holdFor = 350;
  let timer: ReturnType<typeof setTimeout> | undefined, landing: ReturnType<typeof setTimeout> | undefined, last = 0, lastY = 0;
  onDestroy(() => { clearTimeout(timer); clearTimeout(landing); if (held) hideBin(); });
  /** Pulled up off the bar, it goes with the finger. */
  let loose = $state.raw<{ x: number; y: number; near: boolean } | null>(null);
  const portal = (node: HTMLElement) => { document.body.append(node); return { destroy: () => node.remove() }; };
  $effect(() => { if (held && pages[held.from]?.id !== held.id) held = null; });
  async function lift(pointer: number) {
    const from = under(last), id = pages[from]?.id;
    if (!start || !id) return;
    slid = true;
    try { row!.setPointerCapture(pointer); } catch { /* a finger of the tutorial */ }
    navigator.vibrate?.(20);
    // Without its name and without dots, every one takes the same room.
    held = { id, from, to: from, dx: 0, slot: 46, x: last, shift: 0, still: false };
    const was = (row!.children[from] as HTMLElement).getBoundingClientRect();
    await tick();
    if (!held) return;
    const icon = row!.children[from] as HTMLElement, all = row!.getBoundingClientRect(), bar = row!.parentElement!.getBoundingClientRect();
    held.slot = icon.getBoundingClientRect().width;
    if (drop) showBin(pageName(pages[from], t));
    held.shift = Math.max(bar.left - all.left, Math.min(bar.right - all.right, was.left + was.width / 2 - (all.left + (from + .5) * held.slot)));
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
    const left = by < 0 ? held.x - 24 : innerWidth - 24 - held.x, go = by * Math.max(1, far / Math.max(1, left)), dx = Math.max(-far, Math.min(far, go)), to = from + Math.round(dx / slot);
    if (to !== held.to) navigator.vibrate?.(10);
    held.dx = dx; held.to = to;
  }
  function letGo(keep: boolean) {
    if (!held || held.still) return;
    const out = keep && !!loose?.near;
    loose = null; hideBin();
    if (out) { const { id } = held; held = null; drop!(id); return; }
    const { id, from } = held, to = keep ? held.to : from, there = pages[to].id;
    // It settles in its place; only then does the order change, with nothing left to move.
    held.still = true; held.to = to; held.dx = (to - from) * held.slot;
    landing = setTimeout(() => { held = null; if (to !== from) order?.(id, there); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 140);
  }
  /** How far each one is from its own place. */
  const aside = (i: number) => (!held ? 0 : i === held.from ? held.dx : i > held.from && i <= held.to ? -held.slot : i < held.from && i >= held.to ? held.slot : 0);

  /** The name over the finger, whole on the screen. */
  let said = $state(0);
  const inside = (x: number) => { const left = row ? (room - row.offsetWidth) / 2 + shift : 0, half = said / 2 + 6; return Math.max(half - left, Math.min(room - half - left, x)); };

  function under(x: number): number {
    // The one with its name is wider than the rest.
    const at = [...row!.querySelectorAll('button')].findIndex((b) => x < b.getBoundingClientRect().right);
    return at < 0 ? pages.length - 1 : at;
  }
  function slideTo(x: number) {
    const i = under(x), item = row!.children[i] as HTMLElement;
    // Among many, the icons move as the finger does: the name stays over the finger.
    bubble = many ? Math.max(0, Math.min(row!.offsetWidth, x - row!.getBoundingClientRect().left)) : item.offsetLeft + item.offsetWidth / 2;
    if (i === sliding) return;
    if (sliding < 0) stood = turned;
    sliding = i;
    navigator.vibrate?.(10);
    go(i, 0, true);
  }
  function down(e: PointerEvent) {
    slid = false;
    if (e.button > 0 || start || held) return;
    start = { x: e.clientX, y: e.clientY, pointer: e.pointerId };
    last = e.clientX; lastY = e.clientY;
    clearTimeout(timer);
    if (order && pages.length > 1) timer = setTimeout(() => void lift(e.pointerId), holdFor);
  }
  function move(e: PointerEvent) {
    if (!start || e.pointerId !== start.pointer) return;
    last = e.clientX; lastY = e.clientY;
    if (held) { carry(e.clientX, e.clientY); return; }
    const mouse = pull && e.pointerType === 'mouse';
    if (sliding < 0 && Math.abs(e.clientX - start.x) < 8 && !(mouse && Math.abs(e.clientY - start.y) >= 8)) return;
    clearTimeout(timer);
    if (mouse && order && pages.length > 1) {
      if (lifting) return;
      lifting = true; setTimeout(() => (lifting = false), 100);
      last = start.x; void lift(e.pointerId).then(() => carry(e.clientX, e.clientY)); return; }
    if (!slid) { slid = true; row!.setPointerCapture(e.pointerId); }
    slideTo(e.clientX);
  }
  function up(e: PointerEvent) {
    if (!start || e.pointerId !== start.pointer) return;
    clearTimeout(timer);
    start = null; sliding = -1;
    letGo(e.type === 'pointerup');
  }
  function tap(i: number) {
    if (slid) return;
    // Tapping the page already shown goes through the screens it is split into.
    if (i === current && more) { more(); return; }
    if (i === current) { if (of > 1) go(i, (at + 1) % of, false); return; }
    go(i, 0, Math.abs(i - current) > 1);
  }
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} />
<nav aria-label={t('allPages')} class:editing={add}>
  <div class="room" bind:clientWidth={room}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="row" class:many bind:this={row} bind:offsetWidth={long} class:sliding={sliding >= 0} class:lifting={held} style:transform={shift ? `translateX(${shift}px)` : undefined} style:--slot={held ? `${held.slot}px` : undefined} onpointerdown={down} oncontextmenu={(e) => e.preventDefault()}>
    {#each pages as p, i (p.id)}
      {@const Icon = pageIcon(p, form)}
      <button aria-label={i === current && more ? t('pageMenu', { name: pageName(p, t) }) : pageName(p, t)} aria-current={i === current ? 'page' : undefined} class:dot={Math.abs(i - focus) > reach} class:near={Math.abs(i - focus) === 1} class:held={held?.from === i} class:gone={loose && held?.from === i} class:settle={held?.still}
        style:transform={held ? `translate(${aside(i)}px, ${held.from === i && !held.still ? -8 : 0}px)` : undefined} onclick={() => tap(i)}>
        {#if Math.abs(i - focus) > reach}<i class="far"></i>{:else}<Icon size="1.15em" />{/if}
        {#if sliding < 0 && !many && !held}<span class="called" data-name={pageName(p, t)}></span>{#if i === current && more}<Dots size="1.1em" />{/if}{/if}
        {#if i === current && of > 1 && !held}<span class="screens" aria-hidden="true">{#each { length: of } as _, k}<i class:on={k === at}></i>{/each}</span>{/if}
      </button>
    {/each}
    {#if held}<i class="gap" style:left="{held.to * held.slot}px"></i>{/if}
    {#if held && !held.still && !loose}<span class="bubble" bind:offsetWidth={said} style:left="{inside((held.from + .5) * held.slot + held.dx)}px">{pageName(pages[held.from], t)}</span>{/if}
    {#if sliding >= 0}<span class="bubble" bind:offsetWidth={said} style:left="{inside(bubble)}px">{pageName(pages[sliding], t)}</span>{/if}
  </div>
  </div>
  {#if add}<button class="plus" aria-label={t('editorAdd')} title={t('editorAdd')} onclick={add}><Plus size="1.3em" /></button>{/if}
</nav>
{#if loose && held}{@const Icon = pageIcon(pages[held.from], form)}<div class="loose" class:near={loose.near} use:portal style="transform:translate({loose.x}px,{loose.y}px)" aria-hidden="true"><span><Icon size="1.2em" />{pageName(pages[held.from], t)}</span></div>{/if}

<style>
  nav { display: flex; justify-content: center; height: 34px; flex: none; padding: 0 10px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .room { flex: 1; min-width: 0; display: flex; justify-content: center; }
  nav.editing { height: 44px; align-items: center; gap: 8px; }
  .editing .room { flex: 0 1 auto; } .editing .room:has(.many) { flex: 1; }
  .editing .row { height: 38px; }
  .plus.plus { flex: none; width: 38px; height: 38px; border-radius: 50%; background: var(--accent); color: var(--on-accent); }
  .row { position: relative; display: flex; align-items: stretch; justify-content: flex-start; gap: 0; max-width: 100%; touch-action: none; transition: transform .3s cubic-bezier(.25, .8, .3, 1); }
  .row.lifting { transition: none; }
  /* The touch area reaches a little above the icons. */
  button { position: relative; flex: 0 1 46px; width: 46px; min-width: 0; padding: 0; border: 0; background: none; color: var(--muted); display: flex; align-items: center; justify-content: center; transition: color .2s, flex-basis .3s, min-width .3s, padding .3s; }
  button > :global(svg:first-child) { flex: none; transition: transform .3s cubic-bezier(.3, 1.5, .5, 1); transform: scale(.88); }
  .near > :global(svg:first-child) { transform: none; }
  /* The one on screen is a little bigger. */
  button[aria-current] > :global(svg:first-child) { transform: scale(1.3); }
  .sliding button > :global(svg), .lifting button > :global(svg) { transform: none !important; transition: none; }
  .sliding button, .lifting button { transition: transform .12s, color .12s; }
  button::before { content: ''; position: absolute; inset: -8px 0 0; }
  .many { width: 100%; }
  .many button { flex: 1 1 34px; }
  .many button.dot { flex: 1 1 5px; }
  .far { width: 4px; height: 4px; max-width: 80%; border-radius: 50%; background: currentColor; opacity: .7; }
  button[aria-current] { color: var(--accent); }
  button[aria-current]::after { content: ''; position: absolute; inset: 3px max(3px, 50% - 19px); border-radius: calc(10px * var(--round)); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .sliding button[aria-current] { transform: translateY(-4px) scale(1.35); }
  .sliding .near.near { transform: translateY(-2px) scale(1.12); }
  .row.lifting.lifting.lifting button { flex: 0 1 46px; width: 46px; min-width: 0; padding: 0; }
  .lifting button::after { display: none; }
  .lifting button :global(svg) { width: min(1.15em, var(--slot) - 2px); }
  .lifting .held { z-index: 2; color: var(--accent); transition: none; }
  .row.lifting .held > :global(svg) { transform: scale(1.35) !important; }
  .lifting .held.settle { transition: transform .14s; } .settle :global(svg) { transition: transform .14s; } .row.lifting .held.settle > :global(svg) { transform: none !important; }
  .gap { position: absolute; inset: 3px auto 3px 0; width: var(--slot); box-sizing: border-box; border: 1.5px dashed color-mix(in srgb, var(--accent) 70%, transparent); border-radius: calc(10px * var(--round)); pointer-events: none; transition: left .12s; }
  /* Only the page on screen says its name. */
  .row:not(.many) button[aria-current] { flex: 0 0 auto; width: auto; min-width: 46px; padding: 0 16px; }
  .row:not(.many) button[aria-current]::after { inset: 3px 2px; border-radius: var(--pill); }
  .called { font-size: .82rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 0; opacity: 0; transition: max-width .3s, margin .3s, opacity .2s; }
  .called::before { content: attr(data-name); }
  [aria-current] .called { max-width: 9rem; margin: 0 6px 0 9px; opacity: 1; }
  /* Upright, the other icons make room for it. */
  @media (max-width: 30rem) { .row:not(.many) button[aria-current] { padding: 0 11px; } [aria-current] .called { max-width: 7.5rem; margin: 0 4px 0 7px; } }
  .screens { position: absolute; bottom: 4px; left: 50%; transform: translateX(-50%); display: flex; gap: 3px; }
  .screens i { width: 4px; height: 4px; border-radius: 50%; background: var(--muted); opacity: .6; }
  .screens i.on { background: var(--accent); opacity: 1; }
  .lifting .held.gone { opacity: 0; }
  .loose { position: fixed; z-index: 62; left: 0; top: 0; pointer-events: none; }
  .loose span { display: flex; align-items: center; gap: 8px; width: max-content; transform: translate(-50%, -60%); padding: 9px 18px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; box-shadow: 0 6px 20px rgb(0 0 0 / .4); transition: transform .15s, opacity .15s; }
  .loose.near span { transform: translate(-50%, 62px) scale(.8); opacity: .85; }
  .bubble { position: absolute; bottom: calc(100% + 16px); transform: translateX(-50%); pointer-events: none; z-index: 5; white-space: nowrap; font-weight: 600;
    background: var(--accent); color: var(--on-accent); border-radius: var(--pill); padding: 6px 16px; }
  @media (prefers-reduced-motion: reduce) { .row, button, button > :global(svg:first-child), .called, .gap { transition: none; } }
</style>

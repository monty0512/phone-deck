<script lang="ts">
  import type { Form, Page } from '../../shared/layout.ts';
  import type { T } from './i18n.ts';
  import { pageName } from './layout.ts';
  import { pageIcon } from './pageicons.ts';

  /** The pages along the bottom. A tap goes to one; sliding a finger along it runs through them, as on a photo carousel. */
  interface Props {
    pages: Page[]; form: Form; current: number; at: number; of: number; t: T;
    /** Goes to a page (or one of the screens it is split into); `now` skips the sliding movement. */
    go: (page: number, screen: number, now: boolean) => void;
  }
  let { pages, form, current, at, of, t, go }: Props = $props();

  let row = $state<HTMLElement>();
  let start: { x: number; pointer: number } | null = null;
  let sliding = $state(-1);
  let bubble = $state(0);
  let slid = false;
  /** With more pages than icons fit, only those near the one shown keep theirs; the rest are dots. */
  let room = $state(0);
  const focus = $derived(sliding >= 0 ? sliding : Math.max(0, current));
  const many = $derived(room > 0 && pages.length * 30 > room);
  const reach = $derived(many ? Math.max(1, Math.floor((room - pages.length * 5) / 34 / 2) - 1) : Infinity);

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
    sliding = i;
    navigator.vibrate?.(10);
    go(i, 0, true);
  }
  function down(e: PointerEvent) {
    slid = false;
    if (e.button > 0 || start) return;
    start = { x: e.clientX, pointer: e.pointerId };
  }
  function move(e: PointerEvent) {
    if (!start || e.pointerId !== start.pointer) return;
    if (sliding < 0 && Math.abs(e.clientX - start.x) < 8) return;
    if (!slid) { slid = true; row!.setPointerCapture(e.pointerId); }
    slideTo(e.clientX);
  }
  function up(e: PointerEvent) { if (start && e.pointerId === start.pointer) { start = null; sliding = -1; } }
  function tap(i: number) {
    if (slid) return;
    // Tapping the page already shown goes through the screens it is split into.
    if (i === current) { if (of > 1) go(i, (at + 1) % of, false); return; }
    go(i, 0, Math.abs(i - current) > 1);
  }
</script>

<svelte:window onpointerup={up} onpointercancel={up} />
<nav bind:clientWidth={room} aria-label={t('allPages')}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="row" class:many bind:this={row} class:sliding={sliding >= 0} onpointerdown={down} onpointermove={move} oncontextmenu={(e) => e.preventDefault()}>
    {#each pages as p, i (p.id)}
      {@const Icon = pageIcon(p, form)}
      <button aria-label={pageName(p, t)} aria-current={i === current ? 'page' : undefined} class:dot={Math.abs(i - focus) > reach} class:near={sliding >= 0 && Math.abs(i - sliding) === 1} onclick={() => tap(i)}>
        {#if Math.abs(i - focus) > reach}<i class="far"></i>{:else}<Icon size="1.15em" />{/if}
        {#if i === current && sliding < 0 && !many}<span class="here">{pageName(p, t)}</span>{/if}
        {#if i === current && of > 1}<span class="screens" aria-hidden="true">{#each { length: of } as _, k}<i class:on={k === at}></i>{/each}</span>{/if}
      </button>
    {/each}
    {#if sliding >= 0}<span class="bubble" style:left="{bubble}px">{pageName(pages[sliding], t)}</span>{/if}
  </div>
</nav>

<style>
  nav { display: flex; justify-content: center; height: 34px; flex: none; padding: 0 10px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .row { position: relative; display: flex; max-width: 100%; touch-action: none; }
  /* The touch area reaches a little above the icons. */
  button { position: relative; flex: 0 1 46px; width: 46px; min-width: 0; padding: 0; border: 0; background: none; color: var(--muted); display: grid; place-items: center; transition: transform .12s, color .12s; }
  button::before { content: ''; position: absolute; inset: -8px 0 0; }
  .many { width: 100%; }
  .many button { flex: 1 1 34px; }
  .many button.dot { flex: 1 1 5px; }
  .far { width: 4px; height: 4px; max-width: 80%; border-radius: 50%; background: currentColor; opacity: .7; }
  button[aria-current] { color: var(--accent); }
  button[aria-current]::after { content: ''; position: absolute; inset: 3px max(3px, 50% - 19px); border-radius: calc(10px * var(--round)); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .sliding button[aria-current] { transform: translateY(-4px) scale(1.35); }
  .sliding .near { transform: translateY(-2px) scale(1.12); }
  /* Only the page on screen says its name. */
  .row:not(.many) button[aria-current] { flex: 0 0 auto; width: auto; min-width: 46px; padding: 0 14px; display: flex; align-items: center; justify-content: center; gap: 7px; }
  .row:not(.many) button[aria-current]::after { inset: 3px 2px; border-radius: var(--pill); }
  .here { font-size: .82rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 9rem; }
  /* Upright, the other icons make room for it. */
  @media (max-width: 30rem) { .row:not(.many) button[aria-current] { padding: 0 9px; gap: 5px; } .here { max-width: 7.5rem; } }
  .screens { position: absolute; bottom: 4px; left: 50%; transform: translateX(-50%); display: flex; gap: 3px; }
  .screens i { width: 4px; height: 4px; border-radius: 50%; background: var(--muted); opacity: .6; }
  .screens i.on { background: var(--accent); opacity: 1; }
  .bubble { position: absolute; bottom: calc(100% + 16px); transform: translateX(-50%); pointer-events: none; z-index: 5; white-space: nowrap; font-weight: 600;
    background: var(--accent); color: var(--on-accent); border-radius: var(--pill); padding: 6px 16px; }
  @media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>

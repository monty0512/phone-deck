<script lang="ts" generics="G extends { id: string; name: string }">
  import { untrack, type Snippet } from 'svelte';
  import type { T } from './i18n.ts';
  import { tap } from './signal.ts';
  import { away, nearest } from './wheel.ts';

  /** Several groups in one card, as a carousel without an end: the name of the one in sight in the middle, its neighbours smaller at its sides, and all of it slides with the finger. */
  interface Props {
    groups: G[]; current: string; t: T; pick: (id: string) => void; /** Its own name, touched. */ open: () => void; /** Its name, held. */ hold: () => void;
    mark: Snippet<[G]>; children: Snippet<[G]>;
  }
  let { groups, current, t, pick, open, hold, mark, children }: Props = $props();
  const n = $derived(groups.length), index = $derived(Math.max(0, groups.findIndex((g) => g.id === current)));
  /** Where it is; it goes on counting past the last one. */
  let at = $state(untrack(() => index)), dragging = $state(false), width = $state(0);
  let from = $state(untrack(() => index)), frame = 0, target = untrack(() => index);
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function go(to: number) {
    cancelAnimationFrame(frame);
    target = to;
    const a = at, start = performance.now();
    if (calm() || a === to || document.hidden) { at = from = to; return; }
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / 280));
      at = a + (to - a) * (1 - (1 - k) ** 3);
      if (k < 1) frame = requestAnimationFrame(step); else at = from = to;
    };
    frame = requestAnimationFrame(step);
  }
  // Chosen from somewhere else, or by the program in front.
  $effect(() => { const i = index, all = n; untrack(() => { if (!dragging && ((target % all) + all) % all !== i) go(nearest(i, at, all)); }); });
  $effect(() => () => { cancelAnimationFrame(frame); clearTimeout(timer); });
  /** How far a group is from the middle. With only two, the other one comes from the side it is pulled from. */
  const far = (i: number) => (n !== 2 ? away(i, at, n) : (i - from) % 2 === 0 ? from - at : from + (at < from - .001 ? -1 : 1) - at);

  let pull: { id: number; x: number; y: number; at: number; when: number } | null = null, slid = false, timer: ReturnType<typeof setTimeout> | undefined;
  function down(e: PointerEvent) {
    if (e.button || pull) return;
    slid = false;
    pull = { id: e.pointerId, x: e.clientX, y: e.clientY, at, when: performance.now() };
    clearTimeout(timer);
    if ((e.target as HTMLElement).closest('.tab[aria-selected="true"]')) timer = setTimeout(() => { if (!pull || dragging) return; slid = true; pull = null; hold(); }, 450);     // before Android's own long press, at 500
  }
  function move(e: PointerEvent) {
    if (pull?.id !== e.pointerId) return;
    const dx = e.clientX - pull.x, dy = e.clientY - pull.y;
    if (!dragging) {
      if (Math.hypot(dx, dy) < 8) return;
      clearTimeout(timer);
      if (Math.abs(dy) > Math.abs(dx)) { pull = null; return; }
      cancelAnimationFrame(frame);
      dragging = slid = true;
      from = Math.round(pull.at);
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* a finger of the tutorial */ }
    }
    at = Math.max(from - 1, Math.min(from + 1, pull.at - dx / (width || 1)));
  }
  function up(e: PointerEvent) {
    clearTimeout(timer);
    if (pull?.id !== e.pointerId) return;
    const was = pull, dx = e.clientX - was.x, quick = Math.abs(dx) > 24 && performance.now() - was.when < 300;
    pull = null;
    if (!dragging) return;
    dragging = false;
    const to = e.type === 'pointerup' && (Math.abs(at - from) > .3 || quick) ? from - Math.sign(dx) : from;
    if (to !== from) { tap(); const g = groups[((to % n) + n) % n]; target = to; pick(g.id); }
    const back = from;
    go(to);
    from = back;
    setTimeout(() => (slid = false), 60);
  }
  /** The tap that ends a slide presses nothing. */
  const swallow = (e: MouseEvent) => { if (!slid) return; slid = false; e.preventDefault(); e.stopPropagation(); };
  function choose(i: number) { tap(); if (i === index) open(); else pick(groups[i].id); }
  function key(e: KeyboardEvent) {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!by || !(e.target as HTMLElement).closest('.names')) return;
    e.preventDefault();
    pick(groups[(index + by + n) % n].id);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="wheel-of" bind:clientWidth={width} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onclickcapture={swallow} oncontextmenu={(e) => e.preventDefault()} onkeydown={key}>
  <div class="names" role="tablist" aria-label={t('group')}>
    {#each groups as g, i (g.id)}
      {@const d = far(i)}{@const off = Math.min(1, Math.abs(d))}
      <button class="tab" role="tab" data-tab={g.id} aria-selected={g.id === current} tabindex={g.id === current ? 0 : -1} style:visibility={Math.abs(d) >= 1.45 ? 'hidden' : null}
        style="transform:translateX({(d * width * .35).toFixed(1)}px) scale({(1 - .2 * off).toFixed(3)});opacity:{(1 - .45 * off - Math.max(0, Math.abs(d) - 1)).toFixed(2)};max-width:{(40 - 2 * off).toFixed(1)}%" onclick={() => choose(i)}>{@render mark(g)}<span>{g.name}</span></button>
    {/each}
  </div>
  <div class="track">
    {#each groups as g, i (g.id)}
      {@const d = far(i)}
      {#if Math.abs(d) <= 1.001}<div class="page" role="tabpanel" aria-label={g.name} inert={g.id !== current} style="transform:translateX({(d * 100).toFixed(2)}%)" style:visibility={Math.abs(d) >= 1 ? 'hidden' : null}>{@render children(g)}</div>{/if}
    {/each}
  </div>
</div>

<style>
  .wheel-of { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; container: groups / size; }
  .names { flex: none; position: relative; height: 34px; overflow: hidden; }
  .tab.tab { position: absolute; left: 0; right: 0; margin: 0 auto; width: fit-content; height: 100%; min-height: 0; display: flex; align-items: center; justify-content: center; gap: 5px; border: 0; padding: 0 10px; background: none; color: var(--text); font: inherit; font-size: 1.06rem; font-weight: 600; white-space: nowrap; transition: none; touch-action: pan-y; }
  .tab span { min-width: 0; overflow: hidden; text-overflow: ellipsis; line-height: 1.3; }
  .tab > :global(svg) { flex: none; color: var(--accent); }
  .tab[aria-selected='false'] > :global(svg) { display: none; }
  .track { flex: 1; min-height: 0; position: relative; overflow: hidden; }
  .page { position: absolute; inset: 0; display: flex; flex-direction: column; }
  /* What slides up and down inside would take the finger sideways too. */
  .page, .page :global(*) { touch-action: pan-y !important; }
  /* Narrow: only its own name. */
  @container groups (max-width: 13rem) { .tab.tab { max-width: 100% !important; font-size: .95rem; } .tab[aria-selected='false'] { opacity: 0 !important; pointer-events: none; } }
  @container groups (max-height: 8rem) { .names { height: 24px; } .tab.tab { font-size: .9rem; } }
  @container groups (max-height: 4.6rem) { .names { height: 18px; } .tab.tab { font-size: .76rem; } }
</style>

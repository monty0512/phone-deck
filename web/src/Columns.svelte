<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * Folders side by side: what is chosen in one column opens in the next. Its children are `.col`, with `.item` buttons in them. Where they
   * do not all fit they slide sideways, and the one that just opened comes into sight.
   */
  interface Props { /** Changes with what was opened, and says which column shows it, from 0. */ at?: [unknown, number]; children: Snippet }
  let { at, children }: Props = $props();
  let row = $state<HTMLElement>(), first = true;
  $effect(() => {
    const [, n] = at ?? [null, 0], el = row?.children[n] as HTMLElement | undefined;
    if (first) { first = false; row?.scrollTo({ left: row.scrollWidth, behavior: 'instant' }); return; }
    if (!el || !row || row.scrollWidth <= row.clientWidth + 1) return;
    row.scrollTo({ left: el.offsetLeft + el.offsetWidth - row.offsetLeft - row.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
</script>

<div class="cols" bind:this={row}>{@render children()}</div>

<style>
  .cols { flex: 1; min-height: 11rem; display: flex; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; border: 1px solid var(--line); border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 3%, transparent); }
  .cols > :global(.col) { flex: 0 0 clamp(9.5rem, 24%, 13rem); min-width: 0; box-sizing: border-box; padding: 6px; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; }
  .cols > :global(.col + .col) { border-left: 1px solid var(--line); }
  .cols > :global(.col.now) { flex-basis: clamp(9.5rem, 28%, 16rem); }
  .cols > :global(.col.last) { flex: 1 0 15rem; }
  .cols :global(.item) { flex: none; width: 100%; box-sizing: border-box; min-height: 44px; display: flex; align-items: center; gap: 9px; padding: 4px 8px 4px 10px; border: 0; border-radius: calc(10px * var(--round)); background: none; color: var(--text); font: inherit; font-size: .92rem; text-align: left; touch-action: manipulation; }
  .cols :global(.item > svg:first-child) { flex: none; color: var(--accent); }
  .cols :global(.item > svg.gold) { color: #ffb020; }
  .cols :global(.item > span) { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cols :global(.item > small) { flex: none; color: var(--muted); font-size: .8rem; }
  .cols :global(.item > .go-in) { flex: none; color: var(--muted); }
  .cols :global(.item[aria-current]) { background: color-mix(in srgb, var(--accent) 24%, transparent); font-weight: 600; }
  /* The column that is not the last one opened: chosen, but in grey as in a file window. */
  .cols :global(.col:not(.now) > .item[aria-current]) { background: color-mix(in srgb, var(--text) 13%, transparent); }
  @media (max-width: 30rem) {
    /* Upright, the folder that was opened stays in sight beside what it has. */
    .cols > :global(.col) { flex-basis: 9.4rem; } .cols > :global(.col.now) { flex-basis: 7.8rem; } .cols > :global(.col.last) { flex-basis: calc(100% - 7.8rem); }
    .cols > :global(.col.now:not(.mine) > .item > svg) { display: none; } .cols > :global(.col.now > .item) { font-size: .88rem; padding-right: 4px; }
  }
</style>

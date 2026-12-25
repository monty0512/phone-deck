<script lang="ts">
  import type { Page } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import { fitPage } from './cells.ts';
  import type { T } from './i18n.ts';
  import { rowsOf, type Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import { drawn } from './screens.ts';
  import { cardStyle } from './theme.ts';

  /** A page as it will look, with what the PC says now, shrunk to the room there is. Nothing in it can be touched. */
  interface Props { page: Page; shape: Shape; /** The screen it is for, in its own pixels. */ size: [number, number]; live: Live; t: T; now: number }
  let { page, shape, size, live, t, now }: Props = $props();
  let boxW = $state(0), boxH = $state(0);
  const scale = $derived(Math.min(1, boxW / size[0], boxH / size[1]));
  const first = $derived.by(() => { const p = shape.cells ? fitPage(page, shape.form, shape.cells) : page; return drawn(p[shape.form], shape, rowsOf(shape))[0] ?? { spots: [], rows: 1 }; });
  const nothing = () => {};
</script>

<div class="room" bind:clientWidth={boxW} bind:clientHeight={boxH}>
  {#if scale > 0}<div class="fit" style="width:{size[0] * scale}px;height:{size[1] * scale}px"><div class="screen" style="width:{size[0]}px;height:{size[1]}px;transform:scale({scale})" inert>
    <section class="grid split" style="grid-template:repeat({first.rows},minmax(0,1fr)) / repeat({shape.columns},minmax(0,1fr))">
      {#each first.spots as s (s.w.id)}<article class="cell" class:plain={s.w.plain} data-type={s.w.type} style="{cardStyle(s.w)};grid-column:{s.col} / span {s.cols};grid-row:{s.row} / span {s.rows}"><Cell w={s.w} {shape} {live} {t} {now} armed="" sure={() => false} act={async () => null} say={nothing} onkill={nothing} /></article>{/each}
    </section>
  </div></div>{/if}
</div>

<style>
  .room { flex: 1; min-width: 0; min-height: 0; display: grid; place-items: center; overflow: hidden; }
  .fit { position: relative; border-radius: calc(14px * var(--round)); overflow: hidden; background: var(--backdrop, var(--bg)); box-shadow: 0 0 0 1px var(--line); }
  .screen { position: absolute; left: 0; top: 0; display: flex; transform-origin: 0 0; pointer-events: none; }
  .screen .grid.grid { flex: 1; min-width: 0; padding: 12px; gap: 12px; overflow: hidden; }
  .screen .cell.cell { min-height: 0; min-width: 0; animation: none; container: cell / size; }
</style>

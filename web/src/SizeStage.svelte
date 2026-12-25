<script lang="ts">
  import Hand from '@tabler/icons-svelte/icons/arrows-move';
  import type { Placed } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import { drawn, freeCells } from './screens.ts';
  import { tap } from './signal.ts';
  import { cardStyle } from './theme.ts';
  import './widgets.css';

  /** The person's own section with the widget in its place among the others: pulled from its corner it grows right there, and dragged by the middle it goes to another place. `ontry` hears each size on the way (and `onmove` each place: false when it does not fit there), `ondone` the last. */
  interface Props { live: Live; now: number; t: T; /** The whole page, as it is drawn. */ list: Placed[]; w: Placed; focus: Placed; shape: Shape; most: number; ontry: (cols: number, rows: number) => void; onmove: (x: number, y: number) => boolean; ondone: () => void }
  let { live, now, t, list, w, focus, shape, most, ontry, onmove, ondone }: Props = $props();

  const cell = { w: 92, h: 66, gap: 12 }, stepX = cell.w + cell.gap, stepY = cell.h + cell.gap;
  let boxW = $state(0), boxH = $state(0);
  const view = $derived(drawn(list, shape, most, true).find((s) => s.spots.some((o) => o.w.id === w.id))!);
  const mine = $derived(view.spots.find((o) => o.w.id === w.id)!);
  const width = $derived(shape.columns * stepX - cell.gap), height = $derived(view.rows * stepY - cell.gap), scale = $derived(Math.min(1.2, (boxW - 16) / width, (boxH - 16) / height));

  let held = $state.raw<{ x: number; y: number; cols: number; rows: number; col: number; row: number; whole: boolean } | null>(null), moved = false, asked = '';
  function go(cols: number, rows: number) {
    cols = Math.max(1, Math.min(shape.columns, cols)); rows = Math.max(1, Math.min(view.rows, rows));
    if (cols === mine.cols && rows === mine.rows) return false;
    tap(); ontry(cols, rows); return true;
  }
  /** To another place, as far as the section goes. */
  function shift(x: number, y: number) {
    x = Math.max(0, Math.min(shape.columns - mine.cols, x)); y = Math.max(0, Math.min(view.rows - mine.rows, y));
    if (x === mine.col - 1 && y === mine.row - 1 || asked === `${x},${y}`) return false;
    asked = `${x},${y}`;
    if (!onmove(x, y)) return false;
    tap(); return true;
  }
  function down(e: PointerEvent) {
    if (e.button) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), edge = (size: number) => Math.min(30, size * .4);
    held = { x: e.clientX, y: e.clientY, cols: mine.cols, rows: mine.rows, col: mine.col - 1, row: mine.row - 1, whole: e.clientX < r.right - edge(r.width) || e.clientY < r.bottom - edge(r.height) }; moved = false; asked = '';
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* a finger of the tutorial */ }
  }
  function move(e: PointerEvent) {
    if (!held) return;
    const dx = Math.round((e.clientX - held.x) / (stepX * scale)), dy = Math.round((e.clientY - held.y) / (stepY * scale));
    if (held.whole ? shift(held.col + dx, held.row + dy) : go(held.cols + dx, held.rows + dy)) moved = true;
  }
  function up() { if (held && moved) ondone(); held = null; }
  const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function key(e: KeyboardEvent) {
    const by = arrows[e.key];
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    asked = '';
    if (e.shiftKey ? shift(mine.col - 1 + by[0], mine.row - 1 + by[1]) : go(mine.cols + by[0], mine.rows + by[1])) ondone();
  }
</script>

<div class="stage" bind:clientWidth={boxW} bind:clientHeight={boxH}>
  {#if scale > 0}<div class="fit" style="width:{width * scale}px;height:{height * scale}px">
    <div class="screen" style="width:{width}px;height:{height}px;transform:scale({scale})" inert>
      <section class="grid split" style="grid-template:repeat({view.rows}, minmax(0, 1fr)) / repeat({shape.columns}, minmax(0, 1fr))">
        {#each view.spots as o (o.w.id)}
          <article class="cell" class:plain={o.w.plain} class:other={o.w.id !== w.id} data-id={o.w.id} data-type={o.w.type} style="{cardStyle(o.w)};grid-column:{o.col} / span {o.cols};grid-row:{o.row} / span {o.rows}">
            <Cell w={o.w} {shape} {live} {t} {now} armed="" showing={(o.w.id === w.id ? focus.id : o.w.stack?.at(-1)?.id) ?? ''} sure={() => false} act={async () => null} say={() => {}} onkill={() => {}} />
          </article>
        {/each}
        {#each freeCells(view, shape.columns) as [x, y] (`${x},${y}`)}<i class="spare" style="grid-column:{x};grid-row:{y}"></i>{/each}
      </section>
    </div>
    <div class="pull" class:held={held?.whole} role="slider" tabindex="0" aria-label={t('editSize')} aria-valuemin="1" aria-valuemax={shape.columns * view.rows} aria-valuenow={mine.cols * mine.rows} aria-valuetext={t('sizeSays', { c: String(mine.cols), r: String(mine.rows) })}
      style="left:{(mine.col - 1) * stepX * scale}px;top:{(mine.row - 1) * stepY * scale}px;width:{(mine.cols * stepX - cell.gap) * scale}px;height:{(mine.rows * stepY - cell.gap) * scale}px"
      onkeydown={key} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}><span class="hand" aria-hidden="true"><Hand size="1.2em" /></span><i class="corner"></i></div>
  </div>{/if}
</div>

<style>
  .stage { flex: 1; min-width: 0; min-height: 0; display: grid; place-items: center; overflow: hidden; }
  .fit { position: relative; }
  .screen { position: absolute; left: 0; top: 0; display: flex; transform-origin: 0 0; pointer-events: none; }
  .screen .grid.grid { flex: 1; min-width: 0; padding: 0; gap: 12px; overflow: visible; }
  .screen .cell.cell { min-height: 0; min-width: 0; animation: none; container: cell / size; background-color: color-mix(in srgb, var(--text) 7%, var(--card)); }
  .other { opacity: .6; }
  .spare { border: 1.5px dashed color-mix(in srgb, var(--text) 16%, transparent); border-radius: calc(14px * var(--round)); }
  .pull { position: absolute; box-sizing: border-box; border: 2px solid var(--accent); border-radius: calc(9px * var(--round)); touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; }
  .pull.held { cursor: grabbing; background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .hand { position: absolute; left: 50%; top: 50%; width: 30px; height: 30px; margin: -15px 0 0 -15px; display: grid; place-items: center; border-radius: 50%; background: var(--accent); color: var(--on-accent); opacity: .92; pointer-events: none; }
  .corner { position: absolute; right: -8px; bottom: -8px; width: 16px; height: 16px; box-sizing: border-box; border-radius: 50%; background: #fff; border: 4px solid var(--accent); cursor: nwse-resize; }
  .corner::after { content: ''; position: absolute; inset: -14px; }
</style>

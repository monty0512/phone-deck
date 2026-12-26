<script lang="ts">
  import type { Placed } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import { boxOf, cursorOf, edgeAt, leastOf, marginsTo, pulled, type Box, type Ruler } from './edges.ts';
  import Edges from './Edges.svelte';
  import { glide, placesOf } from './glide.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import { drawn, freeCells } from './screens.ts';
  import { tap } from './signal.ts';
  import { cardStyle } from './theme.ts';
  import './widgets.css';

  /** The person's own section with the widget in its place among the others: pulled from any side or corner it grows right there, and dragged by the middle it goes to another place. `ontry` hears each size on the way, with its place when that side is the left or the upper one (and `onmove` each place: false when it does not fit there), `ondone` the last. */
  interface Props { live: Live; now: number; t: T; /** The whole page, as it is drawn. */ list: Placed[]; w: Placed; focus: Placed; shape: Shape; most: number; ontry: (cols: number, rows: number, at?: [number, number]) => void; onmove: (x: number, y: number) => boolean; ondone: () => void }
  let { live, now, t, list, w, focus, shape, most, ontry, onmove, ondone }: Props = $props();

  const cell = { w: 92, h: 66, gap: 12 }, stepX = cell.w + cell.gap, stepY = cell.h + cell.gap;
  let boxW = $state(0), boxH = $state(0);
  const view = $derived(drawn(list, shape, most, true).find((s) => s.spots.some((o) => o.w.id === w.id))!);
  const mine = $derived(view.spots.find((o) => o.w.id === w.id)!);
  const width = $derived(shape.columns * stepX - cell.gap), height = $derived(view.rows * stepY - cell.gap), scale = $derived(Math.min(1.2, (boxW - 16) / width, (boxH - 16) / height));

  let held = $state.raw<{ x: number; y: number; cols: number; rows: number; col: number; row: number; /** The sides held; '' moves it whole. */ way: string; start: Box } | null>(null), moved = false, asked = '';
  const r = $derived<Ruler>({ sx: stepX, sy: stepY, gap: cell.gap, left: 0, top: 0, w: width, h: height });
  const lands = $derived(boxOf(r, mine));
  /** Where the finger has it, between one cell and the next. */
  let float = $state.raw<Box | null>(null), over = $state('');
  const shown = $derived(float ?? lands);
  function go(cols: number, rows: number, way = '') {
    const left = way.includes('w'), up = way.includes('n'), right = held ? held.col + held.cols : 0, foot = held ? held.row + held.rows : 0;
    cols = Math.max(1, Math.min(left ? right : shape.columns, cols)); rows = Math.max(1, Math.min(up ? foot : view.rows, rows));
    if (cols === mine.cols && rows === mine.rows) return false;
    // The side across from the one pulled stays where it was.
    tap(); ontry(cols, rows, left || up ? [left ? right - cols : held!.col, up ? foot - rows : held!.row] : undefined); return true;
  }
  /** To another place, as far as the section goes. */
  function shift(x: number, y: number) {
    x = Math.max(0, Math.min(shape.columns - mine.cols, x)); y = Math.max(0, Math.min(view.rows - mine.rows, y));
    if (x === mine.col - 1 && y === mine.row - 1 || asked === `${x},${y}`) return false;
    asked = `${x},${y}`;
    if (!onmove(x, y)) return false;
    tap(); return true;
  }
  const wayAt = (e: PointerEvent) => edgeAt((e.currentTarget as HTMLElement).getBoundingClientRect(), e.clientX, e.clientY, e.pointerType !== 'mouse');
  function down(e: PointerEvent) {
    if (e.button) return;
    held = { x: e.clientX, y: e.clientY, cols: mine.cols, rows: mine.rows, col: mine.col - 1, row: mine.row - 1, way: wayAt(e), start: lands }; moved = false; asked = '';
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* a finger of the tutorial */ }
  }
  function move(e: PointerEvent) {
    if (!held) { if (e.pointerType === 'mouse') { over = wayAt(e); (e.currentTarget as HTMLElement).style.cursor = cursorOf(over); } return; }
    const { way } = held;
    if (!float && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 4) return;
    float = pulled(held.start, way, (e.clientX - held.x) / scale, (e.clientY - held.y) / scale, { w: width, h: height }, leastOf(r));
    const dx = Math.round((e.clientX - held.x) / (stepX * scale)), dy = Math.round((e.clientY - held.y) / (stepY * scale));
    const wide = way.includes('e') ? dx : way.includes('w') ? -dx : 0, tall = way.includes('s') ? dy : way.includes('n') ? -dy : 0;
    if (!way ? shift(held.col + dx, held.row + dy) : go(held.cols + wide, held.rows + tall, way)) moved = true;
  }
  function up() { if (held && moved) ondone(); held = float = null; }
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
      <section class="grid split" use:glide={{ at: placesOf(view.spots), but: held ? w.id : '' }} style="grid-template:repeat({view.rows}, minmax(0, 1fr)) / repeat({shape.columns}, minmax(0, 1fr))">
        {#each view.spots as o (o.w.id)}
          <article class="cell" class:plain={o.w.plain} class:other={o.w.id !== w.id} class:in-hand={float && o.w.id === w.id} data-id={o.w.id} data-type={o.w.type} style="{cardStyle(o.w)};grid-column:{o.col} / span {o.cols};grid-row:{o.row} / span {o.rows}{float && o.w.id === w.id ? `;${marginsTo(lands, float)}` : ''}">
            <Cell w={o.w} {shape} {live} {t} {now} armed="" showing={(o.w.id === w.id ? focus.id : o.w.stack?.at(-1)?.id) ?? ''} sure={() => false} act={async () => null} say={() => {}} onkill={() => {}} />
          </article>
        {/each}
        {#each freeCells(view, shape.columns) as [x, y] (`${x},${y}`)}<i class="spare" style="grid-column:{x};grid-row:{y}"></i>{/each}
        {#if float && !held?.way}<i class="land" style="grid-column:{mine.col} / span {mine.cols};grid-row:{mine.row} / span {mine.rows}"></i>{/if}
      </section>
    </div>
    <div class="pull" class:held={held && !held.way} class:in-hand={float} role="slider" tabindex="0" aria-label={t('editSize')} aria-valuemin="1" aria-valuemax={shape.columns * view.rows} aria-valuenow={mine.cols * mine.rows} aria-valuetext={t('sizeSays', { c: String(mine.cols), r: String(mine.rows) })}
      style="left:{shown.x * scale}px;top:{shown.y * scale}px;width:{shown.w * scale}px;height:{shown.h * scale}px"
      onkeydown={key} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={() => (over = '')}><Edges way={held?.way ?? over} />{#if held?.way}<b class="measure">{mine.cols} × {mine.rows}</b>{/if}</div>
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
  .pull.held { cursor: grabbing; }
  .cell.cell, .pull { transition: margin .16s ease-out, left .16s ease-out, top .16s ease-out, width .16s ease-out, height .16s ease-out; }
  .cell.in-hand, .pull.in-hand { transition: none; }
  .cell.in-hand { z-index: 2; }
  .land { box-sizing: border-box; border: 2.5px solid var(--accent); border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .measure { position: absolute; z-index: 3; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 4px 16px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-size: 1.15rem; font-weight: 600; white-space: nowrap; pointer-events: none; }
  /* A finger reaches a little outside. */
  .pull::before { content: ''; position: absolute; inset: -11px; }
</style>

<script lang="ts">
  import type { T } from './i18n.ts';
  import { tap } from './signal.ts';

  /** Every size there is, as cells of the page: the finger slides to the corner it wants. `onpick` hears each one, `ondone` the last. */
  interface Props { cols: number; rows: number; columns: number; most: number; t: T; onpick: (cols: number, rows: number) => void; ondone?: (cols: number, rows: number) => void }
  let { cols, rows, columns, most, t, onpick, ondone }: Props = $props();

  let root = $state<HTMLElement>(), held = false;
  function pick(c: number, r: number) {
    c = Math.max(1, Math.min(columns, c)); r = Math.max(1, Math.min(most, r));
    if (c !== cols || r !== rows) { tap(); onpick(c, r); }
  }
  function at(e: PointerEvent) {
    const b = root!.getBoundingClientRect();
    pick(Math.ceil(((e.clientX - b.left) / b.width) * columns), Math.ceil(((e.clientY - b.top) / b.height) * most));
  }
  function end(e: PointerEvent) { if (!held) return; held = false; if (e.type === 'pointerup') at(e); ondone?.(cols, rows); }
  const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function key(e: KeyboardEvent) {
    const by = arrows[e.key];
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    pick(cols + by[0], rows + by[1]); ondone?.(Math.max(1, Math.min(columns, cols + by[0])), Math.max(1, Math.min(most, rows + by[1])));
  }
</script>

<div class="cells" bind:this={root} role="slider" tabindex="0" aria-label={t('editSize')} aria-valuemin="1" aria-valuemax={columns * most} aria-valuenow={cols * rows} aria-valuetext={t('sizeSays', { c: String(cols), r: String(rows) })}
  style:grid-template-columns="repeat({columns}, minmax(0, 1fr))" style:grid-template-rows="repeat({most}, minmax(0, 1fr))" style:--shape={(columns * 1.25) / most} onkeydown={key}
  onpointerdown={(e) => { if (e.button) return; held = true; root!.setPointerCapture?.(e.pointerId); at(e); }} onpointermove={(e) => { if (held) at(e); }} onpointerup={end} onpointercancel={end}>
  {#each Array(columns * most) as _, i (i)}<i class:on={i % columns < cols && Math.floor(i / columns) < rows}></i>{/each}
</div>

<style>
  .cells { display: grid; gap: 5px; aspect-ratio: var(--shape); touch-action: none; user-select: none; -webkit-user-select: none; cursor: pointer; border-radius: calc(8px * var(--round)); }
  i { border-radius: calc(7px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); border: 1px solid color-mix(in srgb, var(--text) 16%, transparent); pointer-events: none; }
  .on { background: color-mix(in srgb, var(--accent) 70%, transparent); border-color: var(--accent); }
</style>

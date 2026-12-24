<script lang="ts">
  import { onMount } from 'svelte';
  import { teach } from './tips.svelte.ts';
  import { untrack } from 'svelte';
  import type { Placed } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import Popup from './Popup.svelte';
  import SizeGrid from './SizeGrid.svelte';
  import { cardStyle } from './theme.ts';
  import './widgets.css';

  /** The size of a widget, chosen on a grid beside how it will look. Nothing changes until it is said to be done. */
  interface Props { w: Placed; name: string; cols: number; rows: number; shape: Shape; most: number; live: Live; now: number; t: T; onpick: (cols: number, rows: number) => void; onclose: () => void }
  let { w, name, cols, rows, shape, most, live, now, t, onpick, onclose }: Props = $props();

  let c = $state(untrack(() => cols)), r = $state(untrack(() => rows)), boxW = $state(0), boxH = $state(0);
  const cell = { w: 92, h: 66, gap: 12 };
  const width = $derived(c * cell.w + (c - 1) * cell.gap), height = $derived(r * cell.h + (r - 1) * cell.gap), scale = $derived(Math.min(1.2, boxW / width, boxH / height));
  const seen = $derived<Placed>({ ...w, w: c, h: r, narrow: 0, up: undefined, at: undefined });
  onMount(() => teach('size'));
</script>

<Popup wide tall title={t('sizeOf', { name })} closeLabel={t('close')} {onclose}>
  <div class="pick" class:tall={most > shape.columns}>
    <div class="side"><div><SizeGrid cols={c} rows={r} columns={shape.columns} {most} {t} onpick={(x, y) => { c = x; r = y; }} /></div><b class="now" role="status">{c} {t(c === 1 ? 'colOne' : 'colMany')} x {r} {t(r === 1 ? 'rowOne' : 'rowMany')}</b></div>
    <div class="side">
      <div class="view" bind:clientWidth={boxW} bind:clientHeight={boxH}>
        {#if scale > 0}<div class="fit" style="width:{width * scale}px;height:{height * scale}px"><div class="screen" style="width:{width}px;height:{height}px;transform:scale({scale})" inert>
          <section class="grid split"><article class="cell" class:plain={w.plain} data-type={w.type} style={cardStyle(w)}><Cell w={seen} shape={{ form: shape.form, columns: 8 }} {live} {t} {now} armed="" sure={() => false} act={async () => null} say={() => {}} onkill={() => {}} /></article></section>
        </div></div>{/if}
      </div>
      <small>{t('sizeSee')}</small>
    </div>
  </div>
  {#snippet foot()}<button class="done" onclick={() => { onpick(c, r); onclose(); }}>{t('done')}</button>{/snippet}
</Popup>

<style>
  .now { flex: none; color: var(--accent); font-variant-numeric: tabular-nums; }
  .pick { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .side { min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 8px; text-align: center; }
  small { flex: none; color: var(--muted); }
  .pick.tall { grid-template-columns: 9.5rem minmax(0, 1fr); }
  .view { flex: 1; min-height: 6rem; display: grid; place-items: center; overflow: hidden; }
  .fit { position: relative; }
  .screen { position: absolute; left: 0; top: 0; display: flex; transform-origin: 0 0; pointer-events: none; }
  .screen .grid.grid { flex: 1; min-width: 0; padding: 0; overflow: visible; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .screen .cell.cell { min-height: 0; min-width: 0; animation: none; container: cell / size; background-color: color-mix(in srgb, var(--text) 7%, var(--card)); }
  .done { margin-left: auto; min-height: 44px; border: 0; border-radius: var(--pill); padding: 8px 28px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; }
</style>

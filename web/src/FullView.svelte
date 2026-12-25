<script lang="ts">
  import { place, type Placed } from '../../shared/layout.ts';
  import type { Proc } from '../../shared/types.ts';
  import Cell from './Cell.svelte';
  import type { T } from './i18n.ts';
  import { widgetName } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import { minis } from './minis.ts';
  import { openClock } from './clocks.svelte.ts';
  import WeatherFull from './WeatherFull.svelte';
  import Popup from './Popup.svelte';

  /** A small widget opened: its whole version, in a window. */
  interface Props { w: Placed; live: Live; t: T; now: number; armed: string; sure: (key: string) => boolean; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; onkill: (p: Proc) => void; onclose: () => void }
  let { w, live, t, now, armed, sure, act, say, onkill, onclose }: Props = $props();
  $effect(() => { if (w.type === 'clock') { openClock(); onclose(); } });
  const mini = $derived(minis[w.type]);
  const type = $derived(mini?.full ?? w.type);
  const large = $derived<Placed>({ ...place(`full-${w.id}`, type, 8), h: 4, look: mini?.look ?? (type === w.type ? w.look : ''), plain: true, ...(type === w.type && { source: w.source, text: w.text }) });
</script>

{#if type === 'weather' && live.snap?.weather && live.settings}
  <WeatherFull weather={live.snap.weather} units={live.settings.units} lang={live.settings.lang} {t} {now} {onclose} />
{:else if type !== 'clock'}
<Popup wide tall title={w.title || widgetName(type, t)} closeLabel={t('close')} {onclose}>
  <div class="screen full"><section class="grid split"><article class="cell plain" data-type={type}>
    <Cell w={large} shape={{ form: 'phone', columns: 8 }} {live} {t} {now} {armed} {sure} {act} {say} {onkill} />
  </article></section></div>
</Popup>
{/if}

<style>
  .full { flex: 1; min-height: 14rem; display: flex; margin: 0 -8px; }
  .full .grid.grid { flex: 1; min-width: 0; padding: 0; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .full .cell.cell.cell { padding: 4px 8px; animation: none; min-height: 0; border: 0; container: cell / size; }
</style>

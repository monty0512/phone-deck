<script lang="ts">
  import Drop from '@tabler/icons-svelte/icons/droplet';
  import Set from '@tabler/icons-svelte/icons/sunset';
  import Sun from '@tabler/icons-svelte/icons/sun';
  import Umbrella from '@tabler/icons-svelte/icons/umbrella';
  import Wind from '@tabler/icons-svelte/icons/wind';
  import type { Lang, Settings, Weather } from '../../shared/types.ts';
  import { sky, type T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { skyIcon } from './skyicons.ts';
  import { cityMinute, minuteOf, rainAt, uvName } from './weather.ts';
  import WeatherScene from './WeatherScene.svelte';

  /** The weather opened: its landscape behind, and everything about today, the next hours and the week. */
  interface Props { weather: Weather; units: Settings['units']; lang: Lang; t: T; now: number; onclose: () => void }
  let { weather, units, lang, t, now, onclose }: Props = $props();
  const deg = (n: number) => `${Math.round(n)}°`;
  const today = $derived(weather.days[0]);
  const at = (iso: string) => new Date(iso).toLocaleTimeString(lang, { hour: 'numeric' });
  const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' }).replace(/\s?([ap])\.?\s?m\.?/i, (_, a) => ` ${a.toLowerCase()}m`) : '');
  const day = (iso: string, i: number) => (i ? new Date(`${iso}T12:00`).toLocaleDateString(lang, { weekday: 'short' }).replace('.', '') : t('today'));
  const wet = $derived(rainAt(weather)), most = $derived(Math.max(0, ...(weather.hours ?? []).map((h) => h.rain ?? 0)));
  const low = $derived(Math.min(...weather.days.map((d) => d.min))), high = $derived(Math.max(...weather.days.map((d) => d.max)));
  const way = $derived.by(() => { const a = minuteOf(today?.sunrise), b = minuteOf(today?.sunset); return a === null || b === null ? null : Math.min(1, Math.max(0, (cityMinute(weather, now) - a) / (b - a))); });
</script>

<Popup wide tall title={weather.city} closeLabel={t('close')} {onclose}>
  {#snippet behind()}<WeatherScene {weather} {now} />{/snippet}
  <div class="top">
    <span class="temp">{deg(weather.temp)}</span>
    <span class="what"><b>{sky(weather.code, lang).text}</b>{#if weather.feels !== undefined}<span>{t('wxFeels', { n: deg(weather.feels) })}</span>{/if}{#if today}<span>↑{deg(today.max)} ↓{deg(today.min)}</span>{/if}</span>
  </div>
  <div class="facts">
    {#if weather.hours?.some((h) => h.rain !== undefined)}<span class="card"><small><Umbrella size="1.2em" />{t('wxRain')}</small><b>{wet ? t('wxRainAt', { at: at(wet.time) }) : t('wxNoRain')}</b>{#if most >= 1}<small>{t('wxUpTo', { n: String(Math.round(most)) })}</small>{/if}</span>{/if}
    {#if weather.humidity !== undefined}<span class="card"><small><Drop size="1.2em" />{t('wxHumidity')}</small><b>{Math.round(weather.humidity)} %</b></span>{/if}
    {#if weather.wind !== undefined}<span class="card"><small><Wind size="1.2em" />{t('wxWind')}</small><b>{Math.round(weather.wind)} {units === 'F' ? 'mph' : 'km/h'}</b></span>{/if}
    {#if weather.uv !== undefined}<span class="card"><small><Sun size="1.2em" />UV</small><b>{Math.round(weather.uv)}</b><small>{t(uvName(weather.uv))}</small></span>{/if}
    {#if way !== null}<span class="card sun"><small><Set size="1.2em" />{t('wxSun')}</small>
      <svg viewBox="0 0 100 34" aria-hidden="true"><path d="M6 32 Q50 -22 94 32" /><circle cx={(1 - way) ** 2 * 6 + 2 * way * (1 - way) * 50 + way ** 2 * 94} cy={(1 - way) ** 2 * 32 + 2 * way * (1 - way) * -22 + way ** 2 * 32} r="4.5" /></svg>
      <small class="ends"><span>{clock(today.sunrise)}</span><span>{clock(today.sunset)}</span></small></span>{/if}
  </div>
  {#if weather.hours?.length}
    <div class="card hours">{#each weather.hours as h, i (h.time)}{@const Icon = skyIcon(h.code, h.day)}<span><small>{i ? at(h.time) : t('wxNow')}</small><Icon size="1.5em" /><b>{deg(h.temp)}</b>{#if h.rain !== undefined}<small class:wet={h.rain >= 30}>{Math.round(h.rain)} %</small>{/if}</span>{/each}</div>
  {/if}
  <div class="card days">
    {#each weather.days as d, i (d.date)}{@const Icon = skyIcon(d.code, true)}
      <span class="name">{day(d.date, i)}</span><Icon size="1.35em" /><small class:wet={(d.rain ?? 0) >= 30}>{d.rain === undefined ? '' : `${Math.round(d.rain)} %`}</small>
      <span>{deg(d.min)}</span><i class="bar"><i style:left="{(d.min - low) / Math.max(1, high - low) * 100}%" style:right="{(high - d.max) / Math.max(1, high - low) * 100}%"></i></i><b>{deg(d.max)}</b>
    {/each}
  </div>
</Popup>

<style>
  .top { flex: none; display: flex; align-items: center; gap: 16px; text-shadow: 0 1px 4px rgb(0 0 0 / .6); }
  .temp { font-size: 4rem; font-weight: 300; line-height: 1; letter-spacing: -.02em; }
  .what { display: flex; flex-direction: column; line-height: 1.35; } .what b { font-weight: 600; font-size: 1.05rem; }
  .card { background: rgb(10 20 38 / .5); border-radius: calc(16px * var(--round)); padding: 10px 14px; }
  .facts { flex: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(7.4rem, 1fr)); gap: 8px; }
  .facts .card { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  small { display: flex; align-items: center; gap: 5px; font-size: .78rem; opacity: .9; white-space: nowrap; }
  .facts b { font-size: 1.05rem; font-weight: 600; white-space: nowrap; }
  .sun svg { width: 100%; height: 2rem; overflow: visible; } .sun path { fill: none; stroke: rgb(255 255 255 / .45); stroke-width: 2; stroke-dasharray: 3 3; } .sun circle { fill: #ffd76a; }
  .ends { justify-content: space-between; font-size: .72rem; }
  .hours { flex: none; display: flex; justify-content: space-between; gap: 14px; overflow-x: auto; scrollbar-width: none; }
  .hours span { flex: none; min-width: 2.6rem; display: flex; flex-direction: column; align-items: center; gap: 4px; } .hours b { font-weight: 600; }
  .wet { color: #a9d3ff; opacity: 1; font-weight: 600; }
  .days { flex: none; display: grid; grid-template-columns: auto auto auto auto minmax(4rem, 1fr) auto; align-items: center; gap: 9px 14px; font-variant-numeric: tabular-nums; }
  .name::first-letter { text-transform: uppercase; }
  .bar { position: relative; height: 6px; border-radius: 6px; background: rgb(255 255 255 / .2); } .bar i { position: absolute; top: 0; bottom: 0; border-radius: 6px; background: linear-gradient(90deg, #8fc7ff, #ffd76a); }
</style>

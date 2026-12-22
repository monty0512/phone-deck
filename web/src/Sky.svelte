<script lang="ts">
  import Cloud from '@tabler/icons-svelte/icons/cloud-filled';
  import Fog from '@tabler/icons-svelte/icons/cloud-fog';
  import Rain from '@tabler/icons-svelte/icons/cloud-rain';
  import Snow from '@tabler/icons-svelte/icons/cloud-snow';
  import Storm from '@tabler/icons-svelte/icons/cloud-storm';
  import Moon from '@tabler/icons-svelte/icons/moon-filled';
  import Sun from '@tabler/icons-svelte/icons/sun-filled';
  import type { Lang, Weather } from '../../shared/types.ts';
  import { sky } from './i18n.ts';

  /** The weather drawn as the sky outside: its colours follow the hour and the clouds, and its icon moves a little. */
  interface Props { weather: Weather; lang: Lang; now: number; time?: string; date?: string; title?: string; wide: boolean }
  let { weather, lang, now, time, date, title, wide }: Props = $props();

  const icons = { sun: Sun, moon: Moon, cloud: Cloud, fog: Fog, rain: Rain, snow: Snow, storm: Storm };
  const kind = (code: number, day: boolean) => { const k = sky(code, lang).icon; return k === 'sun' && !day ? 'moon' : k; };
  const deg = (n: number) => `${Math.round(n)}°`;
  const today = $derived(weather.days[0]);
  const look = $derived(kind(weather.code, weather.day ?? true));
  const hour = $derived(new Date(now).getHours());
  const background = $derived.by(() => {
    if (look === 'storm') return ['#1f2333', '#3b3f5c'];
    if (look === 'rain') return ['#28364b', '#4a5b73'];
    if (look === 'snow') return ['#6f8199', '#b3c2d6'];
    if (look === 'fog') return ['#55606e', '#8a95a3'];
    if (look === 'moon' || weather.day === false) return look === 'cloud' ? ['#141a2c', '#2e3650'] : ['#0b1230', '#26306a'];
    if (look === 'cloud') return ['#3f5476', '#7187a8'];
    if (hour >= 17 && hour < 20) return ['#33407f', '#e2925c'];
    if (hour >= 5 && hour < 8) return ['#4f74bf', '#f2b47a'];
    return ['#1f5fbf', '#5d9ae0'];
  });
  const hours = $derived((weather.hours ?? []).slice(1, wide ? 7 : 5));
  const days = $derived(weather.days.slice(1, 4));
  const weekday = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString(lang, { weekday: 'short' }).replace('.', '').toUpperCase();
  const dateNow = $derived(new Date(now).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''));
  const at = (iso: string) => new Date(iso).toLocaleTimeString(lang, { hour: 'numeric' }).replace(/\s?(a|p)\.?\s?m\.?/i, (m) => m.trim().toLowerCase());
</script>

{#if !time}
  <!-- The weather widget: its parts move around with the widget's shape (square, a wide strip, big), and grow with it.
       The city is never cut: it shrinks or takes two lines. -->
  <div class="sky wx" style:--a={background[0]} style:--b={background[1]}>
    {#if look === 'sun'}<span class="orb" aria-hidden="true"></span>
    {:else}{#each [icons[look]] as Icon}<span class="icon pic {look}"><Icon /></span>{/each}{/if}
    <div class="place"><span class="date">{dateNow}</span><span class="city">{title || weather.city}</span></div>
    <div class="main">
      <span class="temp">{deg(weather.temp)}</span>
      {#if today}<span class="range">{deg(today.min)}~{deg(today.max)}<span class="what"> · {sky(weather.code, lang).text}</span></span>{/if}
    </div>
    {#if days.length}
      <div class="days">
        {#each days as d (d.date)}
          {@const Icon = icons[kind(d.code, true)]}
          <span><small>{weekday(d.date)}</small><span class="mini {kind(d.code, true)}"><Icon /></span><b>{deg(d.min)}/{deg(d.max)}</b></span>
        {/each}
      </div>
    {/if}
  </div>
{:else}
<div class="sky" style:--a={background[0]} style:--b={background[1]}>
  <div class="now">
    <div class="when">
      {#if time}<span class="time">{time}</span>{/if}
      <span class="date">{date || title || weather.city}</span>
      {#if time}<span class="city">{title || weather.city}</span>{/if}
    </div>
    <div class="here">
      {#each [icons[look]] as Icon}<span class="icon {look}"><Icon /></span>{/each}
      <span class="temp">{deg(weather.temp)}</span>
      {#if today}<span class="range">↑{deg(today.max)} ↓{deg(today.min)}</span>{/if}
    </div>
  </div>
  {#if hours.length}
    <div class="hours">
      {#each hours as h (h.time)}
        {@const Icon = icons[kind(h.code, h.day)]}
        <span><small>{at(h.time)}</small><Icon size="1.15em" /><b>{deg(h.temp)}</b></span>
      {/each}
    </div>
  {/if}
</div>
{/if}

<style>
  .sky { position: absolute; inset: 0; padding: 12px 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; color: #fff;
    background: linear-gradient(180deg, var(--a), var(--b)); transition: background 1s; text-shadow: 0 1px 2px rgb(0 0 0 / .25); container-type: size; }
  .now { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; min-width: 0; }
  .when { display: flex; flex-direction: column; min-width: 0; }
  .when > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .time { font-size: clamp(2.2rem, 9cqw, 4.4rem); font-weight: 500; line-height: 1; font-variant-numeric: tabular-nums; }
  .date { font-size: .9rem; opacity: .9; }
  .date::first-letter { text-transform: uppercase; }
  .city { font-size: .8rem; opacity: .75; }
  .here { display: grid; grid-template-columns: auto auto; align-items: center; column-gap: 8px; justify-items: end; flex: none; }
  .temp { font-size: 1.9rem; font-weight: 500; line-height: 1; }
  .range { grid-column: 1 / -1; font-size: .8rem; opacity: .9; font-variant-numeric: tabular-nums; }
  .icon { display: grid; width: 2.4rem; height: 2.4rem; }
  .icon :global(svg) { width: 100%; height: 100%; }
  .sun { color: #ffd45e; animation: spin 24s linear infinite; filter: drop-shadow(0 0 8px rgb(255 210 90 / .7)); }
  .moon { color: #f4efd2; animation: glow 4s ease-in-out infinite alternate; }
  .cloud, .fog { color: #f1f4fa; animation: drift 6s ease-in-out infinite alternate; }
  .rain, .snow { color: #e6eefa; animation: fall 2.4s ease-in-out infinite; }
  .storm { color: #e6e9f5; animation: flash 5s steps(1) infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes glow { to { filter: drop-shadow(0 0 7px rgb(255 248 210 / .7)); } }
  @keyframes drift { from { transform: translateX(-3px); } to { transform: translateX(3px); } }
  @keyframes fall { 50% { transform: translateY(3px); } }
  @keyframes flash { 0%, 92%, 96% { opacity: 1; } 94%, 98% { opacity: .35; } }
  @media (prefers-reduced-motion: reduce) { .icon { animation: none; } }
  .hours { display: flex; justify-content: space-between; gap: 6px; }
  .hours span { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: .8rem; }
  .hours small { opacity: .8; font-size: .72rem; }
  .hours b { font-weight: 500; }
  /* The hours only where they fit under the rest. */
  @container (max-height: 8.5rem) { .hours { display: none; } }

  /* ---- The weather widget ---- */
  .wx { display: grid; gap: 4px 12px; padding: clamp(8px, 5cqmin, 18px) clamp(10px, 6cqmin, 22px); justify-content: stretch;
    grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto;
    grid-template-areas: 'pic place' 'main days'; align-items: end; }
  .wx .orb, .wx .pic { grid-area: pic; align-self: start; width: clamp(2rem, 34cqmin, 7rem); height: clamp(2rem, 34cqmin, 7rem); }
  .orb { border-radius: 50%; background: radial-gradient(circle at 38% 34%, #fff6c4 0%, #ffd94a 30%, #f5a800 72%, #e08a00 100%);
    box-shadow: 0 0 calc(8cqmin + 6px) rgb(255 200 40 / .65), inset -4px -6px 12px rgb(200 110 0 / .35); animation: breathe 5s ease-in-out infinite alternate; }
  @keyframes breathe { to { box-shadow: 0 0 calc(11cqmin + 8px) rgb(255 210 60 / .8), inset -4px -6px 12px rgb(200 110 0 / .35); } }
  .place { grid-area: place; align-self: start; display: flex; flex-direction: column; align-items: flex-end; text-align: right; min-width: 0; }
  .wx .date { font-size: clamp(.75rem, 6cqmin, 1.1rem); opacity: .9; }
  .wx .date::first-letter { text-transform: uppercase; }
  .wx .city { font-size: clamp(.8rem, 8cqmin, 1.5rem); font-weight: 500; line-height: 1.15; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .main { grid-area: main; display: flex; flex-direction: column; min-width: 0; }
  .wx .temp { font-size: clamp(1.8rem, 30cqmin, 6rem); font-weight: 300; line-height: .95; letter-spacing: -.02em; }
  .wx .range { font-size: clamp(.72rem, 5.5cqmin, 1.05rem); opacity: .9; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .days { grid-area: days; display: flex; justify-content: space-around; gap: 6px; min-width: 0; }
  .days > span { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: clamp(.7rem, 5cqmin, 1rem); }
  .days small { opacity: .85; font-size: .9em; letter-spacing: .04em; }
  .days b { font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .mini { display: grid; width: clamp(1.1rem, 10cqmin, 2.2rem); height: clamp(1.1rem, 10cqmin, 2.2rem); }
  .mini :global(svg) { width: 100%; height: 100%; }
  .mini.sun { color: #ffd45e; } .mini.cloud, .mini.fog { color: #f1f4fa; } .mini.rain, .mini.snow, .mini.storm { color: #e6eefa; }
  /* A wide strip: everything in one line, the date left out. */
  @container (min-aspect-ratio: 2 / 1) {
    .wx { grid-template-columns: auto auto minmax(0, 1fr); grid-template-rows: auto auto; grid-template-areas: 'pic main days' 'pic place days'; align-items: center; align-content: center; }
    .wx .orb, .wx .pic { align-self: center; width: clamp(2rem, 52cqh, 6rem); height: clamp(2rem, 52cqh, 6rem); }
    .place { align-items: flex-start; text-align: left; align-self: start; }
    .wx .date, .wx .what { display: none; }
    .main { align-self: end; }
    .wx .temp { font-size: clamp(1.8rem, 42cqh, 5rem); }
  }
  /* Small or narrow (one column): the sun and the temperature on top, the city below; no forecast. */
  @container (max-width: 15rem) {
    .wx { grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); grid-template-areas: 'pic main' 'place place'; align-items: start; }
    .main { align-items: flex-end; }
    .place { grid-area: place; align-self: end; align-items: flex-start; text-align: left; }
    .wx .date, .wx .what, .days { display: none; }
    .wx .orb, .wx .pic { width: clamp(1.8rem, 30cqmin, 4.5rem); height: clamp(1.8rem, 30cqmin, 4.5rem); }
    .wx .temp { font-size: clamp(1.6rem, 26cqmin, 3.6rem); }
    .wx .city { font-size: clamp(.8rem, 10cqw, 1.3rem); }
  }
  @media (prefers-reduced-motion: reduce) { .orb { animation: none; } }
</style>

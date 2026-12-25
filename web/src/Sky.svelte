<script lang="ts">
  import type { Lang, Settings, Weather } from '../../shared/types.ts';
  import { sky, type T } from './i18n.ts';
  import { skyIcon, skyKind } from './skyicons.ts';
  import { openClock } from './clocks.svelte.ts';
  import WeatherFull from './WeatherFull.svelte';
  import WeatherScene from './WeatherScene.svelte';

  /** The weather over its landscape; a tap opens it whole. */
  interface Props { weather: Weather; units: Settings['units']; lang: Lang; t: T; now: number; time?: string; date?: string; title?: string; wide: boolean }
  let { weather, units, lang, t, now, time, date, title, wide }: Props = $props();

  const deg = (n: number) => `${Math.round(n)}°`;
  const today = $derived(weather.days[0]);
  let open = $state(false);
  const hours = $derived((weather.hours ?? []).slice(1, wide ? 7 : 5));
  const days = $derived(weather.days.slice(1, 4));
  const weekday = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString(lang, { weekday: 'short' }).replace('.', '').toUpperCase();
  const dateNow = $derived(new Date(now).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''));
  const at = (iso: string) => new Date(iso).toLocaleTimeString(lang, { hour: 'numeric' }).replace(/\s?(a|p)\.?\s?m\.?/i, (m) => m.trim().toLowerCase());
</script>

{#if !time}
  <!-- The weather widget: its parts move around with the widget's shape (square, a wide strip, big), and grow with it.
       The city is never cut: it shrinks or takes two lines. -->
  <div class="sky wx">
    <WeatherScene {weather} {now} />
    <div class="place"><span class="date">{dateNow}</span><span class="city">{title || weather.city}</span></div>
    <div class="main">
      <span class="temp">{deg(weather.temp)}</span>
      {#if today}<span class="range">{deg(today.min)}~{deg(today.max)}<span class="what">{sky(weather.code, lang).text}</span></span>{/if}
    </div>
    {#if days.length}
      <div class="days">
        {#each days as d (d.date)}
          {@const Icon = skyIcon(d.code, true)}
          <span><small>{weekday(d.date)}</small><span class="mini {skyKind(d.code, true)}"><Icon /></span><b>{deg(d.min)}/{deg(d.max)}</b></span>
        {/each}
      </div>
    {/if}
  </div>
{:else}
<div class="sky">
  <WeatherScene {weather} {now} />
  <div class="now">
    <div class="when">
      {#if time}<span class="time">{time}</span>{/if}
      <span class="date">{date || title || weather.city}</span>
      {#if time}<span class="city">{title || weather.city}</span>{/if}
    </div>
    <div class="here">
      {#each [skyIcon(weather.code, weather.day ?? true)] as Icon}<span class="icon"><Icon /></span>{/each}
      <span class="temp">{deg(weather.temp)}</span>
      {#if today}<span class="range">↑{deg(today.max)} ↓{deg(today.min)}</span>{/if}
    </div>
  </div>
  {#if hours.length}
    <div class="hours">
      {#each hours as h (h.time)}
        {@const Icon = skyIcon(h.code, h.day)}
        <span><small>{at(h.time)}</small><Icon size="1.15em" /><b>{deg(h.temp)}</b></span>
      {/each}
    </div>
  {/if}
</div>
{/if}
<button class="open" aria-label="{t('weather')}: {weather.city}" onclick={() => (open = true)}></button>
{#if time}<button class="open hour" aria-label={t('ckTitle')} onclick={() => openClock()}></button>{/if}
{#if open}<WeatherFull {weather} {units} {lang} {t} {now} onclose={() => (open = false)} />{/if}

<style>
  .sky { position: absolute; inset: 0; padding: 12px 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; color: #fff;
    text-shadow: 0 1px 3px rgb(0 0 0 / .5); container-type: size; }
  .sky > :global(:not(.scene)) { position: relative; }
  /* The sun and the moon keep to the space the words leave free. */
  .sky:not(.wx) { --from: 60%; --to: 63%; }
  /* With the hour, that half is the clock's. */
  .open.hour { right: 50%; bottom: 35%; }
  .open { position: absolute; inset: 0; border: 0; padding: 0; background: none; border-radius: inherit; touch-action: manipulation; }
  .now { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; min-width: 0; }
  .when { display: flex; flex-direction: column; min-width: 0; }
  .when > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .time { font-size: clamp(2.2rem, 9cqw, 4.4rem); font-weight: 500; line-height: 1; font-variant-numeric: tabular-nums; }
  .date { font-size: .9rem; opacity: .9; }
  .date::first-letter { text-transform: uppercase; }
  .city { font-size: .8rem; }
  .here { display: grid; grid-template-columns: auto auto; align-items: center; column-gap: 8px; justify-items: end; flex: none; }
  .temp { font-size: 1.9rem; font-weight: 500; line-height: 1; }
  .range { grid-column: 1 / -1; font-size: .8rem; opacity: .9; font-variant-numeric: tabular-nums; }
  .icon { display: grid; width: 2.4rem; height: 2.4rem; }
  .icon :global(svg) { width: 100%; height: 100%; }
  .hours { display: flex; justify-content: space-between; gap: 6px; }
  .hours span { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: .8rem; }
  .hours small { opacity: .8; font-size: .72rem; }
  .hours b { font-weight: 500; }
  /* The hours only where they fit under the rest. */
  @container (max-height: 8.5rem) { .hours { display: none; } }

  /* ---- The weather widget ---- */
  .wx { display: grid; gap: 4px 12px; padding: clamp(8px, 5cqmin, 18px) clamp(10px, 6cqmin, 22px); justify-content: stretch;
    grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto;
    grid-template-areas: 'place place' 'main days'; align-items: end; }
  .place { grid-area: place; align-self: start; display: flex; flex-direction: column; min-width: 0; }
  .wx .date { font-size: clamp(.75rem, 6cqmin, 1.1rem); opacity: .9; }
  .wx .date::first-letter { text-transform: uppercase; }
  .wx .city { font-size: clamp(.8rem, 8cqmin, 1.5rem); font-weight: 500; line-height: 1.15; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .main { grid-area: main; display: flex; flex-direction: column; min-width: 0; }
  .wx .temp { font-size: clamp(1.8rem, 30cqmin, 6rem); font-weight: 300; line-height: .95; letter-spacing: -.02em; }
  .wx .range { font-size: clamp(.72rem, 5.5cqmin, 1.05rem); opacity: .9; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .wx .what { display: block; }
  .days { grid-area: days; display: flex; justify-content: space-around; gap: 6px; min-width: 0; }
  .days > span { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: clamp(.7rem, 5cqmin, 1rem); }
  .days small { opacity: .85; font-size: .9em; letter-spacing: .04em; }
  .days b { font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .mini { display: grid; width: clamp(1.1rem, 10cqmin, 2.2rem); height: clamp(1.1rem, 10cqmin, 2.2rem); }
  .mini :global(svg) { width: 100%; height: 100%; }
  .mini.sun { color: #ffd45e; } .mini.cloud, .mini.fog { color: #f1f4fa; } .mini.rain, .mini.snow, .mini.storm { color: #e6eefa; }
  /* A wide strip: everything in one line, the date left out. */
  @container (min-aspect-ratio: 2 / 1) {
    .wx { grid-template-rows: auto auto; grid-template-areas: 'main days' 'place days'; column-gap: clamp(14px, 6cqw, 34px); align-items: center; align-content: center; }
    .wx > :global(.scene) { --from: 26%; --to: 26%; }
    .place { align-items: flex-start; text-align: left; align-self: start; }
    .wx .date, .wx .what { display: none; }
    .main { align-self: end; }
    .wx .temp { font-size: clamp(1.8rem, 42cqh, 5rem); }
  }
  @container (min-aspect-ratio: 4 / 1) { .wx > :global(.scene) { --from: 18%; --to: 18%; } }
  /* Small or narrow (one column): the sun and the temperature on top, the city below; no forecast. */
  @container (max-width: 15rem) {
    .wx { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); grid-template-areas: 'main' 'place'; align-items: start; }
    .main { align-items: flex-end; }
    .place { grid-area: place; align-self: end; align-items: flex-start; text-align: left; }
    .wx .date, .wx .what, .days { display: none; }
    .wx .temp { font-size: clamp(1.6rem, 26cqmin, 3.6rem); }
    .wx .city { font-size: clamp(.8rem, 10cqw, 1.3rem); }
  }
  @container (max-width: 22rem) and (max-aspect-ratio: 2 / 1) { .days > :nth-child(3) { display: none; } }
</style>

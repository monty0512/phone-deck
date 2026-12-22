<script lang="ts">
  import Setup from './Setup.svelte';
  import Cloud from '@tabler/icons-svelte/icons/cloud';
  import Fog from '@tabler/icons-svelte/icons/cloud-fog';
  import Rain from '@tabler/icons-svelte/icons/cloud-rain';
  import Snow from '@tabler/icons-svelte/icons/cloud-snow';
  import Storm from '@tabler/icons-svelte/icons/cloud-storm';
  import Cpu from '@tabler/icons-svelte/icons/cpu';
  import Memory from '@tabler/icons-svelte/icons/database';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import List from '@tabler/icons-svelte/icons/list';
  import Note from '@tabler/icons-svelte/icons/note';
  import Network from '@tabler/icons-svelte/icons/network';
  import Ping from '@tabler/icons-svelte/icons/activity';
  import Server from '@tabler/icons-svelte/icons/server';
  import Close from '@tabler/icons-svelte/icons/square-x';
  import Sun from '@tabler/icons-svelte/icons/sun';
  import type { Proc, Settings, Snapshot } from '../../shared/types.ts';
  import { bytes, duration, percent, rate } from './format.ts';
  import { sky, type T } from './i18n.ts';
  import type { Placed } from '../../shared/layout.ts';
  import type { History } from './layout.ts';
  import Pomodoro from './Pomodoro.svelte';
  import Spark from './Spark.svelte';
  import Sky from './Sky.svelte';

  interface Props {
    w: Placed; wide: boolean; s: Snapshot; settings: Settings; history: History; t: T; now: number;
    onmedia: (action: 'toggle' | 'next' | 'previous') => void; onkill: (p: Proc) => void;
  }
  let { w, wide, s, settings, history, t, now, onmedia, onkill }: Props = $props();

  const type = $derived(w.type);
  const title = $derived(w.title);
  const disk = $derived(s.disks.find((d) => d.name === w.source) ?? s.disks[0]);
  const lang = $derived(settings.lang);
  const icons = { sun: Sun, cloud: Cloud, fog: Fog, rain: Rain, snow: Snow, storm: Storm };
  const deg = (n: number) => `${Math.round(n)}°`;
  const or = (n: number | null | undefined, unit: string) => (n === null || n === undefined ? '—' : `${Math.round(n)}${unit}`);
  const share = (d: { used: number; total: number }) => (d.total ? (d.used / d.total) * 100 : 0);
  const level = (p: number) => (p >= 92 ? 'var(--danger)' : p >= 80 ? 'var(--warn)' : 'var(--accent)');
  const date = $derived(new Date(now).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }));
  const time = $derived(new Date(now).toLocaleTimeString(lang, {
    hour: '2-digit', minute: '2-digit', second: w.seconds ? '2-digit' : undefined, hour12: w.hours === '' ? undefined : w.hours === '12',
  }));
  const ringLength = 2 * Math.PI * 42;
  const day = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString(lang, { weekday: 'short' });
</script>

{#snippet bar(p: number, color = level(p))}
  <div class="bar"><i style:width="{Math.min(100, p)}%" style:background={color}></i></div>
{/snippet}

{#snippet reading(p: number | null, values: number[] | null)}
  {#if p === null}<span class="note">{t('unavailable')}</span>
  {:else if w.look === 'ring'}
    <div class="ring">
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="track" /><circle cx="50" cy="50" r="42" class="done" style:stroke={level(p)} stroke-dasharray="{(Math.min(100, p) / 100) * ringLength} {ringLength}" /></svg>
      <span class="value">{percent(p)}</span>
    </div>
  {:else if w.look === 'ringLine'}
    <div class="ringline">
      <div class="ring small">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="track" /><circle cx="50" cy="50" r="42" class="done" style:stroke={level(p)} stroke-dasharray="{(Math.min(100, p) / 100) * ringLength} {ringLength}" /></svg>
        <span class="value">{percent(p)}</span>
      </div>
      {#if values}<Spark series={[{ values, color: level(p) }]} max={100} />{/if}
    </div>
  {:else if w.look === 'area'}
    <span class="value">{percent(p)}</span>
    {#if values}<div class="area"><Spark series={[{ values, color: level(p) }]} max={100} fill /></div>{/if}
  {:else if w.look === 'heat'}
    <span class="value">{percent(p)}</span>
    <div class="heat"><i style:width="{100 - Math.min(100, p)}%"></i></div>
  {:else if w.look === 'number'}
    <span class="value huge">{percent(p)}</span>
  {:else if w.look === 'line' && values}
    <span class="value">{percent(p)}</span>
    <Spark series={[{ values, color: level(p) }]} max={100} />
  {:else}
    <span class="value">{percent(p)}</span>
    {@render bar(p)}
  {/if}
{/snippet}

{#snippet diskRow(d: Snapshot['disks'][number])}
  <span class="label split"><span>{d.name}</span><span>{bytes(d.used, lang)} {t('of')} {bytes(d.total, lang)}</span></span>
  {@render bar(share(d))}
{/snippet}

{#if type === 'clock' && w.look === 'sky' && s.weather}
  <Sky weather={s.weather} {lang} {now} {time} date={title || date} {wide} />
{:else if type === 'clock'}
  <span class="label date">{title || date}</span>
  <span class="clock" class:small={w.seconds}>{time}</span>
  {#if w.look === 'full'}
    {#if s.weather}
      {@const Icon = icons[sky(s.weather.code, lang).icon]}
      <span class="label"><Icon size="1.1em" />{deg(s.weather.temp)} · {sky(s.weather.code, lang).text} · {s.weather.city}</span>
    {:else}<span class="label"><Cloud size="1.1em" />{settings.city ? t('loading') : t('weather')}</span>{#if !settings.city}<Setup text={t('chooseCity')} section="general" here="settings" {t} />{/if}{/if}
  {/if}
{:else if type === 'weather'}
  {#if s.weather && !w.plain}
    <Sky weather={s.weather} {lang} {now} {title} {wide} />
  {:else if s.weather}
    {@const forecast = s.weather}
    {@const Icon = icons[sky(forecast.code, lang).icon]}
    <span class="label"><Icon size="1.1em" />{title || forecast.city}</span>
    <span class="value">{deg(forecast.temp)}{#if wide}<small>{sky(forecast.code, lang).text}</small>{/if}</span>
    {#if wide}
      <span class="label split">{#each forecast.days.slice(1) as d}<span>{day(d.date)} {deg(d.max)}/{deg(d.min)}</span>{/each}</span>
    {:else}
      <span class="label">{deg(forecast.days[0].max)} / {deg(forecast.days[0].min)}</span>
    {/if}
  {:else}
    <span class="label"><Cloud size="1.1em" />{title || t('weather')}</span>
    {#if settings.city}<span class="note">{t('loading')}</span>{:else}<Setup text={t('chooseCity')} section="general" here="settings" {t} />{/if}
  {/if}
{:else if type === 'cpu'}
  <span class="label split"><span class="label"><Cpu size="1.1em" />{title || t('cpu')}</span>{#if s.cpu.temp !== null}<span>{or(s.cpu.temp, '°C')}</span>{/if}</span>
  {@render reading(s.cpu.pct, history.cpu)}
{:else if type === 'gpu'}
  <span class="label split"><span class="label"><Desktop size="1.1em" />{title || t('gpu')}</span><span>{s.gpu ? or(s.gpu.temp, '°C') : ''}</span></span>
  {@render reading(s.gpu?.pct ?? null, history.gpu)}
{:else if type === 'mem'}
  <span class="label"><Memory size="1.1em" />{title || t('memory')}</span>
  {@render reading(share(s.mem), history.mem)}
{:else if type === 'net'}
  <span class="label"><Network size="1.1em" />{title || t('network')}</span>
  {#if s.net}<div class="stack"><span aria-label={t('download')}>↓ {rate(s.net.down, lang)}</span><span aria-label={t('upload')}>↑ {rate(s.net.up, lang)}</span></div>
  {:else}<span class="note">{t('loading')}</span>{/if}
{:else if type === 'ping'}
  <span class="label"><Ping size="1.1em" />{title || t('ping')}</span>
  {#if settings.ping}<span class="value">{or(s.ping, ' ms')}</span>{:else}<Setup text={t('pingOff')} section="general" {t} />{/if}
{:else if type === 'disk'}
  <span class="label"><Server size="1.1em" />{title || `${t('disk')} ${disk?.name ?? ''}`}</span>
  {#if disk}{@render reading(share(disk), null)}{:else}<span class="note">{t('loading')}</span>{/if}
{:else if type === 'note'}
  <span class="label"><Note size="1.1em" />{title || t('note')}</span>
  {#if w.text}<p class="text">{w.text}</p>{:else}<Setup text={t('noteEmpty')} section="layout" {t} />{/if}
{:else if type === 'disks'}
  <span class="label"><Server size="1.1em" />{title || t('disks')}</span>
  {#if s.disks.length === 1}<span class="value">{percent(share(s.disks[0]))}</span>{/if}
  <div class="stack">{#each s.disks.slice(0, 3) as d}{@render diskRow(d)}{:else}<span class="note">{t('loading')}</span>{/each}</div>
{:else if type === 'machine'}
  <span class="label"><Desktop size="1.1em" />{title || t('machine')}</span>
  <span class="name">{s.host}</span>
  <span class="label">{s.os}</span>
  <span class="label">{t('uptime')} {duration(s.uptime)}</span>
{:else if type === 'pomodoro'}
  <Pomodoro {title} {t} {now} />
{:else if type === 'cpuChart'}
  <span class="label split"><span class="label"><Cpu size="1.1em" />{title || s.cpu.name}</span><span>{s.cpu.temp === null ? '' : or(s.cpu.temp, '°C')}</span></span>
  <span class="value">{percent(s.cpu.pct)}</span>
  <Spark series={[{ values: history.cpu, color: 'var(--accent)' }]} max={100} />
  <div class="cores extra">{#each s.cpu.cores as c}<i style:height="{Math.max(4, c)}%"></i>{/each}</div>
  <span class="label extra">{s.cpu.cores.length} {t('threads')}</span>
{:else if type === 'gpuChart'}
  <span class="label split"><span class="label"><Desktop size="1.1em" />{title || s.gpu?.name || t('gpu')}</span>{#if s.gpu?.fan != null}<span>{t('fan')} {or(s.gpu.fan, '%')}</span>{/if}</span>
  {#if s.gpu}
    <div class="trio">
      <div><span class="label">{t('usage')}</span><span class="value">{or(s.gpu.pct, '%')}</span></div>
      <div><span class="label">{t('temp')}</span><span class="value">{or(s.gpu.temp, '°')}</span></div>
      <div><span class="label">{t('power')}</span><span class="value">{or(s.gpu.power, ' W')}</span></div>
    </div>
    <Spark series={[{ values: history.gpu, color: 'var(--ok)' }]} max={100} />
    {#if s.gpu.vramUsed !== null && s.gpu.vramTotal}
      {@const p = (s.gpu.vramUsed / s.gpu.vramTotal) * 100}
      <div class="stack extra"><span class="label split"><span>{t('vram')}</span><span>{bytes(s.gpu.vramUsed, lang)} {t('of')} {bytes(s.gpu.vramTotal, lang)}</span></span>
      {@render bar(p, p >= 80 ? level(p) : 'var(--ok)')}</div>
    {/if}
  {:else}<span class="note">{t('unavailable')}</span>{/if}
{:else if type === 'memDetail'}
  <span class="label split"><span class="label"><Memory size="1.1em" />{title || t('memory')}</span><span>{bytes(s.mem.total, lang)}</span></span>
  <span class="value">{bytes(s.mem.used, lang)}</span>
  {@render bar(share(s.mem))}
  <span class="label split"><span>{t('inUse')} {percent(share(s.mem))}</span><span>{t('free')} {bytes(s.mem.total - s.mem.used, lang)}</span></span>
{:else if type === 'netChart'}
  <span class="label split"><span class="label"><Network size="1.1em" />{title || t('network')}</span>{#if settings.ping}<span>{t('ping')} {or(s.ping, ' ms')}</span>{/if}</span>
  <span class="label split"><span class="key" style:color="var(--accent)">↓ {rate(s.net?.down ?? 0, lang)}</span><span class="key" style:color="var(--warn)">↑ {rate(s.net?.up ?? 0, lang)}</span></span>
  <Spark series={[{ values: history.down, color: 'var(--accent)' }, { values: history.up, color: 'var(--warn)' }]} />
{:else if type === 'procs'}
  <span class="label"><List size="1.1em" />{title || t('procs')}</span>
  <div class="procs">
    {#each s.procs as p (p.pid + ':' + p.started)}
      <div class="proc">
        <span>{p.name}</span><span class="num">{p.cpu.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span><span class="num">{bytes(p.mem, lang)}</span>
        {#if settings.allowKill}<button aria-label="{t('close')} {p.name}" onclick={() => onkill(p)}><Close /></button>{/if}
      </div>
    {:else}<span class="note">{t('measuring')}</span>{/each}
  </div>
{/if}

<script lang="ts">
  import Bell from '@tabler/icons-svelte/icons/alarm';
  import Globe from '@tabler/icons-svelte/icons/world';
  import Hourglass from '@tabler/icons-svelte/icons/hourglass';
  import Pause from '@tabler/icons-svelte/icons/player-pause';
  import Play from '@tabler/icons-svelte/icons/player-play';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Watch from '@tabler/icons-svelte/icons/stopwatch';
  import X from '@tabler/icons-svelte/icons/x';
  import { onMount } from 'svelte';
  import { apart, cityName, days, findCities, lapsOf, most, nextAt, ran, said, type Alarm, type Countdown } from '../../shared/clock.ts';
  import type { Lang } from '../../shared/types.ts';
  import { clocks, type ClockTab } from './clocks.svelte.ts';
  import Close from './Close.svelte';
  import type { Key, T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { tap } from './signal.ts';
  import Wheel from './Wheel.svelte';

  /** The clock opened: the world's hours, alarms, a stopwatch and timers, over black and with large thin numbers. */
  interface Props { start: ClockTab; lang: Lang; t: T; onclose: () => void }
  let { start, lang, t, onclose }: Props = $props();

  const tabs: [ClockTab, Key, typeof Bell][] = [['world', 'ckWorld', Globe], ['alarms', 'ckAlarms', Bell], ['watch', 'ckWatch', Watch], ['timers', 'ckTimers', Hourglass]];
  // svelte-ignore state_referenced_locally
  let tab = $state<ClockTab>(start), now = $state(Date.now());
  const c = $derived(clocks.all);
  // The stopwatch is drawn as fast as the screen; the rest, as the seconds pass.
  onMount(() => {
    let frame = 0, last = 0;
    const draw = (at: number) => { if (at - last > (tab === 'watch' && clocks.all.watch.from !== null ? 0 : 200)) { last = at; now = Date.now(); } frame = requestAnimationFrame(draw); };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  });
  const point = $derived(lang === 'es' ? ',' : '.');
  const half = $derived(lang !== 'es');
  const hour = (at: number, timeZone?: string) => {
    const p = new Intl.DateTimeFormat(lang, { timeZone, hour: half ? 'numeric' : '2-digit', minute: '2-digit', hour12: half }).formatToParts(at);
    return { big: p.filter((x) => x.type !== 'dayPeriod').map((x) => x.value).join('').trim(), small: p.find((x) => x.type === 'dayPeriod')?.value ?? '' };
  };
  const atHour = (time: string) => { const [h, m] = time.split(':').map(Number); return new Date(2020, 0, 1, h, m).getTime(); };
  const dayName = (d: number, width: 'short' | 'narrow') => new Date(2023, 0, 1 + d).toLocaleDateString(lang, { weekday: width }).replace('.', '');
  const again = (on: number[], at: number) => (!on.length ? (new Date(at).getDate() === new Date(now).getDate() ? t('today') : t('ckTomorrow')) : on.length === 7 ? t('ckDaily') : on.length === 5 && ![0, 6].some((d) => on.includes(d)) ? t('ckWeekdays') : on.length === 2 && [0, 6].every((d) => on.includes(d)) ? t('ckWeekend') : days.filter((d) => on.includes(d)).map((d) => dayName(d, 'short')).join(', '));

  // ---- World ----
  let picking = $state(false), query = $state('');
  const every: string[] = (() => { try { return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone'); } catch { return []; } })();
  const found = $derived(picking ? findCities(query, lang, every).filter((z) => !c.cities.includes(z)) : []);
  function differs(zone: string) {
    const { minutes, day } = apart(zone, now), n = Math.abs(minutes), h = Math.floor(n / 60), m = n % 60;
    return `${t(day > 0 ? 'ckTomorrow' : day < 0 ? 'ckYesterday' : 'today')}, ${minutes ? `${minutes > 0 ? '+' : '−'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''} h` : t('ckSame')}`;
  }

  // ---- Alarms ----
  let editing = $state<Alarm | null>(null);
  const fresh = (): Alarm => { const d = new Date(now + 3_600_000); return { id: crypto.randomUUID(), time: `${String(d.getHours()).padStart(2, '0')}:00`, days: [], name: '', on: true, at: 0 }; };
  const isNew = $derived(!!editing && !c.alarms.some((a) => a.id === editing!.id));
  const set = (a: Alarm) => clocks.change((c) => { const x = { ...a, at: nextAt(a.time, a.days, Date.now()) }; return { ...c, alarms: [...c.alarms.filter((y) => y.id !== a.id), x].sort((p, q) => p.time.localeCompare(q.time)) }; });
  const part = (i: 0 | 1) => Number(editing!.time.split(':')[i]);
  const putTime = (h: number, m: number) => { editing = { ...editing!, time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` }; };
  const upTo = (n: number) => Array.from({ length: n }, (_, i) => String(i).padStart(2, '0'));
  const hours24 = upTo(24), sixty = upTo(60), hours12 = ['12', ...Array.from({ length: 11 }, (_, i) => String(i + 1))];

  // ---- Stopwatch ----
  const w = $derived(c.watch), time = $derived(ran(w, now)), laps = $derived(lapsOf(w, now));
  const setWatch = (to: (n: number) => typeof w) => { tap(); clocks.change((c) => ({ ...c, watch: to(Date.now()) })); now = Date.now(); };

  // ---- Timers ----
  let long = $state([0, 5, 0]), name = $state('');
  const wanted = $derived((long[0] * 3600 + long[1] * 60 + long[2]) * 1000);
  const quick = [1, 5, 10, 15, 30, 60];
  const setTimers = (to: (l: Countdown[]) => Countdown[]) => { tap(); clocks.change((c) => ({ ...c, timers: to(c.timers) })); now = Date.now(); };
  const begin = (total: number, name: string) => { setTimers((l) => [{ id: crypto.randomUUID(), name: name.trim(), total, left: total, end: Date.now() + total }, ...l].slice(0, most)); };
  const toggle = (x: Countdown) => setTimers((l) => l.map((y) => (y.id !== x.id ? y : y.end === null ? { ...y, end: Date.now() + y.left } : { ...y, left: Math.max(1000, y.end - Date.now()), end: null })));
  const leftOf = (x: Countdown) => (x.end === null ? x.left : Math.max(0, x.end - now));
  const secondsUp = (ms: number) => said(Math.ceil(ms / 1000) * 1000);
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && !editing && !picking) onclose(); }} />
<div class="clockapp" role="dialog" aria-modal="true" aria-label={t('ckTitle')}>
  <div class="out">
    {#if tab === 'world' || tab === 'alarms'}<button class="plus" aria-label={t(tab === 'world' ? 'ckAddCity' : 'ckAddAlarm')} onclick={() => { if (tab === 'world') { query = ''; picking = true; } else editing = fresh(); }}><Plus size="1.4em" /></button>{/if}
    <Close label={t('close')} onclick={onclose} />
  </div>

  <div class="view {tab}">
    {#if tab === 'world'}
      {@const here = hour(now)}
      <div class="here"><span class="big">{here.big}<sup>{here.small}</sup></span><span class="dim">{new Date(now).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
      <div class="list">
        {#each c.cities as zone (zone)}
          {@const x = hour(now, zone)}
          <div class="line"><span class="what"><small>{differs(zone)}</small><b>{cityName(zone, lang)}</b></span><span class="mid">{x.big}<sup>{x.small}</sup></span>
            <button class="less" aria-label="{t('remove')}: {cityName(zone, lang)}" onclick={() => clocks.change((c) => ({ ...c, cities: c.cities.filter((z) => z !== zone) }))}><X size="1.1em" /></button></div>
        {:else}<button class="none" onclick={() => { query = ''; picking = true; }}><Plus size="1.3em" />{t('ckAddCity')}</button>{/each}
      </div>
    {:else if tab === 'alarms'}
      <div class="list alarms">
        {#each c.alarms as a (a.id)}
          {@const x = hour(atHour(a.time))}
          <div class="line" class:off={!a.on}>
            <button class="what" onclick={() => (editing = { ...a })}><span class="mid">{x.big}<sup>{x.small}</sup></span><small>{[a.name, again(a.days, a.on ? a.at : nextAt(a.time, a.days, now))].filter(Boolean).join(', ')}</small></button>
            <input type="checkbox" role="switch" aria-label="{a.time} {a.name}" checked={a.on} onchange={(e) => set({ ...a, on: e.currentTarget.checked })} />
          </div>
        {:else}<button class="none" onclick={() => (editing = fresh())}><Plus size="1.3em" />{t('ckAddAlarm')}</button>{/each}
      </div>
      {#if !clocks.always}<p class="dim">{t('ckOnlyOpen')}</p>{/if}
    {:else if tab === 'watch'}
      <div class="face">
        <span class="huge" class:long={time >= 3_600_000}>{said(time, point)}</span>
        <div class="rounds">
          {#if w.from !== null}<button class="round" onclick={() => setWatch((n) => ({ ...w, laps: [...w.laps, ran(w, n)].slice(-500) }))}>{t('ckLap')}</button>
          {:else}<button class="round" disabled={!time} onclick={() => setWatch(() => ({ from: null, kept: 0, laps: [] }))}>{t('ckReset')}</button>{/if}
          {#if w.from === null}<button class="round go" onclick={() => setWatch((n) => ({ ...w, from: n }))}>{t('ckStart')}</button>
          {:else}<button class="round stop" onclick={() => setWatch((n) => ({ ...w, kept: ran(w, n), from: null }))}>{t('ckStop')}</button>{/if}
        </div>
      </div>
      <div class="list laps">{#each laps as l (l.n)}<div class="line {l.mark}"><span>{t('ckLapN', { n: String(l.n) })}</span><span>{said(l.time, point)}</span></div>{/each}</div>
    {:else}
      <div class="face">
        <div class="wheels">
          {#each [[hours24, 'h'], [sixty, 'min'], [sixty, 's']] as [string[], string][] as [list, unit], i (unit)}<Wheel options={list} value={long[i]} {unit} label={unit} onpick={(v) => (long[i] = v)} />{/each}
        </div>
        <div class="start"><input maxlength="60" placeholder={t('ckTimerName')} aria-label={t('ckTimerName')} bind:value={name} /><button class="round go" disabled={!wanted} onclick={() => { begin(wanted, name); name = ''; }}>{t('ckStart')}</button></div>
      </div>
      <div class="list timers">
        {#if !c.timers.length}<div class="quick">{#each quick as m (m)}<button onclick={() => begin(m * 60_000, '')}>{m < 60 ? `${m} min` : '1 h'}</button>{/each}</div>{/if}
        {#each c.timers as x (x.id)}
          {@const left = leftOf(x)}
          <div class="line"><span class="what"><span class="mid" class:dimmed={x.end === null}>{secondsUp(left)}</span><small>{x.name || said(x.total)}</small></span>
            <button class="play" style:--p="{(left / Math.max(1, x.total)) * 360}deg" aria-label={t(x.end === null ? 'ckStart' : 'ckPause')} onclick={() => toggle(x)}>{#if x.end === null}<Play size="1.25em" />{:else}<Pause size="1.25em" />{/if}</button>
            <button class="less" aria-label={t('remove')} onclick={() => setTimers((l) => l.filter((y) => y.id !== x.id))}><X size="1.1em" /></button></div>
        {/each}
        {#if c.timers.length && !clocks.always}<p class="dim">{t('ckOnlyOpen')}</p>{/if}
      </div>
    {/if}
  </div>

  <nav>{#each tabs as [id, label, Icon] (id)}<button aria-pressed={tab === id} onclick={() => { tap(); tab = id; }}><Icon size="1.45em" /><span>{t(label)}</span></button>{/each}</nav>
</div>

{#if picking}
  <Popup wide tall title={t('ckAddCity')} closeLabel={t('close')} onclose={() => (picking = false)}>
    <input class="seek" type="search" placeholder={t('ckFindCity')} aria-label={t('ckFindCity')} bind:value={query} />
    <div class="found">{#each found as zone (zone)}{@const x = hour(now, zone)}<button onclick={() => { clocks.change((c) => ({ ...c, cities: [...c.cities, zone].slice(0, most) })); picking = false; }}><b>{cityName(zone, lang)}</b><span>{x.big} {x.small}</span></button>{:else}<p>{t('galNothing')}</p>{/each}</div>
  </Popup>
{/if}
{#if editing}
  <Popup wide title={t(isNew ? 'ckNewAlarm' : 'ckEditAlarm')} closeLabel={t('close')} firm onclose={() => (editing = null)}>
    <div class="alarm">
      <div class="wheels">
        {#if half}<Wheel options={hours12} value={part(0) % 12} label={t('ckHour')} onpick={(v) => putTime(v + (part(0) >= 12 ? 12 : 0), part(1))} />
        {:else}<Wheel options={hours24} value={part(0)} label={t('ckHour')} onpick={(v) => putTime(v, part(1))} />{/if}
        <Wheel options={sixty} value={part(1)} label={t('ckMinute')} onpick={(v) => putTime(part(0), v)} />
        {#if half}<Wheel options={['AM', 'PM']} value={part(0) >= 12 ? 1 : 0} label="AM / PM" onpick={(v) => putTime((part(0) % 12) + v * 12, part(1))} />{/if}
      </div>
      <div class="more">
        <input class="seek" maxlength="60" placeholder={t('ckAlarmName')} aria-label={t('ckAlarmName')} bind:value={editing.name} />
        <div class="days">{#each days as d (d)}<button aria-pressed={editing.days.includes(d)} aria-label={dayName(d, 'short')} onclick={() => (editing = { ...editing!, days: editing!.days.includes(d) ? editing!.days.filter((x) => x !== d) : [...editing!.days, d] })}>{dayName(d, 'narrow')}</button>{/each}</div>
        <small>{editing.days.length ? again(editing.days, 0) : t('ckOnce', { day: again([], nextAt(editing.time, [], now)).toLowerCase() })}</small>
        <div class="ends">
          {#if !isNew}<button class="drop" onclick={() => { const { id } = editing!; clocks.change((c) => ({ ...c, alarms: c.alarms.filter((a) => a.id !== id) })); editing = null; }}>{t('ckDelete')}</button>{/if}
          <button class="save" onclick={() => { set({ ...editing!, name: editing!.name.trim(), on: true }); editing = null; }}>{t('save')}</button>
        </div>
      </div>
    </div>
  </Popup>
{/if}

<style>
  .clockapp { position: fixed; inset: 0; z-index: 32; box-sizing: border-box; background: #000; color: #fff; --text: #fff; display: flex; flex-direction: column; align-items: center; gap: 8px; font-variant-numeric: tabular-nums;
    padding: calc(env(safe-area-inset-top) + 10px) calc(env(safe-area-inset-right) + 20px) calc(env(safe-area-inset-bottom) + 10px) calc(env(safe-area-inset-left) + 20px); }
  .out { position: absolute; z-index: 2; top: calc(env(safe-area-inset-top) + 8px); right: calc(env(safe-area-inset-right) + 10px); display: flex; gap: 8px; }
  button { font: inherit; color: inherit; border: 0; background: none; touch-action: manipulation; }
  .plus { width: 44px; height: 44px; display: grid; place-items: center; padding: 0; border-radius: 50%; background: rgb(255 159 10 / .2); color: #ff9f0a; }
  .view { flex: 1; width: 100%; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4vw; align-items: center; }
  .view.alarms { display: flex; flex-direction: column; gap: 6px; }
  .here { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
  .big { font-size: min(6.4rem, 13.5vw, 34vh); font-weight: 200; line-height: 1; white-space: nowrap; }
  .huge { font-size: min(6rem, 10.6vw, 32vh); font-weight: 200; line-height: 1; white-space: nowrap; }
  .huge.long { font-size: min(5rem, 8.6vw, 28vh); }
  sup { font-size: .3em; font-weight: 400; margin-left: .25em; vertical-align: baseline; }
  .dim, small { color: #8e8e93; } .dim::first-letter { text-transform: uppercase; }
  p.dim { margin: 0; font-size: .85rem; text-align: center; }
  .face { height: 100%; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: clamp(10px, 5vh, 34px); }
  .rounds { display: flex; justify-content: space-between; width: min(20rem, 100%); }
  .round { flex: none; width: 82px; height: 82px; padding: 0 4px; border-radius: 50%; background: #2c2c2e; box-shadow: inset 0 0 0 3px #000, 0 0 0 2px #2c2c2e; font-size: 1.02rem; }
  .round:disabled { opacity: .5; }
  .go { background: #0b3017; box-shadow: inset 0 0 0 3px #000, 0 0 0 2px #0b3017; color: #30d158; }
  .stop { background: #3a0f0c; box-shadow: inset 0 0 0 3px #000, 0 0 0 2px #3a0f0c; color: #ff453a; }
  .list { align-self: stretch; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; padding: 44px 4px 0 0; }
  .laps { padding-top: 50px; }
  .alarms { width: min(46rem, 100%); flex: 1; align-self: center; padding: 0 0 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); align-content: start; column-gap: 34px; box-sizing: border-box; padding-right: 6px; padding-top: 48px; }
  .line { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 46px; padding: 6px 0; border-bottom: 1px solid #2c2c2e; }
  .line .what { flex: 1; min-width: 0; padding: 0; display: flex; flex-direction: column; text-align: left; }
  .line b { font-weight: 400; font-size: 1.25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .line small { font-size: .88rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mid { font-size: 2.5rem; font-weight: 200; line-height: 1.1; white-space: nowrap; }
  .off .what, .dimmed { color: #8e8e93; }
  .best { color: #30d158; } .worst { color: #ff453a; }
  .less { flex: none; width: 40px; height: 40px; display: grid; place-items: center; padding: 0; color: #8e8e93; }
  .none { width: 100%; min-height: 64px; display: flex; align-items: center; justify-content: center; gap: 8px; color: #ff9f0a; border-radius: 16px; background: #1c1c1e; }
  .wheels { display: flex; justify-content: center; gap: 12px; }
  .start { display: flex; align-items: center; gap: 14px; width: min(20rem, 100%); }
  .start input { flex: 1; min-width: 0; min-height: 44px; box-sizing: border-box; border: 0; outline: 0; border-radius: 12px; padding: 6px 14px; background: #1c1c1e; color: #fff; font: inherit; }
  .start .round { width: 72px; height: 72px; }
  .quick { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .quick button { min-height: 58px; border-radius: 16px; background: #1c1c1e; color: #ff9f0a; }
  .play { flex: none; position: relative; width: 50px; height: 50px; display: grid; place-items: center; padding: 0; border-radius: 50%; color: #ff9f0a; background: radial-gradient(closest-side, #000 88%, transparent 90%), conic-gradient(#ff9f0a var(--p), #3a2a10 0); }
  nav { flex: none; display: flex; gap: 2px; padding: 4px; border-radius: 40px; background: #1c1c1e; max-width: 100%; box-sizing: border-box; }
  nav button { min-width: 6.4rem; min-height: 48px; padding: 4px 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; border-radius: 30px; color: #d1d1d6; }
  nav span { font-size: .74rem; }
  nav [aria-pressed='true'] { background: #38383a; color: #ff9f0a; }
  .line input[role='switch'] { appearance: none; flex: none; position: relative; width: 52px; height: 32px; margin: 0; border-radius: 16px; background: #39393d; }
  .line input[role='switch']::after { content: ''; position: absolute; top: 3px; left: 3px; width: 26px; height: 26px; border-radius: 50%; background: #fff; }
  .line input[role='switch']:checked { background: #30d158; } .line input[role='switch']:checked::after { left: 23px; }
  .seek { flex: none; min-height: 44px; box-sizing: border-box; width: 100%; border: 0; border-radius: var(--pill); padding: 6px 16px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; outline-color: var(--accent); }
  .found { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; }
  .found button { width: 100%; min-height: 48px; display: flex; align-items: center; justify-content: space-between; padding: 4px 8px; border-bottom: 1px solid var(--line); text-align: left; }
  .found b { font-weight: 500; } .found span, .found p { color: var(--muted); }
  .alarm { display: flex; align-items: center; gap: 24px; justify-content: center; --on: var(--text); }
  .alarm .wheels { flex: none; padding: 4px 12px; border-radius: 18px; background: #000; color: #fff; }
  .more { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
  .days { display: flex; gap: 6px; justify-content: space-between; }
  .days button { flex: 1; max-width: 42px; min-width: 0; aspect-ratio: 1; padding: 0; border-radius: 50%; background: color-mix(in srgb, var(--text) 9%, transparent); text-transform: uppercase; }
  .days [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .more small { color: var(--muted); font-size: .88rem; }
  .ends { display: flex; gap: 8px; justify-content: flex-end; }
  .ends button { min-height: 44px; padding: 6px 20px; border-radius: var(--pill); font-weight: 600; }
  .save { background: var(--accent); color: var(--on-accent); } .drop { color: var(--danger); background: color-mix(in srgb, var(--text) 9%, transparent); }
  @media (max-height: 25rem) and (orientation: landscape) { nav button { flex-direction: row; gap: 7px; min-height: 42px; } nav span { font-size: .84rem; } .start { width: min(19rem, 100%); } .face { gap: 12px; } .start .round { width: 62px; height: 62px; font-size: .95rem; } }
  @media (orientation: portrait) {
    .view:not(.alarms) { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); gap: 22px; padding-top: 52px; box-sizing: border-box; }
    .view .list { padding-top: 0; } .view.alarms { padding-top: 48px; }
    .big { font-size: min(8rem, 25vw); } .huge { font-size: min(8rem, 19.5vw); } .huge.long { font-size: min(6rem, 16vw); }
    .face { height: auto; }
    nav { width: 100%; } nav button { flex: 1 1 auto; min-width: 0; padding: 4px 6px; } nav span { font-size: .7rem; }
    .alarm { flex-direction: column; } .more { width: 100%; }
  }
</style>

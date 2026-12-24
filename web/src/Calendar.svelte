<script lang="ts">
  import Setup from './Setup.svelte';
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import Left from '@tabler/icons-svelte/icons/chevron-left';
  import Right from '@tabler/icons-svelte/icons/chevron-right';
  import Video from '@tabler/icons-svelte/icons/video';
  import type { Placed } from '../../shared/layout.ts';
  import type { CalendarEvent, CalendarView, Lang } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { joinCall } from './meeting.ts';

  interface Props { w: Placed; view: CalendarView | null; lang: Lang; t: T; now: number; act: (path: string, body: object) => Promise<unknown>; say: (text: string) => void }
  let { w, view, lang, t, now, act, say }: Props = $props();

  const DAY = 86_400_000;
  const locale = $derived(lang === 'es' ? 'es' : 'en');
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = $derived(midnight(new Date(now)));

  // Which month is shown and which day is open; both follow today until someone moves them.
  let offset = $state(0);
  let picked = $state<number | null>(null);
  const month = $derived(new Date(today.getFullYear(), today.getMonth() + offset, 1));
  const day = $derived(picked !== null ? new Date(picked) : offset === 0 ? today : month);

  const colors = $derived(new Map((view?.calendars ?? []).map((c) => [c.id, c])));
  const events = $derived(view?.events ?? []);

  /** The 6 weeks that hold the month, starting on the chosen weekday. */
  const cells = $derived.by(() => {
    const lead = (month.getDay() - (view?.weekStart ?? 1) + 7) % 7;
    const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const weeks = Math.ceil((lead + length) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - lead + 1));
  });
  const weekdays = $derived(Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2024, 0, 7 + i + (view?.weekStart ?? 1)))));

  const on = (d: Date, e: CalendarEvent) => { const s = d.getTime(); return e.start < s + DAY && e.end > s || (e.start === e.end && e.start >= s && e.start < s + DAY); };
  /** Up to three colours of the calendars with events that day. */
  function dots(d: Date): string[] {
    const seen = new Set<string>();
    for (const e of events) {
      if (e.start >= d.getTime() + DAY) break;
      if (on(d, e)) seen.add(colors.get(e.cal)?.color ?? 'var(--accent)');
      if (seen.size === 3) break;
    }
    return [...seen];
  }
  const ofDay = $derived(events.filter((e) => on(day, e)));
  const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();

  const time = (ms: number) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(ms);
  const when = (e: CalendarEvent) => (e.allDay ? t('allDay') : `${time(e.start)} – ${time(e.end)}`);
  // Only the first letter: Spanish writes "diciembre" in lowercase.
  const upper = (x: string) => x.charAt(0).toLocaleUpperCase(locale) + x.slice(1);
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, o).format(d).replace('.', '');
  const monthName = $derived(upper(fmt(month, { month: 'long' })) + (month.getFullYear() !== today.getFullYear() ? ` ${month.getFullYear()}` : ''));
  const title = $derived(upper(fmt(month, { month: 'long', year: 'numeric' })));
  const tomorrow = $derived(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1));
  const ofTomorrow = $derived(events.filter((e) => on(tomorrow, e)));
  /** Today's events still to come; another day's, all of them. */
  const upcoming = $derived(sameDay(day, today) ? ofDay.filter((e) => e.allDay || e.end > now) : ofDay);
  const colorOf = (e: CalendarEvent) => colors.get(e.cal)?.color ?? 'var(--accent)';
  /** The widget's view: chosen in the editor, or by its size (look ''). */
  const look = $derived(w.look === 'number' ? 'v-date' : w.look === 'full' ? 'v-month' : w.look === 'line' ? 'v-agenda' : 'v-auto');

  /** The month is of use on its own; the rest needs a calendar. */
  const ready = $derived(!!view?.calendars.length || w.look === 'full');

  function move(by: number) { offset += by; picked = null; }
  async function join(e: CalendarEvent) {
    say((await joinCall(e.id, act)) ? t('joining') : t('joinFailed'));
  }
</script>

{#snippet list(items: CalendarEvent[], empty: string)}
  <ul class="events">
    {#each items as e (e.id)}
      <li style:--c={colorOf(e)}>
        <span class="what"><b>{e.title || t('noTitle')}</b><small>{when(e)}</small></span>
        {#if e.join && e.end > now}<button class="join" onclick={() => join(e)}><Video size="1em" />{t('join')}</button>{/if}
      </li>
    {:else}
      <li class="none">{empty}</li>
    {/each}
  </ul>
{/snippet}

<!-- Like a phone's calendar widget: the day with its events, and the month. What shows depends on the widget's size
     (or the view chosen in the editor), and everything grows and shrinks with it; the weeks share the height. -->
<div class="box"><div class="cal {look}" class:unset={!ready}>
  {#if !ready}
    <span class="label"><CalendarIcon size="1.1em" />{w.title || t('w_calendar')}</span>
    <Setup text={t('noCalendars')} section="calendar" {t} />
  {:else}
    <section class="day">
      {#if w.title}<span class="label">{w.title}</span>{/if}
      <span class="big">
        <span class="wd"><span class="long">{upper(fmt(day, { weekday: 'long' }))}</span><span class="short">{upper(fmt(day, { weekday: 'short' }))}</span></span>
        <span class="mo">{upper(fmt(day, { month: 'short' }))}</span>
        <span class="n">{day.getDate()}</span>
      </span>
      <div class="today-list">{@render list(upcoming, sameDay(day, today) ? t('noMoreToday') : t('noEvents'))}</div>
      {#if ofTomorrow.length}
        <span class="next">
          <span class="bars">{#each ofTomorrow.slice(0, 5) as e (e.id)}<i style:background={colorOf(e)}></i>{/each}</span>
          {t(sameDay(day, today) ? 'tomorrowCount' : 'nextDayCount', { n: String(ofTomorrow.length) })}
        </span>
      {/if}
    </section>
    <section class="after">
      <span class="wd">{t(sameDay(day, today) ? 'tomorrow' : 'nextDay')}</span>
      {@render list(ofTomorrow, t('noEvents'))}
    </section>
    <section class="month" aria-label={title}>
      <div class="head">
        <span class="wd">{monthName}</span>
        <span class="nav">
          <button class="nav-b" aria-label={t('previousMonth')} onclick={() => move(-1)}><Left size="1em" /></button>
          {#if offset !== 0 || picked !== null}<button class="nav-b today" onclick={() => { offset = 0; picked = null; }}>{t('today')}</button>{/if}
          <button class="nav-b" aria-label={t('nextMonth')} onclick={() => move(1)}><Right size="1em" /></button>
        </span>
      </div>
      <div class="grid" role="grid" style:--weeks={cells.length / 7}>
        {#each weekdays as d}<span class="h">{d}</span>{/each}
        {#each cells as d (d.getTime())}
          {@const marks = dots(d)}
          <button class="d" class:other={d.getMonth() !== month.getMonth()} class:now={sameDay(d, today)} aria-pressed={sameDay(d, day)}
            aria-label={new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(d)} onclick={() => (picked = d.getTime())}>
            <span class="num">{d.getDate()}</span>
            {#if marks.length}<span class="dots">{#each marks as c}<i style:background={c}></i>{/each}</span>{/if}
          </button>
        {/each}
      </div>
    </section>
  {/if}
</div></div>

<style>
  /* The box is what is measured; the calendar inside changes with its size. */
  .box { flex: 1; min-height: 0; height: 100%; container: cal / size; }
  .cal { height: 100%; display: grid; gap: 0 clamp(10px, 4cqw, 28px);
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); grid-template-rows: minmax(0, 1fr); grid-template-areas: 'day month'; }
  .wd { color: var(--accent); font-weight: 650; letter-spacing: .05em; text-transform: uppercase; font-size: clamp(.7rem, 4.2cqmin, 1.05rem); }
  .cal.unset { display: flex; flex-direction: column; gap: 6px; }
  section { min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: clamp(4px, 2cqmin, 10px); }

  /* The day: its name, its number and its events */
  .day { grid-area: day; }
  .big { display: grid; grid-template-columns: auto 1fr; align-items: baseline; column-gap: 8px; }
  .big .wd { grid-column: 1 / -1; }
  .big .mo, .wd .short { display: none; }
  .v-date .wd .short { display: inline; } .v-date .wd .long { display: none; }
  @container cal (max-width: 15rem) { .v-auto .wd .short { display: inline; } .v-auto .wd .long { display: none; } }
  .n { grid-column: 1 / -1; font-size: clamp(1.8rem, 15cqmin, 4.5rem); font-weight: 300; line-height: 1; font-variant-numeric: tabular-nums; }
  .today-list { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; overscroll-behavior-y: contain; }
  .events { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .events li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 5px 10px; border-radius: calc(8px * var(--round)); border-left: 3px solid var(--c);
    background: color-mix(in srgb, var(--c) 20%, transparent); color: color-mix(in srgb, var(--c) 55%, var(--text)); }
  .events li.none { border: 0; background: none; color: var(--muted); padding: 0; font-size: clamp(.85rem, 5cqmin, 1.3rem); font-weight: 300; }
  .what { flex: 1 1 6.5rem; min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
  .what b { font-weight: 600; font-size: clamp(.8rem, 4cqmin, 1.05rem); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .what small { font-size: clamp(.72rem, 3.4cqmin, .9rem); opacity: .85; white-space: nowrap; }
  .join { flex: none; display: flex; align-items: center; gap: 4px; background: var(--accent); color: var(--on-accent, #fff); border: 0; border-radius: calc(8px * var(--round)); padding: 4px 10px; font: inherit; font-size: .8rem; }
  .next { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: clamp(.75rem, 3.6cqmin, .95rem); flex: none; }
  .bars { display: flex; gap: 2px; }
  .bars i { width: 3px; height: 1em; border-radius: 2px; }
  .after { display: none; grid-area: after; }
  .after .wd { color: var(--muted); }

  /* The month: the weeks share the height, so it never runs off the screen */
  .month { grid-area: month; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex: none; }
  .nav { display: flex; gap: 2px; }
  .nav button { background: none; border: 0; color: var(--muted); padding: 2px 6px; border-radius: calc(8px * var(--round)); font: inherit; font-size: clamp(.72rem, 3.6cqmin, .95rem); display: flex; align-items: center; min-height: 0; }
  .nav button:active { background: var(--line); color: var(--text); }
  .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-template-rows: auto repeat(var(--weeks), minmax(0, 1fr));
    text-align: center; font-size: clamp(.62rem, min(3.4cqw, 5.4cqh), 1.3rem); }
  .h { color: var(--muted); font-size: .8em; font-weight: 600; padding-bottom: 2px; }
  /* Days and arrows are not held to the panel's 44px minimum for buttons: the weeks share the height. */
  .grid .d.d, .nav .nav-b.nav-b { min-height: 0; }
  .d { position: relative; background: none; border: 0; padding: 0; min-height: 0; min-width: 0; color: var(--text); font: inherit; font-weight: 500;
    display: grid; place-items: center; font-variant-numeric: tabular-nums; }
  .num { display: grid; place-items: center; width: 1.75em; height: 1.75em; border-radius: 50%; }
  .d.other { color: var(--muted); opacity: .5; }
  .d[aria-pressed='true'] .num { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .d.now .num { background: var(--accent); color: var(--on-accent, #fff); font-weight: 700; }
  .dots { position: absolute; bottom: 1px; left: 50%; transform: translateX(-50%); display: flex; gap: 2px; }
  .dots i { width: 3px; height: 3px; border-radius: 50%; }
  .d.now .dots { display: none; }

  /* ---- Views by size (look '') ---- */
  /* Small: just the date, big, like a desk calendar. */
  @container cal (max-width: 15rem) {
    .v-auto { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'day'; }
    .v-auto .month, .v-auto .today-list, .v-auto .next, .v-auto .day > .label { display: none; }
  }
  /* No room under the day's number: its events give way. */
  @container cal (max-height: 7rem) { .today-list { display: none; } }
  /* Short: only the next event, whole, instead of a second one cut in half. */
  @container cal (max-height: 9.5rem) { .today-list li:nth-child(n + 2) { display: none; } }

  /* ---- Views chosen in the editor ---- */
  .v-date { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'day'; }
  .v-date .month, .v-date .today-list, .v-date .next, .v-date .day > .label { display: none; }
  .v-month { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'month'; }
  .v-month .day { display: none; }
  .v-agenda { grid-template-areas: 'day after'; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .v-agenda .month, .v-agenda .next { display: none; }
  .v-agenda .after { display: flex; }
  .v-agenda .big { grid-template-columns: auto auto; justify-content: start; }
  .v-agenda .big .wd { grid-column: auto; }
  .v-agenda .n { grid-column: auto; font-size: clamp(1rem, 8cqmin, 2rem); }

  /* The date alone, centred: "Lun Dic" over a big number. */
  .v-date .day { justify-content: center; align-items: center; }
  .v-date .big { grid-template-columns: auto auto; justify-content: center; text-align: center; column-gap: .35em; }
  .v-date .big .wd { grid-column: auto; text-transform: none; letter-spacing: 0; font-size: clamp(.8rem, 10cqmin, 1.6rem); }
  .v-date .big .mo { display: block; color: var(--muted); font-weight: 650; font-size: clamp(.8rem, 10cqmin, 1.6rem); }
  .v-date .n { font-size: clamp(2.2rem, min(42cqw, 58cqh), 7rem); font-weight: 500; }
  @container cal (max-width: 15rem) {
    .v-auto .day { justify-content: center; align-items: center; }
    .v-auto .big { grid-template-columns: auto auto; justify-content: center; text-align: center; column-gap: .35em; }
    .v-auto .big .wd { grid-column: auto; text-transform: none; letter-spacing: 0; font-size: clamp(.8rem, 10cqmin, 1.6rem); }
    .v-auto .big .mo { display: block; color: var(--muted); font-weight: 650; font-size: clamp(.8rem, 10cqmin, 1.6rem); }
    .v-auto .n { font-size: clamp(2.2rem, min(42cqw, 58cqh), 7rem); font-weight: 500; }
  }
  .label { display: flex; align-items: center; gap: 6px; }
  .note { margin: 0; white-space: normal; }
</style>

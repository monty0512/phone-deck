<script lang="ts">
  import Left from '@tabler/icons-svelte/icons/chevron-left';
  import Right from '@tabler/icons-svelte/icons/chevron-right';
  import Video from '@tabler/icons-svelte/icons/video';
  import type { CalendarEvent, CalendarView, Lang } from '../../shared/types.ts';
  import { onDay } from './days.ts';
  import { matches } from './matches.svelte.ts';
  import { wordOf, type Match } from './sports.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import Setup from './Setup.svelte';

  /** Everything on one day; the arrows go to the day before and after without closing. */
  interface Props { day: Date; view: CalendarView | null; lang: Lang; t: T; now: number; go: (day: Date) => void; join: (e: CalendarEvent) => void; /** One of its events is a match. */ show: (m: Match) => void; onclose: () => void }
  let { day, view, lang, t, now, go, join, show, onclose }: Props = $props();

  const locale = $derived(lang === 'es' ? 'es' : 'en');
  const move = (by: number) => go(new Date(day.getFullYear(), day.getMonth(), day.getDate() + by));
  const events = $derived((view?.events ?? []).filter((e) => onDay(day, e)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start));
  const calendars = $derived(new Map((view?.calendars ?? []).map((c) => [c.id, c])));
  const upper = (x: string) => x.charAt(0).toLocaleUpperCase(locale) + x.slice(1);
  const name = $derived(upper(new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) }).format(day)));
  /** How far from today, in days; noon to noon, so a change of hour does not count. */
  const far = $derived.by(() => { const d = new Date(now); return Math.round((new Date(day).setHours(12) - d.setHours(12, 0, 0, 0)) / 86_400_000); });
  const near = $derived(far === 0 ? t('today') : far === 1 ? t('tomorrow') : far === -1 ? t('yesterday') : '');
  const count = $derived(!events.length ? t('noEvents') : events.length === 1 ? t('eventOne') : t('eventCount', { n: String(events.length) }));

  /** The hour; with its date when it is of another day. */
  const at = (ms: number) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', ...(new Date(ms).toDateString() !== day.toDateString() && { day: 'numeric', month: 'short' }) }).format(ms);
  const when = (e: CalendarEvent) => (e.allDay ? t('allDay') : e.start === e.end ? at(e.start) : `${at(e.start)} – ${at(e.end)}`);
</script>

<Popup title={name} closeLabel={t('close')} {onclose}>
  {#snippet lead()}
    <button class="turn" aria-label={t('dayBefore')} onclick={() => move(-1)}><Left size="1.3em" /></button>
    <span class="name" aria-live="polite"><b>{name}</b><small>{[near, count].filter(Boolean).join(' · ')}</small></span>
    <button class="turn" aria-label={t('dayAfter')} onclick={() => move(1)}><Right size="1.3em" /></button>
  {/snippet}
  <div class="list">
    {#if !view?.calendars.length}<Setup text={t('noCalendars')} section="calendar" {t} />
    {:else}
      <ul>
        {#each events as e (e.id)}
          {@const cal = calendars.get(e.cal)}{@const match = matches.behind(e.id)}
          <li style:--c={cal?.color ?? 'var(--accent)'} class:over={!e.allDay && e.end < now}>
            {#snippet what()}<span class="what"><b>{e.title || t('noTitle')}</b><small>{when(e)}{#if cal?.name}{' · '}{cal.name}{/if}</small></span>{/snippet}
            {#if match}<button class="match" onclick={() => show(match)}>{@render what()}<span class="see">{t(match.state === 'post' ? 'calResult' : wordOf(match.league, 'calMatch'))}<Right size="1.1em" /></span></button>
            {:else}{@render what()}{/if}
            {#if e.join && e.end > now}<button class="join" onclick={() => join(e)}><Video size="1.1em" />{t('join')}</button>{/if}
          </li>
        {:else}
          <li class="none">{t('noEvents')}</li>
        {/each}
      </ul>
    {/if}
  </div>
</Popup>

<style>
  .turn { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); }
  .name { flex: 1; min-width: 0; display: flex; flex-direction: column; text-align: center; line-height: 1.25; }
  .name b { font-size: 1.1rem; font-weight: 650; overflow-wrap: anywhere; }
  .name small, .what small { color: var(--muted); font-size: .85rem; }
  /* The same height with any day, so the arrows stay under the finger from one to the next. */
  .list { flex: 0 1 17rem; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; }
  ul { flex: 1; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { flex: none; display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 12px; border-radius: calc(12px * var(--round)); border-left: 4px solid var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
  li.over { opacity: .6; }
  /* The whole line opens the match. A match that ended is not gone: it is there to be seen. */
  li:has(.match) { padding: 0; opacity: 1; }
  .match { flex: 1; min-width: 0; min-height: 52px; display: flex; align-items: center; gap: 12px; padding: 8px 12px; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .see { flex: none; display: flex; align-items: center; gap: 4px; color: color-mix(in srgb, var(--c) 55%, var(--text)); font-size: .9rem; font-weight: 600; }
  li.none { flex: 1 0 auto; justify-content: center; border: 0; background: none; color: var(--muted); }
  .what { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .what b { font-weight: 600; overflow-wrap: anywhere; }
  .join { flex: none; min-height: 40px; display: flex; align-items: center; gap: 6px; border: 0; border-radius: var(--pill); padding: 6px 16px; background: var(--accent); color: var(--on-accent, #fff); font: inherit; font-weight: 600; }
</style>

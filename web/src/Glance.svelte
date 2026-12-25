<script lang="ts">
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import Video from '@tabler/icons-svelte/icons/video';
  import type { CalendarView, Lang, Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { openClock } from './clocks.svelte.ts';
  import { heroOf } from './hero.ts';
  import { joinCall, nextEvents } from './meeting.ts';
  import Setup from './Setup.svelte';

  /** What comes next; while the large card shows something else, the time too. */
  interface Props { title: string; s: Snapshot; view: CalendarView | null; lang: Lang; t: T; now: number; act: (path: string, body: object) => Promise<unknown>; say: (text: string) => void }
  let { title, s, view, lang, t, now, act, say }: Props = $props();

  const busy = $derived(heroOf(s, view, now) !== 'clock');
  const time = (ms: number) => new Date(ms).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const next = $derived(nextEvents(view?.events ?? [], now).find((e) => e.start > now - 10 * 60_000));
  const when = $derived.by(() => {
    if (!next) return '';
    const m = Math.ceil((next.start - now) / 60_000);
    if (m <= 0) return t('meetingNow');
    if (m < 60) return t('inTime', { time: `${m} min` });
    return new Date(next.start).toDateString() === new Date(now).toDateString() ? time(next.start) : `${new Date(next.start).toLocaleDateString(lang, { weekday: 'short' }).replace('.', '')} ${time(next.start)}`;
  });
  async function join() { say(t((await joinCall(next!.id, act)) ? 'joining' : 'joinFailed')); }
</script>

<div class="glance">
  {#if busy}<button class="time" title={t('ckTitle')} onclick={() => openClock()}>{time(now)}</button>{:else}<span class="label"><CalendarIcon size="1.1em" />{title || t('glanceNext')}</span>{/if}
  {#if !view?.calendars.length}
    {#if busy}<span class="note date">{new Date(now).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' })}</span>{:else}<Setup text={t('noCalendars')} section="calendar" {t} />{/if}
  {:else if next}
    <span class="event"><b>{next.title || t('noTitle')}</b><span class="note">{when}</span></span>
    {#if next.join && !busy && next.start - now < 30 * 60_000}<button onclick={join}><Video size="1.1em" />{t('join')}</button>{/if}
  {:else}<span class="note">{t('noMoreToday')}</span>{/if}
</div>

<style>
  .glance { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 6px; overflow: hidden; }
  .time.time { margin: -4px; padding: 4px; background: none; color: inherit; font-family: inherit; border-radius: 8px; font-size: clamp(1.4rem, min(24cqmin, 19cqw), 3.4rem); font-weight: 550; line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .event { display: flex; flex-direction: column; gap: 2px; min-width: 0; min-height: 0; }
  .event b { font-weight: 600; font-size: clamp(.95rem, 9cqmin, 1.4rem); line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .date::first-letter { text-transform: uppercase; }
  button { align-self: flex-start; display: flex; align-items: center; gap: 6px; border: 0; border-radius: var(--pill); padding: 6px 14px; background: var(--accent); color: var(--on-accent); font: inherit; font-size: .85rem; font-weight: 600; }
</style>

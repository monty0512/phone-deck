import type { Call, CalendarEvent } from '../../shared/types.ts';
import { joinLinks } from './live.svelte.ts';

/** Opens an event's video call on the PC. */
export async function joinCall(id: string, act: (path: string, body: object) => Promise<unknown>): Promise<boolean> {
  return !!((await act('/api/calendar/join', { id, link: joinLinks.get(id) })) as { ok: boolean } | null)?.ok;
}

/** The next events with an hour, the one going on included. */
export const nextEvents = (events: CalendarEvent[], now: number): CalendarEvent[] =>
  events.filter((e) => !e.allDay && e.end > now && e.start < now + 7 * 86_400_000).sort((a, b) => a.start - b.start);

/** The event a call most likely belongs to: the one that starts nearest to it, from a quarter of an hour before. */
export function eventOf(call: Call, events: CalendarEvent[]): CalendarEvent | null {
  const fits = events.filter((e) => !e.allDay && e.start - 15 * 60_000 <= call.since && e.end > call.since);
  return fits.sort((a, b) => Number(b.join) - Number(a.join) || Math.abs(a.start - call.since) - Math.abs(b.start - call.since))[0] ?? null;
}

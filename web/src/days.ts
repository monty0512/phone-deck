import type { CalendarEvent } from '../../shared/types.ts';

/** Whether an event touches the day that starts at `day` (its midnight, here). */
export function onDay(day: Date, e: Pick<CalendarEvent, 'start' | 'end'>): boolean {
  const from = day.getTime(), to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
  return (e.start < to && e.end > from) || (e.start === e.end && e.start >= from && e.start < to);
}

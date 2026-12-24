import type { Weather } from '../../shared/types.ts';

/** Minutes of the day in a time the weather service gives as the city's own ("2026-12-23T05:58"). */
export const minuteOf = (iso?: string): number | null => { const m = /T(\d\d):(\d\d)/.exec(iso ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** The minute of the day in that city; without its offset, this device's. */
export function cityMinute(w: Weather, now: number): number {
  const d = new Date(w.offset === undefined ? now - new Date(now).getTimezoneOffset() * 60_000 : now + w.offset * 1000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
export type Uv = 'uvLow' | 'uvMid' | 'uvHigh' | 'uvVery' | 'uvMax';
export const uvName = (n: number): Uv => (n < 2.5 ? 'uvLow' : n < 5.5 ? 'uvMid' : n < 7.5 ? 'uvHigh' : n < 10.5 ? 'uvVery' : 'uvMax');
/** The first of the coming hours in which it will more likely rain than not. */
export const rainAt = (w: Weather) => (w.hours ?? []).find((h) => (h.rain ?? 0) >= 50) ?? null;

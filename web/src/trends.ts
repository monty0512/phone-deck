import type { Quota } from '../../shared/types.ts';

/** How each AI limit has grown, as this panel saw it: the PC only knows how much is used right now. */
type Point = [at: number, percent: number];
const HOUR = 3_600_000, KEY = 'phonedeck-limits', most = 60;
const span = (label: string) => (label === 'session' ? 5 : label === 'month' ? 30 * 24 : 7 * 24) * HOUR;

/** The same limit of the same account, until it starts over: another account's starts over at another time. */
const keyOf = (tool: string, q: Quota) => `${tool}|${q.label}|${Math.round(q.resetsAt! / (HOUR / 6))}`;
const read = (): Record<string, Point[]> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; } };

export function withPoint(points: Point[], percent: number, now: number, length: number): Point[] {
  const last = points.at(-1);
  if (last && (now - last[0] < length / most || now <= last[0])) return points;
  return [...points.slice(1 - most), [now, percent]];
}
export function noteLimits(tool: string, quotas: Quota[], now: number) {
  const all = read();
  let changed = false;
  for (const key of Object.keys(all)) if (Number(key.split('|').at(-1)) * (HOUR / 6) < now - HOUR) { delete all[key]; changed = true; }
  for (const q of quotas) {
    if (q.resetsAt === null) continue;
    const key = keyOf(tool, q), was = Array.isArray(all[key]) ? all[key] : [], next = withPoint(was, q.percent, now, span(q.label));
    if (next !== was) { all[key] = next; changed = true; }
  }
  if (changed) try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode: only today's end is drawn */ }
}

/** From empty, when the limit started over, to now. `xs` goes from 0 to 1, where it starts over again. */
export function trendOf(q: Quota, points: Point[], now: number): { values: number[]; xs: number[] } {
  if (q.resetsAt === null) return { values: [0, 0], xs: [0, 1] };
  // The pace says when it started; without one, the length of that kind of limit does.
  const start = Math.min(now - 60_000, q.perHour ? now - (q.percent / q.perHour) * HOUR : q.resetsAt - span(q.label));
  // Within a limit the use only grows.
  const seen = points.filter(([at, p]) => at > start && at < now && p <= q.percent);
  const line: Point[] = [[start, 0], ...seen, [now, q.percent]];
  return { values: line.map(([, p]) => p), xs: line.map(([at]) => (at - start) / Math.max(1, q.resetsAt! - start)) };
}
export const limitTrend = (tool: string, q: Quota, now: number) => trendOf(q, q.resetsAt === null ? [] : read()[keyOf(tool, q)] ?? [], now);

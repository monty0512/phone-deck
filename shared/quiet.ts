/** Not to be disturbed: by hand for a while, or by itself. Alarms always sound. Watcher.java reads it the same way for what shows outside the panel. */
export interface Quiet {
  /** Until when, as the clock counts; 0 is off and -1 until it is taken off. */
  until: number;
  /** By itself: while a game runs, during a call, and between two hours of the night. */
  game: boolean; meeting: boolean; night: boolean;
  from: string; to: string;
  /** What still gets through. */
  calls: boolean; pc: boolean;
}
export const defaultQuiet = (): Quiet => ({ until: 0, game: false, meeting: false, night: false, from: '22:00', to: '07:00', calls: true, pc: true });
export const fullQuiet = (v: unknown): Quiet => ({ ...defaultQuiet(), ...(typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {}) });

const time = /^([01]\d|2[0-3]):[0-5]\d$/;
export function isQuiet(v: unknown): v is Quiet {
  if (typeof v !== 'object' || v === null) return false;
  const q = v as Record<string, unknown>;
  return Object.keys(q).length === 8 && Number.isFinite(q.until) && (q.until as number) >= -1 && ['game', 'meeting', 'night', 'calls', 'pc'].every((k) => typeof q[k] === 'boolean') && ['from', 'to'].every((k) => typeof q[k] === 'string' && time.test(q[k] as string));
}

export type Why = 'hand' | 'game' | 'meeting' | 'night' | '';
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
/** Why nothing should disturb now, or ''. */
export function quietNow(q: Quiet, at: Date, on: { game?: unknown; call?: unknown }): Why {
  if (q.until < 0 || q.until > at.getTime()) return 'hand';
  if (q.game && on.game) return 'game';
  if (q.meeting && on.call) return 'meeting';
  const now = at.getHours() * 60 + at.getMinutes(), a = minutes(q.from), b = minutes(q.to);
  return q.night && a !== b && (a < b ? now >= a && now < b : now >= a || now < b) ? 'night' : '';
}
/** Tomorrow, when the night of the schedule ends. */
export const tomorrow = (at: Date, to: string) => new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, Number(to.slice(0, 2)), Number(to.slice(3))).getTime();

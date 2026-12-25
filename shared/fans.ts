/** Teams and people someone follows. They are settings, so every device has the same ones and the backup carries them. Link.java checks them the same way. */
export interface Fan {
  /** league:team, as the source names them. */
  id: string; name: string; short: string;
  /** https picture, or ''. */
  logo: string; color: string;
  /** What it warns about: a while before, each goal and the end. */
  start: boolean; goals: boolean; end: boolean;
  /** Its matches are on the calendar: only after asking. */
  cal: boolean;
}
export const maxFans = 40;
export const leagueOf = (f: { id: string }) => f.id.slice(0, f.id.indexOf(':'));
export const teamOf = (f: { id: string }) => f.id.slice(f.id.indexOf(':') + 1);
const text = (v: unknown, max: number, min = 0) => typeof v === 'string' && v.length >= min && v.length <= max;
export function isFan(v: any): v is Fan {
  return typeof v === 'object' && v !== null && Object.keys(v).length === 9 && text(v.id, 120, 3) && /^[a-z0-9]{1,20}:./.test(v.id) && text(v.name, 80, 1) && text(v.short, 80)
    && text(v.logo, 400) && (v.logo === '' || v.logo.startsWith('https://')) && (v.color === '' || (typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color)))
    && ['start', 'goals', 'end', 'cal'].every((k) => typeof v[k] === 'boolean');
}
export const areFans = (v: unknown): v is Fan[] => Array.isArray(v) && v.length <= maxFans && v.every(isFan) && new Set(v.map((x) => x.id)).size === v.length;

/**
 * The clock app: cities, alarms, stopwatch and timers. It belongs to the phone, not to a PC, so it is kept there; inside the app Android
 * rings even with the app closed, and in a browser the page does it while it is open. Clock.java does the same as this: change them together.
 */
export const days = [1, 2, 3, 4, 5, 6, 0] as const;
/** `days` from 0, Sunday; none is once. `at`: when it rings next. */
export interface Alarm { id: string; time: string; days: number[]; name: string; on: boolean; at: number }
/** `end` while it goes; stopped, `left` is what it had. */
export interface Countdown { id: string; name: string; total: number; left: number; end: number | null }
/** `from` while it goes, and what it had before; the laps as the time each was marked at. */
export interface Stopwatch { from: number | null; kept: number; laps: number[] }
export interface Ring { id: string; kind: 'alarm' | 'timer' | /** Only said, without ringing: a match is about to start. */ 'match'; name: string; at: number }
export interface Clocks { cities: string[]; alarms: Alarm[]; timers: Countdown[]; watch: Stopwatch; /** Asked for ten minutes more. */ later: Ring[]; /** Sounding now. */ ringing: Ring[] }

export const most = 40, snooze = 10 * 60_000;
/** What was missed for longer than this no longer rings: the phone was off. */
export const stale = 15 * 60_000;
export const noClocks = (): Clocks => ({ cities: [], alarms: [], timers: [], watch: { from: null, kept: 0, laps: [] }, later: [], ringing: [] });

/** The next time it is that hour on one of those days, after `now`. */
export function nextAt(time: string, on: readonly number[], now: number): number {
  const [h, m] = time.split(':').map(Number), d = new Date(now);
  for (let i = 0; i <= 8; i++) {
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, h, m);
    if (at.getTime() > now && (!on.length || on.includes(at.getDay()))) return at.getTime();
  }
  return 0;
}

/** What is due: it starts ringing, an alarm of one day goes off, one of several waits for the next and a timer goes back to its start. */
export function due(c: Clocks, now: number): Clocks {
  const rings: Ring[] = [];
  const alarms = c.alarms.map((a) => {
    if (!a.on || a.at > now) return a;
    if (now - a.at < stale) rings.push({ id: a.id, kind: 'alarm', name: a.name, at: a.at });
    return a.days.length ? { ...a, at: nextAt(a.time, a.days, now) } : { ...a, on: false };
  });
  const timers = c.timers.map((t) => {
    if (t.end === null || t.end > now) return t;
    if (now - t.end < stale) rings.push({ id: t.id, kind: 'timer', name: t.name, at: t.end });
    return { ...t, end: null, left: t.total };
  });
  const later = c.later.filter((r) => { if (r.at > now) return true; if (now - r.at < stale) rings.push(r); return false; });
  if (!rings.length && later.length === c.later.length && alarms.every((a, i) => a === c.alarms[i]) && timers.every((t, i) => t === c.timers[i])) return c;
  return { ...c, alarms, timers, later, ringing: [...c.ringing.filter((r) => !rings.some((x) => x.id === r.id)), ...rings] };
}
/** Done with one that rings, or in ten minutes again. */
export function answer(c: Clocks, id: string, more: boolean, now: number): Clocks {
  const r = c.ringing.find((x) => x.id === id);
  return r ? { ...c, ringing: c.ringing.filter((x) => x !== r), later: more ? [...c.later.filter((x) => x.id !== id), { ...r, at: now + snooze }] : c.later } : c;
}
/** When something rings next, or 0. */
export const nextDue = (c: Clocks): number => { const all = [...c.alarms.filter((a) => a.on).map((a) => a.at), ...c.timers.flatMap((t) => t.end ?? []), ...c.later.map((r) => r.at)].filter(Boolean); return all.length ? Math.min(...all) : 0; };

/** What was kept, without anything that is not what it should be. */
export function readClocks(v: any): Clocks {
  const list = <X>(x: unknown, ok: (y: any) => boolean): X[] => (Array.isArray(x) ? x.filter((y) => y && ok(y)).slice(0, most) : []);
  const id = (x: any) => typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) && typeof x.name === 'string' && x.name.length <= 60;
  const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  const ring = (x: any) => id(x) && ['alarm', 'timer', 'match'].includes(x.kind) && n(x.at);
  const w = v?.watch;
  return {
    cities: list<string>(v?.cities, (x) => typeof x === 'string' && x.length < 60),
    alarms: list<Alarm>(v?.alarms, (x) => id(x) && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) && Array.isArray(x.days) && x.days.every((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) < 7) && typeof x.on === 'boolean' && n(x.at)),
    timers: list<Countdown>(v?.timers, (x) => id(x) && n(x.total) && n(x.left) && (x.end === null || n(x.end))),
    watch: w && n(w.kept) && (w.from === null || n(w.from)) && Array.isArray(w.laps) && w.laps.every(n) ? { from: w.from, kept: w.kept, laps: w.laps.slice(-500) } : noClocks().watch,
    later: list<Ring>(v?.later, ring), ringing: list<Ring>(v?.ringing, ring),
  };
}

// ---- Stopwatch ----

export const ran = (w: Stopwatch, now: number) => w.kept + (w.from === null ? 0 : Math.max(0, now - w.from));
/** Each lap by itself, the last one first, with the fastest and the slowest of those finished. */
export function lapsOf(w: Stopwatch, now: number): { n: number; time: number; mark: '' | 'best' | 'worst' }[] {
  const total = ran(w, now), done = w.laps.map((at, i) => at - (w.laps[i - 1] ?? 0)), best = Math.min(...done), worst = Math.max(...done);
  const list = done.map((time, i) => ({ n: i + 1, time, mark: done.length < 2 || best === worst ? '' as const : time === best ? 'best' as const : time === worst ? 'worst' as const : '' as const }));
  if (total > 0) list.push({ n: done.length + 1, time: total - (w.laps.at(-1) ?? 0), mark: '' });
  return list.reverse();
}
const two = (n: number) => String(n).padStart(2, '0');
/** 1:02:03, or 02:03; with `cents`, 02:03,45. */
export function said(ms: number, cents = ''): string {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), rest = `${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  return `${h ? `${h}:` : ''}${rest}${cents && cents + two(Math.floor(ms / 10) % 100)}`;
}

// ---- Cities ----

const places = `America/Bogota Bogotá|America/Mexico_City Ciudad de México|America/Lima Lima|America/Santiago Santiago de Chile|America/Argentina/Buenos_Aires Buenos Aires|America/Caracas Caracas|America/Guayaquil Quito, Guayaquil|America/La_Paz La Paz|America/Asuncion Asunción|America/Montevideo Montevideo|America/Panama Panamá|America/Costa_Rica San José|America/Guatemala Guatemala|America/El_Salvador San Salvador|America/Tegucigalpa Tegucigalpa|America/Managua Managua|America/Havana La Habana/Havana|America/Santo_Domingo Santo Domingo|America/Puerto_Rico San Juan|America/Sao_Paulo São Paulo, Río|America/New_York Nueva York, Miami/New York, Miami|America/Chicago Chicago, Houston|America/Denver Denver|America/Phoenix Phoenix|America/Los_Angeles Los Ángeles, San Francisco/Los Angeles, San Francisco|America/Toronto Toronto|America/Vancouver Vancouver|America/Anchorage Anchorage|Pacific/Honolulu Honolulu|Europe/Madrid Madrid, Barcelona|Atlantic/Canary Canarias/Canary Islands|Europe/Lisbon Lisboa/Lisbon|Europe/London Londres/London|Europe/Dublin Dublín/Dublin|Europe/Paris París/Paris|Europe/Brussels Bruselas/Brussels|Europe/Amsterdam Ámsterdam/Amsterdam|Europe/Berlin Berlín/Berlin|Europe/Zurich Zúrich/Zurich|Europe/Rome Roma, Milán/Rome, Milan|Europe/Vienna Viena/Vienna|Europe/Prague Praga/Prague|Europe/Warsaw Varsovia/Warsaw|Europe/Stockholm Estocolmo/Stockholm|Europe/Oslo Oslo|Europe/Copenhagen Copenhague/Copenhagen|Europe/Helsinki Helsinki|Europe/Athens Atenas/Athens|Europe/Bucharest Bucarest/Bucharest|Europe/Kiev Kiev/Kyiv|Europe/Istanbul Estambul/Istanbul|Europe/Moscow Moscú/Moscow|Africa/Casablanca Casablanca|Africa/Cairo El Cairo/Cairo|Africa/Lagos Lagos|Africa/Nairobi Nairobi|Africa/Johannesburg Johannesburgo/Johannesburg|Asia/Jerusalem Jerusalén/Jerusalem|Asia/Riyadh Riad/Riyadh|Asia/Dubai Dubái/Dubai|Asia/Tehran Teherán/Tehran|Asia/Karachi Karachi|Asia/Kolkata Nueva Delhi, Bombay/New Delhi, Mumbai|Asia/Dhaka Daca/Dhaka|Asia/Bangkok Bangkok|Asia/Jakarta Yakarta/Jakarta|Asia/Singapore Singapur/Singapore|Asia/Hong_Kong Hong Kong|Asia/Shanghai Pekín, Shanghái/Beijing, Shanghai|Asia/Taipei Taipéi/Taipei|Asia/Manila Manila|Asia/Seoul Seúl/Seoul|Asia/Tokyo Tokio/Tokyo|Australia/Perth Perth|Australia/Sydney Sídney, Melbourne/Sydney, Melbourne|Pacific/Auckland Auckland`;
export interface City { zone: string; es: string; en: string }
export const cities: City[] = places.split('|').map((line) => { const at = line.indexOf(' '), [es, en = es] = line.slice(at + 1).split('/'); return { zone: line.slice(0, at), es, en }; });
export const cityName = (zone: string, lang: string): string => cities.find((c) => c.zone === zone)?.[lang === 'es' ? 'es' : 'en'] ?? zone.split('/').at(-1)!.replace(/_/g, ' ');
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** The cities whose name begins like that; any other zone there is comes after them. */
export function findCities(query: string, lang: string, every: readonly string[] = []): string[] {
  const q = plain(query.trim()), hit = (name: string) => plain(name).split(/[\s,]+/).some((_, i, all) => all.slice(i).join(' ').startsWith(q));
  const known = cities.filter((c) => !q || hit(c.es) || hit(c.en)).sort((a, b) => (lang === 'es' ? a.es.localeCompare(b.es) : a.en.localeCompare(b.en))).map((c) => c.zone);
  return q ? [...known, ...every.filter((z) => z.includes('/') && !known.includes(z) && hit(cityName(z, 'en')))].slice(0, 40) : known;
}
/** Minutes that zone is ahead of this one, and whether it is another day there. */
export function apart(zone: string, now: number, here?: string): { minutes: number; day: -1 | 0 | 1 } {
  const wall = (z?: string) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
    return { at: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute), day: Date.UTC(p.year, p.month - 1, p.day) };
  };
  const a = wall(zone), b = wall(here);
  return { minutes: Math.round((a.at - b.at) / 60_000), day: Math.sign(a.day - b.day) as -1 | 0 | 1 };
}

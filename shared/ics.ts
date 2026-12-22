/**
 * Reads iCal (.ics) calendars: events, repeating events, time zones and video call links. Read-only.
 * Plain code with no Node in it, so a panel can also read a calendar the phone downloaded.
 */
import type { CalendarEvent } from './types.ts';

/** A short name for one occurrence of an event, the same every time it is read. */
function eventId(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
}

const DAY = 86_400_000;

// ---- Reading the file ----

interface Prop { name: string; params: Record<string, string>; value: string }
export type Component = Map<string, Prop[]>;

/** The VEVENT blocks, each as its properties by name. Alarms and other blocks inside an event are skipped. */
export function parseIcs(text: string): Component[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events: Component[] = [];
  let current: Component | null = null;
  let depth = 0;
  for (const line of lines) {
    const p = readLine(line);
    if (!p) continue;
    if (p.name === 'BEGIN') {
      if (p.value.toUpperCase() === 'VEVENT' && !current) { current = new Map(); depth = 0; } else if (current) depth++;
      continue;
    }
    if (p.name === 'END') {
      if (current && depth > 0) depth--;
      else if (current && p.value.toUpperCase() === 'VEVENT') { events.push(current); current = null; }
      continue;
    }
    if (current && depth === 0) current.set(p.name, [...(current.get(p.name) ?? []), p]);
  }
  return events;
}

function readLine(line: string): Prop | null {
  // The value starts at the first colon that is not inside a quoted parameter.
  let quoted = false, at = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ':' && !quoted) { at = i; break; }
  }
  if (at < 1) return null;
  const [name, ...rest] = line.slice(0, at).split(';');
  const params: Record<string, string> = {};
  for (const r of rest) {
    const eq = r.indexOf('=');
    if (eq > 0) params[r.slice(0, eq).toUpperCase()] = r.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: line.slice(at + 1) };
}

const text = (v: string) => v.replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
const first = (c: Component, name: string) => c.get(name)?.[0];

// ---- Times ----

/** A wall-clock time; `zone` is '' for the PC's own time, 'UTC', or a time zone name. */
interface Wall { y: number; m: number; d: number; h: number; mi: number; s: number; zone: string; date: boolean }

const formats = new Map<string, Intl.DateTimeFormat | null>();
function formatter(zone: string): Intl.DateTimeFormat | null {
  if (!formats.has(zone)) {
    try {
      formats.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
    } catch { formats.set(zone, null); }
  }
  return formats.get(zone)!;
}

/** Outlook names its time zones the Windows way; the most used ones, as the rest of the world names them. */
const windowsZones: Record<string, string> = {
  'SA Pacific Standard Time': 'America/Bogota', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles', 'Central Standard Time (Mexico)': 'America/Mexico_City',
  'Venezuela Standard Time': 'America/Caracas', 'SA Western Standard Time': 'America/La_Paz', 'Pacific SA Standard Time': 'America/Santiago',
  'Argentina Standard Time': 'America/Argentina/Buenos_Aires', 'E. South America Standard Time': 'America/Sao_Paulo', 'SA Eastern Standard Time': 'America/Cayenne',
  'Central America Standard Time': 'America/Guatemala', 'Atlantic Standard Time': 'America/Halifax', 'Peru Standard Time': 'America/Lima',
  'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest', 'Central European Standard Time': 'Europe/Warsaw',
  'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev', 'GTB Standard Time': 'Europe/Bucharest', 'Russian Standard Time': 'Europe/Moscow',
  'Turkey Standard Time': 'Europe/Istanbul', 'Israel Standard Time': 'Asia/Jerusalem', 'Arabian Standard Time': 'Asia/Dubai', 'India Standard Time': 'Asia/Kolkata',
  'China Standard Time': 'Asia/Shanghai', 'Tokyo Standard Time': 'Asia/Tokyo', 'Korea Standard Time': 'Asia/Seoul', 'Singapore Standard Time': 'Asia/Singapore',
  'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland', 'UTC': 'UTC', 'Coordinated Universal Time': 'UTC',
};

function zoneOf(tzid: string | undefined): string {
  if (!tzid) return '';
  if (windowsZones[tzid]) return windowsZones[tzid];
  if (formatter(tzid)) return tzid;
  // Names like /mozilla.org/20050126_1/Europe/Berlin end with the real one.
  const tail = tzid.match(/([A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_+-]+)?)$/)?.[1];
  return tail && formatter(tail) ? tail : '';
}

function readTime(p: Prop | undefined): Wall | null {
  if (!p) return null;
  const v = p.value.trim().split(',')[0];
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const date = !m[4];
  return { y: +m[1], m: +m[2], d: +m[3], h: date ? 0 : +m[4], mi: date ? 0 : +m[5], s: date ? 0 : +(m[6] ?? 0), zone: m[7] ? 'UTC' : date ? '' : zoneOf(p.params.TZID), date };
}

/** Every value of a property that may repeat and hold lists, like EXDATE. */
function readTimes(c: Component, name: string): Wall[] {
  return (c.get(name) ?? []).flatMap((p) => p.value.split(',').map((v) => readTime({ ...p, value: v }))).filter((w): w is Wall => w !== null);
}

/** The instant a wall-clock time means. */
export function instant(w: Wall): number {
  const asUtc = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s);
  if (w.zone === 'UTC') return asUtc;
  if (!w.zone) return new Date(w.y, w.m - 1, w.d, w.h, w.mi, w.s).getTime();
  const f = formatter(w.zone)!;
  const offset = (t: number) => {
    const n: Record<string, number> = {};
    for (const part of f.formatToParts(t)) if (part.type !== 'literal') n[part.type] = +part.value;
    return Date.UTC(n.year, n.month - 1, n.day, n.hour, n.minute, n.second) - t;
  };
  // Twice, so a time near a daylight-saving change lands on the right side of it.
  let t = asUtc - offset(asUtc);
  t = asUtc - offset(t);
  return t;
}

/** Wall-clock arithmetic: the fields of `w` moved by whole days, months or years, as if there were no time zones. */
function shift(w: Wall, days: number, months = 0): Wall {
  const d = new Date(Date.UTC(w.y, w.m - 1 + months, w.d + days, w.h, w.mi, w.s));
  return { ...w, y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
const weekday = (w: Wall) => new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay();
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const sameDay = (a: Wall, b: Wall) => a.y === b.y && a.m === b.m && a.d === b.d;

function readDuration(v: string): number {
  const m = v.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const ms = ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 24 * 3600 + +(m[4] ?? 0) * 3600 + +(m[5] ?? 0) * 60 + +(m[6] ?? 0)) * 1000;
  return m[1] === '-' ? -ms : ms;
}

// ---- Repeating events ----

const dayNames = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/**
 * The starts of a repeating event that fall before `until`, as wall-clock times.
 * Covers what calendar apps write: daily, weekly on chosen days, monthly by day or by "second Tuesday", and yearly.
 */
function repeat(start: Wall, rule: string, from: number, until: number, limit = 5000): Wall[] {
  const r: Record<string, string> = {};
  for (const part of rule.split(';')) { const [k, v] = part.split('='); if (k && v) r[k.toUpperCase()] = v.toUpperCase(); }
  const step = Math.max(1, Number.parseInt(r.INTERVAL ?? '1', 10) || 1);
  const count = r.COUNT ? Number.parseInt(r.COUNT, 10) : Infinity;
  const endWall = r.UNTIL ? readTime({ name: 'UNTIL', params: {}, value: r.UNTIL }) : null;
  // A date-only UNTIL includes that whole day.
  const end = Math.min(until, endWall ? (endWall.date ? instant({ ...shift(endWall, 1), zone: start.zone }) - 1 : instant(endWall.zone ? endWall : { ...endWall, zone: start.zone })) : Infinity);
  const byDay = (r.BYDAY ?? '').split(',').filter(Boolean).map((x) => ({ n: Number.parseInt(x.slice(0, -2), 10) || 0, day: dayNames.indexOf(x.slice(-2)) })).filter((x) => x.day >= 0);
  const byMonthDay = (r.BYMONTHDAY ?? '').split(',').filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n !== 0 && Math.abs(n) <= 31);
  const weekStart = Math.max(0, dayNames.indexOf(r.WKST ?? 'MO'));

  const out: Wall[] = [];
  const begin = instant(start);
  let made = 0;
  const offer = (w: Wall): boolean => {
    if (made >= count) return false;
    const t = instant(w);
    if (t > end) return false;
    if (t >= begin) { made++; if (t >= from - 40 * DAY) out.push(w); }
    return out.length < limit;
  };

  // Without a count, the rounds before the window can be skipped: an event repeating daily since years ago starts near now.
  const periodDays = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[r.FREQ] ?? 0;
  const skipTo = count === Infinity && periodDays ? Math.max(0, Math.floor((from - begin) / DAY / (periodDays * step)) - 2) : 0;
  for (let i = skipTo; i < skipTo + limit; i++) {
    let more = true;
    if (r.FREQ === 'DAILY') more = offer(shift(start, i * step));
    else if (r.FREQ === 'WEEKLY') {
      if (!byDay.length) more = offer(shift(start, i * step * 7));
      else {
        const back = (weekday(start) - weekStart + 7) % 7;
        const week = shift(start, i * step * 7 - back);
        const days = byDay.map((b) => (b.day - weekStart + 7) % 7).sort((a, b) => a - b);
        for (const d of days) if (!(more = offer(shift(week, d)))) break;
      }
    } else if (r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') {
      const months = r.FREQ === 'MONTHLY' ? i * step : i * step * 12;
      const base = { ...start, ...(() => { const d = new Date(Date.UTC(start.y, start.m - 1 + months, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 }; })() };
      const length = daysIn(base.y, base.m);
      let days: number[];
      if (byDay.length) {
        days = [];
        for (const b of byDay) {
          const all: number[] = [];
          for (let d = 1; d <= length; d++) if (weekday({ ...base, d }) === b.day) all.push(d);
          if (b.n === 0) days.push(...all); else { const pick = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (pick) days.push(pick); }
        }
      } else if (byMonthDay.length) days = byMonthDay.map((n) => (n > 0 ? n : length + n + 1));
      else days = [start.d];
      // A day the month does not have, like the 31st of April, is skipped, as calendar apps do.
      for (const d of [...new Set(days)].filter((d) => d >= 1 && d <= length).sort((a, b) => a - b)) if (!(more = offer({ ...base, d }))) break;
    } else { offer(start); more = false; }
    if (!more || made >= count) break;
    // Past the end of the window: the next round can only be later.
    if (r.FREQ === 'DAILY' && instant(shift(start, (i + 1) * step)) > end) break;
  }
  return out;
}

// ---- Video call links ----

const callHosts = /^(?:meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|(?:[\w-]+\.)*zoom\.us|(?:[\w-]+\.)*webex\.com|whereby\.com|meet\.jit\.si)$/i;

/** The first Meet, Teams, Zoom, Webex, Whereby or Jitsi link in the event, or ''. */
export function callLink(c: Component): string {
  for (const name of ['X-GOOGLE-CONFERENCE', 'X-MICROSOFT-SKYPETEAMSMEETINGURL', 'URL', 'LOCATION', 'DESCRIPTION']) {
    for (const p of c.get(name) ?? []) {
      for (const m of text(p.value).matchAll(/https:\/\/[^\s<>"'\\)]+/g)) {
        try {
          const u = new URL(m[0].replace(/[.,;]+$/, ''));
          if (callHosts.test(u.hostname)) return u.href;
        } catch { /* not a link */ }
      }
    }
  }
  return '';
}

// ---- Events in a window of time ----

export interface Expanded extends CalendarEvent { link: string }

/** The events of one feed between `from` and `to`, with repeats spread out and exceptions applied. */
export function expand(feed: string, events: Component[], from: number, to: number): Expanded[] {
  const out: Expanded[] = [];
  // Changed copies of single repeats, by event and the start they replace.
  const moved = new Map<string, Set<number>>();
  for (const c of events) {
    const uid = first(c, 'UID')?.value ?? '';
    const rid = readTime(first(c, 'RECURRENCE-ID'));
    if (uid && rid) {
      const start = readTime(first(c, 'DTSTART'));
      moved.set(uid, (moved.get(uid) ?? new Set()).add(instant(rid.zone || rid.date ? rid : { ...rid, zone: start?.zone ?? '' })));
    }
  }

  for (const c of events) {
    if (first(c, 'STATUS')?.value.toUpperCase() === 'CANCELLED') continue;
    const start = readTime(first(c, 'DTSTART'));
    if (!start) continue;
    const uid = first(c, 'UID')?.value ?? '';
    const endWall = readTime(first(c, 'DTEND'));
    const durationProp = first(c, 'DURATION');
    const length = endWall ? instant(endWall.zone || endWall.date ? endWall : { ...endWall, zone: start.zone }) - instant(start)
      : durationProp ? readDuration(durationProp.value) : start.date ? DAY : 0;
    const title = text(first(c, 'SUMMARY')?.value ?? '').trim().slice(0, 200);
    const link = callLink(c);
    const rule = first(c, 'RRULE')?.value;
    const isCopy = !!first(c, 'RECURRENCE-ID');

    let starts: Wall[];
    if (rule && !isCopy) {
      const skip = readTimes(c, 'EXDATE');
      const replaced = moved.get(uid) ?? new Set<number>();
      starts = repeat(start, rule, from, to).filter((w) => {
        if (skip.some((x) => (x.date || start.date ? sameDay(x, w) : instant(x.zone ? x : { ...x, zone: start.zone }) === instant(w)))) return false;
        return !replaced.has(instant(w));
      });
      for (const extra of readTimes(c, 'RDATE')) starts.push(extra.zone || extra.date ? extra : { ...extra, zone: start.zone });
    } else starts = [start];

    for (const w of starts) {
      const t = instant(w);
      // All-day lengths are counted in days, so a daylight-saving change in between does not move the end.
      const end = start.date ? instant(shift(w, Math.max(1, Math.round(length / DAY)))) : t + Math.max(0, length);
      if (end <= from || t >= to) continue;
      out.push({
        id: eventId(`${feed}\n${uid}\n${t}`),
        cal: feed, title, start: t, end: Math.max(end, t), allDay: start.date, join: link !== '', link,
      });
    }
  }
  return out;
}

/** What a phone sends: its calendars as downloaded, for the panel to read here. */
export interface IcsSource {
  calendars: { id: string; name: string; color: string }[];
  files: Record<string, string>;
  weekStart: 0 | 1;
  join: boolean;
}

/** The panel's calendar from downloaded files: two months back to six ahead, like an installed Phone Deck keeps. */
export function viewOf(src: IcsSource, now = new Date()): { calendars: IcsSource['calendars']; events: Expanded[]; weekStart: 0 | 1 } {
  const from = new Date(now.getFullYear(), now.getMonth() - 2, 1).getTime();
  const to = new Date(now.getFullYear(), now.getMonth() + 7, 1).getTime();
  const all = src.calendars.flatMap((c) => { try { return expand(c.id, parseIcs(src.files[c.id] ?? ''), from, to); } catch { return []; } });
  all.sort((a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay));
  const events = all.slice(0, 4000).map((e) => (src.join ? e : { ...e, join: false, link: '' }));
  return { calendars: src.calendars, events, weekStart: src.weekStart };
}

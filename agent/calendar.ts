/** Keeps the iCal calendars of an installed Phone Deck up to date. The reading itself is in shared/ics.ts. */
import { expand, parseIcs, type Component, type Expanded } from '../shared/ics.ts';
import type { CalendarFeed, CalendarSettings, CalendarView, FeedStatus } from '../shared/types.ts';

export { callLink, expand, instant, parseIcs, type Expanded } from '../shared/ics.ts';

// ---- Keeping the calendars up to date ----

const EVERY = 15 * 60_000;
const MAX_BYTES = 15_000_000;

/** Downloads each feed every 15 minutes while someone looks at a panel, and keeps the events of a few months around now. */
export class Calendars {
  private files = new Map<string, Component[]>();
  private status: Record<string, FeedStatus> = {};
  private events: Expanded[] = [];
  private timer: NodeJS.Timeout | null = null;
  private busy = false;
  private due = 0;

  private readonly settings: () => CalendarSettings;
  private readonly wanted: () => boolean;
  private readonly changed: () => void;
  private readonly download: (url: string) => Promise<string>;

  constructor(settings: () => CalendarSettings, wanted: () => boolean, changed: () => void, download: (url: string) => Promise<string> = fetchIcs) {
    this.settings = settings;
    this.wanted = wanted;
    this.changed = changed;
    this.download = download;
  }

  start(): void {
    this.timer ??= setInterval(() => void this.tick(), 30_000).unref();
    void this.tick();
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /** After the feeds change in Settings: reads the new ones now and forgets the removed ones. */
  reload(): void {
    const ids = new Set(this.settings().feeds.map((f) => f.id));
    for (const id of [...this.files.keys()]) if (!ids.has(id)) this.files.delete(id);
    for (const id of Object.keys(this.status)) if (!ids.has(id)) delete this.status[id];
    this.due = 0;
    this.spread();
    void this.tick(true);
  }

  feeds(): Record<string, FeedStatus> { return { ...this.status }; }

  view(): CalendarView {
    const s = this.settings();
    return {
      calendars: s.feeds.map(({ id, name, color }) => ({ id, name, color })),
      events: this.events.map(({ link, ...e }) => (s.join ? e : { ...e, join: false })),
      weekStart: s.weekStart,
    };
  }

  /** The video call link of an event the panel shows, if joining is allowed. */
  link(id: string): string {
    if (!this.settings().join) return '';
    return this.events.find((e) => e.id === id)?.link ?? '';
  }

  async tick(force = false): Promise<void> {
    const feeds = this.settings().feeds;
    if (this.busy || !feeds.length || (!force && (!this.wanted() || Date.now() < this.due))) return;
    this.busy = true;
    this.due = Date.now() + EVERY;
    try {
      await Promise.all(feeds.map(async (f) => {
        try {
          const body = await this.download(f.url);
          if (!/BEGIN:VCALENDAR/i.test(body.slice(0, 2000))) throw new Error('not-ics');
          const events = parseIcs(body);
          this.files.set(f.id, events);
          this.status[f.id] = { at: Date.now(), error: '', events: events.length };
        } catch (e) {
          const was = this.status[f.id];
          this.status[f.id] = { at: was?.at ?? 0, error: e instanceof Error && /^(not-ics|http-\d+|too-big)$/.test(e.message) ? e.message : 'network', events: was?.events ?? 0 };
        }
      }));
      this.spread();
    } finally { this.busy = false; }
  }

  /** Spreads the repeats over two months back and six ahead, so the panel can move between months. */
  private spread(): void {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth() - 2, 1).getTime();
    const to = new Date(now.getFullYear(), now.getMonth() + 7, 1).getTime();
    const feeds = this.settings().feeds;
    const all = feeds.flatMap((f) => expand(f.id, this.files.get(f.id) ?? [], from, to));
    all.sort((a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay));
    const next = all.slice(0, 4000);
    if (JSON.stringify(next) !== JSON.stringify(this.events)) { this.events = next; this.changed(); }
  }
}

/** webcal:// is the same address over https. */
export function feedUrl(url: string): string { return url.replace(/^webcal:\/\//i, 'https://'); }

async function fetchIcs(url: string): Promise<string> {
  const res = await fetch(feedUrl(url), { signal: AbortSignal.timeout(30_000), headers: { Accept: 'text/calendar, */*' } });
  if (!res.ok) throw new Error(`http-${res.status}`);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('too-big');
  const body = await res.text();
  if (body.length > MAX_BYTES) throw new Error('too-big');
  return body;
}

// ---- Checking what Settings sends ----

export const defaultCalendar = (): CalendarSettings => ({ feeds: [], weekStart: 1, join: true });

const isFeed = (f: unknown): f is CalendarFeed => {
  const x = f as CalendarFeed;
  return typeof x === 'object' && x !== null && Object.keys(x).length === 4
    && typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id)
    && typeof x.name === 'string' && x.name.trim().length > 0 && x.name.length <= 40
    && typeof x.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color)
    && typeof x.url === 'string' && x.url.length <= 2000 && /^(https?|webcal):\/\/[^\s]+$/i.test(x.url) && URL.canParse(feedUrl(x.url));
};

/** The calendar settings if they are valid, or null. */
export function readCalendar(v: unknown): CalendarSettings | null {
  const c = v as CalendarSettings;
  if (typeof c !== 'object' || c === null || Object.keys(c).length !== 3) return null;
  if (!Array.isArray(c.feeds) || c.feeds.length > 20 || !c.feeds.every(isFeed) || new Set(c.feeds.map((f) => f.id)).size !== c.feeds.length) return null;
  if (c.weekStart !== 0 && c.weekStart !== 1) return null;
  if (typeof c.join !== 'boolean') return null;
  return { feeds: c.feeds.map((f) => ({ id: f.id, name: f.name.trim(), color: f.color.toLowerCase(), url: f.url.trim() })), weekStart: c.weekStart, join: c.join };
}

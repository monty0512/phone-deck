import type { Page } from '../../shared/layout.ts';
import { repeats, type AiState, type CalendarView, type PanelGroup, type Settings, type Snapshot } from '../../shared/types.ts';
import { viewOf, type IcsSource } from '../../shared/ics.ts';
import { api, ApiError } from './api.ts';
import type { Notice } from '../../shared/notices.ts';
import type { Note, Timer } from '../../shared/desk.ts';
import type { Profiles } from '../../shared/profiles.ts';

/** Video call links of the events shown, when the calendars come from a phone: the phone checks each before the PC opens it. */
export const joinLinks = new Map<string, string>();
import type { History } from './layout.ts';

const push = (list: number[], v: number) => [...list, v].slice(-60);

/** Everything the PC sends while a page is open. */
/** Two things with one id would stop the whole panel; the first one stays. */
const once = <X extends { id: string }>(list: X[]): X[] => list.filter((x, i) => list.findIndex((y) => y.id === x.id) === i);

export class Live {
  settings = $state.raw<Settings | null>(null);
  pages = $state.raw<Page[]>([]);
  groups = $state.raw<PanelGroup[]>([]);
  ai = $state.raw<AiState | null>(null);
  calendar = $state.raw<CalendarView | null>(null);
  snap = $state.raw<Snapshot | null>(null);
  history = $state.raw<History>({ cpu: [], gpu: [], mem: [], down: [], up: [] });
  received = $state(0);
  /** Messages from the PC's chat apps, newest first. */
  notices = $state.raw<Notice[]>([]);
  timer = $state.raw<Timer | null>(null);
  notes = $state.raw<Note[]>([]);
  profiles = $state.raw<Profiles>({ list: [], active: null, before: null });
  private source: EventSource | null = null;
  private readonly url: string;
  private readonly refused: () => void;

  constructor(url: string, refused: () => void = () => {}) {
    this.url = url;
    this.refused = refused;
  }

  connect(): void {
    this.source?.close();
    const es = (this.source = new EventSource(this.url));
    const on = (name: string, f: (data: any) => void) => es.addEventListener(name, (e) => f(JSON.parse(e.data)));
    on('settings', (v) => { this.settings = v; });
    on('pages', (v: Page[]) => { this.pages = once(v); });
    on('buttons', (v: PanelGroup[]) => { this.groups = once(v).map((g) => ({ ...g, buttons: once(g.buttons) })); });
    on('ai', (v) => { this.ai = v; });
    on('calendar', (v) => { this.calendar = v; });
    on('ics', (src: IcsSource) => {
      const { calendars, events, weekStart } = viewOf(src);
      joinLinks.clear();
      for (const e of events) if (e.link) joinLinks.set(e.id, e.link);
      this.calendar = { calendars, weekStart, events: events.map(({ link: _, ...e }) => e) };
    });
    on('pomodoro', () => { dispatchEvent(new Event('pomodoro')); });
    on('timer', (v) => { this.timer = v; });
    on('notes', (v) => { this.notes = v; });
    on('profiles', (v) => { this.profiles = v; });
    on('notice', (n: Notice) => { this.notices = [n, ...this.notices.filter((x) => x.id !== n.id)].slice(0, 5); });
    on('snapshot', (s: Snapshot) => {
      const h = this.history;
      // PowerShell may write "nothing" as {}.
      if (s.media) {
        if (typeof s.media.shuffle !== 'boolean') s.media.shuffle = null;
        if (!repeats.includes(s.media.repeat!)) s.media.repeat = null;
      }
      this.snap = s;
      this.received = Date.now();
      this.history = {
        cpu: push(h.cpu, s.cpu.pct), mem: push(h.mem, s.mem.total ? (s.mem.used / s.mem.total) * 100 : 0), gpu: s.gpu ? push(h.gpu, s.gpu.pct ?? 0) : h.gpu,
        down: s.net ? push(h.down, s.net.down) : h.down, up: s.net ? push(h.up, s.net.up) : h.up,
      };
    });
    es.onerror = async () => {
      if (this.source !== es) return;
      es.close();
      // The stream cannot say why it failed, so ask: a removed device has to pair again.
      const status = await api('GET', '/api/ping').then(() => 0, (e) => (e instanceof ApiError ? e.status : 0));
      if (this.source !== es) return;
      if (status === 401) this.refused();
      else setTimeout(() => { if (this.source === es) this.connect(); }, 2000);
    };
  }

  /** Starts again with another PC: nothing of the one before may stay on screen. */
  reset(): void {
    this.close();
    this.snap = null;
    this.ai = null;
    this.timer = null;
    this.notices = [];
    this.received = 0;
    this.history = { cpu: [], gpu: [], mem: [], down: [], up: [] };
    this.profiles = { list: [], active: null, before: null };
    this.connect();
  }

  close(): void {
    this.source?.close();
    this.source = null;
  }
}

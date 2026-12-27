import { finePages, type Cells, type Form, type Page } from '../../shared/layout.ts';
import { fitPages } from './cells.ts';
import { repeats, type AiState, type CalendarView, type PanelGroup, type Settings, type Snapshot } from '../../shared/types.ts';
import { viewOf, type IcsSource } from '../../shared/ics.ts';
import { answerWith, api, ApiError } from './api.ts';
import { isCall, type Notice } from '../../shared/notices.ts';
import type { Note, Timer } from '../../shared/desk.ts';
import { oneEach } from './teams.ts';
import type { Profiles } from '../../shared/profiles.ts';

/** Video call links of the events shown, when the calendars come from a phone: the phone checks each before the PC opens it. */
export const joinLinks = new Map<string, string>();
import type { History } from './layout.ts';

const push = (list: number[], v: number) => [...list, v].slice(-60);

export interface SampleState { design: string; designs: { id: string; name: string; system: string; own: boolean }[]; pc: string; /** `at`: when it last told its apps, 0 if never. */ pcs: { id: string; name: string; system: string; at: number }[] }

/** Everything the PC sends while a page is open. */
/** Two things with one id would stop the whole panel; the first one stays. */
const once = <X extends { id: string }>(list: X[]): X[] => list.filter((x, i) => list.findIndex((y) => y.id === x.id) === i);

export class Live {
  settings = $state.raw<Settings | null>(null);
  /** The pages as they are kept, and the grid of the screen that shows them. */
  kept = $state.raw<Page[]>([]);
  grid = $state.raw<{ form: Form; cells: Cells } | null>(null);
  /** The pages in the cells of this screen. */
  pages = $derived(this.grid ? fitPages(this.kept, this.grid.form, this.grid.cells) : this.kept);
  groups = $state.raw<PanelGroup[]>([]);
  ai = $state.raw<AiState | null>(null);
  calendar = $state.raw<CalendarView | null>(null);
  snap = $state.raw<Snapshot | null>(null);
  history = $state.raw<History>({ cpu: [], gpu: [], mem: [], down: [], up: [], fps: [] });
  received = $state(0);
  /** Messages from the PC's chat apps, newest first. */
  notices = $state.raw<Notice[]>([]);
  /** Nothing is to disturb: what the apps announce stays on the PC. */
  hush = false;
  /** A call only its notice tells of. */
  calls = $state.raw<Notice | null>(null);
  timer = $state.raw<Timer | null>(null);
  notes = $state.raw<Note[]>([]);
  profiles = $state.raw<Profiles>({ list: [], active: null, before: null });
  /** Set while the panel is changed on the phone without any PC: everything it shows is made up. */
  sample = $state.raw<SampleState | null>(null);
  private beat: ReturnType<typeof setInterval> | undefined;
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
    // Without a PC only the design is real; what else may arrive belongs to a PC that is not on screen.
    const real = ['settings', 'pages', 'buttons', 'sample'];
    const on = (name: string, f: (data: any) => void) => es.addEventListener(name, (e) => { if (!this.sample || real.includes(name)) f(JSON.parse(e.data)); });
    on('sample', (v: SampleState) => { const first = !this.sample; this.sample = v; if (first) void this.pretend(); });
    on('settings', (v) => { this.settings = v.fans ? { ...v, fans: oneEach(v.fans) } : v; });
    on('pages', (v: Page[]) => { this.kept = once(finePages(v)); });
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
    on('notice', (n: Notice) => { if (isCall(n)) { this.calls = n; return; } if (this.hush) return; this.notices = [n, ...this.notices.filter((x) => x.id !== n.id)].slice(0, 5); });
    on('snapshot', (s: Snapshot) => this.take(s));
    // The PC is busy with something it was asked for, and still there.
    on('alive', () => { if (this.received) this.received = Date.now(); });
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

  /** One reading from the PC. */
  private take(s: Snapshot): void {
    const h = this.history;
    // PowerShell may write "nothing" as {}.
    if (s.media) {
      if (typeof s.media.shuffle !== 'boolean') s.media.shuffle = null;
      if (!repeats.includes(s.media.repeat!)) s.media.repeat = null;
    }
    const same = s.game?.id === this.snap?.game?.id;
    this.snap = s;
    this.received = Date.now();
    this.history = {
      cpu: push(h.cpu, s.cpu.pct), mem: push(h.mem, s.mem.total ? (s.mem.used / s.mem.total) * 100 : 0), gpu: s.gpu ? push(h.gpu, s.gpu.pct ?? 0) : h.gpu,
      down: s.net ? push(h.down, s.net.down) : h.down, up: s.net ? push(h.up, s.net.up) : h.up,
      fps: !s.game ? [] : [...(same ? h.fps : []), ...(s.fps?.value != null ? [s.fps.value] : [])].slice(-180),
    };
  }

  /** Fills the panel with an invented PC, in the language of the settings. */
  private async pretend(): Promise<void> {
    const { invent } = await import('./sample.ts');
    let lang = '', made: ReturnType<typeof invent>;
    const step = () => {
      const now = this.settings?.lang ?? 'en';
      if (now !== lang) {
        lang = now; made = invent(now);
        answerWith(made.answer);
        this.ai = made.ai; this.calendar = made.calendar; this.profiles = made.profiles; this.notes = made.notes;
      }
      this.take(made.snapshot());
    };
    clearInterval(this.beat);
    for (let i = 0; i < 40; i++) step();
    this.beat = setInterval(step, 1000);
  }

  /** Starts again with another PC: nothing of the one before may stay on screen. */
  reset(): void {
    this.close();
    this.snap = null;
    this.ai = null;
    this.timer = null;
    this.notices = [];
    this.calls = null;
    this.received = 0;
    this.history = { cpu: [], gpu: [], mem: [], down: [], up: [], fps: [] };
    this.profiles = { list: [], active: null, before: null };
    this.connect();
  }

  close(): void {
    this.source?.close();
    this.source = null;
    clearInterval(this.beat);
    if (this.sample) answerWith(null);
    this.sample = null;
  }
}

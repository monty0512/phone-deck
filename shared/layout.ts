/** Which widgets go where. The visual editor changes it, the agent keeps it and the panel draws it. */
export const widgetTypes = [
  'clock', 'weather', 'media', 'pomodoro', 'note', 'machine', 'calendar',
  'cpu', 'gpu', 'mem', 'net', 'ping', 'disk', 'cpuChart', 'gpuChart', 'memDetail', 'netChart', 'disks', 'procs', 'tasks', 'market',
  'button', 'buttons', 'mixer', 'obs', 'system', 'profiles', 'screens', 'windows', 'timer', 'clipboard', 'files', 'notes',
  'claude', 'copilot', 'codex', 'github', 'agents', 'ask', 'usage',
  'game', 'games', 'discord', 'micMeter', 'visualizer', 'chat',
  'speed', 'status', 'news', 'parcels', 'sports', 'home', 'translator', 'frame', 'capture', 'meeting',
  'computers', 'lyrics', 'stack',
  'now', 'glance', 'vitals', 'player', 'config',
  'volume', 'mic', 'output', 'lock', 'temp', 'app', 'knob',
] as const;
export type WidgetType = (typeof widgetTypes)[number];
export type Form = 'phone' | 'tablet';
export const looks = ['', 'ring', 'bar', 'line', 'number', 'full', 'ringLine', 'area', 'heat', 'map', 'sky', 'here', 'cards', 'mosaic',
  'columns', 'mirror', 'wave', 'filled', 'round', 'dots', 'cover'] as const;
export type Look = (typeof looks)[number];
/** What a widget saved before a field existed gets for it. */
export const placedDefaults = { background: '', look: '' as Look, seconds: false, hours: '' as Placed['hours'] };

/** A place on a page: column and row from 0, which of its screens, and how many rows a screen had when it was put there. */
export interface Spotted { x: number; y: number; s: number; r: number }

export interface Placed {
  /** The same widget on the phone and on the tablet has the same id. */
  id: string;
  type: WidgetType;
  /** Columns and rows, in cells of the fine grid. `narrow` replaces `w` when the device is held upright; 0 keeps `w`. */
  w: number;
  h: number;
  narrow: number;
  /** Where it was left; without it, it goes after the others. A tablet and a phone lying down use this one. */
  at?: Spotted;
  /** Held upright, for whoever arranged that too: its place and its size there. Without it, the page arranges itself. */
  up?: Spotted & { w: number; h: number };
  /** '' keeps the widget's own title. */
  title: string;
  /** '' keeps the theme's colours. */
  accent: string;
  background: string;
  plain: boolean;
  /** How it draws its reading: '' is the widget's usual way. Clocks use 'full' for the date and the weather. */
  look: Look;
  /** Clocks only. '' follows the language. */
  seconds: boolean;
  hours: '' | '12' | '24';
  /** What it shows, where there is a choice: a button, a group of buttons, a disk or what a knob turns. */
  source: string;
  /** Only for notes. */
  text: string;
  /** Only for a stack: the widgets in the same place, one shown at a time. Their own size is not used. */
  stack?: Placed[];
  /** Only for a stack: every how many seconds it goes to the next one by itself; 0 never. */
  turn?: number;
}
export const maxStack = 8;
export const turns = [0, 15, 30, 60];
/** The widgets of a page, with those inside its stacks. */
export const inside = (list: Placed[]): Placed[] => list.flatMap((x) => (x.type === 'stack' ? x.stack ?? [] : [x]));
/** A screen's columns and rows, lying down and upright. Each device works out its own (web/src/cells.ts). */
export type Cells = [wide: number, rows: number, upright: number, rowsUp: number];
/** The most of them there may be. */
export const maxColumns = 24;
/**
 * `name` is '' while one of the original pages keeps its translated name.
 * `fit` is only in old designs: every page fills its screen now.
 */
/** The icons a section can be given; without one it takes that of what it has. */
export const pageIcons = ['home', 'sliders', 'music', 'gamepad', 'calendar', 'news', 'robot', 'desktop', 'windows', 'video', 'mic', 'chart', 'book', 'terminal', 'ball', 'cloud', 'photo', 'tasks', 'clock', 'bolt', 'heartbeat', 'plane', 'moon', 'star', 'grid', 'gear'] as const;
export type PageIcon = (typeof pageIcons)[number];
export interface Page { id: string; name: string; icon?: PageIcon; phone: Placed[]; tablet: Placed[]; fit?: boolean; /** The grid it is in for each kind of device; without it, the first one (`columns`). */ grid?: Partial<Record<Form, Cells>>; /** Its sizes are in cells of the fine grid, half as wide and half as tall as the first ones. */ fine?: boolean }

/** A page saved with the first grid, in the fine one: every widget keeps the size it has on the screen. */
export function finePage<P extends Page>(p: P): P {
  if (p.fine) return p;
  const twice = (w: Placed): Placed => ({ ...w, w: w.w * 2, h: w.h * 2, narrow: (w.narrow || 0) * 2, ...(w.stack && { stack: w.stack.map(twice) }) });
  return { ...p, fine: true, phone: p.phone.map(twice), tablet: p.tablet.map(twice) };
}
export const finePages = (list: Page[]): Page[] => (list.every((p) => p.fine) ? list : list.map(finePage));

export const builtIn = ['home', 'control', 'music', 'games', 'calendar', 'news', 'config', 'system', 'ai', 'tasks', 'market', 'desk', 'meetings', 'liveApp',
  'pg_study', 'pg_code', 'pg_share', 'pg_playing', 'pg_stream', 'pg_sound', 'pg_concert', 'pg_morning', 'pg_team', 'pg_pending', 'pg_travel', 'pg_night'];
/** The grid of the first designs, and of the pages below. */
export const columns = { phone: { upright: 4, wide: 8 }, tablet: { upright: 8, wide: 12 } };

export const place = (id: string, type: WidgetType, w = 2, narrow = 0): Placed => ({ id, type, w, h: 2, narrow, title: '', accent: '', plain: false, source: '', text: '', ...placedDefaults });
const w = (type: WidgetType, width = 2, narrow = 0) => place(type, type, width, narrow);

const tall = (type: WidgetType, width: number, narrow: number) => ({ ...w(type, width, narrow), h: 4 });

const named = (id: string, p: Placed, look: Look = ''): Placed => ({ ...p, id, look });

/** The seven sections, used until someone changes them. */
export const defaultPages = (): Page[] => [homePage(), controlPage(), musicPage(), gamesPage(), calendarPage(), newsPage(), livePage()];

/** What matters now (a meeting, a game, the music or the time), what comes next, the PC's state and the apps. */
export const homePage = (): Page => ({
  id: 'home', name: '', fine: true,
  phone: [tall('now', 4, 4), w('glance'), w('vitals'), w('buttons', 4, 4)],
  tablet: [tall('now', 8, 8), w('glance', 4, 4), w('vitals', 4, 4), tall('buttons', 12, 8)],
});
export const controlPage = (): Page => ({
  id: 'control', name: '', fine: true,
  phone: [tall('buttons', 4, 4), w('mixer', 4, 4), w('system', 4, 4)],
  tablet: [tall('buttons', 6, 8), tall('mixer', 6, 8), w('system', 6, 8), w('screens', 6, 8)],
});
export const musicPage = (): Page => ({ id: 'music', name: '', fine: true, phone: [tall('media', 4, 4), tall('player', 4, 4)], tablet: [{ ...tall('media', 6, 8), h: 6 }, { ...tall('player', 6, 8), h: 6 }] });
export const gamesPage = (): Page => ({ id: 'games', name: '', fine: true, phone: [w('game', 8, 4), w('games', 8, 4)], tablet: [tall('game', 12, 8), tall('games', 12, 8)] });
export const calendarPage = (): Page => ({
  id: 'calendar', name: '', fine: true,
  phone: [named('month', tall('calendar', 4, 4), 'full'), named('agenda', tall('calendar', 4, 4), 'line')],
  tablet: [named('month', { ...tall('calendar', 6, 8), h: 6 }, 'full'), named('agenda', { ...tall('calendar', 6, 8), h: 6 }, 'line')],
});
export const newsPage = (): Page => ({ id: 'news', name: '', fine: true, phone: [tall('news', 8, 4)], tablet: [{ ...tall('news', 12, 8), h: 6 }] });
/** An app of the PC on a page of its own: like a small second screen. */
export const livePage = (): Page => ({ id: 'liveApp', name: '', fine: true, phone: [tall('app', 8, 4)], tablet: [tall('app', 12, 8)] });
/** The settings were a section of their own; now they open from the computers and from the list of sections. One that has anything else stays. */
export const withoutSettings = <P extends Page>(pages: P[]): P[] => { const left = pages.filter((p) => p.id !== 'config' || [...p.phone, ...p.tablet].some((x) => x.type !== 'config')); return left.length ? left : pages; };

/** The sections that can be added whenever someone wants them. */
export const morePages = (): Page[] => [...firstPages().filter((p) => p.id !== 'home' && p.id !== 'control'), tasksPage(), marketPage(), deskPage(), meetingsPage()];
/** Every section there is, each once. */
export const allPages = (): Page[] => [...defaultPages(), ...morePages()];
/** What a panel showed before those sections: kept for whoever never changed it. */
export const oldPages = (): Page[] => [...firstPages(), tasksPage(), marketPage(), deskPage(), meetingsPage()];

const firstPages = (): Page[] => [
  {
    id: 'home', name: '', fine: true,
    phone: [w('clock', 4), w('media', 4, 4), w('weather'), w('cpu'), w('gpu'), w('mem'), w('net')],
    tablet: [w('clock', 4), w('weather', 4), w('media', 4), w('cpu'), w('gpu'), w('mem'), w('net'), w('pomodoro', 4), w('disks', 6, 4), w('machine', 6, 4)],
  },
  {
    id: 'system', name: '', fine: true,
    phone: [w('cpuChart', 4), w('gpuChart', 4), w('mem'), w('disk'), w('net'), w('ping')],
    tablet: [w('cpuChart', 6), w('gpuChart', 6), w('memDetail', 4), w('disks', 4), w('netChart', 4), w('procs', 12)],
  },
  {
    id: 'control', name: '', fine: true,
    phone: [w('buttons', 4, 4), w('mixer', 4, 4), w('system', 4, 4), w('obs', 4, 4)],
    tablet: [w('buttons', 8), w('mixer', 4, 8), w('obs', 6, 8), w('system', 6, 8)],
  },
  {
    id: 'ai', name: '', fine: true,
    phone: [tall('ask', 4, 4), tall('agents', 4, 4), w('claude'), w('usage'), w('copilot'), w('codex'), w('github', 8)],
    tablet: [tall('ask', 6, 8), tall('agents', 6, 8), w('claude', 4), w('usage', 4), w('copilot', 4), w('codex', 6), w('github', 6, 8)],
  },
];

/** The task manager: open apps and every process. Added once to designs made before it existed. */
export const tasksPage = (): Page => ({ id: 'tasks', name: '', fine: true, phone: [tall('tasks', 8, 4)], tablet: [w('tasks', 12, 8)] });
export const marketPage = (): Page => ({ id: 'market', name: '', fine: true, phone: [tall('market', 8, 4)], tablet: [w('market', 12, 8)] });
/** Pages added after the first version, by id: saved designs get each one once. */
export const deskPage = (): Page => ({
  id: 'desk', name: '', fine: true,
  phone: [w('windows', 4, 4), w('profiles', 4, 4), w('screens', 4, 4), w('timer', 4, 4), w('clipboard', 4, 4), w('files', 4, 4), w('notes', 4, 4)],
  tablet: [w('profiles', 6), w('screens', 6), w('windows', 8, 8), w('timer', 4, 8), w('clipboard', 4, 4), w('files', 4, 4), w('notes', 4, 8)],
});
/** The next meeting or the call that is on, beside the month. */
export const meetingsPage = (): Page => ({ id: 'meetings', name: '', fine: true, phone: [tall('meeting', 4, 4), tall('calendar', 4, 4)], tablet: [tall('meeting', 6, 8), tall('calendar', 6, 8)] });
/** The AI page as it first was; one left like that becomes the new one, and one someone changed only gets the new widgets. */
const firstAi = { phone: 'claude2 copilot2 codex2 github2 agents8', tablet: 'claude4 copilot4 codex4 agents6 github6' };
export function growAi(pages: Page[]): Page[] {
  if (pages.some((p) => inside([...p.phone, ...p.tablet]).some((x) => x.type === 'ask' || x.type === 'usage'))) return pages;
  const next = morePages().find((p) => p.id === 'ai')!;
  const grow = (list: Placed[], form: Form) => {
    if (list.map((x) => x.type + x.w).join(' ') === firstAi[form] && list.every((x) => x.h === 2 && !x.title && !x.accent && !x.background && !x.plain)) return next[form];
    const [ask, usage] = (['ask', 'usage'] as const).map((type) => next[form].find((x) => x.type === type)!);
    return list.length ? [ask, ...list, usage] : list;
  };
  return pages.map((p) => (p.id === 'ai' ? { ...p, phone: grow(p.phone, 'phone'), tablet: grow(p.tablet, 'tablet') } : p));
}
export const laterPages: Record<string, () => Page> = { tasks: tasksPage, market: marketPage, desk: deskPage, meetings: meetingsPage, liveApp: livePage };
/** Adds one of them, the last. */
export function withLater(pages: Page[], page: Page): Page[] {
  return pages.some((p) => p.id === page.id) ? pages : [...pages, page];
}

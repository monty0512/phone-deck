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
] as const;
export type WidgetType = (typeof widgetTypes)[number];
export type Form = 'phone' | 'tablet';
export const looks = ['', 'ring', 'bar', 'line', 'number', 'full', 'ringLine', 'area', 'heat', 'sky', 'here'] as const;
export type Look = (typeof looks)[number];
/** Widgets that show one percentage, and can draw it in any of these ways. */
export const gauges: WidgetType[] = ['cpu', 'gpu', 'mem', 'disk'];
/** What a widget saved before a field existed gets for it. */
export const placedDefaults = { background: '', look: '' as Look, seconds: false, hours: '' as Placed['hours'] };

export interface Placed {
  /** The same widget on the phone and on the tablet has the same id. */
  id: string;
  type: WidgetType;
  /** Columns and rows. `narrow` replaces `w` when the device is held upright; 0 keeps `w`. */
  w: number;
  h: number;
  narrow: number;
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
  /** What it shows, where there is a choice: a button, a group of buttons or a disk. */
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
/**
 * `name` is '' while one of the original pages keeps its translated name.
 * `fit`: the widgets shrink to fill exactly the screen instead of scrolling. Left out, it is on.
 */
export interface Page { id: string; name: string; phone: Placed[]; tablet: Placed[]; fit?: boolean }

export const builtIn = ['home', 'control', 'music', 'games', 'calendar', 'news', 'config', 'system', 'ai', 'tasks', 'market', 'desk', 'meetings'];
export const columns = { phone: { upright: 2, wide: 4 }, tablet: { upright: 4, wide: 6 } };
export const maxRows = 4;

export const place = (id: string, type: WidgetType, w = 1, narrow = 0): Placed => ({ id, type, w, h: 1, narrow, title: '', accent: '', plain: false, source: '', text: '', ...placedDefaults });
const w = (type: WidgetType, width = 1, narrow = 0) => place(type, type, width, narrow);

const tall = (type: WidgetType, width: number, narrow: number) => ({ ...w(type, width, narrow), h: 2 });

const named = (id: string, p: Placed, look: Look = ''): Placed => ({ ...p, id, look });

/** The seven sections, used until someone changes them. */
export const defaultPages = (): Page[] => [homePage(), controlPage(), musicPage(), gamesPage(), calendarPage(), newsPage(), configPage()];

/** What matters now (a meeting, a game, the music or the time), what comes next, the PC's state and the apps. */
export const homePage = (): Page => ({
  id: 'home', name: '',
  phone: [tall('now', 2, 2), w('glance'), w('vitals'), w('buttons', 2, 2)],
  tablet: [tall('now', 4, 4), w('glance', 2, 2), w('vitals', 2, 2), tall('buttons', 6, 4)],
});
export const controlPage = (): Page => ({
  id: 'control', name: '',
  phone: [tall('buttons', 2, 2), w('mixer', 2, 2), w('system', 2, 2)],
  tablet: [tall('buttons', 3, 4), tall('mixer', 3, 4), w('system', 3, 4), w('screens', 3, 4)],
});
export const musicPage = (): Page => ({ id: 'music', name: '', phone: [tall('media', 2, 2), tall('player', 2, 2)], tablet: [{ ...tall('media', 3, 4), h: 3 }, { ...tall('player', 3, 4), h: 3 }] });
export const gamesPage = (): Page => ({ id: 'games', name: '', phone: [w('game', 4, 2), w('games', 4, 2)], tablet: [tall('game', 6, 4), tall('games', 6, 4)] });
export const calendarPage = (): Page => ({
  id: 'calendar', name: '',
  phone: [named('month', tall('calendar', 2, 2), 'full'), named('agenda', tall('calendar', 2, 2), 'line')],
  tablet: [named('month', { ...tall('calendar', 3, 4), h: 3 }, 'full'), named('agenda', { ...tall('calendar', 3, 4), h: 3 }, 'line')],
});
export const newsPage = (): Page => ({ id: 'news', name: '', phone: [tall('news', 4, 2)], tablet: [{ ...tall('news', 6, 4), h: 3 }] });
export const configPage = (): Page => ({ id: 'config', name: '', phone: [tall('config', 4, 2)], tablet: [tall('config', 6, 4)] });

/** The sections that can be added whenever someone wants them. */
export const morePages = (): Page[] => [...firstPages().filter((p) => p.id !== 'home' && p.id !== 'control'), tasksPage(), marketPage(), deskPage(), meetingsPage()];
/** Every section there is, each once. */
export const allPages = (): Page[] => [...defaultPages(), ...morePages()];
/** What a panel showed before the seven sections: kept for whoever never changed it. */
export const oldPages = (): Page[] => [...firstPages(), tasksPage(), marketPage(), deskPage(), meetingsPage()];

const firstPages = (): Page[] => [
  {
    id: 'home', name: '',
    phone: [w('clock', 2), w('media', 2, 2), w('weather'), w('cpu'), w('gpu'), w('mem'), w('net')],
    tablet: [w('clock', 2), w('weather', 2), w('media', 2), w('cpu'), w('gpu'), w('mem'), w('net'), w('pomodoro', 2), w('disks', 3, 2), w('machine', 3, 2)],
  },
  {
    id: 'system', name: '',
    phone: [w('cpuChart', 2), w('gpuChart', 2), w('mem'), w('disk'), w('net'), w('ping')],
    tablet: [w('cpuChart', 3), w('gpuChart', 3), w('memDetail', 2), w('disks', 2), w('netChart', 2), w('procs', 6)],
  },
  {
    id: 'control', name: '',
    phone: [w('buttons', 2, 2), w('mixer', 2, 2), w('system', 2, 2), w('obs', 2, 2)],
    tablet: [w('buttons', 4), w('mixer', 2, 4), w('obs', 3, 4), w('system', 3, 4)],
  },
  {
    id: 'ai', name: '',
    phone: [tall('ask', 2, 2), tall('agents', 2, 2), w('claude'), w('usage'), w('copilot'), w('codex'), w('github', 4)],
    tablet: [tall('ask', 3, 4), tall('agents', 3, 4), w('claude', 2), w('usage', 2), w('copilot', 2), w('codex', 3), w('github', 3, 4)],
  },
];

/** The task manager: open apps and every process. Added once to designs made before it existed. */
export const tasksPage = (): Page => ({ id: 'tasks', name: '', phone: [tall('tasks', 4, 2)], tablet: [w('tasks', 6, 4)] });
export const marketPage = (): Page => ({ id: 'market', name: '', phone: [tall('market', 4, 2)], tablet: [w('market', 6, 4)] });
/** Pages added after the first version, by id: saved designs get each one once. */
export const deskPage = (): Page => ({
  id: 'desk', name: '',
  phone: [w('windows', 2, 2), w('profiles', 2, 2), w('screens', 2, 2), w('timer', 2, 2), w('clipboard', 2, 2), w('files', 2, 2), w('notes', 2, 2)],
  tablet: [w('profiles', 3), w('screens', 3), w('windows', 4, 4), w('timer', 2, 4), w('clipboard', 2, 2), w('files', 2, 2), w('notes', 2, 4)],
});
/** The next meeting or the call that is on, beside the month. */
export const meetingsPage = (): Page => ({ id: 'meetings', name: '', phone: [tall('meeting', 2, 2), tall('calendar', 2, 2)], tablet: [tall('meeting', 3, 4), tall('calendar', 3, 4)] });
/** The AI page as it first was; one left like that becomes the new one, and one someone changed only gets the new widgets. */
const firstAi = { phone: 'claude1 copilot1 codex1 github1 agents4', tablet: 'claude2 copilot2 codex2 agents3 github3' };
export function growAi(pages: Page[]): Page[] {
  if (pages.some((p) => inside([...p.phone, ...p.tablet]).some((x) => x.type === 'ask' || x.type === 'usage'))) return pages;
  const next = morePages().find((p) => p.id === 'ai')!;
  const grow = (list: Placed[], form: Form) => {
    if (list.map((x) => x.type + x.w).join(' ') === firstAi[form] && list.every((x) => x.h === 1 && !x.title && !x.accent && !x.background && !x.plain)) return next[form];
    const [ask, usage] = (['ask', 'usage'] as const).map((type) => next[form].find((x) => x.type === type)!);
    return list.length ? [ask, ...list, usage] : list;
  };
  return pages.map((p) => (p.id === 'ai' ? { ...p, phone: grow(p.phone, 'phone'), tablet: grow(p.tablet, 'tablet') } : p));
}
export const laterPages: Record<string, () => Page> = { tasks: tasksPage, market: marketPage, desk: deskPage, meetings: meetingsPage };

import { allPages, columns, place, type Page, type Placed, type WidgetType } from './layout.ts';

/** Pages made to be added by whoever wants them. None is in a new design, and none is ever added by itself. */
export const kinds = ['work', 'games', 'music', 'day', 'home', 'pc'] as const;
export type PageKind = (typeof kinds)[number];

type Spot = [type: WidgetType, w: number, h: number, x: number, y: number, more?: Partial<Placed>];
/** Drawn on the first grid of a phone lying down, 8 × 4. A tablet has the same arrangement on its own, and upright each goes under the other. */
const made = (id: string, spots: Spot[]): Page => {
  const seen = new Map<string, number>();
  const list = spots.map(([type, w, h, x, y, more]) => {
    const n = (seen.get(type) ?? 0) + 1;
    seen.set(type, n);
    return { type, w, h, x, y, more, id: n > 1 ? `${type}${n}` : type };
  });
  const across = (v: number) => Math.round((v * columns.tablet.wide) / columns.phone.wide), narrow = (w: number) => (w > 2 ? 4 : w);
  return {
    id, name: '', fine: true,
    phone: list.map(({ type, w, h, x, y, more, id }) => ({ ...place(id, type, w, narrow(w)), h, at: { x, y, s: 0, r: 4 }, ...more })),
    tablet: list.map(({ type, w, h, x, y, more, id }) => ({ ...place(id, type, across(x + w) - across(x), narrow(w) * 2), h: h * 2, at: { x: across(x), y: y * 2, s: 0, r: 8 }, ...more })),
  };
};
const mic = { source: 'mic' }, light = { source: 'light' };
/** The sound of an app: whichever is sounding when the page is added. */
const anApp = { source: 'app:' };
export const withApp = (p: Page, source: string): Page => { const put = (l: Placed[]) => l.map((w) => (w.source === anApp.source ? { ...w, source } : w)); return { ...p, phone: put(p.phone), tablet: put(p.tablet) }; };

/** What is open, the time to do it and what is left to do. */
export const workPage = () => made('pg_work', [['windows', 4, 4, 0, 0], ['pomodoro', 4, 2, 4, 0], ['notes', 4, 2, 4, 2]]);
const ready: [PageKind, () => Page][] = [
  ['work', workPage],
  ['work', () => made('pg_study', [['pomodoro', 4, 2, 0, 0], ['notes', 4, 2, 0, 2], ['calendar', 4, 4, 4, 0]])],
  ['work', () => made('pg_code', [['agents', 4, 4, 0, 0], ['github', 4, 2, 4, 0], ['usage', 2, 2, 4, 2], ['windows', 2, 2, 6, 2]])],
  ['work', () => made('pg_share', [['files', 4, 2, 0, 0], ['clipboard', 4, 2, 0, 2], ['notes', 4, 4, 4, 0]])],
  ['games', () => made('pg_playing', [['game', 5, 2, 0, 0], ['vitals', 3, 2, 5, 0], ['mixer', 5, 2, 0, 2], ['discord', 3, 2, 5, 2]])],
  ['games', () => made('pg_stream', [['obs', 4, 2, 0, 0], ['knob', 2, 2, 0, 2, mic], ['knob', 2, 2, 2, 2], ['chat', 4, 4, 4, 0]])],
  ['music', () => made('pg_sound', [['knob', 2, 2, 0, 0], ['knob', 2, 2, 2, 0, anApp], ['knob', 2, 2, 4, 0, mic], ['output', 2, 2, 6, 0], ['mixer', 8, 2, 0, 2]])],
  ['music', () => made('pg_concert', [['media', 4, 4, 0, 0], ['visualizer', 4, 2, 4, 0], ['knob', 2, 2, 4, 2], ['output', 2, 2, 6, 2]])],
  ['day', () => made('pg_morning', [['weather', 3, 2, 0, 0], ['glance', 3, 2, 0, 2], ['news', 5, 4, 3, 0]])],
  ['day', () => made('pg_team', [['sports', 4, 4, 0, 0], ['news', 4, 4, 4, 0]])],
  ['day', () => made('pg_pending', [['parcels', 4, 2, 0, 0], ['market', 4, 2, 0, 2], ['notes', 4, 4, 4, 0]])],
  ['day', () => made('pg_travel', [['translator', 5, 4, 0, 0], ['weather', 3, 2, 5, 0], ['clock', 3, 2, 5, 2]])],
  ['home', () => made('pg_night', [['clock', 5, 2, 0, 0], ['home', 5, 2, 0, 2], ['weather', 3, 2, 5, 0], ['timer', 2, 1, 5, 2], ['lock', 1, 1, 7, 2], ['knob', 3, 1, 5, 3, light]])],
];
const kindOf: Record<string, PageKind> = {
  desk: 'work', tasks: 'pc', meetings: 'work', calendar: 'work', games: 'games', music: 'music', news: 'day', market: 'day',
  home: 'day', control: 'pc', system: 'pc', ai: 'work', liveApp: 'pc', config: 'pc', myday: 'day', catchup: 'day', mypc: 'pc',
};

export interface ReadyPage { kind: PageKind; page: Page }
/** All that can be added: those made for it, and then the sections of the panel. */
export const readyPages = (): ReadyPage[] => [...ready.map(([kind, make]) => ({ kind, page: make() })), ...allPages().map((page) => ({ kind: kindOf[page.id], page }))];

/** What a page needs connected to be of any use. */
export type Need = 'obs' | 'github';
export const needsOf = (p: Page): Need[] => (['obs', 'github'] as const).filter((x) => [...p.phone, ...p.tablet].some((w) => w.type === x || w.stack?.some((y) => y.type === x)));

// ---- Pages someone kept, to add them again or take them to another PC ----

export const maxKept = 60;
/** The page as it is kept: apart from the design, so what happens to one never reaches the other. */
export const keptPage = (p: Page, name: string, id: string): Page => ({ ...structuredClone(p), id, name: name.slice(0, 30) });
/** And one that goes into a design: with an id of its own, so it may be added more than once. */
export const addedPage = (p: Page, id: string): Page => ({ ...structuredClone(p), id });

export interface PageFile { app: 'phone-deck'; kind: 'page'; version: 1; page: Page }
export const pageFile = (p: Page): PageFile => ({ app: 'phone-deck', kind: 'page', version: 1, page: p });
/** The page of a file, or null when it is something else; whoever keeps it checks each part again. */
export function readPageFile(text: string): Page | null {
  try {
    const v = JSON.parse(text), p = v?.page;
    const list = (x: unknown) => Array.isArray(x) && x.every((w) => typeof w === 'object' && w !== null && typeof w.type === 'string');
    return v?.app === 'phone-deck' && v.kind === 'page' && v.version === 1 && typeof p?.name === 'string' && list(p.phone) && list(p.tablet) && p.phone.length + p.tablet.length ? p : null;
  } catch { return null; }
}
/** The ones made to be added, without the sections of the panel. */
export const readyIds: string[] = ready.map(([, make]) => make().id);

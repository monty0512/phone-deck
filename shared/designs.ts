import { calendarPage, configPage, controlPage, defaultPages, gamesPage, homePage, morePages, musicPage, newsPage, place, type Page, type Placed } from './layout.ts';

/** What someone wants the panel for. One or several, and the first counts most. */
export const focuses = ['work', 'games', 'music', 'daily'] as const;
export type Focus = (typeof focuses)[number];

const more = (id: string) => () => morePages().find((p) => p.id === id)!;
const pagesOf: Record<Focus, (() => Page)[]> = {
  work: [controlPage, calendarPage, more('desk'), more('tasks')],
  games: [gamesPage, controlPage, more('system')],
  music: [musicPage, controlPage],
  daily: [calendarPage, newsPage],
};

/** What each use puts on the home page. */
const main: Record<Focus, () => Placed> = {
  work: () => place('buttons', 'buttons', 2, 2),
  games: () => place('games', 'games', 2, 2),
  music: () => place('mixer', 'mixer', 2, 2),
  daily: () => ({ ...place('agenda', 'calendar', 2, 2), look: 'line' }),
};

/** The design for those uses. Nothing chosen starts from almost nothing: the time, and where everything is changed. */
export function compose(chosen: readonly Focus[]): Page[] {
  const picks = [...new Set(chosen)], home = homePage(), config = configPage();
  if (picks.length === focuses.length) return defaultPages();
  if (!picks.length) return [{ ...home, phone: [{ ...place('now', 'now', 4, 2), h: 2 }], tablet: [{ ...place('now', 'now', 6, 4), h: 2 }] }, config];
  // The main page of each use first, then what goes with them; two uses may bring the same page.
  const all = picks.flatMap((p) => pagesOf[p].map((make, i) => ({ i, page: make() }))).sort((x, y) => x.i - y.i).map((x) => x.page);
  const pages = all.filter((p, i) => all.findIndex((x) => x.id === p.id) === i);
  const [now, glance, vitals] = home.phone, row = picks.map((p) => main[p]());
  return [{
    // Beside the large card there is room for four: with two uses, theirs take it all.
    ...home, phone: row.length === 1 ? [now, glance, vitals, ...row] : [now, ...row],
    tablet: [...home.tablet.slice(0, 3), ...row.map((x) => ({ ...x, w: 6 / row.length, h: 2, narrow: row.length === 1 ? 4 : 2 }))],
  }, ...pages, config];
}

/** A design as it was before a change. `whose`: the device, system or PC it belongs to; '' is everyone's. */
export interface Before { at: number; whose: string; pages: Page[] }
export const keptBefore = 5;
/** Keeps the design a change replaces: the last five of each. */
export function remember(list: Before[], whose: string, pages: Page[], next: Page[], at: number): Before[] {
  if (JSON.stringify(pages) === JSON.stringify(next)) return list;
  const same = JSON.stringify(pages), rest = list.filter((b) => b.whose !== whose || JSON.stringify(b.pages) !== same);
  const mine = [{ at, whose, pages }, ...rest.filter((b) => b.whose === whose)].slice(0, keptBefore);
  return [...mine, ...rest.filter((b) => b.whose !== whose)].slice(0, 60);
}
/** What of the settings a phone may change by itself: how the panel looks and speaks, never what it is allowed to do on the PC. */
export const ownSettings = ['lang', 'theme', 'accent', 'corners', 'textSize', 'autoTheme', 'dayTheme', 'nightTheme', 'rest', 'units', 'city', 'vibrate'] as const;

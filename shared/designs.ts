import { calendarPage, configPage, controlPage, defaultPages, gamesPage, homePage, livePage, morePages, musicPage, newsPage, place, type Page, type Placed } from './layout.ts';

/** What someone wants the panel for. One or several, and the first counts most. */
export const focuses = ['work', 'games', 'music', 'daily'] as const;
export type Focus = (typeof focuses)[number];

const more = (id: string) => () => morePages().find((p) => p.id === id)!;
const pagesOf: Record<Focus, (() => Page)[]> = {
  work: [controlPage, calendarPage, livePage, more('desk'), more('tasks')],
  games: [gamesPage, controlPage, more('system')],
  music: [musicPage, controlPage],
  daily: [calendarPage, newsPage],
};

/** What each use puts on the home page. */
const main: Record<Focus, () => Placed> = {
  work: () => place('buttons', 'buttons', 4, 4),
  games: () => place('games', 'games', 4, 4),
  music: () => place('mixer', 'mixer', 4, 4),
  daily: () => ({ ...place('agenda', 'calendar', 4, 4), look: 'line' }),
};

/** The design for those uses. Nothing chosen starts from almost nothing: the time, and where everything is changed. */
export function compose(chosen: readonly Focus[]): Page[] {
  const picks = [...new Set(chosen)], home = homePage(), config = configPage();
  if (picks.length === focuses.length) return defaultPages();
  if (!picks.length) return [{ ...home, phone: [{ ...place('now', 'now', 8, 4), h: 4 }], tablet: [{ ...place('now', 'now', 12, 8), h: 4 }] }, config];
  // The main page of each use first, then what goes with them; two uses may bring the same page.
  const all = picks.flatMap((p) => pagesOf[p].map((make, i) => ({ i, page: make() }))).sort((x, y) => x.i - y.i).map((x) => x.page);
  const pages = all.filter((p, i) => all.findIndex((x) => x.id === p.id) === i);
  const [now, glance, vitals] = home.phone, row = picks.map((p) => main[p]());
  return [{
    // Beside the large card there is room for four: with two uses, theirs take it all.
    ...home, phone: row.length === 1 ? [now, glance, vitals, ...row] : [now, ...row],
    tablet: [...home.tablet.slice(0, 3), ...row.map((x) => ({ ...x, w: 12 / row.length, h: 4, narrow: row.length === 1 ? 8 : 4 }))],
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
export const ownSettings = ['lang', 'theme', 'themes', 'accent', 'corners', 'textSize', 'autoTheme', 'dayTheme', 'nightTheme', 'hiddenThemes', 'rest', 'units', 'city', 'vibrate', 'updates', 'fans'] as const;

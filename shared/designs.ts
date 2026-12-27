import { controlPage, dayPage, gamesPage, homePage, macDayPage, macPage, morePages, musicPage, pcPage, perfPage, place, tasksPage, todayPage, type Page, type Placed } from './layout.ts';
import { workPage } from './readypages.ts';
import type { System } from './systems.ts';

/**
 * The design each system starts from, and goes back to, with nothing in two of its sections. First what is its own: games where they
 * are played, work on a Mac, and on Linux how the PC is and what runs on it. The last four are the same in all of them, and the PC is
 * the last one: the sections go round, so its sound, its windows and its lock are always next to the home page.
 */
export function basePages(system: System | ''): Page[] {
  if (system === 'mac') return [homePage(), workPage(), musicPage(), todayPage(), macDayPage(), macPage()];
  if (system === 'linux') return [homePage(), perfPage('system'), tasksPage(), musicPage(), todayPage(), dayPage(), pcPage()];
  return [homePage(), gamesPage(), perfPage(), musicPage(), todayPage(), dayPage(), pcPage()];
}

/** What someone wants the panel for. One or several, and the first counts most. */
export const focuses = ['work', 'games', 'music', 'daily'] as const;
export type Focus = (typeof focuses)[number];

const more = (id: string) => () => morePages().find((p) => p.id === id)!;
const pagesOf: Record<Focus, (() => Page)[]> = {
  work: [controlPage, dayPage, pcPage, more('desk'), more('tasks')],
  games: [gamesPage, controlPage, pcPage],
  music: [musicPage, controlPage],
  daily: [dayPage, todayPage],
};

/** What each use puts on the home page. */
const main: Record<Focus, () => Placed> = {
  work: () => place('buttons', 'buttons', 4, 4),
  games: () => place('games', 'games', 4, 4),
  music: () => place('mixer', 'mixer', 4, 4),
  daily: () => ({ ...place('agenda', 'calendar', 4, 4), look: 'line' }),
};

/** The design for those uses. Nothing chosen starts from almost nothing: the time. */
export function compose(chosen: readonly Focus[]): Page[] {
  const picks = [...new Set(chosen)], home = homePage();
  if (picks.length === focuses.length) return basePages('');
  if (!picks.length) return [{ ...home, phone: [{ ...place('now', 'now', 8, 4), h: 4 }], tablet: [{ ...place('now', 'now', 12, 8), h: 4 }] }];
  // The main page of each use first, then what goes with them; two uses may bring the same page.
  const all = picks.flatMap((p) => pagesOf[p].map((make, i) => ({ i, page: make() }))).sort((x, y) => x.i - y.i).map((x) => x.page);
  const pages = all.filter((p, i) => all.findIndex((x) => x.id === p.id) === i);
  const [now, glance, weather] = home.phone, row = picks.map((p) => main[p]());
  return [{
    // Beside the large card there is room for four: with two uses, theirs take it all.
    ...home, phone: row.length === 1 ? [now, glance, weather, ...row] : [now, ...row],
    tablet: [...home.tablet.slice(0, 3), ...row.map((x) => ({ ...x, w: 12 / row.length, h: 4, narrow: row.length === 1 ? 8 : 4 }))],
  }, ...pages];
}

/** A design as it was before a change. `whose`: the device, system or PC it belongs to; '' is everyone's. */
export interface Before { at: number; whose: string; pages: Page[] }
export const keptBefore = 3;
/** Keeps the design a change replaces: the last three of each. */
export function remember(list: Before[], whose: string, pages: Page[], next: Page[], at: number): Before[] {
  if (JSON.stringify(pages) === JSON.stringify(next)) return list;
  const same = JSON.stringify(pages), rest = list.filter((b) => b.whose !== whose || JSON.stringify(b.pages) !== same);
  const mine = [{ at, whose, pages }, ...rest.filter((b) => b.whose === whose)].slice(0, keptBefore);
  return [...mine, ...rest.filter((b) => b.whose !== whose)].slice(0, 60);
}
/** What of the settings a phone may change by itself: how the panel looks and speaks, never what it is allowed to do on the PC. */
export const ownSettings = ['lang', 'theme', 'themes', 'accent', 'corners', 'textSize', 'autoTheme', 'dayTheme', 'nightTheme', 'hiddenThemes', 'rest', 'units', 'city', 'vibrate', 'score', 'updates', 'fans', 'quiet', 'notify', 'alerts', 'house', 'gameArt'] as const;

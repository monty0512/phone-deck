import { inside, type Form, type Page } from '../../shared/layout.ts';
import type { CalendarView, Snapshot } from '../../shared/types.ts';

/** What matters most right now: a meeting about to start or going on, the game, the music, or simply the time. */
export type Hero = 'meeting' | 'game' | 'music' | 'clock';
const soon = 15 * 60_000, late = 10 * 60_000, pause = 5 * 60_000;
/** When something last sounded: a song on pause keeps its place for a while, so it can go on from there. */
let heard = 0;
export function heroOf(s: Snapshot, view: CalendarView | null, now: number): Hero {
  if (s.media?.playing) heard = now;
  if (s.call || view?.events.some((e) => !e.allDay && e.end > now && e.start - now < soon && now - e.start < late)) return 'meeting';
  if (s.game) return 'game';
  return s.media?.title && (s.media.playing || (heard && now - heard < pause)) ? 'music' : 'clock';
}
/** Whether a page already shows the music, so nothing else has to. */
export const showsMusic = (p: Page | undefined, form: Form, hero: Hero) => !!p && inside(p[form]).some((w) => w.type === 'media' || w.type === 'player' || (w.type === 'now' && hero === 'music'));

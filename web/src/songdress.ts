import type { CustomTheme } from '../../shared/types.ts';
import { accents as usual, blurVars, contrast, mix } from './blur.ts';
import { accentsFor, behind, fromPicture, type Tones } from './palette.ts';

/** How the song dresses the panel: its cover behind everything, blurred, and several of its colours over it. */
export interface Dress { backdrop: string; card: string; glass: string; line: string; text: string; muted: string; bg: string; accents: [string, string, string]; on: string }

const blank: CustomTheme = { id: 'song', name: '', bg: '#101010', card: '#202020', text: '#ffffff', accent: '#ffffff', radius: 14, scale: 100 };
/** What is written over any of its three colours: the same for all, so none may be too dark for it. */
const ink = '#10131a', clear = (c: string) => { let x = c; for (let i = 0; i < 9 && contrast(x, ink) < 5; i++) x = mix(x, '#ffffff', .12); return x; };
/** Out of its tones: what can be read over it, whatever the cover is like. */
export function dressOf(tones: Tones): Omit<Dress, 'backdrop'> & { dark: number } {
  const dark = tones.light > .72 ? 60 : tones.light > .5 ? 50 : 38, photo = { id: 'song', blur: 100, dark };
  const seen = behind(fromPicture(blank, tones, photo).blur!, photo), own = accentsFor(seen, tones.vivid).filter((c) => !usual.includes(c)).slice(0, 3).map(clear);
  // One of a single colour gives lighter ones of it; one without any, plain ones.
  const [a = '#f3f4fa', b = mix(a, '#ffffff', .45), c = mix(a, '#ffffff', .7)] = own;
  const v = blurVars(seen, a);
  return { dark, card: v['--card'], glass: v['--glass'], line: v['--line'], text: v['--text'], muted: v['--muted'], bg: v['--bg'], accents: [a, b, c], on: ink };
}

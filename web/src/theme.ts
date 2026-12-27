import type { Placed } from '../../shared/layout.ts';
import { blurred, blurVars, mix } from './blur.ts';
import type { Dress } from './songdress.ts';
import { behind } from './palette.ts';
import { builtInThemes, type CustomTheme, type Settings } from '../../shared/types.ts';

/** Black or white, whichever reads better on the colour. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#10131a' : '#fff';
}

/** The colours a widget chose for itself. Its text follows its background so it can still be read. */
export function cardStyle(w: Placed): string {
  const parts: string[] = [];
  if (w.accent) parts.push(`--accent:${w.accent}`, `--on-accent:${textOn(w.accent)}`);
  if (w.background) {
    parts.push(`--card:${w.background}`, `--glass:${w.background}`);
    parts.push(textOn(w.background) === '#fff'
      ? '--text:#f1f3f7;--muted:rgba(255,255,255,.7);--line:rgba(255,255,255,.16)'
      : '--text:#10131a;--muted:rgba(0,0,0,.62);--line:rgba(0,0,0,.13)');
  }
  return parts.join(';');
}

/** The curve of every corner, from the one of a card. Circles and switches keep theirs: that is how they are recognised. */
const curves = (radius: number): Record<string, string> => ({
  '--radius': `${radius}px`, '--round': String(Math.min(1, +(radius / 14).toFixed(2))), '--pill': radius < 6 ? `${radius}px` : '999px', '--icon': radius < 6 ? `${radius * 2}%` : '23%',
});

/** The background of a theme with a picture; pictures.svelte.ts says how, where there is a page to draw on. */
let pictureOf = (_: CustomTheme, _small: boolean) => '';
export const drawPictures = (how: typeof pictureOf): void => { pictureOf = how; };

/** Every colour the panel uses, worked out from the four a custom theme chooses. */
export function themeVars(c: CustomTheme, small = false): Record<string, string> {
  if (c.blur) { const vars = blurVars(behind(c.blur, c.photo), c.accent), picture = pictureOf(c, small); return { ...vars, ...(picture && { '--backdrop': picture }), ...curves(c.radius) }; }
  const light = textOn(c.bg) !== '#fff';
  return {
    '--bg': c.bg, '--card': c.card, '--text': c.text, '--accent': c.accent, '--on-accent': textOn(c.accent),
    '--line': mix(c.card, c.text, 0.13), '--muted': mix(c.text, c.card, 0.38),
    '--ok': light ? '#15803d' : '#3ecf8e', '--warn': light ? '#b45309' : '#f5a524', '--danger': light ? '#c81e1e' : '#ff6b6b',
    ...curves(c.radius), 'color-scheme': light ? 'light' : 'dark',
  };
}
const themeKeys = Object.keys(themeVars({ id: '', name: '', bg: '#000000', card: '#000000', text: '#000000', accent: '#000000', radius: 0, scale: 100, blur: { colors: ['#000000', '#000000', '#000000'], way: 'down', glass: 0 } }));

/** The blurred themes of the app, worked out like the ones people make. Aurora has its own in theme.css. */
export const dressed = Object.entries(blurred).filter(([id]) => id !== 'aurora')
  .map(([id, b]) => `[data-theme][data-theme='${id}']{${Object.entries(blurVars(b, b.accent)).map(([k, v]) => `${k}:${v}`).join(';')}}`).join('\n');
if (typeof document !== 'undefined') document.head.append(Object.assign(document.createElement('style'), { textContent: dressed }));

/** The theme on screen now: the chosen one, or the day's or the night's. */
export function themeNow(s: Settings, hour = new Date().getHours()): string {
  return s.autoTheme ? (hour >= 7 && hour < 19 ? s.dayTheme : s.nightTheme) : s.theme;
}

/** What is playing, for the theme that wears it. Null puts back its own colours. */
let song: Dress | null = null;
const worn = ['--s-bg', '--s-card', '--s-glass', '--s-line', '--s-text', '--s-muted', '--s-accent', '--s-accent2', '--s-accent3', '--s-on', '--backdrop'];
export function dressAs(dress: Dress | null): void { song = dress; paintSong(); }
function paintSong(): void {
  const root = document.documentElement;
  if (root.dataset.theme !== 'cover') { for (const k of worn) if (k !== '--backdrop') root.style.removeProperty(k); return; }
  const d = song, vals = d && [d.bg, d.card, d.glass, d.line, d.text, d.muted, ...d.accents, d.on, d.backdrop];
  worn.forEach((k, i) => (vals ? root.style.setProperty(k, vals[i]) : root.style.removeProperty(k)));
}

export function applyTheme(s: Settings): void {
  const root = document.documentElement;
  const id = themeNow(s);
  const custom = s.themes.find((x) => x.id === id);
  root.style.removeProperty('--backdrop');
  root.dataset.theme = custom ? 'custom' : (builtInThemes as readonly string[]).includes(id) ? id : 'midnight';
  root.lang = s.lang;
  for (const k of themeKeys) root.style.removeProperty(k);
  const square = s.corners === 'square';
  if (custom) {
    for (const [k, v] of Object.entries(themeVars(custom))) root.style.setProperty(k, v);
  } else {
    if (s.accent && root.dataset.theme !== 'cover') { root.style.setProperty('--accent', s.accent); root.style.setProperty('--on-accent', textOn(s.accent)); }
  }
  root.style.setProperty('--scale', custom && custom.scale !== 100 ? String(custom.scale / 100) : s.textSize === 'large' ? '1.18' : '1');
  // Straight ones are for every theme, also for one that has a curve of its own.
  if (square || !custom) for (const [k, v] of Object.entries(curves(square ? 3 : 14))) root.style.setProperty(k, v);
  paintSong();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
}

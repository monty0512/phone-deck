import type { Placed } from '../../shared/layout.ts';
import type { Colors } from './cover.ts';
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

const mix = (a: string, b: string, share: number) => '#' + [1, 3, 5].map((i) => {
  const n = Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share);
  return n.toString(16).padStart(2, '0');
}).join('');

/** Every colour the panel uses, worked out from the four a custom theme chooses. */
export function themeVars(c: CustomTheme): Record<string, string> {
  const light = textOn(c.bg) !== '#fff';
  return {
    '--bg': c.bg, '--card': c.card, '--text': c.text, '--accent': c.accent, '--on-accent': textOn(c.accent),
    '--line': mix(c.card, c.text, 0.13), '--muted': mix(c.text, c.card, 0.38),
    '--ok': light ? '#15803d' : '#3ecf8e', '--warn': light ? '#b45309' : '#f5a524', '--danger': light ? '#c81e1e' : '#ff6b6b',
    '--radius': `${c.radius}px`, 'color-scheme': light ? 'light' : 'dark',
  };
}
const themeKeys = Object.keys(themeVars({ id: '', name: '', bg: '#000000', card: '#000000', text: '#000000', accent: '#000000', radius: 0, scale: 100 }));

/** The theme on screen now: the chosen one, or the day's or the night's. */
export function themeNow(s: Settings, hour = new Date().getHours()): string {
  return s.autoTheme ? (hour >= 7 && hour < 19 ? s.dayTheme : s.nightTheme) : s.theme;
}

/** The colours of what is playing, for the theme that takes them. Null puts back its own. */
let song: Colors | null = null;
export function dressAs(colors: Colors | null): void { song = colors; paintSong(); }
const songVars = { '--backdrop': 'bg', '--accent': 'accent', '--text': 'text', '--muted': 'muted' } as const;
function paintSong(): void {
  const root = document.documentElement;
  if (root.dataset.theme !== 'cover') return;
  for (const [k, from] of Object.entries(songVars)) if (song) root.style.setProperty(k, song[from]); else root.style.removeProperty(k);
}

export function applyTheme(s: Settings): void {
  const root = document.documentElement;
  const id = themeNow(s);
  const custom = s.themes.find((x) => x.id === id);
  root.style.removeProperty('--backdrop');
  root.dataset.theme = custom ? 'custom' : (builtInThemes as readonly string[]).includes(id) ? id : 'midnight';
  root.lang = s.lang;
  for (const k of themeKeys) root.style.removeProperty(k);
  if (custom) {
    for (const [k, v] of Object.entries(themeVars(custom))) root.style.setProperty(k, v);
    root.style.setProperty('--scale', String(custom.scale / 100));
  } else {
    root.style.setProperty('--radius', s.corners === 'square' ? '3px' : '14px');
    root.style.setProperty('--scale', s.textSize === 'large' ? '1.18' : '1');
    if (s.accent) { root.style.setProperty('--accent', s.accent); root.style.setProperty('--on-accent', textOn(s.accent)); }
  }
  paintSong();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
}

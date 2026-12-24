import type { Blur, CustomTheme } from '../../shared/types.ts';

/** Themes with a blurred background: three colours melting into each other, and cards that let them through. */

/** The ones that come with Phone Deck, each a starting point for one of your own. */
export const blurred: Record<string, Blur & { accent: string }> = {
  aurora: { colors: ['#101d42', '#3b2060', '#0f4d50'], way: 'diagonal', glass: -10, accent: '#7ce0c3' },
  sunset: { colors: ['#3a1c5c', '#8f3557', '#a8512c'], way: 'diagonal', glass: 38, accent: '#ffc56b' },
  lagoon: { colors: ['#06263f', '#0b5a78', '#0f6e68'], way: 'diagonal', glass: 34, accent: '#6fe3f2' },
  forest: { colors: ['#0e2a20', '#24563a', '#4f5f26'], way: 'diagonal', glass: 34, accent: '#c3e67a' },
  galaxy: { colors: ['#0d0f33', '#40207a', '#7c2674'], way: 'diagonal', glass: 32, accent: '#d2a8ff' },
  ember: { colors: ['#1a0d10', '#6a1c22', '#96401a'], way: 'diagonal', glass: 36, accent: '#ff9d5c' },
  cherry: { colors: ['#351a3c', '#7d315d', '#984465'], way: 'diagonal', glass: 36, accent: '#ffb3cf' },
  dawn: { colors: ['#ffe3c7', '#ffd0d6', '#dccff7'], way: 'diagonal', glass: -58, accent: '#a82f56' },
  sky: { colors: ['#d3e9ff', '#dfe4ff', '#d2f4ec'], way: 'diagonal', glass: -58, accent: '#2257c4' },
};

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const join = (list: number[]) => '#' + list.map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('');
export const mix = (a: string, b: string, share: number) => { const x = parts(a), y = parts(b); return join(x.map((n, i) => n * (1 - share) + y[i] * share)); };
const light = (hex: string) => { const [r, g, b] = parts(hex).map((n) => { const c = n / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const shade = '#0c0a18', white = '#f6f7ff', black = '#1d2030';
/** What a card looks like over one colour: glass below zero lightens it, above zero darkens it. */
const over = (c: string, glass: number) => mix(c, glass < 0 ? '#ffffff' : shade, Math.abs(glass) / 100);
/** The least any text of this colour stands out, on the cards and right on the background. */
const least = (b: Blur, text: string) => ({ cards: Math.min(...b.colors.map((c) => contrast(text, over(c, b.glass)))), bare: Math.min(...b.colors.map((c) => contrast(text, c))) });

/** White or dark text, whichever reads better everywhere. */
export function textFor(b: Blur): string {
  const worst = (text: string) => { const l = least(b, text); return Math.min(l.cards, l.bare * 1.5); };
  return worst(white) >= worst(black) ? white : black;
}
export const reads = (b: Blur, accent: string) => { const l = least(b, textFor(b)); return l.cards >= 4.5 && l.bare >= 3 && least(b, accent).cards >= 3; };

export const backdrop = (b: Blur) => b.way === 'centre'
  ? `radial-gradient(circle at 50% 40%, ${b.colors[2]}, ${b.colors[1]} 48%, ${b.colors[0]})`
  : `linear-gradient(${{ diagonal: 125, across: 90, down: 180 }[b.way]}deg, ${b.colors[0]}, ${b.colors[1]} 52%, ${b.colors[2]})`;

/** The plain colours that go with a blurred background, where something needs one. */
export function solids(b: Blur): Pick<CustomTheme, 'bg' | 'card' | 'text'> {
  const text = textFor(b), all = mix(mix(b.colors[0], b.colors[2], 0.5), b.colors[1], 0.34);
  return { text, bg: mix(all, text === white ? '#000000' : '#ffffff', 0.35), card: over(all, b.glass) };
}

export function blurVars(b: Blur, accent: string): Record<string, string> {
  const { bg, card, text } = solids(b), dark = text === white;
  return {
    '--bg': bg, '--card': card, '--text': text, '--muted': mix(text, card, 0.24), '--line': dark ? 'rgb(255 255 255 / .18)' : 'rgb(20 24 50 / .16)',
    '--accent': accent, '--on-accent': contrast(accent, '#10131a') >= contrast(accent, '#ffffff') ? '#10131a' : '#ffffff',
    '--ok': dark ? '#3ecf8e' : '#15803d', '--warn': dark ? '#f5a524' : '#9a4708', '--danger': dark ? '#ff8080' : '#c81e1e',
    '--backdrop': backdrop(b), '--glass': b.glass < 0 ? `rgb(255 255 255 / ${-b.glass / 100})` : `rgb(12 10 24 / ${b.glass / 100})`, 'color-scheme': dark ? 'dark' : 'light',
  };
}

/** A few to pick from; any other comes from the sliders. */
export const inks = ['#0d0f33', '#06263f', '#0e2a20', '#40207a', '#7a2347', '#a13d5f', '#0b5a78', '#13877f', '#4f5f26', '#a8512c', '#8a2a80', '#ffd0d6', '#dccff7', '#d3e9ff'];
export const accents = ['#ffc56b', '#6fe3f2', '#c3e67a', '#d2a8ff', '#ff9d5c', '#ffb3cf', '#7ce0c3', '#ffffff', '#2257c4', '#a82f56'];

export function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = parts(hex).map((n) => n / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60) % 360, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
export function fromHsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
  return join([f(0), f(8), f(4)]);
}

/** Three neighbouring colours and an accent that stands out, by chance but always readable. */
export function surprise(random: () => number = Math.random): { blur: Blur; accent: string } {
  for (;;) {
    const h = random() * 360, turn = (random() < 0.5 ? -1 : 1) * (35 + random() * 45), clear = random() < 0.25, l = clear ? 0.86 : 0.2;
    const blur: Blur = {
      colors: [0, 1, 2].map((i) => fromHsl((h + turn * i + 720) % 360, clear ? 0.75 : 0.5 + random() * 0.2, l + (clear ? 0 : [-0.07, 0.04, 0.09][i]))) as Blur['colors'],
      way: (['diagonal', 'diagonal', 'across', 'down', 'centre'] as const)[Math.floor(random() * 5)], glass: clear ? -55 : 34,
    };
    const accent = fromHsl((h + 150 + random() * 60) % 360, 0.85, clear ? 0.32 : 0.74);
    if (reads(blur, accent)) return { blur, accent };
  }
}

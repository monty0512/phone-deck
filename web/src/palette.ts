import type { Blur, CustomTheme, ThemePhoto } from '../../shared/types.ts';
import { accents as usual, contrast, fromHsl, mix, reads, solids, toHsl } from './blur.ts';

/** The colours of a picture, for a theme made from it. */
export interface Tones { /** The three that take the most room and look the least alike, from dark to light. */ colors: Blur['colors']; /** Bright ones that stand out in it, the best first. */ vivid: string[]; /** How light it is as a whole, from 0 to 1. */ light: number }

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
const gap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

export function tonesOf(px: Uint8ClampedArray): Tones {
  const boxes = new Map<number, [number, number, number, number]>();
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]], key = (r >> 5 << 6) | (g >> 5 << 3) | (b >> 5), box = boxes.get(key) ?? [0, 0, 0, 0];
    box[0] += r; box[1] += g; box[2] += b; box[3]++;
    boxes.set(key, box); sum += 0.299 * r + 0.587 * g + 0.114 * b;
  }
  const all = [...boxes.values()].map(([r, g, b, n]) => ({ r: r / n, g: g / n, b: b / n, n, hex: hex(r / n, g / n, b / n) })).sort((a, b) => b.n - a.n);
  const far = (a: typeof all[0], b: typeof all[0]) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
  const chosen = [all[0]];
  while (chosen.length < 3) {
    const best = all.map((x) => ({ x, s: Math.sqrt(x.n) * Math.min(...chosen.map((c) => far(c, x))) })).sort((a, b) => b.s - a.s)[0];
    // A picture of a single colour has no others.
    chosen.push(best.s > 0 ? best.x : all[0]);
  }
  const vivid: { hex: string; h: number; s: number }[] = [];
  for (const x of all.map((y) => { const [h, s, l] = toHsl(y.hex); return { hex: y.hex, h, s: s * Math.sqrt(y.n) * (1 - Math.abs(l - .55)), ok: s > .22 && l > .12 && l < .94 }; }).filter((y) => y.ok).sort((a, b) => b.s - a.s)) {
    if (vivid.length < 5 && vivid.every((v) => gap(v.h, x.h) > 24)) vivid.push(x);
  }
  const light = (x: { hex: string }) => toHsl(x.hex)[2];
  return { colors: chosen.sort((a, b) => light(a) - light(b)).map((x) => x.hex) as Blur['colors'], vivid: vivid.map((x) => x.hex), light: sum / (px.length / 4) / 255 };
}

/** What is really behind the cards: a picture is darkened, and so are its tones. */
export const behind = (b: Blur, p?: ThemePhoto): Blur => (p ? { ...b, colors: b.colors.map((c) => mix(c, '#08080e', p.dark / 100)) as Blur['colors'] } : b);

/** The accents that go with it: the ones of the picture, as light or as dark as it takes to read them, and a few usual ones if it has not many. */
export function accentsFor(b: Blur, vivid: string[]): string[] {
  const own = vivid.map((c) => {
    const [h, s] = toHsl(c), clear = solids(b).text !== '#f6f7ff', sat = Math.max(.6, Math.min(.95, s));
    for (let i = 0; i < 8; i++) { const x = fromHsl(h, sat, clear ? .42 - i * .04 : .64 + i * .04); if (reads(b, x) || contrast(x, solids(b).card) >= 4.5) return x; }
    return '';
  }).filter(Boolean);
  return [...new Set([...own, ...usual.filter((x) => reads(b, x))])].slice(0, 6);
}

/** A theme from a picture: with the picture itself behind, or a blurred one that only takes its colours. */
export function fromPicture(theme: CustomTheme, tones: Tones, photo: ThemePhoto | null): CustomTheme {
  const clear = !photo && tones.light > .72;
  const colors = photo ? tones.colors : tones.colors.map((c, i) => { const [h, s] = toHsl(c); return fromHsl(h, Math.min(.75, Math.max(s, .12) * (clear ? 1 : .9)), clear ? .84 + i * .045 : [.12, .21, .29][i]); }) as Blur['colors'];
  const blur: Blur = { colors, way: 'diagonal', glass: photo ? 46 : clear ? -55 : 32 }, seen = behind(blur, photo ?? undefined);
  const { photo: _, ...rest } = theme;
  return { ...rest, ...solids(seen), blur, accent: accentsFor(seen, tones.vivid)[0] ?? '#ffffff', ...(photo && { photo }) };
}

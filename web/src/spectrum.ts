import type { Look } from '../../shared/layout.ts';

/** What there is to draw: each pitch band from 0 to 1, lows first, its peak that falls slowly, and the size in real pixels. */
export interface Sound { w: number; h: number; /** Real pixels per pixel. */ d: number; bands: number[]; peaks: number[]; accent: string; ink: string; cover?: HTMLImageElement | null }
type Brush = CanvasRenderingContext2D;

const pill = (g: Brush, x: number, y: number, w: number, h: number) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(w, h) / 2); g.fill(); };
/** A soft line through the bands, from one side to the other. `up` turns a loudness into a height. */
function curve(g: Brush, { w, bands }: Sound, up: (v: number, i: number) => number) {
  const n = bands.length, at = (i: number): [number, number] => [w * i / (n - 1), up(bands[i] ?? 0, i)];
  g.beginPath();
  g.moveTo(...at(0));
  for (let i = 0; i < n - 1; i++) { const [x, y] = at(i), [u, v] = at(i + 1), m = (x + u) / 2; g.bezierCurveTo(m, y, m, v, u, v); }
}
/** Bars around a circle, the same on both sides. */
function around(g: Brush, s: Sound, r: number, long: number) {
  const n = s.bands.length, all = [...s.bands, ...[...s.bands].reverse()], thick = Math.max(2 * s.d, 2 * Math.PI * r / (n * 2) * .5);
  g.save();
  g.translate(s.w / 2, s.h / 2);
  g.rotate(Math.PI);
  g.fillStyle = s.accent;
  all.forEach((v, i) => { g.save(); g.rotate((i + .5) / all.length * 2 * Math.PI); g.globalAlpha = .45 + .55 * v; pill(g, -thick / 2, r, thick, thick + v * long); g.restore(); });
  g.restore();
}

/** Each way of drawing it but the usual one. All of them follow the colour of the theme. */
const styles: Partial<Record<Look, (g: Brush, s: Sound) => void>> = {
  columns(g, s) {
    const n = s.bands.length, step = s.w / n, wide = step * .62;
    s.bands.forEach((v, i) => {
      const x = i * step + (step - wide) / 2, tall = Math.max(wide, v * s.h);
      const paint = g.createLinearGradient(0, s.h - tall, 0, s.h); paint.addColorStop(0, s.accent); paint.addColorStop(1, `color-mix(in srgb, ${s.accent} 35%, transparent)`);
      g.fillStyle = paint; pill(g, x, s.h - tall, wide, tall);
      if (s.peaks[i] > .06) { g.fillStyle = s.ink; g.globalAlpha = .7; pill(g, x, Math.max(0, s.h - s.peaks[i] * s.h - 3 * s.d), wide, 2.5 * s.d); g.globalAlpha = 1; }
    });
  },
  mirror(g, s) {
    const n = s.bands.length, step = s.w / (n * 2), wide = step * .55;
    g.fillStyle = s.accent;
    // The lows in the middle, going out to both sides.
    for (let i = 0; i < n; i++) for (const x of [n + i, n - 1 - i]) { const tall = Math.max(wide, s.bands[i] * s.h); g.globalAlpha = .5 + .5 * s.bands[i]; pill(g, x * step + (step - wide) / 2, (s.h - tall) / 2, wide, tall); }
  },
  wave(g, s) {
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = s.accent;
    const half = s.h / 2 - 3 * s.d;
    // It swings from one side to the other, with its echo behind.
    for (const [part, alpha, width] of [[-.5, .3, 2], [.8, .4, 2.5], [-1, 1, 3.5]]) { curve(g, s, (v, i) => s.h / 2 + (i % 2 ? -part : part) * v * half); g.globalAlpha = alpha; g.lineWidth = width * s.d; g.stroke(); }
  },
  filled(g, s) {
    const up = (v: number) => s.h - 2 * s.d - v * (s.h - 5 * s.d);
    curve(g, s, up); g.lineTo(s.w, s.h); g.lineTo(0, s.h); g.closePath();
    const paint = g.createLinearGradient(0, 0, 0, s.h); paint.addColorStop(0, s.accent); paint.addColorStop(1, `color-mix(in srgb, ${s.accent} 12%, transparent)`);
    g.fillStyle = paint; g.globalAlpha = .75; g.fill();
    curve(g, s, up); g.globalAlpha = 1; g.strokeStyle = s.accent; g.lineWidth = 3 * s.d; g.lineJoin = 'round'; g.stroke();
  },
  round(g, s) {
    const all = Math.min(s.w, s.h) / 2, low = s.bands.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
    around(g, s, all * .5, all * .42);
    g.fillStyle = s.accent; g.globalAlpha = .22 + .3 * low;
    g.beginPath(); g.arc(s.w / 2, s.h / 2, all * (.3 + .1 * low), 0, 2 * Math.PI); g.fill();
  },
  dots(g, s) {
    const n = s.bands.length, step = s.w / n, rows = Math.max(4, Math.round(s.h / step)), high = s.h / rows, r = Math.min(step, high) * .33;
    for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) {
      const on = k < Math.round(s.bands[i] * rows);
      g.fillStyle = on ? s.accent : s.ink; g.globalAlpha = on ? .55 + .45 * k / rows : .1;
      g.beginPath(); g.arc((i + .5) * step, s.h - (k + .5) * high, r, 0, 2 * Math.PI); g.fill();
    }
  },
  cover(g, s) {
    const all = Math.min(s.w, s.h) / 2, r = all * .62, x = s.w / 2, y = s.h / 2;
    around(g, s, r + 4 * s.d, all - r - 8 * s.d);
    g.globalAlpha = 1;
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.clip();
    const p = s.cover;
    if (p?.complete && p.naturalWidth) { const k = Math.max(2 * r / p.naturalWidth, 2 * r / p.naturalHeight), a = p.naturalWidth * k, b = p.naturalHeight * k; g.drawImage(p, x - a / 2, y - b / 2, a, b); }
    else { g.fillStyle = s.accent; g.globalAlpha = .3; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    g.restore();
  },
};
/** Draws it in that style; false for the usual one, which is not here. */
export function drawSound(g: Brush, look: Look | undefined, s: Sound): boolean {
  const style = look && styles[look];
  if (!style || s.bands.length < 2) return false;
  g.save(); style(g, s); g.restore();
  return true;
}

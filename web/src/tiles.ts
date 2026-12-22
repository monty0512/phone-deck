/** Colours for icons in the style of a phone's home screen: each one a gradient from top to bottom. */
export const tileColors: Record<string, [string, string]> = {
  gray: ['#a8a8b0', '#636369'], blue: ['#5ac8ff', '#147efb'], indigo: ['#8a92ff', '#4b4fd9'], purple: ['#c690ff', '#8e3cf0'],
  pink: ['#ff86b8', '#e3336f'], red: ['#ff7f77', '#de2f28'], orange: ['#ffb54a', '#ff7f00'], yellow: ['#ffe170', '#f2b100'],
  green: ['#62f085', '#20b043'], teal: ['#62e3d9', '#0ea397'], black: ['#3d3d44', '#141417'], white: ['#ffffff', '#e6e6ec'],
};
/** The colours someone can pick; the rest of the time a button gets one of the bright ones from its id. */
export const tileChoices = Object.keys(tileColors);
const bright = ['blue', 'indigo', 'purple', 'pink', 'red', 'orange', 'green', 'teal'];

export const gradient = (name: string) => { const [a, b] = tileColors[name] ?? tileColors.gray; return `linear-gradient(180deg, ${a}, ${b})`; };
export const glyphOn = (name: string) => (name === 'white' || name === 'yellow' ? '#1c1c1f' : '#fff');

/** A colour for a button nobody chose one for: always the same for the same button. */
export function colorFor(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return bright[h % bright.length];
}

/**
 * How an app's own icon sits in its tile. An icon that is already a full square fills the tile. Otherwise it
 * sits on white when it has many colours (like Chrome's) and on a dark shade of its colour when it has one.
 */
export function iconBackground(img: HTMLImageElement): { full: boolean; bg: string } {
  const fallback = { full: false, bg: '#fff' };
  try {
    const n = 40, canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data;
    const alpha = (x: number, y: number) => px[(y * n + x) * 4 + 3];
    // Corners a little inside, since square icons often have slightly rounded ones.
    const k = 5, full = [alpha(k, k), alpha(n - 1 - k, k), alpha(k, n - 1 - k), alpha(n - 1 - k, n - 1 - k)].every((a) => a > 230)
      && [alpha(n >> 1, 1), alpha(1, n >> 1)].every((a) => a > 230);
    let x = 0, y = 0, w = 0, light = 0, count = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) continue;
      const [h, s, l] = hsl(px[i], px[i + 1], px[i + 2]);
      light += l; count++;
      if (s < .25 || l < .12 || l > .92) continue;
      x += Math.cos(h * 2 * Math.PI); y += Math.sin(h * 2 * Math.PI); w++;
    }
    if (!count) return fallback;
    // Its own square: the background is the colour of its corners, so the smaller picture sits on the same colour.
    if (full) {
      const at = (x: number, y: number) => px.slice((y * n + x) * 4, (y * n + x) * 4 + 3);
      const corners = [at(k, k), at(n - 1 - k, k), at(k, n - 1 - k), at(n - 1 - k, n - 1 - k)];
      const mean = [0, 1, 2].map((c) => Math.round(corners.reduce((sum, p) => sum + p[c], 0) / 4));
      return { full, bg: `rgb(${mean.join(' ')})` };
    }
    // Hues pointing every way cancel out: many colours.
    const spread = w ? Math.hypot(x, y) / w : 0;
    if (w < count * .15 || spread < .75) return light / count > .7 ? { full, bg: '#1f1f24' } : fallback;
    const hue = Math.round(((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * 360);
    return { full, bg: `linear-gradient(180deg, hsl(${hue} 22% 22%), hsl(${hue} 22% 9%))` };
  } catch { return fallback; }
}

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

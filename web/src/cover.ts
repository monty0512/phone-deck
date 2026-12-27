/** Colours taken from an album cover, so the music widget matches the song. */
export interface Colors { bg: string; accent: string; text: string; muted: string; line: string; card: string }

export async function coverColors(img: HTMLImageElement): Promise<Colors | null> {
  try {
    await img.decode();
    const size = 24;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, size, size);
    return pick(g.getImageData(0, 0, size, size).data);
  } catch { return null; }
}

/** The most colourful hue of the picture wins; greys and near-black count little. */
export function pick(px: Uint8ClampedArray): Colors | null {
  let x = 0, y = 0, weight = 0, sat = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [h, s, l] = hsl(px[i], px[i + 1], px[i + 2]);
    const w = (s * s + 0.02) * (1 - Math.abs(l - 0.5) * 1.6);
    if (w <= 0) continue;
    x += Math.cos(h * 2 * Math.PI) * w; y += Math.sin(h * 2 * Math.PI) * w; weight += w; sat += s * w;
  }
  if (!weight) return null;
  const hue = Math.round(((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * 360);
  const s = Math.round(Math.min(70, (sat / weight) * 100));
  return {
    bg: `linear-gradient(135deg, hsl(${hue} ${s}% 24%) 0%, hsl(${hue} ${Math.round(s * .7)}% 14%) 55%, hsl(${hue} ${Math.round(s * .4)}% 9%) 100%)`,
    // One in black and white has no hue to make stronger.
    accent: `hsl(${hue} ${s < 9 ? s : Math.max(s, 55)}% ${s < 9 ? 82 : 68}%)`,
    text: `hsl(${hue} 30% 95%)`,
    muted: `hsl(${hue} ${Math.min(s, 40)}% 72%)`,
    line: `hsl(${hue} ${s}% 28%)`,
    card: `hsl(${hue} ${Math.round(s * .6)}% 17%)`,
  };
}

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

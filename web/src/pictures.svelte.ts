import type { CustomTheme } from '../../shared/types.ts';
import { api } from './api.ts';
import { tonesOf, type Tones } from './palette.ts';
import { dressOf, type Dress } from './songdress.ts';
import { drawPictures } from './theme.ts';

/** The pictures behind themes: asked for once, blurred and darkened here, and used as any other background. */
const files = new Map<string, Promise<HTMLImageElement>>();
const ready = $state<Record<string, string>>({});
/** The last one each theme had, while the next is made. */
const last = new Map<string, string>(), wanted = new Map<string, string>();

function opened(data: string): Promise<HTMLImageElement> { const img = new Image(); img.src = data; return img.decode().then(() => img); }
function file(id: string): Promise<HTMLImageElement> {
  let f = files.get(id);
  if (!f) {
    f = api<{ data: string }>('GET', `/api/pictures?id=${id}`).then(({ data }) => opened(data));
    files.set(id, f);
    // It may be there the next time it is asked for.
    f.catch(() => setTimeout(() => files.delete(id), 10_000));
  }
  return f;
}
function drawn(img: HTMLImageElement, blur: number, dark: number, most: number): string {
  const scale = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!, far = blur / 100 * w * .035;
  if (far && 'filter' in g) {
    g.filter = `blur(${far}px)`;
    // A little beyond the edges, where a blur lets what is behind show.
    g.drawImage(img, -far * 2, -far * 2, w + far * 4, h + far * 4);
    g.filter = 'none';
  } else if (far) {
    const small = document.createElement('canvas'), by = 1 + far * .8;
    small.width = Math.max(4, w / by); small.height = Math.max(4, h / by);
    small.getContext('2d')!.drawImage(img, 0, 0, small.width, small.height);
    g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, w, h);
  } else g.drawImage(img, 0, 0, w, h);
  g.fillStyle = `rgb(8 8 14 / ${dark / 100})`; g.fillRect(0, 0, w, h);
  return canvas.toDataURL('image/jpeg', .82);
}
/** The background of a theme with a picture, '' while there is none to show. `small`: for one of many in a list. */
export function pictureOf(c: CustomTheme, small = false): string {
  if (!c.photo || typeof document === 'undefined') return '';
  const { id, blur, dark } = c.photo, slot = `${c.id}|${small}`, key = `${id}|${blur}|${dark}|${small}`;
  const url = ready[key];
  if (url) { last.set(slot, url); return `url(${url}) center / cover no-repeat`; }
  if (wanted.get(slot) !== key) {
    wanted.set(slot, key);
    void file(id).then((img) => {
      // With the finger still on a slider, only the newest is worth making.
      if (wanted.get(slot) !== key) return;
      wanted.delete(slot);
      ready[key] = drawn(img, blur, dark, small ? 560 : 1280);
      const all = Object.keys(ready);
      if (all.length > 90) delete ready[all[0]];
    }, () => { if (wanted.get(slot) === key) setTimeout(() => wanted.delete(slot), 10_000); });
  }
  const before = last.get(slot);
  return before ? `url(${before}) center / cover no-repeat` : '';
}

/** The picture as it is, small: what was chosen. */
export const bareOf = (id: string): string => pictureOf({ id: 'chosen', photo: { id, blur: 0, dark: 0 } } as CustomTheme, true);

drawPictures(pictureOf);

/** Its colours, from a small copy. */
export async function tonesFrom(id: string): Promise<Tones> { return read(await file(id)); }
function read(img: CanvasImageSource): Tones {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 64, 64);
  return tonesOf(g.getImageData(0, 0, 64, 64).data);
}
/** The cover of a song as what the panel wears; null when it cannot be read. */
export async function dressFrom(img: HTMLImageElement): Promise<Dress | null> {
  try { await img.decode(); const { dark, ...d } = dressOf(read(img)); return { ...d, backdrop: `url(${drawn(img, 100, dark, 480)}) center / cover no-repeat` }; } catch { return null; }
}
/** A chosen file made as small as a screen needs, and kept on Phone Deck. The original stays where it is. */
export async function keepPicture(from: Blob): Promise<string> {
  const img = await createImageBitmap(from), scale = Math.min(1, 1600 / Math.max(img.width, img.height)), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  let data = '';
  for (const q of [.82, .7, .55, .4, .25]) { data = canvas.toDataURL('image/jpeg', q); if (data.length < 430_000) break; }
  return keepData(data);
}
export async function keepData(data: string): Promise<string> {
  const { id } = await api<{ id: string }>('POST', '/api/pictures', { data });
  if (!files.has(id)) files.set(id, opened(data));
  await files.get(id);
  return id;
}
/** The file itself, to take it to another Phone Deck. */
export const pictureData = async (id: string) => (await api<{ data: string }>('GET', `/api/pictures?id=${id}`)).data;

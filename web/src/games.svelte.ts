import Steam from '@tabler/icons-svelte/icons/brand-steam';
import Xbox from '@tabler/icons-svelte/icons/brand-xbox';
import { stores, type Game, type Settings, type Store } from '../../shared/types.ts';
import { api } from './api.ts';
import { saveSettings } from './edits.ts';
import { artOf } from './gameart.svelte.ts';
import { proxied } from './net.ts';

/** Each store: its name, and its mark (an icon, or the logo of its web page with a letter until it is there). */
export const storeInfo: Record<Store, { name: string; icon?: typeof Steam | typeof Xbox; site?: string; letter: string }> = {
  steam: { name: 'Steam', icon: Steam, letter: 'S' }, riot: { name: 'Riot', site: 'www.riotgames.com', letter: 'R' }, /* Epic's page does not let its logo be read. */ epic: { name: 'Epic', letter: 'E' },
  xbox: { name: 'Xbox', icon: Xbox, letter: 'X' }, battlenet: { name: 'Battle.net', site: 'www.blizzard.com', letter: 'B' }, ea: { name: 'EA', site: 'www.ea.com', letter: 'EA' },
  ubisoft: { name: 'Ubisoft', site: 'www.ubisoft.com', letter: 'U' }, gog: { name: 'GOG', site: 'www.gog.com', letter: 'G' }, app: { name: 'Mac', letter: 'M' },
};
/** The stores with games, in a fixed order, and how many each has. */
export const storesOf = (list: Game[]) => stores.flatMap((id) => { const n = list.filter((g) => g.store === id).length; return n ? [{ id, n }] : []; });

type Which = { id: string; store: Store; app: string; art?: string };
/**
 * Where to find a game's picture, tried in turn. Steam: the copy it keeps on the PC, then its public tall cover, then
 * the wide header. The rest: the cover their store tells of, one looked for by its name, then the icon the game came with. Past
 * the last one, its name. `wide`: for a place wider than it is tall.
 */
export function pictures(g: Which, wide = false): { src: string; icon?: boolean }[] {
  const here = `/api/games/cover?id=${encodeURIComponent(g.id)}`, far = `https://cdn.cloudflare.steamstatic.com/steam/apps/${encodeURIComponent(g.app)}/`;
  const looked = artOf(g.id).map((src) => ({ src }));
  if (g.store === 'steam') return [...(wide ? [{ src: `${far}library_hero.jpg` }] : [{ src: here }, { src: `${far}library_600x900.jpg` }]), { src: `${far}header.jpg` }, ...looked, ...(wide ? [{ src: here }] : [])];
  const own = g.art ? [{ src: proxied(g.art) }] : [];
  return [...(wide ? [...looked, ...own] : [...own, ...looked]), { src: here, icon: true }];
}

const read = (key: string) => { try { return localStorage[key] ?? ''; } catch { return ''; } };
/** The pictures somebody chose for their games: which, as the settings say, and those already here. */
const chosen = $state<{ map: Record<string, string> }>({ map: {} }), here = $state<Record<string, string>>({}), asked = new Set<string>();
function bring(name: string): void {
  if (asked.has(name)) return;
  asked.add(name);
  // It may be there the next time it is asked for.
  api<{ data: string }>('GET', `/api/pictures?id=${name}`).then(({ data }) => (here[name] = data), () => setTimeout(() => asked.delete(name), 10_000));
}
/** '' without one. Until 0.8 they were kept on each device. */
export function ownPicture(id: string): string {
  const name = chosen.map[id];
  if (!name) return read(`game:${id}`);
  if (!here[name]) bring(name);
  return here[name] ?? '';
}
let save: (patch: Partial<Settings>) => Promise<unknown> = saveSettings, line: Promise<unknown> = Promise.resolve();
/** The settings page of the PC saves in its own way. */
export const saveArtWith = (f: typeof save): void => { save = f; };
const forget = (id: string) => { try { delete localStorage[`game:${id}`]; } catch { /* private browsing */ } };
/** For every panel; '' takes it away. False when it could not be saved. One at a time, so that none is lost. */
export function setPicture(id: string, src: string): Promise<boolean> {
  const next = line.then(async () => {
    try {
      const map = { ...chosen.map };
      if (src) { const { id: name } = await api<{ id: string }>('POST', '/api/pictures', { data: src }); here[name] = src; map[id] = name; } else delete map[id];
      if (!(await save({ gameArt: map }))) return false;
      chosen.map = map; forget(id);
      return true;
    } catch { return false; }
  });
  line = next;
  return next;
}
let moved = false;
/** What the settings say. `move`: the ones this device kept by itself go with the rest, once. */
export function useArt(map: Record<string, string> | undefined, move = false): void {
  if (!map) return;
  if (JSON.stringify(map) !== JSON.stringify(chosen.map)) chosen.map = { ...map };
  if (!move || moved) return;
  moved = true;
  let old: string[] = [];
  try { old = Object.keys(localStorage).filter((k) => k.startsWith('game:')); } catch { /* private browsing */ }
  for (const k of old) {
    const id = k.slice(5), img = new Image();
    if (map[id]) { forget(id); continue; }
    img.src = read(k);
    void img.decode().then(() => setPicture(id, drawn(img, img.naturalWidth, img.naturalHeight))).catch(() => { /* it stays where it was */ });
  }
}
/** Tall like a cover, and no larger than a phone shows. */
function drawn(from: CanvasImageSource, w: number, h: number): string {
  const c = document.createElement('canvas'), k = Math.max((c.width = 400) / w, (c.height = 600) / h), g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(from, (c.width - w * k) / 2, (c.height - h * k) / 2, w * k, h * k);
  return c.toDataURL('image/jpeg', .84);
}
export async function asCover(file: Blob): Promise<string> {
  // Read straight from the file: the page may not show an address of its own making (its Content-Security-Policy).
  const i = await createImageBitmap(file);
  try { return drawn(i, i.width, i.height); } finally { i.close(); }
}

/** When each game was last opened or seen running from here: most stores do not say when somebody played. */
const opened = $state<Record<string, number>>((() => { try { return JSON.parse(read('gamesOpened') || '{}'); } catch { return {}; } })());
export function played(id: string): void {
  if (Date.now() - (opened[id] ?? 0) < 60_000) return;
  opened[id] = Date.now();
  try { localStorage.gamesOpened = JSON.stringify(opened); } catch { /* private browsing */ }
}
export const lastPlayed = (g: Game) => Math.max(g.played, opened[g.id] ?? 0);
export const recent = (list: Game[]) => [...list].sort((a, b) => lastPlayed(b) - lastPlayed(a));

const kept = read('gamesStore');
/** The store chosen, the same for every widget of games. */
export const choice = $state<{ store: Store | '' }>({ store: (stores as readonly string[]).includes(kept) ? kept as Store : '' });
export const chooseStore = (s: Store | '') => { choice.store = s; try { localStorage.gamesStore = s; } catch { /* private browsing */ } };

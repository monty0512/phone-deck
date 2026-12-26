import Steam from '@tabler/icons-svelte/icons/brand-steam';
import Xbox from '@tabler/icons-svelte/icons/brand-xbox';
import { stores, type Game, type Store } from '../../shared/types.ts';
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
/** The pictures somebody chose for a game, kept on this device. */
const mine = $state<Record<string, string>>({});
export const ownPicture = (id: string): string => mine[id] ?? read(`game:${id}`);
/** False when it does not fit any more. */
export function setPicture(id: string, src: string): boolean {
  try { if (src) localStorage[`game:${id}`] = src; else delete localStorage[`game:${id}`]; } catch { return false; }
  mine[id] = src;
  return true;
}
/** Made tall like a cover and small, whatever it was. */
export async function asCover(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const i = new Image(); i.src = url; await i.decode();
    const c = document.createElement('canvas'), w = c.width = 300, h = c.height = 450, k = Math.max(w / i.naturalWidth, h / i.naturalHeight), g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(i, (w - i.naturalWidth * k) / 2, (h - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k);
    return c.toDataURL('image/webp', .85);
  } finally { URL.revokeObjectURL(url); }
}

/** When each game was last opened or seen running from here: most stores do not say when somebody played. */
const opened = $state<Record<string, number>>((() => { try { return JSON.parse(read('gamesOpened') || '{}'); } catch { return {}; } })());
export function played(id: string): void {
  if (Date.now() - (opened[id] ?? 0) < 60_000) return;
  opened[id] = Date.now();
  try { localStorage.gamesOpened = JSON.stringify(opened); } catch { /* private browsing */ }
}
export const recent = (list: Game[]) => { const at = (g: Game) => Math.max(g.played, opened[g.id] ?? 0); return [...list].sort((a, b) => at(b) - at(a)); };

const kept = read('gamesStore');
/** The store chosen, the same for every widget of games. */
export const choice = $state<{ store: Store | '' }>({ store: (stores as readonly string[]).includes(kept) ? kept as Store : '' });
export const chooseStore = (s: Store | '') => { choice.store = s; try { localStorage.gamesStore = s; } catch { /* private browsing */ } };

import type { Store } from '../../shared/types.ts';
import { fetchJson, fetchText, proxied } from './net.ts';

/**
 * A picture for the games whose store gives none: the one of Steam's public shop when it sells a game with exactly that name, and
 * if not the one its own official page shows of itself. Asked for once, only with the name of the game, and kept on this device.
 */
const pages: Record<string, string> = {
  teamfighttactics: 'https://teamfighttactics.leagueoflegends.com/en-us/', leagueoflegends: 'https://www.leagueoflegends.com/en-us/', valorant: 'https://playvalorant.com/en-us/',
  legendsofruneterra: 'https://playruneterra.com/en-us/', minecraft: 'https://www.minecraft.net/en-us', minecraftlauncher: 'https://www.minecraft.net/en-us', overwatch: 'https://overwatch.blizzard.com/en-us/', overwatch2: 'https://overwatch.blizzard.com/en-us/', roblox: 'https://www.roblox.com/',
  robloxplayer: 'https://www.roblox.com/',
};
export const plainName = (name: string) => name.normalize('NFD').replace(/[™®©]/g, '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** The picture a page shows of itself; when that is only a logo, the first wide one in it. */
export function pageArt(html: string, base: string): string[] {
  const page = new DOMParser().parseFromString(html, 'text/html'), told = page.querySelector('meta[property="og:image"], meta[name="og:image"]')?.getAttribute('content') ?? '';
  const sizeIn = (u: string) => { const m = /-(\d{2,5})x(\d{2,5})\.(?:jpe?g|png|webp)/i.exec(u); return m ? [Number(m[1]), Number(m[2])] : null; };
  const own = told && URL.canParse(told, base) ? new URL(told, base).href : '', size = own ? sizeIn(own) : null;
  const wide = [...html.matchAll(/https:\/\/[^"'\\\s()<>]+-\d{3,5}x\d{3,5}\.(?:jpe?g|png|webp)/gi)].map((m) => m[0]).find((u) => { const s = sizeIn(u); return s && s[0] >= 1000 && s[0] / s[1] > 1.3 && s[0] / s[1] < 2.6; });
  return [...(own.startsWith('https:') && (!size || size[0] >= 400) ? [own] : []), ...(wide ? [`${wide}?w=1200&fm=webp&fit=max`] : [])];
}
async function ofSteam(app: string): Promise<string[]> {
  const far = `https://cdn.cloudflare.steamstatic.com/steam/apps/${app}/`, { data } = await fetchJson<Record<string, { data?: { header_image?: string } }>>(`https://store.steampowered.com/api/appdetails?appids=${app}&filters=basic`);
  const head = data?.[app]?.data?.header_image ?? '';
  return [`${far}library_hero.jpg`, `${far}library_600x900.jpg`, ...(head.startsWith('https:') ? [head] : [])];
}
async function look(store: Store, app: string, name: string): Promise<string[]> {
  if (store === 'steam') return ofSteam(app);
  const plain = plainName(name);
  if (pages[plain]) return pageArt((await fetchText(pages[plain])).text, pages[plain]);
  const { data } = await fetchJson<{ items?: { id: number; name: string; type?: string }[] }>(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(name)}&cc=us&l=en`);
  const same = plain ? data.items?.find((i) => plainName(i.name) === plain) : undefined;
  return same ? ofSteam(String(same.id)) : [];
}

const DAY = 86_400_000;
const found = $state<Record<string, string[]>>({});
const asked = new Set<string>();
const line: (() => Promise<void>)[] = [];
let busy = 0;
async function next(): Promise<void> {
  const one = busy < 2 ? line.shift() : undefined;
  if (!one) return;
  busy++;
  await one();
  busy--;
  void next();
}
/** What is known by now; [] while it is looked for, and when there is none. */
export const artOf = (id: string): string[] => found[id] ?? [];
export function wantArt(g: { id: string; store: Store; app: string; name: string }): void {
  if (asked.has(g.id) || document.documentElement.classList.contains('learning')) return;
  asked.add(g.id);
  const key = `gameart:${g.id}`;
  try { const kept = JSON.parse(localStorage[key] ?? 'null'); if (kept && (kept.list.length ? Date.now() - kept.at < 30 * DAY : Date.now() - kept.at < DAY)) { found[g.id] = kept.list; return; } } catch { /* asked for again */ }
  line.push(async () => {
    try {
      const list = (await look(g.store, g.app, g.name)).slice(0, 3).map(proxied);
      found[g.id] = list;
      try { localStorage[key] = JSON.stringify({ at: Date.now(), list }); } catch { /* full or private */ }
    } catch { /* without internet it is asked for the next time */ }
  });
  void next();
}

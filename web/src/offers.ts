import { offers, siteOf, stepOf, type ActionSection, type From, type Offer } from '../../shared/actions.ts';
import { findApps, type FoundApp } from '../../shared/search.ts';
import type { System } from '../../shared/systems.ts';
import type { Lang } from '../../shared/types.ts';

export const appOffer = (a: FoundApp): Offer => ({ key: `t:${a.target}`, name: a.name.trim().slice(0, 40), icon: 'app', words: a.name, confirm: false, from: { target: a.target } });

/** The page something of the gallery opens, for its logo. */
export function siteOfOffer(from: From): string {
  const step = 'url' in from ? { type: 'url' as const, url: from.url } : 'action' in from ? stepOf(from.action, 'windows') : null;
  return step ? siteOf([step]) : '';
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** A page of the web from what someone typed: "ejemplo.com" is enough. null: that is no address. */
export function webOffer(text: string): Offer | null {
  const s = text.trim(), full = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  if (!s || /\s/.test(s) || !URL.canParse(full)) return null;
  const u = new URL(full), host = u.hostname.replace(/^www\./, '');
  if (!/^[^.]+(\.[^.]+)+$/.test(host) || /^\d+(\.\d+)*$/.test(host.split('.').at(-1)!) && !/^\d+(\.\d+){3}$/.test(host)) return null;
  const word = host.split('.')[0];
  return { key: `u:${u.href}`, name: (/^\d/.test(host) ? host : word[0].toUpperCase() + word.slice(1)).slice(0, 40), icon: 'world', words: host, confirm: false, from: { url: u.href } };
}

/** Apps first, then what they can do with other words in mind, then the shortcuts of the ready groups; an address typed whole is offered as it is. */
export function findOffers(query: string, apps: Offer[], actions: Offer[], ready: Offer[]): Offer[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const rank = (o: Offer) => {
    const name = plain(o.name), all = `${name} ${plain(o.words)}`;
    if (!words.every((w) => all.split(/[^\p{L}\p{N}]+/u).some((x) => x.startsWith(w)) || name.includes(w))) return -1;
    return name.startsWith(words[0]) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2;
  };
  const best = (list: Offer[]) => list.map((o) => ({ o, r: rank(o) })).filter((x) => x.r >= 0).sort((a, b) => a.r - b.r).map((x) => x.o);
  const byTarget = new Map(apps.map((o) => [(o.from as { target: string }).target, o]));
  const found = findApps(apps.map((o) => ({ name: o.words, target: (o.from as { target: string }).target })), query, 40).map((a) => byTarget.get(a.target)!);
  const web = /\.\p{L}{2,}/u.test(query) ? webOffer(query) : null;
  return [...(web ? [web] : []), ...found, ...best(actions), ...best(ready)];
}

/** Programs most people want at hand, as their names start. */
const known = ['spotify', 'google chrome', 'microsoft edge', 'firefox', 'brave', 'safari', 'whatsapp', 'discord', 'visual studio code', 'steam', 'word', 'excel', 'microsoft teams', 'zoom', 'slack', 'telegram', 'obs studio', 'photoshop', 'adobe photoshop', 'notion', 'claude', 'epic games', 'outlook', 'finder', 'calculadora', 'calculator', 'terminal'];
const usual: [ActionSection, string[]][] = [['sound', ['mic', 'mute', 'play', 'next']], ['pc', ['shot', 'cutout', 'lock', 'desktop', 'files']], ['webs', ['youtube', 'whatsapp', 'gmail', 'claude']], ['keys', ['copy', 'paste']]];
/** What most people add, first those of its apps that this PC has. */
export function forYou(apps: Offer[], system: System, lang: Lang): Offer[] {
  const mine = known.flatMap((k) => apps.find((a) => plain(a.name) === k) ?? apps.find((a) => plain(a.name).startsWith(`${k} `)) ?? []);
  const rest = usual.flatMap(([section, ids]) => { const all = offers(section, system, lang); return ids.flatMap((id) => all.find((o) => o.key === `a:${id}`) ?? []); });
  const names = new Set(mine.map((o) => plain(o.name)));
  return [...new Set(mine)].slice(0, 10).concat(rest.filter((o) => !names.has(plain(o.name))));
}

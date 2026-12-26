import { fetchText } from './net.ts';

/** Google News sections the widget can show as tabs, besides "mine" (the person's own feeds). */
export const sections = ['top', 'nation', 'world', 'business', 'technology', 'entertainment', 'sports', 'science', 'health'] as const;
export type Section = (typeof sections)[number] | 'mine';
export const defaultSections: Section[] = ['top', 'nation', 'technology', 'sports'];

export function chosenSections(source: string): Section[] {
  const ids = source.split(',').filter((x): x is Section => (sections as readonly string[]).includes(x) || x === 'mine');
  return ids.length ? ids : defaultSections;
}

/** What a news widget has chosen, kept in its `source`: tabs, outlets left out ("-se") and "@here" to open them on the phone. */
export interface NewsChoice { sections: Section[]; off: string[]; here: boolean }
export const readNews = (w: { source: string; look: string }): NewsChoice => ({
  sections: chosenSections(w.source), off: w.source.split(',').filter((x) => x.startsWith('-')).map((x) => x.slice(1)), here: w.look === 'here' || w.source.split(',').includes('@here'),
});
export const writeNews = (c: NewsChoice): string => [...c.sections, ...c.off.map((x) => `-${x}`), ...(c.here ? ['@here'] : [])].join(',');
const turned = <V,>(list: V[], x: V) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
/** One tab or one outlet the other way; there is always one of each left. */
export function switchNews(c: NewsChoice, what: { section: Section } | { outlet: string }, lang: string): NewsChoice {
  if ('section' in what) { const sections = turned(c.sections, what.section); return sections.length ? { ...c, sections } : c; }
  const off = turned(c.off, what.outlet);
  return outletsOf(lang).every((o) => off.includes(o.id)) ? c : { ...c, off };
}

/** An outlet with feeds of its own, which bring pictures (Google News' do not), by section. */
export interface Outlet { id: string; name: string; site: string; feeds: Partial<Record<Section, string>> }
const under = (base: string, end: string, of: Partial<Record<Section, string>>) => Object.fromEntries(Object.entries(of).map(([k, v]) => [k, base + v + end])) as Outlet['feeds'];
const spanish: Outlet[] = [
  { id: 'et', name: 'El Tiempo', site: 'eltiempo.com', feeds: under('https://www.eltiempo.com/rss/', '.xml', { top: 'politica', nation: 'colombia', world: 'mundo', business: 'economia', technology: 'tecnosfera', entertainment: 'cultura', sports: 'deportes', science: 'vida_ciencia', health: 'salud' }) },
  { id: 'ee', name: 'El Espectador', site: 'elespectador.com', feeds: { top: 'https://www.elespectador.com/arc/outboundfeeds/discover/?outputType=xml' } },
  { id: 'se', name: 'Semana', site: 'semana.com', feeds: { top: 'https://www.semana.com/arc/outboundfeeds/rss/?outputType=xml', ...under('https://www.semana.com/arc/outboundfeeds/rss/category/', '/?outputType=xml', { world: 'mundo', business: 'economia', technology: 'tecnologia', sports: 'deportes', health: 'salud' }) } },
  { id: 'ec', name: 'El Colombiano', site: 'elcolombiano.com', feeds: under('https://www.elcolombiano.com/rss/', '.xml', { nation: 'colombia', technology: 'tecnologia', entertainment: 'entretenimiento', sports: 'deportes' }) },
  { id: 'ib', name: 'Infobae', site: 'infobae.com', feeds: { nation: 'https://www.infobae.com/arc/outboundfeeds/rss/category/colombia/?outputType=xml' } },
  { id: 'bm', name: 'BBC Mundo', site: 'bbc.com', feeds: { top: 'https://feeds.bbci.co.uk/mundo/rss.xml', world: 'https://feeds.bbci.co.uk/mundo/rss.xml' } },
  { id: 'ep', name: 'El País', site: 'elpais.com', feeds: under('https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/', '/portada', { world: 'internacional', business: 'economia', technology: 'tecnologia', entertainment: 'cultura', sports: 'deportes', science: 'ciencia', health: 'salud-y-bienestar' }) },
  { id: 'fr', name: 'France 24', site: 'france24.com', feeds: { world: 'https://www.france24.com/es/rss' } },
  { id: 'po', name: 'Portafolio', site: 'portafolio.co', feeds: { business: 'https://www.portafolio.co/rss/economia.xml' } },
  { id: 'xa', name: 'Xataka', site: 'xataka.com', feeds: { technology: 'https://www.xataka.com/feedburner.xml' } },
  { id: 'ma', name: 'Marca', site: 'marca.com', feeds: { sports: 'https://e00-marca.uecdn.es/rss/portada.xml' } },
  { id: 'es', name: 'Espinof', site: 'espinof.com', feeds: { entertainment: 'https://www.espinof.com/feedburner.xml' } },
  { id: 'ng', name: 'National Geographic', site: 'nationalgeographic.com.es', feeds: { science: 'https://www.nationalgeographic.com.es/feeds/rss.xml' } },
  { id: 'vi', name: 'Vitónica', site: 'vitonica.com', feeds: { health: 'https://www.vitonica.com/feedburner.xml' } },
];
const english: Outlet[] = [
  { id: 'bb', name: 'BBC', site: 'bbc.com', feeds: { ...under('https://feeds.bbci.co.uk/news/', 'rss.xml', { top: '', nation: 'world/us_and_canada/', world: 'world/', business: 'business/', technology: 'technology/', entertainment: 'entertainment_and_arts/', science: 'science_and_environment/', health: 'health/' }), sports: 'https://feeds.bbci.co.uk/sport/rss.xml' } },
  { id: 'ny', name: 'New York Times', site: 'nytimes.com', feeds: under('https://rss.nytimes.com/services/xml/rss/nyt/', '.xml', { top: 'HomePage', nation: 'US', world: 'World', business: 'Business', technology: 'Technology', entertainment: 'Arts', science: 'Science', health: 'Health' }) },
  { id: 'np', name: 'NPR', site: 'npr.org', feeds: { top: 'https://feeds.npr.org/1001/rss.xml' } },
  { id: 've', name: 'The Verge', site: 'theverge.com', feeds: { technology: 'https://www.theverge.com/rss/index.xml' } },
  { id: 'ar', name: 'Ars Technica', site: 'arstechnica.com', feeds: { technology: 'https://feeds.arstechnica.com/arstechnica/index' } },
  { id: 'wi', name: 'Wired', site: 'wired.com', feeds: { technology: 'https://www.wired.com/feed/rss' } },
];
export const outletsOf = (lang: string): Outlet[] => (lang === 'en' ? english : spanish);

/** Google News in the panel's language: Colombia in Spanish, the United States in English. */
export function googleUrl(section: Exclude<Section, 'mine'>, lang: string): string {
  const q = lang === 'en' ? 'hl=en-US&gl=US&ceid=US:en' : 'hl=es-419&gl=CO&ceid=CO:es-419';
  return section === 'top' ? `https://news.google.com/rss?${q}` : `https://news.google.com/rss/headlines/section/topic/${section.toUpperCase()}?${q}`;
}

export interface Story { title: string; from: string; link: string }
export interface Item { title: string; link: string; when: number; image: string; from: string; site: string; related: Story[]; coverage: string }

const textOf = (e: Element | null | undefined) => (e?.textContent ?? '').trim();
const https = (u: string | null | undefined) => (u && /^https:\/\//.test(u) ? u : '');
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** Reads an RSS or Atom feed, Google News' included (its other outlets for the same story become `related`). */
export function readFeed(xml: string): Item[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const feedName = textOf(doc.querySelector('channel > title, feed > title'));
  return [...doc.querySelectorAll('item, entry')].slice(0, 40).map((e): Item => {
    const linkEl = e.querySelector('link[rel="alternate"], link[href]') ?? e.querySelector('link');
    const link = https(linkEl?.getAttribute('href') || textOf(linkEl));
    const sourceEl = e.querySelector('source');
    const from = textOf(sourceEl) || feedName;
    let title = textOf(e.querySelector('title'));
    if (sourceEl && title.endsWith(` - ${from}`)) title = title.slice(0, -from.length - 3);
    const body = textOf(e.querySelector('description, content, summary')) + (e.getElementsByTagName('content:encoded')[0]?.textContent ?? '');
    const media = [...e.getElementsByTagName('media:content'), ...e.getElementsByTagName('media:thumbnail')].find((m) => !/^(video|audio)/.test(m.getAttribute('type') ?? m.getAttribute('medium') ?? ''));
    const enclosure = e.querySelector('enclosure[type^="image"]');
    let image = https(media?.getAttribute('url') || enclosure?.getAttribute('url'));
    const related: Story[] = [];
    let coverage = '';
    if (body.includes('<')) {
      const html = new DOMParser().parseFromString(body, 'text/html');
      if (!image) image = https(html.querySelector('img')?.getAttribute('src'));
      // Google News lists the same story in other outlets, then a link to its full coverage.
      for (const li of html.querySelectorAll('li')) {
        const a = li.querySelector('a');
        const href = https(a?.getAttribute('href'));
        if (!href) continue;
        if (li.querySelector('strong')) { coverage = href; continue; }
        const outlet = textOf(li.querySelector('font'));
        if (textOf(a) && outlet && outlet !== from) related.push({ title: textOf(a), from: outlet, link: href });
      }
    }
    const when = Date.parse(textOf(e.querySelector('pubDate, published, updated')) || textOf(e.getElementsByTagName('dc:date')[0])) || 0;
    const site = hostOf(sourceEl?.getAttribute('url') ?? '') || hostOf(link);
    return { title, link, when, image, from, site, related: related.slice(0, 3), coverage };
  }).filter((i) => i.title && i.link);
}

/** The BBC's feeds bring very small pictures; the same ones exist larger. */
const larger = (u: string) => u.replace(/^(https:\/\/ichef\.bbci\.co\.uk\/ace\/[a-z]+\/)\d+\//, '$1800/');
const plain = (s: string) => s.normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** Several outlets in one list, newest first: no story twice, and none of them alone in it because it publishes more. */
export function mix(lists: Item[][], now: number, each = 12): Item[] {
  const days = 4 * 86_400_000;
  const kept = lists.flatMap((l) => {
    const sorted = [...l].sort((a, b) => b.when - a.when), fresh = sorted.filter((i) => !i.when || now - i.when < days);
    return (fresh.length >= 3 ? fresh : sorted).slice(0, each);
  });
  return once(kept.sort((a, b) => b.when - a.when)).slice(0, 40);
}

/** No story twice, by what it says or by where it is: two outlets may share one. */
function once(list: Item[]): Item[] {
  const seen = new Set<string>();
  return list.filter((i) => { const k = plain(i.title); if (seen.has(k) || seen.has(i.link)) return false; seen.add(k); seen.add(i.link); return true; });
}

/** A tab's stories: the outlets that have that section, or the person's own feeds. Google News comes in when they have too little. */
export async function loadSection(section: Section, lang: string, feeds: string[], off: string[] = []): Promise<Item[]> {
  if (section !== 'mine') {
    const google = async () => readFeed((await fetchText(googleUrl(section, lang))).text);
    const own = outletsOf(lang).filter((o) => o.feeds[section] && !off.includes(o.id));
    const read = await Promise.allSettled(own.map(async (o) => readFeed((await fetchText(o.feeds[section]!)).text).map((i) => ({ ...i, from: o.name, site: o.site, image: larger(i.image) }))));
    const mine = mix(read.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])), Date.now(), own.length > 1 ? 12 : 40);
    if (mine.length >= 6) return mine;
    // Its stories go after: they have no pictures.
    const more = await google().catch((e) => { if (!mine.length) throw e; return []; });
    return once([...mine, ...more]).slice(0, 40);
  }
  const got = await Promise.allSettled(feeds.map(async (u) => readFeed((await fetchText(u)).text)));
  if (got.length && got.every((g) => g.status === 'rejected')) throw new Error('feeds');
  return once(got.flatMap((g) => (g.status === 'fulfilled' ? g.value : [])).sort((a, b) => b.when - a.when)).slice(0, 40);
}

/** The outlet's icon, through the PC like every picture. */
export const iconOf = (site: string) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(site)}&sz=64`;

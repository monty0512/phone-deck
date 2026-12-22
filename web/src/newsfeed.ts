import { fetchText } from './net.ts';

/** Google News sections the widget can show as tabs, besides "mine" (the person's own feeds). */
export const sections = ['top', 'nation', 'world', 'business', 'technology', 'entertainment', 'sports', 'science', 'health'] as const;
export type Section = (typeof sections)[number] | 'mine';
export const defaultSections: Section[] = ['top', 'nation', 'technology', 'sports'];

export function chosenSections(source: string): Section[] {
  const ids = source.split(',').filter((x): x is Section => (sections as readonly string[]).includes(x) || x === 'mine');
  return ids.length ? ids : defaultSections;
}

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
    const media = [...e.getElementsByTagName('media:thumbnail'), ...e.getElementsByTagName('media:content')][0];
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

/** A tab's stories: one Google section, or the person's feeds mixed newest first. */
export async function loadSection(section: Section, lang: string, feeds: string[]): Promise<Item[]> {
  if (section !== 'mine') return readFeed((await fetchText(googleUrl(section, lang))).text);
  const got = await Promise.allSettled(feeds.map(async (u) => readFeed((await fetchText(u)).text)));
  if (got.length && got.every((g) => g.status === 'rejected')) throw new Error('feeds');
  const seen = new Set<string>();
  return got.flatMap((g) => (g.status === 'fulfilled' ? g.value : []))
    .sort((a, b) => b.when - a.when).filter((i) => !seen.has(i.link) && !!seen.add(i.link)).slice(0, 40);
}

/** The outlet's icon, through the PC like every picture. */
export const iconOf = (site: string) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(site)}&sz=64`;

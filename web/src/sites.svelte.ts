import { actions } from '../../shared/actions.ts';
import { fetchText, proxied } from './net.ts';

/**
 * The logo of a web page, for the buttons that open one: the one the site itself gives for a phone's home screen. It is asked for
 * once, through the PC or the phone like every picture of the web, and kept on this device.
 */
const google = 'https://ssl.gstatic.com/images/branding/product/2x/';
/** Where to look first, for sites that do not say it in their page. */
const known: Record<string, string> = {
  'www.google.com': 'https://www.google.com/images/branding/googleg/1x/googleg_standard_color_128dp.png',
  'mail.google.com': `${google}gmail_2020q4_96dp.png`, 'calendar.google.com': `${google}calendar_2020q4_96dp.png`, 'drive.google.com': `${google}drive_2020q4_96dp.png`,
  'maps.google.com': `${google}maps_96dp.png`, 'translate.google.com': `${google}translate_96dp.png`,
  'www.facebook.com': 'https://www.facebook.com/images/fb_icon_325x325.png', 'www.reddit.com': 'https://www.redditstatic.com/shreddit/assets/favicon/192x192.png',
  ...Object.fromEntries(['claude.ai', 'x.com', 'web.whatsapp.com', 'www.twitch.tv', 'github.com'].map((h) => [h, `https://${h}/apple-touch-icon.png`])),
};
const usual = new Map(actions.flatMap((a) => { const s = a.steps.windows; return a.section === 'webs' && s?.type === 'url' ? [[new URL(s.url).host, a.icon] as const] : []; }));
/** Behind logos that come without their own square. */
export const plates: Record<string, string> = { 'www.netflix.com': '#000', 'netflix.com': '#000' };
export const hostOf = (url: string) => (/^https?:\/\//i.test(url) && URL.canParse(url) ? new URL(url).host : '');
/** The site whose logo a button shows: none when someone chose another icon for it. */
export const siteFor = (icon: string, site: string | undefined) => (site && (icon === 'world' || icon.startsWith('brand-') || icon === usual.get(site)) ? site : '');

/** Of what a page and its manifest offer, the best first. */
export function iconsIn(html: string, base: string): { icons: string[]; manifest: string } {
  const page = new DOMParser().parseFromString(html, 'text/html'), at = (href: string | null) => (href && URL.canParse(href, base) ? new URL(href, base).href : '');
  const found = [...page.querySelectorAll('link[rel][href]')].flatMap((l) => {
    const rel = l.getAttribute('rel')!.toLowerCase(), href = at(l.getAttribute('href')), touch = rel.includes('apple-touch-icon');
    if (!href || (!touch && !/(^|\s)icon(\s|$)/.test(rel))) return [];
    const size = parseInt(l.getAttribute('sizes') ?? '') || (touch ? 170 : /\.svg($|\?)/.test(href) ? 150 : 40);
    return [{ href, worth: Math.min(size, 200) + (touch ? 100 : 0) }];
  });
  return { icons: found.sort((a, b) => b.worth - a.worth).map((x) => x.href), manifest: at(page.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? null) };
}

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** The picture, small and square; '' when it is not one that can be seen at this size. The crest of a team may be smaller, and gets a disc behind when it is all dark or all light. */
async function draw(url: string, crest = false): Promise<string> {
  let i: HTMLImageElement;
  try { i = await load(proxied(url)); } catch { return ''; }
  const w = i.naturalWidth || 160, h = i.naturalHeight || 160;
  if (Math.min(w, h) < (crest ? 30 : 44) && !/svg/.test(url) && i.naturalWidth) return '';
  const c = document.createElement('canvas'), n = c.width = c.height = crest ? 112 : 160, k = n / Math.max(w, h), g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(i, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k);
  try {
    const px = g.getImageData(0, 0, n, n).data;
    let seen = 0;
    let light = 0;
    for (let p = 3; p < px.length; p += 64) if (px[p] > 40) { seen++; light += px[p - 3] * .3 + px[p - 2] * .59 + px[p - 1] * .11; }
    light /= seen || 1;
    if (crest && seen > 60 && seen < px.length / 64 * .8 && (light < 70 || light > 225)) disc(g, n, light < 70 ? '#fff' : '#1c1c1e');
    return seen > 60 ? c.toDataURL('image/webp', .92) : '';
  } catch { return ''; }
}

/** The picture smaller, over a disc. */
function disc(g: CanvasRenderingContext2D, n: number, color: string) {
  const own = document.createElement('canvas'); own.width = own.height = n; own.getContext('2d')!.drawImage(g.canvas, 0, 0);
  g.clearRect(0, 0, n, n); g.fillStyle = color; g.beginPath(); g.arc(n / 2, n / 2, n / 2, 0, 7); g.fill();
  g.drawImage(own, n * .15, n * .15, n * .7, n * .7);
}

async function find(host: string, crest = false): Promise<{ logo: string; sure: boolean }> {
  const home = `https://${host}`;
  if (known[host]) { const logo = await draw(known[host], crest); if (logo) return { logo, sure: true }; }
  let page = '', sure = true;
  try { page = (await fetchText(home)).text; } catch { sure = false; }
  const { icons, manifest } = iconsIn(page, home), more: string[] = [];
  if (manifest && !icons.length || icons.every((x) => /32|16|\.ico/.test(x))) try {
    const list = JSON.parse((await fetchText(manifest)).text).icons as { src: string; sizes?: string }[];
    more.push(...list.filter((x) => (parseInt(x.sizes ?? '') || 0) >= 96).sort((a, b) => parseInt(a.sizes!) - parseInt(b.sizes!)).map((x) => new URL(x.src, manifest).href).slice(0, 2));
  } catch { /* no manifest that can be read */ }
  for (const url of [...new Set([...more, ...icons.slice(0, 4), `${home}/apple-touch-icon.png`, `${home}/favicon.ico`])]) { const logo = await draw(url, crest); if (logo) return { logo, sure: true }; }
  return { logo: '', sure };
}

const DAY = 86_400_000;
/** By site: its logo, or '' once it is known that there is none. */
const logos = $state<Record<string, string>>({});
const asked = new Set<string>();
const line: string[] = [];
let busy = 0;
async function next(): Promise<void> {
  const host = busy < 4 ? line.shift() : undefined;
  if (!host) return;
  busy++;
  const { logo, sure } = await (host.startsWith(team) ? find(host.slice(team.length), true) : find(host)).catch(() => ({ logo: '', sure: false }));
  busy--;
  logos[host] = logo;
  // Without internet it is asked for again the next time.
  if (logo || sure) try { localStorage[`logo:${host}`] = logo || String(Date.now()); } catch { /* full or private */ }
  void next();
}
const team = 'crest:';
/** The crest of a team, from its site. */
export const crestAt = (host: string) => logoOf(team + host);
/** null while it is not known. */
export function logoOf(host: string): string | null {
  const got = logos[host];
  if (!asked.has(host)) {
    asked.add(host);
    let kept = '';
    try { kept = localStorage[`logo:${host}`] ?? ''; } catch { /* private browsing */ }
    if (kept.startsWith('data:')) { queueMicrotask(() => { logos[host] = kept; }); return kept; }
    if (Date.now() - Number(kept || 0) < DAY) { queueMicrotask(() => { logos[host] = ''; }); return ''; }
    line.push(host);
    queueMicrotask(() => void next());
  }
  return got ?? null;
}

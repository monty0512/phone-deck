import type { Key } from './i18n.ts';

/** The tutorial: each thing is explained once, the first time somebody gets to it, by a bubble that points at it. */
export type TipId = 'pages' | 'editor' | 'widget' | 'size' | 'buttons' | 'themes' | 'lock' | 'pcs' | 'notice' | 'games';
/** What each points at. */
const places: Record<TipId, string> = {
  pages: '.panel nav', editor: '.editor .grid .cell', widget: '.pop .gallery [data-widget]', size: '.pop .cells', buttons: '.pop .keys',
  themes: '.grid-themes .theme', lock: '.lock', pcs: '.list .add', notice: '.notice', games: '.pager .games .box',
};
export interface TipState { now: TipId | null; at: HTMLElement | null }
export const tips = $state<TipState>({ now: null, at: null });
export const tipText = (id: TipId) => `tip_${id}` as Key;

/** In this browser: the ones seen, or that they were all skipped. */
const read = () => { try { return localStorage.tips ?? ''; } catch { return 'off'; } };
const write = (v: string) => { try { localStorage.tips = v; } catch { /* private browsing */ } };
const seen = (id: TipId) => read() === 'off' || read().split(' ').includes(id);

/** Only the panel has the bubble; the settings page of the PC does not. */
let ready = false, line: TipId[] = [], after: (id: TipId) => void = () => {}, timer: ReturnType<typeof setTimeout> | undefined;
export function openTips(ended: (id: TipId) => void): () => void {
  ready = true; after = ended;
  return () => { ready = false; line = []; clearTimeout(timer); tips.now = tips.at = null; };
}
const visible = (id: TipId) => [...document.querySelectorAll<HTMLElement>(places[id])].find((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; });

/** Explains this one, unless it was already. What it points at may still be on its way. */
export function teach(id: TipId): void {
  if (!ready || seen(id) || tips.now === id || line.includes(id)) return;
  line.push(id);
  if (!tips.now) next();
}
function next(tries = 0): void {
  clearTimeout(timer);
  const id = line[0];
  if (!id) return;
  timer = setTimeout(() => {
    const el = visible(id);
    if (el) { line.shift(); tips.at = el; tips.now = id; return; }
    // Gone before it could be explained: it waits for the next time.
    if (tries > 20) { line.shift(); next(); } else next(tries + 1);
  }, tries ? 120 : 380);
}
export function understood(): void {
  const id = tips.now;
  if (!id) return;
  if (read() !== 'off') write([...new Set([...read().split(' ').filter(Boolean), id])].join(' '));
  tips.now = tips.at = null;
  after(id); next();
}
/** None of them, ever, until they are asked for again. */
export function skipTips(): void {
  const id = tips.now;
  write('off'); line = []; tips.now = tips.at = null;
  if (id) after(id);
}
export function againTips(): void { write(''); line = []; tips.now = tips.at = null; }

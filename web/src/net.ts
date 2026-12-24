import { api } from './api.ts';

/** Public pages for widgets, read through the PC (or the phone in command mode): the panel itself can't reach them. */
export async function fetchText(url: string): Promise<{ status: number; text: string }> {
  const r = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error(`fetch ${r.status}`);
  return { status: Number(r.headers.get('X-Status') ?? 200), text: await r.text() };
}
export async function fetchJson<T>(url: string): Promise<{ status: number; data: T }> {
  const { status, text } = await fetchText(url);
  return { status, data: JSON.parse(text) as T };
}
/** A picture from the web, through the same reader. */
export const proxied = (url: string) => `/api/fetch?kind=image&url=${encodeURIComponent(url)}`;

/** Opens a link: in the phone's browser from the app (Android hands it over), a new tab elsewhere. */
export function openHere(url: string): void {
  if ((globalThis as any).PhoneDeckApp) location.href = url;
  else window.open(url, '_blank', 'noopener');
}

/** Opens a link in the PC's browser: what a widget opens is read there, not on the phone. */
export async function openOnPc(url: string): Promise<boolean> {
  const r = await api<{ ok: boolean }>('POST', '/api/open-link', { url }).catch(() => null);
  return !!r?.ok;
}
/** Puts text on the PC's clipboard, to paste on a page opened there. */
export async function copyOnPc(text: string): Promise<boolean> {
  const r = await api<{ ok: boolean }>('POST', '/api/clipboard', { text }).catch(() => null);
  return !!r?.ok;
}

/** Runs `load` now and then every `every()` ms (the time may change with what was loaded); stops with the widget. */
export function every(load: () => Promise<unknown>, wait: () => number): () => void {
  let live = true, timer: ReturnType<typeof setTimeout>;
  const go = async () => {
    try { await load(); } catch { /* the widget shows what it has */ }
    if (live) timer = setTimeout(go, wait());
  };
  void go();
  return () => { live = false; clearTimeout(timer); };
}
/** The cover of the song playing, for a style. The tutorial's song has its own, in the page. */
export const coverUrl = (v: string) => (document.documentElement.classList.contains('learning') ? '/sample.svg' : `/api/cover?v=${v}`);

import { builtIn, type Page, type Placed } from '../../shared/layout.ts';
import type { Settings } from '../../shared/types.ts';
import { api } from './api.ts';

/** The parts of the setup that can be done on the phone itself. */
export type Tool = 'home' | 'editor' | 'themes' | 'pages' | 'buttons' | 'settings' | 'designs' | 'before' | 'copy' | 'report';
/** `home:pcs` and `home:sections`: with a way back to where it was opened. */
export const configure = (tool: Tool | 'home:pcs' | 'home:sections') => dispatchEvent(new CustomEvent<string>('config-open', { detail: tool }));
/** The widgets of one section. */
export const editSection = (id: string) => dispatchEvent(new CustomEvent('config-open', { detail: `editor:${id}` }));

/** With nothing on it on any device: it goes away by itself. */
export const bare = (p: Page) => !p.phone.length && !p.tablet.length;
/** The pages without the bare ones, but never none at all. */
export const tidy = (pages: Page[]) => { const rest = pages.filter((p) => !bare(p)); return rest.length ? rest : pages.slice(0, 1); };

/** A section someone left without a name keeps a usable one. */
export const named = (pages: Page[], fresh: string) => pages.map((p) => (p.name.trim() || builtIn.includes(p.id) ? p : { ...p, name: fresh }));

const did = (r: Promise<{ ok: boolean }>) => r.then((x) => x.ok, () => false);
/** `whose`: the PC they were changed on, when another one is already on screen. */
export const savePages = (pages: Page[], whose = '') => did(api('PUT', `/api/edit/pages${whose ? `?pc=${encodeURIComponent(whose)}` : ''}`, pages));
/** Another PC came on screen while something was being changed: it is told whose the changes are, to keep them there. */
export const whenLeft = (keep: (whose: string) => void) => { const f = (e: Event) => keep((e as CustomEvent<string>).detail); addEventListener('pc-left', f); return () => removeEventListener('pc-left', f); };
export const saveSettings = (patch: Partial<Settings>) => did(api('PATCH', '/api/edit/settings', patch));

/** The same change on every widget, those inside stacks included. */
export function everyWidget(pages: Page[], change: (w: Placed) => Placed): Page[] {
  const one = (w: Placed): Placed => (w.type === 'stack' ? { ...w, stack: (w.stack ?? []).map(change) } : change(w));
  return pages.map((p) => ({ ...p, phone: p.phone.map(one), tablet: p.tablet.map(one) }));
}

const sings = (w: Placed) => w.type === 'lyrics' || w.type === 'player';
const all = (pages: Page[]) => pages.flatMap((p) => [...p.phone, ...p.tablet]).flatMap((w) => w.stack ?? [w]);
const kept = () => { try { return localStorage.lyrics === '1'; } catch { return false; } };
/** The song's name leaves for LRCLIB only once someone said yes, here or in the editor on the PC. */
export const lyricsOn = (pages: Page[]) => { const w = all(pages).filter(sings); return w.length ? w.some((x) => x.source === 'on') : kept(); };
export async function setLyrics(pages: Page[], on: boolean): Promise<boolean> {
  try { if (on) localStorage.lyrics = '1'; else delete localStorage.lyrics; } catch { /* private browsing */ }
  return all(pages).some(sings) ? savePages(everyWidget(pages, (w) => (sings(w) ? { ...w, source: on ? 'on' : '' } : w))) : true;
}

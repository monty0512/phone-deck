import { keptPage, maxKept, pageFile, readPageFile } from '../../shared/readypages.ts';
import type { Page } from '../../shared/layout.ts';
import { api } from './api.ts';
import type { T } from './i18n.ts';
import { pageName } from './layout.ts';
import { saveHere } from './savefile.ts';

/** Where the kept pages are asked for: the panel and the settings of the PC have doors of their own. */
export type Door = '/api/edit' | '/api/admin';
export const readKept = (door: Door) => api<{ list: Page[] }>('GET', `${door}/kept`).then((r) => r.list);
export const writeKept = (door: Door, list: Page[]) => api('PUT', `${door}/kept`, list);

/** Keeps a page to add it again, here or on another PC. One kept with the same name is replaced. False when there is no room. */
export async function keepPage(door: Door, p: Page, t: T): Promise<boolean> {
  const name = (p.name.trim() || pageName(p, t) || t('newPage')).slice(0, 30), was = await readKept(door);
  const next = [keptPage(p, name, crypto.randomUUID()), ...was.filter((x) => x.name !== name)];
  if (next.length > maxKept) return false;
  await writeKept(door, next);
  return true;
}

const plain = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'pagina';
export const downloadPage = (p: Page) => saveHere(`Phone Deck - ${plain(p.name)}.json`, new Blob([JSON.stringify(pageFile(p), null, 1)], { type: 'application/json' }));
/** Takes in the page of a file made by the one above; null when it is something else. */
export async function takeFile(door: Door, file: File, t: T): Promise<string | null> {
  const p = file.size < 2_000_000 ? readPageFile(await file.text()) : null;
  if (!p || !(await keepPage(door, p, t))) return null;
  return p.name;
}

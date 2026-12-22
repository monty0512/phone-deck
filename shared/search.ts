/** The PC's search: its installed apps, the files Windows has indexed, and the web in the PC's browser. */
export interface FoundApp { name: string; target: string }
/** `run`: it could run something (a program, a script…), so only its folder can be opened from here. */
export interface FoundFile { path: string; name: string; folder: string; time: number; size: number; dir: boolean; run: boolean }

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The apps whose name has every word, best match first. */
export function findApps(apps: FoundApp[], query: string, max = 8): FoundApp[] {
  const q = plain(query.trim());
  if (!q) return [];
  const words = q.split(/\s+/);
  const score = (name: string) => {
    const n = plain(name);
    if (!words.every((w) => n.includes(w))) return -1;
    return n === q ? 0 : n.startsWith(q) ? 1 : n.split(/[\s\-_.]+/).some((x) => x.startsWith(words[0])) ? 2 : 3;
  };
  return apps.map((a) => ({ a, s: score(a.name) })).filter((x) => x.s >= 0).sort((x, y) => x.s - y.s || x.a.name.length - y.a.name.length || x.a.name.localeCompare(y.a.name)).slice(0, max).map((x) => x.a);
}

export const webSearch = (query: string) => `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`;

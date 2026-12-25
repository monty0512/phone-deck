/** Whether there is a newer Phone Deck: asked every few hours to GitHub, which learns only that someone looked. */
export const releasesUrl = 'https://github.com/monty0512/phone-deck/releases/latest';
/** Where a problem is told, with its words already written; whoever tells it sends it there. */
export const issueUrl = (title: string, body: string) => `https://github.com/monty0512/phone-deck/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
export const releaseApi = 'https://api.github.com/repos/monty0512/phone-deck/releases/latest';
export const checkEvery = 6 * 3600_000;

const parts = (v: string) => /^v?(\d+)\.(\d+)(?:\.(\d+))?$/.exec(v.trim())?.slice(1).map((n) => Number(n ?? 0));
/** 1.10.0 is newer than 1.9.2; something that is not a version never is. */
export function newer(a: string, b: string): boolean {
  const x = parts(a), y = parts(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
/** How a version is said: 0.6.0 is 0.6. */
export const saidVersion = (v: string) => v.replace(/^(\d+\.\d+)\.0$/, '$1');
/** The titles of what is new, in each language, from GitHub's answer: "- **Title:** text" under its heading. */
export function newsOf(answer: unknown): { es: string[]; en: string[] } {
  const out = { es: [] as string[], en: [] as string[] }, body = (answer as { body?: unknown } | null)?.body;
  let into: string[] | null = null;
  for (const line of typeof body === 'string' ? body.split(/\r?\n/) : []) {
    const h = /^## (.+)/.exec(line)?.[1].trim().toLowerCase().replace('’', "'");
    if (h !== undefined) into = h === 'novedades' ? out.es : h === "what's new" ? out.en : null;
    else if (into && into.length < 12 && /^[-*] /.test(line)) { const t = (/^\*\*(.+?)\*\*/.exec(line.slice(2).trim())?.[1] ?? line.slice(2)).replace(/[*`]|[:.,]$/g, '').trim(); if (t) into.push(t.slice(0, 120)); }
  }
  return out;
}
/** The version GitHub's answer is about, or ''. */
export function latestOf(answer: unknown): string {
  const a = answer as { tag_name?: unknown; draft?: unknown; prerelease?: unknown } | null;
  return typeof a?.tag_name === 'string' && !a.draft && !a.prerelease && parts(a.tag_name) ? a.tag_name.trim().replace(/^v/, '') : '';
}

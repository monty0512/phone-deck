/** Whether there is a newer Phone Deck: asked once a day to GitHub, which learns only that someone looked. */
export const releasesUrl = 'https://github.com/monty0512/phone-deck/releases/latest';
/** Where a problem is told, with its words already written; whoever tells it sends it there. */
export const issueUrl = (title: string, body: string) => `https://github.com/monty0512/phone-deck/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
export const releaseApi = 'https://api.github.com/repos/monty0512/phone-deck/releases/latest';
export const checkEvery = 24 * 3600_000;

const parts = (v: string) => /^v?(\d+)\.(\d+)(?:\.(\d+))?$/.exec(v.trim())?.slice(1).map((n) => Number(n ?? 0));
/** 1.10.0 is newer than 1.9.2; something that is not a version never is. */
export function newer(a: string, b: string): boolean {
  const x = parts(a), y = parts(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
/** The version GitHub's answer is about, or ''. */
export function latestOf(answer: unknown): string {
  const a = answer as { tag_name?: unknown; draft?: unknown; prerelease?: unknown } | null;
  return typeof a?.tag_name === 'string' && !a.draft && !a.prerelease && parts(a.tag_name) ? a.tag_name.trim().replace(/^v/, '') : '';
}

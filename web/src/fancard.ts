import type { T } from './i18n.ts';
import { lastFive } from './matches.svelte.ts';
import { byPerson, scored, wordOf, type League, type Match } from './sports.ts';
import { whenOf } from './when.ts';

/** What matters most of someone followed: playing, just ended, what comes next or, with nothing ahead, the last one. */
export function matters(list: Match[], now: number): Match | undefined {
  const next = list.filter((m) => m.state === 'pre' && !m.off && m.when > now - 3 * 3600_000).sort((a, b) => a.when - b.when)[0], last = list.filter((m) => m.state === 'post' && !m.off).sort((a, b) => b.when - a.when)[0];
  return list.find((m) => m.state === 'in') ?? (last && now - last.when < 30 * 3600_000 && !(next && next.when - now < 12 * 3600_000) ? last : next ?? last);
}
export const rivalOf = (m: Match, id: string) => (m.home?.id === id ? m.away : m.home);
/** The score with their own first; in a race, the place they came in. */
export function ownScore(m: Match, id: string): string {
  const p = (m.order?.findIndex((x) => x.id === id) ?? -1) + 1, [a, b] = m.home?.id === id ? [m.home, m.away] : [m.away, m.home];
  return p ? `P${p}` : scored(m) && a?.score ? `${a.score} – ${b?.score}` : '';
}
export interface Said { m?: Match; /** What is read first. */ head: string; sub: string; look: '' | 'live' | 'w' | 'l' | 'd'; /** The minute, while it is on. */ minute: string }
/** One card in two lines, each sport in its own words. `place` is the one in a championship, where there is one. */
export function saidOf(id: string, league: League | undefined, list: Match[], now: number, lang: string, t: T, place = 0): Said {
  const m = matters(list, now), when = m ? whenOf(m, now, lang, t) : '';
  if (!m) return { head: t(wordOf(league, 'spNoNext')), sub: league?.name ?? '', look: '', minute: '' };
  const them = rivalOf(m, id), record = league && byPerson(league.group) && them?.record ? ` · ${them.record}` : '', against = m.title || t('fcAgainst', { name: them?.short || them?.name || '' }) + record, score = ownScore(m, id);
  if (m.state === 'in') return { m, head: score || t('liveNow'), sub: against, look: 'live', minute: m.detail || t('liveNow') };
  if (m.title) { const race = `${m.title} · ${when}`; return place ? { m, head: t('fcChamp', { n: String(place) }), sub: race, look: '', minute: '' } : { m, head: m.state === 'post' && score ? score : when, sub: m.title, look: '', minute: '' }; }
  if (m.state === 'post') { const r = lastFive([m], id)[0] ?? 'd'; return { m, head: t(({ w: 'fcWon', l: 'fcLost', d: 'fcDrew' } as const)[r], { s: score }).trim(), sub: `${when} · ${against}`, look: r, minute: '' }; }
  if (league?.group === 'mma') {
    const day = (x: number) => new Date(new Date(x).toDateString()).getTime(), days = Math.round((day(m.when) - day(now)) / 864e5);
    return { m, head: `${t('ftOne')} ${days < 1 ? t('today').toLowerCase() : days === 1 ? t('ckTomorrow').toLowerCase() : t('fcIn', { n: String(days) })}`, sub: against, look: '', minute: '' };
  }
  return { m, head: when, sub: against, look: '', minute: '' };
}

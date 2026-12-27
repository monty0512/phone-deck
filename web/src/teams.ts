import { leagueOf, teamOf, type Fan } from '../../shared/fans.ts';
import { crest, leagues, type League } from './sports.ts';

/** Who can be followed in a league: its teams, or its people by weight or ranking. */
export interface Team { id: string; name: string; short: string; logo: string; color: string }
export interface TeamGroup { name: string; teams: Team[] }

const B = 'https://site.api.espn.com/apis/site/v2/sports';
export const rosterUrl = (l: League) => (l.sport === 'tennis' ? `${B}/${l.sport}/${l.league}/rankings` : l.sport === 'racing' ? `https://site.web.api.espn.com/apis/v2/sports/racing/${l.league}/standings` : `${B}/${l.sport}/${l.league}/teams`);
/** A person's face, cut small by ESPN. */
const face = (kind: string, id: unknown) => `https://a.espncdn.com/combiner/i?img=/i/headshots/${kind}/players/full/${String(id).replace(/\D/g, '')}.png&w=96&h=70`;
const hex = (c: unknown) => (/^#?[0-9a-f]{6}$/i.test(String(c ?? '')) ? `#${String(c).replace('#', '')}` : '');
const weights: [RegExp, string, string][] = [
  [/^light heavyweight/i, 'Semipesado', 'Light heavyweight'], [/^heavyweight/i, 'Pesado', 'Heavyweight'],
  [/^middleweight/i, 'Mediano', 'Middleweight'], [/^welterweight/i, 'Wélter', 'Welterweight'], [/^lightweight/i, 'Ligero', 'Lightweight'], [/^featherweight/i, 'Pluma', 'Featherweight'], [/^bantamweight/i, 'Gallo', 'Bantamweight'], [/^flyweight/i, 'Mosca', 'Flyweight'],
  [/^women's bantamweight/i, 'Gallo, mujeres', 'Bantamweight, women'], [/^women's strawweight/i, 'Paja, mujeres', 'Strawweight, women'], [/^women's flyweight/i, 'Mosca, mujeres', 'Flyweight, women'],
];
export function readRoster(l: League, data: any, lang: string): TeamGroup[] {
  const es = lang === 'es';
  const person = (kind: string, id: unknown, a: any): Team => ({ id: String(id), name: a.displayName, short: a.shortname ?? a.shortName ?? a.displayName, logo: face(kind, id), color: '' });
  // ESPN's ranking of fighters is years old: they are taken from the fights of the last year and those to come, by weight.
  if (l.sport === 'mma') {
    const out = new Map<string, Map<string, Team>>(weights.map((x) => [x[es ? 1 : 2], new Map()]));
    for (const e of data?.events ?? []) for (const c of e.competitions ?? []) {
      const weight = weights.find(([is]) => is.test(String(c.type?.abbreviation ?? c.type?.text ?? '')));
      if (weight) for (const x of c.competitors ?? []) if (x.id && x.athlete?.displayName) out.get(weight[es ? 1 : 2])!.set(String(x.id), person('mma', x.id, x.athlete));
    }
    return [...out].map(([name, all]) => ({ name, teams: [...all.values()].sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.teams.length);
  }
  if (l.sport === 'tennis') { const teams = (data?.rankings?.[0]?.ranks ?? []).filter((x: any) => x.athlete?.id && x.athlete.displayName).map((x: any) => person('tennis', x.athlete.id, x.athlete)); return teams.length ? [{ name: '', teams }] : []; }
  if (l.sport === 'racing') return (data?.children ?? []).map((c: any) => {
    const people = !!c.standings?.entries?.[0]?.athlete;
    return { name: people ? (es ? 'Pilotos' : 'Drivers') : (es ? 'Escuderías' : 'Teams'), teams: (c.standings?.entries ?? []).map((e: any): Team => (e.athlete
      ? { id: String(e.athlete.id), name: e.athlete.displayName, short: e.athlete.shortName ?? e.athlete.displayName, logo: face('rpm', e.athlete.id), color: '' }
      : { id: `t${e.team.id}`, name: e.team.displayName, short: e.team.displayName, logo: '', color: hex(e.team.color) })) };
  }).filter((g: TeamGroup) => g.teams.length);
  const teams = (data?.sports?.[0]?.leagues?.[0]?.teams ?? []).map((x: any): Team => ({ id: String(x.team.id), name: x.team.displayName, short: x.team.shortDisplayName ?? x.team.displayName, logo: crest(x.team.logos?.[0]?.href, 96), color: hex(x.team.color) }));
  return [{ name: '', teams: teams.sort((a: Team, b: Team) => a.name.localeCompare(b.name)) }];
}
/** ESPN's own search: one request for every league, instead of the list of each. */
export const findUrl = (text: string) => `https://site.web.api.espn.com/apis/search/v2?limit=20&query=${encodeURIComponent(text)}`;
/** The teams it found, and the people of the sports where one follows people. */
export function readFound(data: any): { l: League; x: Team; where: string }[] {
  const out = new Map<string, { l: League; x: Team; where: string }>();
  for (const r of data?.results ?? []) for (const c of r?.contents ?? []) {
    const id = /~([ta]):(\d+)$/.exec(String(c?.uid ?? '')), alone = ['mma', 'tennis', 'racing'].includes(c?.sport);
    if (!id || !c.displayName || (id[1] === 'a') !== alone) continue;
    // Any soccer team can be followed, also from a league that is not among those to choose.
    const l = leagues.find((x) => x.sport === c.sport && x.league === c.defaultLeagueSlug) ?? (c.sport === 'soccer' || c.sport === 'mma' ? leagues.find((x) => x.sport === c.sport) : undefined);
    if (!l) continue;
    const name = String(c.displayName).trim(), logo = alone ? face(c.sport === 'racing' ? 'rpm' : c.sport, id[2]) : crest(c.image?.default, 96), key = `${c.sport}:${id[2]}`;
    if (!out.has(key)) out.set(key, { l, x: { id: id[2], name, short: name, logo, color: '' }, where: l.league === c.defaultLeagueSlug ? l.name : String(c.subtitle ?? '') });
  }
  return [...out.values()];
}
/** A soccer team is the same one in every competition it plays; in the other sports each league numbers its own. */
const whole = (id: string) => (leagues.some((l) => l.sport === 'soccer' && l.id === leagueOf({ id })) ? `soccer:${teamOf({ id })}` : id);
export const sameFan = (a: { id: string }, b: { id: string }) => whole(a.id) === whole(b.id);
/** Each team once: one followed from several of its competitions keeps every warning it had. */
export function oneEach(fans: Fan[]): Fan[] {
  const out: Fan[] = [];
  for (const f of fans) { const i = out.findIndex((x) => sameFan(x, f)); if (i < 0) out.push(f); else { const x = out[i]; out[i] = { ...x, logo: x.logo || f.logo, start: x.start || f.start, goals: x.goals || f.goals, end: x.end || f.end, cal: x.cal || f.cal }; } }
  return out.length === fans.length ? fans : out;
}
export const fanOf = (l: League, x: Team): Fan => ({ id: `${l.id}:${x.id}`.slice(0, 120), name: x.name.slice(0, 80), short: x.short.slice(0, 80), logo: x.logo.startsWith('https://') && x.logo.length <= 400 ? x.logo : '', color: x.color, start: false, goals: false, end: false, cal: false });
/** One or two letters for who has no picture. */
export const initials = (name: string) => { const w = name.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] ?? '?').slice(0, 2)).toUpperCase(); };

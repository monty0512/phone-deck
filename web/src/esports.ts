import { crestOf, siteOf } from './crests.ts';
import { knownOf, knownTeams, logoOf, namesOf } from './known.ts';
import type { League, Match, Play, Player, Side, Summary } from './sports.ts';
import type { Team, TeamGroup } from './teams.ts';

/**
 * Esports, where no account is needed: Leaguepedia for League of Legends and the Call of Duty wiki (their text is CC BY-SA 3.0), and
 * OpenDota for Dota 2. None of them has a live score. Counter-Strike and Valorant come from PandaScore, with each person's own free key.
 * The wikis answer few requests an hour: what they say is kept for a while on this device.
 */
const DAY = 864e5;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const quote = (s: string) => `'${s.replace(/\\/g, '').replace(/'/g, "\\'")}'`;
const wiki = (host: string, q: Record<string, string>) => `https://${host}.fandom.com/api.php?${new URLSearchParams({ action: 'cargoquery', format: 'json', tables: 'MatchSchedule', ...q })}`;
/** The leagues shown for each game, by the first part of the name of their pages. */
const lolLeagues = ['LCK', 'LPL', 'LEC', 'LCS', 'CBLOL', 'LCP', 'LES', 'LFL'], codLeagues = ['Call of Duty League', 'Call of Duty Challengers'];
const of = (l: League) => (l.id === 'lol' ? lolLeagues : codLeagues);
const within = (l: League) => `(${of(l).map((x) => `OverviewPage LIKE ${quote(`${x}/%`)}`).join(' OR ')})`;
const fields = 'Team1,Team2,DateTime_UTC,Winner,Team1Score,Team2Score,BestOf,OverviewPage';

export const isEsport = (l: League) => l.group === 'esports';
export const needsKey = (l: League) => l.sport === 'panda';
const P = 'https://api.pandascore.co';
/** Days start at midnight in the address, so that asking again soon is the same question. */
const today = (now: number) => Math.floor(now / DAY) * DAY;

export function teamsUrlOf(l: League, now: number, key: string): string {
  if (l.id === 'dota') return 'https://api.opendota.com/api/teams';
  if (needsKey(l)) return `${P}/${l.league}/matches?${new URLSearchParams({ 'page[size]': '100', sort: '-begin_at', 'filter[status]': 'finished,not_started,running', 'range[begin_at]': `${iso(today(now) - 45 * DAY).replace(' ', 'T')}Z,${iso(today(now) + 30 * DAY).replace(' ', 'T')}Z`, token: key })}`;
  return wiki(l.league, { fields: 'Team1,OverviewPage', where: `DateTime_UTC>'${iso(today(now) - 200 * DAY)}' AND Team1<>'TBD' AND ${within(l)}`, group_by: 'Team1,OverviewPage', limit: '500' });
}
/** What is on around now in the big leagues of a game. */
export function boardUrlOf(l: League, now: number, key: string): string {
  if (l.id === 'dota') return 'https://api.opendota.com/api/proMatches';
  if (needsKey(l)) return `${P}/${l.league}/matches?${new URLSearchParams({ 'page[size]': '60', sort: 'begin_at', 'range[begin_at]': `${iso(today(now) - 2 * DAY).replace(' ', 'T')}Z,${iso(today(now) + 8 * DAY).replace(' ', 'T')}Z`, token: key })}`;
  return wiki(l.league, { fields, where: `DateTime_UTC>'${iso(today(now) - 4 * DAY)}' AND DateTime_UTC<'${iso(today(now) + 20 * DAY)}' AND ${within(l)}`, order_by: 'DateTime_UTC', limit: '80' });
}
/** The matches of all the teams followed in a game, in as few requests as it can. */
export function followUrls(l: League, teams: string[], now: number, key: string): string[] {
  if (l.id === 'dota') return teams.map((x) => `https://api.opendota.com/api/teams/${x.replace(/\D/g, '')}/matches`);
  if (needsKey(l)) return teams.map((x) => `${P}/${l.league}/matches?${new URLSearchParams({ 'page[size]': '50', sort: 'begin_at', 'filter[opponent_id]': x, 'range[begin_at]': `${iso(today(now) - 60 * DAY).replace(' ', 'T')}Z,${iso(today(now) + 60 * DAY).replace(' ', 'T')}Z`, token: key })}`);
  const names = [...teams].sort().map(quote).join(',');
  return [wiki(l.league, { fields, where: `DateTime_UTC>'${iso(today(now) - 90 * DAY)}' AND (Team1 IN (${names}) OR Team2 IN (${names}))`, order_by: 'DateTime_UTC', limit: '300' })];
}

const plain = (s: unknown) => String(s ?? '').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"');
const one = (id: string, name: string, score: string, winner: boolean, logo = '', short = ''): Side => ({ id, name, short: short || name, logo, color: '', score, form: '', winner });
/** Without a live score, a match that began is on until its result is written, or for five hours. */
const long = 5 * 3600_000;

export function readWiki(l: League, data: any, now: number): Match[] {
  if (data?.error) throw new Error(String(data.error.code ?? 'wiki'));
  return (data?.cargoquery ?? []).map((q: any) => q.title).filter((x: any) => x?.Team1 && x.Team2 && x['DateTime UTC']).map((x: any): Match => {
    const when = Date.parse(`${x['DateTime UTC'].replace(' ', 'T')}Z`), won = String(x.Winner ?? ''), over = won === '1' || won === '2' || won === '0', a = plain(x.Team1), b = plain(x.Team2);
    const page = plain(x.OverviewPage).split('/');
    return {
      id: `${l.id}:${when}-${a}-${b}`, eventId: '', league: l, state: over || when + long < now ? 'post' : when > now ? 'pre' : 'in', when, detail: '', title: '', plays: [], tv: '',
      home: one(a, a, over ? String(x.Team1Score ?? '') : '', won === '1', crestOf(a)), away: one(b, b, over ? String(x.Team2Score ?? '') : '', won === '2', crestOf(b)), part: [page[0], x.BestOf ? `Bo${x.BestOf}` : ''].filter(Boolean).join(' · '),
    };
  });
}
type Me = { id: string; name: string; logo?: string };
/** The games of a series are one match: those against the same rival, one after another. */
export function readDota(l: League, data: any, me?: Me): Match[] {
  const out: (Match & { last: number })[] = [];
  for (const g of [...(Array.isArray(data) ? data : [])].slice(0, 120).reverse()) {
    const when = Number(g.start_time) * 1000;
    const home = me ?? { id: String(g.radiant_team_id), name: plain(g.radiant_name) }, away = me ? { id: String(g.opposing_team_id), name: plain(g.opposing_team_name) } : { id: String(g.dire_team_id), name: plain(g.dire_name) };
    if (!when || !home.name || !away.name || away.name === 'null') continue;
    const mine = me ? g.radiant === g.radiant_win : !!g.radiant_win;
    let m = out.find((x) => when - x.last < 4 * 3600_000 && [x.home!.id, x.away!.id].includes(home.id) && [x.home!.id, x.away!.id].includes(away.id));
    if (!m) { m = { id: `${l.id}:${g.match_id}`, eventId: String(g.match_id), league: l, state: 'post', when, last: when, detail: '', title: '', plays: [], tv: '', home: one(home.id, home.name, '0', false, me?.logo), away: one(away.id, away.name, '0', false, String(g.opposing_team_logo ?? '').replace(/^(?!https:).*/, '')), part: plain(g.league_name) }; out.push(m); }
    m.last = when;
    (m.games ??= []).push(String(g.match_id));
    const won = (m.home!.id === home.id) === mine ? m.home! : m.away!;
    won.score = String(Number(won.score) + 1);
    m.home!.winner = Number(m.home!.score) > Number(m.away!.score); m.away!.winner = Number(m.away!.score) > Number(m.home!.score);
  }
  return out.map(({ last: _, ...m }) => m);
}
const pictureIn = (o: any): string => (String(o.image_url ?? '').startsWith('https://') ? o.image_url : '');
/** PandaScore's own number of a team known by its name, from its recent matches or from its list of teams. */
export function numberIn(l: League, data: any, name: string): string {
  const teams = (Array.isArray(data) ? data : []).flatMap((x: any) => (x.opponents ? x.opponents.map((o: any) => o.opponent) : [x]));
  const found = teams.find((o: any) => o?.id && knownOf(l.id, String(o.name ?? ''))?.name === name);
  return found ? String(found.id) : '';
}
export const lookUrls = (l: League, name: string, key: string): string[] => namesOf(l.id, name).map((n) => `${P}/${l.league}/teams?${new URLSearchParams({ 'page[size]': '50', 'search[name]': n, token: key })}`);
export function readPanda(l: League, data: any): Match[] {
  if (!Array.isArray(data)) throw new Error('key');
  return data.filter((x) => x.opponents?.length === 2 && x.begin_at && x.status !== 'canceled').map((x): Match => {
    const state = x.status === 'running' ? 'in' : x.status === 'finished' ? 'post' : 'pre';
    const [home, away] = x.opponents.map(({ opponent: o }: any) => {
      // One of those that can be chosen without a key goes by its name: whoever chose it then keeps it.
      const known = knownOf(l.id, String(o.name ?? ''));
      return one(known?.name ?? String(o.id), o.name, state === 'pre' ? '' : String(x.results?.find((r: any) => r.team_id === o.id)?.score ?? 0), x.winner_id === o.id, pictureIn(o) || (known ? logoOf(known) : crestOf(o.name)), o.acronym || o.name);
    });
    return { id: `${l.id}:${x.id}`, eventId: String(x.id), league: l, state, when: Date.parse(x.begin_at), detail: '', title: '', plays: [], tv: '', home, away, part: [x.league?.name, x.number_of_games ? `Bo${x.number_of_games}` : ''].filter(Boolean).join(' · ') };
  });
}
export const readEsport = (l: League, data: any, now: number, me?: Me): Match[] => (l.id === 'dota' ? readDota(l, data, me) : needsKey(l) ? readPanda(l, data) : readWiki(l, data, now));

export function readTeams(l: League, data: any, now: number): TeamGroup[] {
  const sorted = (x: Team[]) => x.sort((a, b) => a.name.localeCompare(b.name));
  if (l.id === 'dota') return [{ name: '', teams: sorted((Array.isArray(data) ? data : []).filter((x: any) => x.name?.trim() && now / 1000 - x.last_match_time < 120 * 86400).slice(0, 60).map((x: any): Team => ({ id: String(x.team_id), name: x.name.trim(), short: x.tag || x.name.trim(), logo: String(x.logo_url ?? '').startsWith('https://') ? x.logo_url : '', color: '' }))) }];
  if (needsKey(l)) { const all = new Map<string, Team>(); for (const m of readPanda(l, data)) for (const s of [m.home!, m.away!]) { const had = all.get(s.id); if (!had || (!siteOf(s.logo) && !!siteOf(had.logo)) || (!!s.logo && !had.logo)) all.set(s.id, { id: s.id, name: s.name, short: s.short, logo: s.logo, color: '' }); } 
    // Those known come first, with the picture PandaScore has; the rest after them.
    const known = knownTeams(l.id).map((g) => ({ ...g, teams: g.teams.map((x) => ({ ...x, logo: all.get(x.id)?.logo || x.logo })) })), rest = [...all.values()].filter((x) => !known.some((g) => g.teams.some((y) => y.id === x.id)));
    return [...known, ...(rest.length ? [{ name: '*', teams: sorted(rest) }] : [])];
  }
  if (data?.error) throw new Error(String(data.error.code ?? 'wiki'));
  const by = new Map<string, Set<string>>();
  for (const { title: x } of data?.cargoquery ?? []) { const k = plain(x.OverviewPage).split('/')[0]; (by.get(k) ?? by.set(k, new Set()).get(k)!).add(plain(x.Team1)); }
  return of(l).filter((k) => by.has(k)).map((k) => ({ name: k, teams: sorted([...by.get(k)!].map((name) => ({ id: name, name, short: name, logo: crestOf(name), color: '' }))) }));
}
/** The picture of every team of Dota 2 there is, by its id. */
export const crestsIn = (data: any): Map<string, string> => new Map((Array.isArray(data) ? data : []).filter((x: any) => String(x.logo_url ?? '').startsWith('https://')).map((x: any) => [String(x.team_id), x.logo_url]));
/** Where what is shown comes from, as their licence asks. */
export const credit = (l: League) => (l.id === 'lol' ? 'Leaguepedia · CC BY-SA 3.0' : l.id === 'cod' ? 'Call of Duty Esports Wiki · CC BY-SA 3.0' : l.id === 'dota' ? 'OpenDota' : needsKey(l) ? 'PandaScore' : 'ESPN');

// ---- What there is of a match that ended ----
/** Only these two sources tell what happened in each game. */
export const hasGames = (l: League) => l.id === 'lol' || l.id === 'dota';
/** The games of a League of Legends series: the schedule gives its hour, and each game its own. */
export function gamesUrlOf(m: Match): string {
  const both = [m.home!.id, m.away!.id].map(quote).join(',');
  return wiki(m.league.league, { tables: 'ScoreboardGames', fields: 'GameId,Team1,Team2,WinTeam,DateTime_UTC,Gamelength,Team1Kills,Team2Kills,Team1Gold,Team2Gold,Team1Towers,Team2Towers,Team1Dragons,Team2Dragons,Team1Barons,Team2Barons,Team1Players,Team2Players',
    where: `DateTime_UTC>'${iso(m.when - 3 * 3600_000)}' AND DateTime_UTC<'${iso(m.when + 12 * 3600_000)}' AND Team1 IN (${both}) AND Team2 IN (${both})`, order_by: 'DateTime_UTC', limit: '7' });
}
/** Who played each of those games, with whom and how they did. */
export function peopleUrlOf(m: Match): string {
  const both = [m.home!.id, m.away!.id].map(quote).join(',');
  return wiki(m.league.league, { tables: 'ScoreboardPlayers', fields: 'GameId,Team,Link,Champion,Kills,Deaths,Assists,CS,Gold,DamageToChampions,Items,IngameRole',
    where: `DateTime_UTC>'${iso(m.when - 3 * 3600_000)}' AND DateTime_UTC<'${iso(m.when + 12 * 3600_000)}' AND Team IN (${both})`, order_by: 'DateTime_UTC', limit: '70' });
}
// ---- The pictures of who they play with, from the makers of each game ----
const DD = 'https://ddragon.leagueoflegends.com', STEAM = 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react';
export const versionsUrl = `${DD}/api/versions.json`, championsUrl = (v: string) => `${DD}/cdn/${v}/data/en_US/champion.json`, lolItemsUrl = (v: string) => `${DD}/cdn/${v}/data/en_US/item.json`;
export const heroesUrl = 'https://api.opendota.com/api/constants/heroes', dotaItemsUrl = 'https://api.opendota.com/api/constants/item_ids', dotaPersonUrl = (id: string) => `https://api.opendota.com/api/players/${id.replace(/\D/g, '')}`;
/** By its name or number, what each one is called and its picture. */
export interface Art { heroes: Map<string, { name: string; image: string }>; items: Map<string, string> }
export const noArt: Art = { heroes: new Map(), items: new Map() };
const word = (v: unknown) => /^[\w.-]{1,60}$/.test(String(v ?? ''));
export function lolArt(version: string, champions: any, items: any): Art {
  const at = `${DD}/cdn/${version}/img`;
  return { heroes: new Map(Object.values<any>(champions?.data ?? {}).filter((c) => word(c.id)).map((c) => [String(c.name), { name: String(c.name), image: `${at}/champion/${c.id}.png` }])), items: new Map(Object.entries<any>(items?.data ?? {}).filter(([id]) => word(id)).map(([id, x]) => [String(x.name), `${at}/item/${id}.png`])) };
}
export function dotaArt(heroes: any, items: any): Art {
  return { heroes: new Map(Object.values<any>(heroes ?? {}).map((h) => [h, String(h.name ?? '').replace('npc_dota_hero_', '')] as const).filter(([, n]) => word(n)).map(([h, n]) => [String(h.id), { name: String(h.localized_name ?? n), image: `${STEAM}/heroes/${n}.png` }])),
    items: new Map(Object.entries<any>(items ?? {}).filter(([, n]) => word(n) && !String(n).startsWith('recipe')).map(([id, n]) => [id, `${STEAM}/items/${n}.png`])) };
}
export const dotaGameUrl = (id: string) => `https://api.opendota.com/api/matches/${id.replace(/\D/g, '')}`;

/** One game: how long, who won and what each side did, by the name of what is counted. */
interface Game { long: string; won: 'home' | 'away' | ''; kills: [number, number]; counts: Record<string, [number, number]>; people: [string[], string[]]; players?: [Player[], Player[]]; /** By how much the first was ahead, minute by minute. */ lead?: number[] }
const num = (v: unknown) => Number(v) || 0;
/** "Vega (Ana Ruiz)" is known by the first name. */
const nicks = (s: unknown) => plain(s).split(',').map((x) => x.replace(/ \(.*\)$/, '').trim()).filter(Boolean);
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
/** Names of what is counted, that the panel says in its language. */
type Did = 'es_farm' | 'es_damage' | 'es_gold' | 'es_xpm' | 'es_gpm';
const player = (name: string, hero: { name: string; image: string } | undefined, k: unknown[], gold: number, did: [Did, string][], more: Partial<Player> = {}): Player => ({ id: name, name, short: name, number: '', photo: '', pos: '', starter: true, stats: did.filter(([, v]) => v && v !== '0').map(([label, value]) => ({ label, value })), hero, kda: k.map((x) => num(x)).join('/'), gold: gold ? short(gold) : '', ...more });
const roles = ['Top', 'Jungle', 'Mid', 'Bot', 'Support'];
export function readLolGames(m: Match, data: any, people: any = null, art: Art = noArt): Game[] {
  const of = (id: string, team: string): Player[] => (people?.cargoquery ?? []).map((q: any) => q.title).filter((x: any) => id && x.GameId === id && plain(x.Team) === team)
    .sort((a: any, b: any) => roles.indexOf(a.IngameRole) - roles.indexOf(b.IngameRole))
    .map((x: any) => { const champion = plain(x.Champion); return player(plain(x.Link).replace(/ \(.*\)$/, ''), art.heroes.get(champion) ?? { name: champion, image: '' }, [x.Kills, x.Deaths, x.Assists], num(x.Gold), [['es_farm', String(num(x.CS))], ['es_damage', short(num(x.DamageToChampions))]], { pos: String(x.IngameRole ?? ''), items: plain(x.Items).split(';').map((i) => art.items.get(i.trim()) ?? '').filter(Boolean) }); });
  if (data?.error) throw new Error(String(data.error.code ?? 'wiki'));
  return (data?.cargoquery ?? []).map(({ title: x }: any): Game => {
    const first = plain(x.Team1) === m.home!.id, two = <V>(a: V, b: V): [V, V] => (first ? [a, b] : [b, a]), sums = (k: string) => two(num(x[`Team1${k}`]), num(x[`Team2${k}`]));
    const won = plain(x.WinTeam);
    return { long: String(x.Gamelength ?? ''), won: won === m.home!.id ? 'home' : won === m.away!.id ? 'away' : '', kills: sums('Kills'), counts: { es_kills: sums('Kills'), es_gold: sums('Gold'), es_towers: sums('Towers'), es_dragons: sums('Dragons'), es_barons: sums('Barons') }, people: two(nicks(x.Team1Players), nicks(x.Team2Players)), players: [of(String(x.GameId ?? ''), m.home!.id), of(String(x.GameId ?? ''), m.away!.id)] };
  });
}
/** Eleven towers a side, one bit each while it stands. */
const down = (bits: unknown) => 11 - (num(bits) & 0x7ff).toString(2).replace(/0/g, '').length;
export function readDotaGame(m: Match, x: any, art: Art = noArt): Game {
  const first = String(x.radiant_team_id) === m.home!.id || (String(x.dire_team_id) !== m.home!.id && x.radiant_name === m.home!.name), two = <V>(a: V, b: V): [V, V] => (first ? [a, b] : [b, a]);
  const team = (radiant: boolean) => (x.players ?? []).filter((p: any) => (p.isRadiant ?? p.player_slot < 128) === radiant), sum = (k: string) => two(team(true).reduce((n: number, p: any) => n + num(p[k]), 0), team(false).reduce((n: number, p: any) => n + num(p[k]), 0));
  const list = (radiant: boolean): Player[] => team(radiant).filter((p: any) => p.name || p.personaname).map((p: any) => player(plain(p.name || p.personaname), art.heroes.get(String(p.hero_id)), [p.kills, p.deaths, p.assists], num(p.net_worth), [['es_gpm', String(num(p.gold_per_min))], ['es_xpm', String(num(p.xp_per_min))], ['es_farm', String(num(p.last_hits))], ['es_damage', short(num(p.hero_damage))]],
    { id: String(p.account_id ?? plain(p.name || p.personaname)), items: [0, 1, 2, 3, 4, 5].map((i) => art.items.get(String(p[`item_${i}`])) ?? '').filter(Boolean) }));
  const who = (radiant: boolean) => team(radiant).map((p: any) => plain(p.name || p.personaname)).filter(Boolean), s = num(x.duration);
  return { long: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, won: !!x.radiant_win === first ? 'home' : 'away', kills: two(num(x.radiant_score), num(x.dire_score)),
    counts: { es_kills: two(num(x.radiant_score), num(x.dire_score)), es_gold: sum('net_worth'), es_towers: two(down(x.tower_status_dire), down(x.tower_status_radiant)), es_farm: sum('last_hits') }, people: two(who(true), who(false)), players: two(list(true), list(false)), lead: (Array.isArray(x.radiant_gold_adv) ? x.radiant_gold_adv : []).map((n: unknown) => (first ? num(n) : -num(n))) };
}
/** The series: each game, what they add up to and who played. `word` says the names in the language of the panel. */
export function gamesSummary(games: Game[], word: (key: 'es_game' | 'es_kills' | 'es_gold' | 'es_towers' | 'es_dragons' | 'es_barons' | Did) => string, lang: string): Summary {
  const say = new Intl.NumberFormat(lang === 'en' ? 'en' : 'es', { notation: 'compact', maximumFractionDigits: 1 });
  const plays = games.map((g, i): Play => ({ minute: `${word('es_game')} ${i + 1}`, kind: 'game', who: '', side: g.won, text: `${g.kills[0]} – ${g.kills[1]}${g.long ? ` · ${g.long}` : ''}` }));
  const said = (list: Player[] = []) => list.map((p) => ({ ...p, stats: p.stats.map((s) => ({ ...s, label: word(s.label as Did) })) }));
  const both = (of: Game[]): Summary['stats'] => (Object.keys(of[0]?.counts ?? {}) as ('es_kills')[]).map((k) => { const [a, b] = [0, 1].map((n) => of.reduce((t, g) => t + (g.counts[k]?.[n as 0 | 1] ?? 0), 0)); return { label: word(k), home: say.format(a), away: say.format(b), share: a + b ? a / (a + b) : undefined }; });
  const people = (n: 0 | 1) => ({ formation: '', players: [...new Set(games.flatMap((g) => g.people[n]))].map((name): Player => ({ id: name, name, short: name, number: '', photo: '', pos: '', starter: true, stats: [] })) });
  return { plays, lineups: { home: people(0), away: people(1) }, stats: both(games), games: games.map((g, i) => ({ title: plays[i].minute, won: g.won, long: g.long, home: said(g.players?.[0]), away: said(g.players?.[1]), stats: both([g]), lead: g.lead ?? [] })) };
}

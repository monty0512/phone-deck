/** Leagues the sports widget can follow, from ESPN's public scoreboards (no account). */
export interface League { id: string; sport: string; league: string; name: string; group: Group }
/** Sports as someone looks for them. Those of the last ones are chosen by person, or come from other places. */
export const groups = ['soccer', 'basketball', 'football', 'baseball', 'hockey', 'mma', 'tennis', 'racing', 'rugby', 'esports'] as const;
export type Group = (typeof groups)[number];
export const byPerson = (g: Group) => g === 'mma' || g === 'tennis';
/** Two people who fight have a fight, not a match: the same words, said of it. */
const ofFights = { fpNoPast: 'ftNoLast', spNoNext: 'spNoNext',  calMatch: 'ftOne', spScore: 'ftOne', spPane_last: 'ftLast', spResults: 'ftLast', spLastOne: 'ftLastOne', spNextMatch: 'ftNext', spNoLast: 'ftNoLast', spNoneOf: 'ftNoneOf', sportsNone: 'ftNone', spEnded: 'ftEnded', spAskCal: 'ftAskCal', spCalOn: 'ftCalOn', spCalOff: 'ftCalOff', spSeeOne: 'ftSee' } as const;
/** And drivers have races. */
const ofRaces = { calMatch: 'rcOne', spLastOne: 'rcLastOne', spNextMatch: 'rcNext', sportsNone: 'rcNone', spSeeOne: 'spSeeRace' } as const;
type Races = typeof ofRaces;
export const wordOf = <K extends keyof typeof ofFights>(l: League | undefined, key: K): K | (typeof ofFights)[K] | Races[keyof Races] => (l?.group === 'mma' ? ofFights[key] : l?.group === 'racing' && key in ofRaces ? ofRaces[key as keyof Races] : key);

export const leagues: League[] = [
  { id: 'champions', sport: 'soccer', league: 'uefa.champions', name: 'Champions League', group: 'soccer' },
  { id: 'europa', sport: 'soccer', league: 'uefa.europa', name: 'Europa League', group: 'soccer' },
  { id: 'premier', sport: 'soccer', league: 'eng.1', name: 'Premier League', group: 'soccer' },
  { id: 'laliga', sport: 'soccer', league: 'esp.1', name: 'LaLiga', group: 'soccer' },
  { id: 'seriea', sport: 'soccer', league: 'ita.1', name: 'Serie A', group: 'soccer' },
  { id: 'bundesliga', sport: 'soccer', league: 'ger.1', name: 'Bundesliga', group: 'soccer' },
  { id: 'ligue1', sport: 'soccer', league: 'fra.1', name: 'Ligue 1', group: 'soccer' },
  { id: 'libertadores', sport: 'soccer', league: 'conmebol.libertadores', name: 'Libertadores', group: 'soccer' },
  { id: 'sudamericana', sport: 'soccer', league: 'conmebol.sudamericana', name: 'Sudamericana', group: 'soccer' },
  { id: 'colombia', sport: 'soccer', league: 'col.1', name: 'Liga Colombia', group: 'soccer' },
  { id: 'mexico', sport: 'soccer', league: 'mex.1', name: 'Liga MX', group: 'soccer' },
  { id: 'argentina', sport: 'soccer', league: 'arg.1', name: 'Liga Argentina', group: 'soccer' },
  { id: 'brasil', sport: 'soccer', league: 'bra.1', name: 'Brasileirão', group: 'soccer' },
  { id: 'mls', sport: 'soccer', league: 'usa.1', name: 'MLS', group: 'soccer' },
  { id: 'worldcup', sport: 'soccer', league: 'fifa.world', name: 'Mundial', group: 'soccer' },
  { id: 'portugal', sport: 'soccer', league: 'por.1', name: 'Liga Portugal', group: 'soccer' },
  { id: 'eredivisie', sport: 'soccer', league: 'ned.1', name: 'Eredivisie', group: 'soccer' },
  { id: 'turquia', sport: 'soccer', league: 'tur.1', name: 'Süper Lig', group: 'soccer' },
  { id: 'saudi', sport: 'soccer', league: 'ksa.1', name: 'Saudi Pro League', group: 'soccer' },
  { id: 'championship', sport: 'soccer', league: 'eng.2', name: 'Championship', group: 'soccer' },
  { id: 'conference', sport: 'soccer', league: 'uefa.europa.conf', name: 'Conference League', group: 'soccer' },
  { id: 'chile', sport: 'soccer', league: 'chi.1', name: 'Liga Chile', group: 'soccer' },
  { id: 'peru', sport: 'soccer', league: 'per.1', name: 'Liga Perú', group: 'soccer' },
  { id: 'ecuador', sport: 'soccer', league: 'ecu.1', name: 'LigaPro Ecuador', group: 'soccer' },
  { id: 'uruguay', sport: 'soccer', league: 'uru.1', name: 'Liga Uruguay', group: 'soccer' },
  { id: 'paraguay', sport: 'soccer', league: 'par.1', name: 'Liga Paraguay', group: 'soccer' },
  { id: 'bolivia', sport: 'soccer', league: 'bol.1', name: 'Liga Bolivia', group: 'soccer' },
  { id: 'venezuela', sport: 'soccer', league: 'ven.1', name: 'Liga Venezuela', group: 'soccer' },
  { id: 'nwsl', sport: 'soccer', league: 'usa.nwsl', name: 'NWSL', group: 'soccer' },
  { id: 'eliminatorias', sport: 'soccer', league: 'fifa.worldq.conmebol', name: 'Eliminatorias', group: 'soccer' },
  { id: 'nations', sport: 'soccer', league: 'uefa.nations', name: 'Nations League', group: 'soccer' },
  { id: 'euro', sport: 'soccer', league: 'uefa.euro', name: 'Eurocopa', group: 'soccer' },
  { id: 'copaamerica', sport: 'soccer', league: 'conmebol.america', name: 'Copa América', group: 'soccer' },
  { id: 'mundialf', sport: 'soccer', league: 'fifa.wwc', name: 'Mundial Femenino', group: 'soccer' },
  { id: 'nba', sport: 'basketball', league: 'nba', name: 'NBA', group: 'basketball' },
  { id: 'wnba', sport: 'basketball', league: 'wnba', name: 'WNBA', group: 'basketball' },
  { id: 'nfl', sport: 'football', league: 'nfl', name: 'NFL', group: 'football' },
  { id: 'mlb', sport: 'baseball', league: 'mlb', name: 'MLB', group: 'baseball' },
  { id: 'nhl', sport: 'hockey', league: 'nhl', name: 'NHL', group: 'hockey' },
  { id: 'ufc', sport: 'mma', league: 'ufc', name: 'UFC', group: 'mma' },
  { id: 'atp', sport: 'tennis', league: 'atp', name: 'ATP', group: 'tennis' },
  { id: 'wta', sport: 'tennis', league: 'wta', name: 'WTA', group: 'tennis' },
  { id: 'f1', sport: 'racing', league: 'f1', name: 'Fórmula 1', group: 'racing' },
  { id: 'sixnations', sport: 'rugby', league: '180659', name: 'Six Nations', group: 'rugby' },
  // Not ESPN's: esports.ts reads these.
  { id: 'lol', sport: 'lol', league: 'lol', name: 'League of Legends', group: 'esports' },
  { id: 'cod', sport: 'cod', league: 'cod-esports', name: 'Call of Duty', group: 'esports' },
  { id: 'dota', sport: 'dota', league: 'dota', name: 'Dota 2', group: 'esports' },
  { id: 'cs', sport: 'panda', league: 'csgo', name: 'Counter-Strike', group: 'esports' },
  { id: 'valorant', sport: 'panda', league: 'valorant', name: 'Valorant', group: 'esports' },
];
export const defaultLeagues = ['champions', 'laliga', 'nba'];

export function chosenLeagues(text: string): League[] {
  const ids = text.split(/[\s,]+/).filter(Boolean);
  const list = (ids.length ? ids : defaultLeagues).map((id) => leagues.find((l) => l.id === id)).filter((l): l is League => !!l);
  return list.length ? list : leagues.filter((l) => defaultLeagues.includes(l.id));
}

const B = 'https://site.api.espn.com/apis/site/v2/sports';
/** A crest made small by ESPN itself, so a list of them stays light. */
export function crest(url: string | undefined, size = 64): string {
  if (!url) return '';
  const m = /^https:\/\/a\.espncdn\.com(\/i\/teamlogos\/[^?]+)$/.exec(url);
  return m ? `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${size}&h=${size}` : url;
}

export interface Side { id: string; name: string; short: string; logo: string; color: string; score: string; form: string; winner: boolean; /** Won and lost in a whole career, where it is told: "18-2-0". */ record?: string }
export interface Play { minute: string; kind: 'goal' | 'red' | 'yellow' | 'sub' | 'game' | 'other'; who: string; side: 'home' | 'away' | ''; text: string }
export interface Match {
  id: string; eventId: string; league: League; state: 'pre' | 'in' | 'post'; when: number; detail: string;
  home: Side | null; away: Side | null; title: string; plays: Play[]; tv: string;
  /** It was not played on its day, or was not finished: it ended without a result. */
  off?: 'postponed' | 'cancelled';
  /** The night, the tournament or the race it is part of. */
  part?: string;
  /** How a race ended, or goes: who, in order. */
  order?: { id: string; name: string }[];
  /** The games of a series, by the id of each. */
  games?: string[];
}
/** There is a score to show: fights have a winner only. */
export const scored = (m: Match) => !!m.home && !!m.away && m.league.sport !== 'mma';

function side(x: any): Side | null {
  if (!x) return null;
  const team = x.team ?? {}, athlete = x.athlete ?? {};
  return {
    id: String(team.id ?? athlete.id ?? x.id ?? ''), name: team.displayName ?? athlete.displayName ?? '', short: team.shortDisplayName ?? athlete.shortName ?? team.abbreviation ?? '',
    logo: crest(team.logo ?? team.logos?.[0]?.href ?? athlete.flag?.href), color: /^[0-9a-f]{6}$/i.test(team.color ?? '') ? `#${team.color}` : '',
    score: String(x.score?.displayValue ?? x.score ?? ''), form: typeof x.form === 'string' ? x.form.slice(-5) : '', winner: !!x.winner,
  };
}
/** Competitions as people call them, in Spanish and in English, by ESPN's name for each. Those not here go by the name ESPN gives. */
const cups: Record<string, [string, string]> = {
  'fifa.friendly': ['Amistosos', 'Friendlies'], 'club.friendly': ['Amistosos', 'Friendlies'], 'fifa.world': ['Mundial', 'World Cup'], 'fifa.wwc': ['Mundial Femenino', "Women's World Cup"], 'uefa.euro': ['Eurocopa', 'Euro'],
  'conmebol.america': ['Copa América', 'Copa América'], 'fifa.cwc': ['Mundial de Clubes', 'Club World Cup'], 'fifa.intercontinental_cup': ['Intercontinental', 'Intercontinental Cup'], 'uefa.super_cup': ['Supercopa de Europa', 'UEFA Super Cup'], 'uefa.euroq': ['Clasificación a la Eurocopa', 'Euro qualifying'],
  'esp.copa_del_rey': ['Copa del Rey', 'Copa del Rey'], 'esp.super_cup': ['Supercopa de España', 'Spanish Super Cup'], 'eng.fa': ['FA Cup', 'FA Cup'], 'eng.league_cup': ['Copa de la Liga', 'League Cup'], 'ita.coppa_italia': ['Copa de Italia', 'Coppa Italia'], 'ger.dfb_pokal': ['Copa de Alemania', 'DFB-Pokal'],
  'fra.coupe_de_france': ['Copa de Francia', 'Coupe de France'], 'conmebol.recopa': ['Recopa', 'Recopa'], 'concacaf.gold': ['Copa Oro', 'Gold Cup'], 'concacaf.champions': ['Copa de Campeones', 'Champions Cup'],
};
for (const zone of ['conmebol', 'uefa', 'concacaf', 'caf', 'afc', 'ofc']) cups[`fifa.worldq.${zone}`] = ['Eliminatorias', 'World Cup qualifying'];
export const cupName = (l: League, lang: string): string => cups[l.league]?.[lang === 'en' ? 1 : 0] ?? l.name;
export const isFriendly = (l: League) => /friendly/.test(l.league);
/** Competitions that are not among the leagues to choose, seen in the matches of a team: they go by their name with a plus. */
const others = new Map<string, League>();
export const otherLeague = (id: string): League | undefined => others.get(id);
/** The league of a match that is part of another competition, like a cup. */
function competition(l: League, e: any): League {
  const slug = e.league?.slug;
  if (!slug || slug === l.league || !/^[\w.-]{1,40}$/.test(slug)) return l;
  return leagues.find((x) => x.sport === l.sport && x.league === slug) ?? others.get(`+${slug}`) ?? other({ ...l, id: `+${slug}`, league: slug, name: cups[slug]?.[0] ?? String(e.league.shortName ?? e.league.name ?? '') });
}
function other(l: League): League { others.set(l.id, l); return l; }
const stateOf = (s: any): Match['state'] => (s?.state === 'in' ? 'in' : s?.state === 'post' ? 'post' : 'pre');

/** ESPN says of these that they ended, at 0 – 0. */
const offOf = (s: any): Match['off'] => { const n = String(s?.name ?? ''); return /POSTPONED/.test(n) ? 'postponed' : /CANCEL|ABANDON|FORFEIT/.test(n) && s?.state !== 'in' ? 'cancelled' : undefined; };
const blank = <S extends Side | null>(s: S): S => (s ? { ...s, score: '', winner: false } : s);

/** The fights of the nights in a UFC scoreboard, or the matches of the tennis tournaments: one by one, between two people. */
export function readDuels(l: League, data: any): Match[] {
  const out: Match[] = [];
  for (const e of data?.events ?? []) for (const c of [...(e.competitions ?? []), ...(e.groupings ?? []).flatMap((g: any) => g.competitions ?? [])]) {
    const [a, b] = c.competitors ?? [];
    if (!a?.athlete || !b?.athlete || (a.type && a.type !== 'athlete')) continue;
    const st = c.status?.type ?? e.status?.type ?? {}, first = Number(b.order ?? 2) < Number(a.order ?? 1) ? [b, a] : [a, b];
    const sets = (x: any) => String((x.linescores ?? []).filter((s: any) => s.winner).length);
    const [home, away] = first.map((x) => ({ ...side(x)!, id: String(x.id ?? ''), score: l.sport === 'tennis' ? sets(x) : '', ...(l.sport === 'mma' && /^\d+-\d+(-\d+)?$/.test(x.records?.[0]?.summary) && { record: String(x.records[0].summary) }) }));
    const games = l.sport === 'tennis' && c.competitors.every((x: any) => x.linescores?.length) ? first[0].linescores.map((s: any, i: number) => `${s.value}-${first[1].linescores[i]?.value ?? 0}`).join('  ') : '';
    out.push({
      id: `${l.id}:${c.id}`, eventId: String(c.id), league: l, state: offOf(st) ? 'post' : stateOf(st), off: offOf(st), when: Date.parse(c.date ?? e.date ?? '') || 0, detail: games || String(st.shortDetail ?? ''), home: offOf(st) ? blank(home) : home, away: offOf(st) ? blank(away) : away, title: '', plays: [],
      tv: [...new Set<string>((c.broadcasts ?? []).flatMap((x: any) => x.names ?? []))].slice(0, 2).join(', '), part: String(e.name ?? ''),
    });
  }
  return out;
}
/** The races of a season: when each starts and who is ahead. */
export function readRaces(l: League, data: any): Match[] {
  return (data?.events ?? []).map((e: any): Match => {
    const c = (e.competitions ?? []).find((x: any) => x.type?.abbreviation === 'Race') ?? e.competitions?.at(-1), st = c?.status?.type ?? e.status?.type ?? {};
    const order = stateOf(st) === 'pre' ? [] : [...(c?.competitors ?? [])].sort((a: any, b: any) => (a.order ?? 99) - (b.order ?? 99)).map((x: any) => ({ id: String(x.id ?? ''), name: x.athlete?.shortName ?? x.athlete?.displayName ?? '' }));
    return { id: `${l.id}:${e.id}`, eventId: String(e.id), league: l, state: stateOf(st), when: Date.parse(c?.date ?? e.date ?? '') || 0, detail: String(st.shortDetail ?? ''), home: null, away: null, title: String(e.shortName ?? e.name ?? ''), plays: [], tv: '', order };
  });
}
/** Whatever a league's scoreboard is made of. */
export const readBoard = (l: League, data: any): Match[] => (l.sport === 'mma' || l.sport === 'tennis' ? readDuels(l, data) : l.sport === 'racing' ? readRaces(l, data) : readScoreboard(l, data));

const kindOf = (text: string): Play['kind'] => (/own goal|goal|penalty - scored/i.test(text) ? 'goal' : /red card/i.test(text) ? 'red' : /yellow/i.test(text) ? 'yellow' : /substitution/i.test(text) ? 'sub' : 'other');

/** The matches in an ESPN scoreboard; races and other one-sided events get a title instead of two teams. */
export function readScoreboard(l: League, data: any): Match[] {
  const out: Match[] = [];
  for (const e of data?.events ?? []) {
    const c = e.competitions?.[0];
    const st = e.status?.type ?? c?.status?.type ?? {}, off = offOf(st);
    const teams = c?.competitors ?? [];
    const two = teams.length === 2 && l.sport !== 'racing';
    const homeRaw = teams.find((x: any) => x.homeAway === 'home') ?? teams[0], awayRaw = teams.find((x: any) => x.homeAway === 'away') ?? teams[1];
    const home = two ? side(homeRaw) : null, away = two ? side(awayRaw) : null;
    const plays: Play[] = (c?.details ?? []).filter((d: any) => d.scoringPlay || d.redCard).map((d: any) => ({
      minute: d.clock?.displayValue ?? '', kind: d.redCard ? 'red' : 'goal', text: '',
      who: d.athletesInvolved?.[0]?.shortName ?? d.athletesInvolved?.[0]?.displayName ?? '',
      side: String(d.team?.id) === home?.id ? 'home' : String(d.team?.id) === away?.id ? 'away' : '',
    }));
    const tv = [...new Set<string>((c?.broadcasts ?? []).flatMap((b: any) => b.names ?? []))].slice(0, 2).join(', ');
    out.push({
      id: `${l.id}:${e.id}`, eventId: String(e.id), league: competition(l, e), state: off ? 'post' : stateOf(st), off,
      when: Date.parse(e.date ?? c?.date ?? '') || 0, detail: String(st.shortDetail ?? st.detail ?? ''), home: off ? blank(home) : home, away: off ? blank(away) : away,
      title: two ? '' : String(e.shortName ?? e.name ?? ''), plays, tv,
    });
  }
  return out;
}

/** Live first, then what is coming soonest, then the latest results. */
export function arrange(all: Match[]): Match[] {
  const rank = (m: Match) => (m.state === 'in' ? 0 : m.state === 'pre' ? 1 : 2);
  return [...all].sort((a, b) => rank(a) - rank(b) || (a.state === 'post' ? b.when - a.when : a.when - b.when));
}

/** Someone who plays: what they did, by the name of each thing. */
export interface Player { id: string; name: string; short: string; number: string; photo: string; pos: string; starter: boolean; stats: { label: string; value: string }[];
  /** In esports: who they played with, what they carried and the few numbers of the list. */
  hero?: { name: string; image: string }; items?: string[]; kda?: string; gold?: string }
export interface Squad { formation: string; players: Player[] }
/** A match gone by of one of the sides. */
export interface Past { id: string; when: number; rival: string; logo: string; score: string; result: 'w' | 'l' | 'd' }
/** What the detail window shows: plays minute by minute, both teams' numbers, who played and where. */
export interface Summary {
  plays: Play[]; stats: { label: string; home: string; away: string; /** The part of the first, when the numbers are written short. */ share?: number }[]; lineups: { home: Squad; away: Squad };
  info?: { venue: string; crowd: number; referee: string }; last?: { home: Past[]; away: Past[] }; /** Those who stood out. */ best?: { side: Play['side']; name: string; photo: string; what: string }[];
  /** The score of each part: quarters, innings. */ parts?: { home: string[]; away: string[] };
  /** Of a series: what each side did in each game, and who was ahead as it went. */ games?: { title: string; won: 'home' | 'away' | ''; long: string; home: Player[]; away: Player[]; stats: Summary['stats']; lead: number[] }[];
}
/** Their face as ESPN has it, cut small; not everyone has one. */
const faceOf = (l: League, a: any) => { const own = String(a?.headshot?.href ?? a?.headshot ?? ''), m = /^https:\/\/a\.espncdn\.com(\/i\/headshots\/[^?]+)$/.exec(own), at = m?.[1] ?? (l.sport === 'soccer' && /^\d+$/.test(String(a?.id ?? '')) ? `/i/headshots/soccer/players/full/${a.id}.png` : ''); return at ? `https://a.espncdn.com/combiner/i?img=${at}&w=192&h=140` : own.startsWith('https://') ? own : ''; };
const didNames: [string, string, string][] = [['totalGoals', 'Goles', 'Goals'], ['goalAssists', 'Asistencias', 'Assists'], ['totalShots', 'Tiros', 'Shots'], ['shotsOnTarget', 'Al arco', 'On target'], ['saves', 'Atajadas', 'Saves'], ['goalsConceded', 'Goles recibidos', 'Conceded'], ['foulsCommitted', 'Faltas', 'Fouls'], ['foulsSuffered', 'Faltas recibidas', 'Fouled'], ['yellowCards', 'Amarillas', 'Yellow cards'], ['redCards', 'Rojas', 'Red cards']];
/** Everybody of a side with what they did: from the line-up of soccer or from the box score of the other sports. */
function squadOf(l: League, data: any, id: string | undefined, lang: string): Squad {
  const r = (data?.rosters ?? []).find((x: any) => String(x.team?.id) === id), en = lang === 'en';
  const one = (a: any, more: Partial<Player>): Player => ({ id: String(a?.id ?? a?.displayName ?? ''), name: String(a?.displayName ?? ''), short: String(a?.shortName ?? a?.lastName ?? a?.displayName ?? ''), number: String(a?.jersey ?? ''), photo: faceOf(l, a), pos: String(a?.position?.abbreviation ?? ''), starter: false, stats: [], ...more });
  if (r?.roster?.length) return { formation: String(r.formation ?? ''), players: r.roster.map((p: any) => {
    const keeper = p.position?.abbreviation === 'G', did = (k: string) => p.stats?.find((x: any) => x.name === k);
    return one(p.athlete, { number: String(p.jersey ?? p.athlete?.jersey ?? ''), pos: String(p.position?.abbreviation ?? ''), starter: !!p.starter,
      stats: didNames.filter(([k]) => did(k) && (keeper || (k !== 'saves' && k !== 'goalsConceded')) && !(keeper && (k === 'totalShots' || k === 'shotsOnTarget'))).map(([k, es, eng]) => ({ label: en ? eng : es, value: String(did(k).displayValue ?? did(k).value ?? '') })) });
  }) };
  const all = new Map<string, Player>();
  for (const block of (data?.boxscore?.players ?? []).find((x: any) => String(x.team?.id) === id)?.statistics ?? []) for (const x of block.athletes ?? []) {
    if (!x.athlete || x.didNotPlay) continue;
    const p = all.get(String(x.athlete.id)) ?? one(x.athlete, { starter: !!x.starter });
    p.stats.push(...(x.stats ?? []).slice(0, 14).map((value: unknown, i: number) => ({ label: String(block.labels?.[i] ?? block.names?.[i] ?? ''), value: String(value ?? '') })).filter((s: { label: string; value: string }) => s.label && s.value && !p.stats.some((y) => y.label === s.label)));
    all.set(String(x.athlete.id), p);
  }
  const players = [...all.values()];
  // Where nobody is said to start, all of them did.
  return { formation: '', players: players.some((p) => p.starter) ? players : players.map((p) => ({ ...p, starter: true })) };
}
/** The starters by lines, from the goalkeeper on, and in each one from their left to their right; null when it does not add up. */
export function linesOf(s: Squad): Player[][] | null {
  const lines = s.formation.split('-').map(Number), up = s.players.filter((p) => p.starter), out = up.filter((p) => p.pos !== 'G');
  if (up.length !== 11 || out.length !== 10 || lines.some((n) => !n) || lines.reduce((a, b) => a + b, 0) !== 10) return null;
  const deep = (p: Player) => (/^(SW|[RLC]?B|CD|D)(-|$)/.test(p.pos) ? 1 : /^(DM|[RL]?WB)/.test(p.pos) ? 2 : /^AM/.test(p.pos) ? 4 : /M/.test(p.pos) ? 3 : 5);
  const side = (p: Player) => (/^L/.test(p.pos) ? -2 : /^R/.test(p.pos) ? 2 : /-L$/.test(p.pos) ? -1 : /-R$/.test(p.pos) ? 1 : 0);
  const sorted = out.map((p, i) => [p, i] as const).sort((a, b) => deep(a[0]) - deep(b[0]) || a[1] - b[1]).map(([p]) => p);
  let at = 0;
  return [up.filter((p) => p.pos === 'G'), ...lines.map((n) => sorted.slice(at, at += n).sort((a, b) => side(a) - side(b)))];
}
const statNames: Record<string, string> = {
  possession: 'Posesión', 'possession pct': 'Posesión', 'ball possession': 'Posesión', shots: 'Tiros', 'total shots': 'Tiros', 'shots on target': 'Tiros al arco', 'on goal': 'Tiros al arco',
  'on target': 'Tiros al arco', fouls: 'Faltas', 'yellow cards': 'Tarjetas amarillas', 'red cards': 'Tarjetas rojas', offsides: 'Fueras de juego',
  'corner kicks': 'Tiros de esquina', corners: 'Tiros de esquina', saves: 'Atajadas', passes: 'Pases', 'accurate passes': 'Pases precisos', 'pass completion %': 'Precisión de pases',
  tackles: 'Entradas', interceptions: 'Intercepciones', clearances: 'Despejes', crosses: 'Centros', 'blocked shots': 'Tiros bloqueados',
  'field goals': 'Tiros de campo', 'field goal %': '% tiros de campo', '3pt': 'Triples', 'three point %': '% triples', 'free throws': 'Tiros libres', 'free throw %': '% tiros libres',
  rebounds: 'Rebotes', 'offensive rebounds': 'Rebotes ofensivos', 'defensive rebounds': 'Rebotes defensivos', assists: 'Asistencias', steals: 'Robos', blocks: 'Tapones',
  turnovers: 'Pérdidas', 'technical fouls': 'Faltas técnicas', 'points in paint': 'Puntos en la pintura', 'fast break points': 'Puntos de contraataque', 'largest lead': 'Mayor ventaja',
};
export function readSummary(m: Match, data: any, lang = 'es'): Summary {
  const homeId = m.home?.id, which = (id: unknown): Play['side'] => (String(id) === homeId ? 'home' : id != null && id !== '' ? 'away' : '');
  let plays: Play[] = (data?.keyEvents ?? []).map((k: any) => {
    const text = String(k.type?.text ?? '');
    return { minute: k.clock?.displayValue ?? '', kind: kindOf(text), who: k.participants?.map((p: any) => p.athlete?.displayName).filter(Boolean).join(' → ') ?? '', side: which(k.team?.id), text: String(k.text ?? text) };
  }).filter((p: Play) => p.kind !== 'other');
  if (!plays.length && Array.isArray(data?.scoringPlays)) {
    plays = data.scoringPlays.slice(-12).map((p: any) => ({ minute: p.clock?.displayValue ?? '', kind: 'goal' as const, who: '', side: which(p.team?.id), text: String(p.text ?? '') }));
  }
  const teams = data?.boxscore?.teams ?? [];
  const homeBox = teams.find((x: any) => String(x.team?.id) === homeId) ?? teams[0], awayBox = teams.find((x: any) => x !== homeBox) ?? teams[1];
  const stats = (homeBox?.statistics ?? []).slice(0, 14).map((s: any) => ({
    name: String(s.name ?? ''), label: String(s.label ?? s.name ?? ''), home: String(s.displayValue ?? ''),
    away: String(awayBox?.statistics?.find((x: any) => x.name === s.name)?.displayValue ?? ''),
  })).filter((s: any) => s.label)
    .sort((a: any, b: any) => Number(/possession/i.test(b.label)) - Number(/possession/i.test(a.label)))
    .map(({ name: _, ...s }: any) => (lang === 'en' ? s : { ...s, label: statNames[s.label.toLowerCase()] ?? s.label }))
    // Two of theirs may be the same one in Spanish.
    .filter((s: { label: string }, i: number, l: { label: string }[]) => l.findIndex((x) => x.label === s.label) === i);
  const lineups = { home: squadOf(m.league, data, m.home?.id, lang), away: squadOf(m.league, data, m.away?.id, lang) }, g = data?.gameInfo ?? {};
  const past = (id: string | undefined): Past[] => ((data?.lastFiveGames ?? []).find((x: any) => String(x.team?.id) === id)?.events ?? []).slice(0, 5).map((e: any) => ({
    id: String(e.id ?? e.gameDate), when: Date.parse(e.gameDate ?? '') || 0, rival: String(e.opponent?.shortDisplayName ?? e.opponent?.displayName ?? ''), logo: crest(e.opponentLogo ?? e.opponent?.logo),
    score: String(e.score ?? (e.homeTeamScore !== undefined ? `${e.homeTeamScore}-${e.awayTeamScore}` : '')), result: /^w/i.test(String(e.gameResult ?? '')) ? 'w' : /^l/i.test(String(e.gameResult ?? '')) ? 'l' : 'd' }));
  const best: NonNullable<Summary['best']> = [];
  if (m.league.sport === 'soccer') {
    const goals = (p: Player) => Number(p.stats[0]?.label.startsWith('Go') ? p.stats[0].value : 0), top = (['home', 'away'] as const).flatMap((s) => lineups[s].players.map((p) => ({ s, p, n: goals(p) }))).sort((a, b) => b.n - a.n)[0];
    if (top?.n) best.push({ side: top.s, name: top.p.short, photo: top.p.photo, what: `${top.n} ${lang === 'en' ? (top.n > 1 ? 'goals' : 'goal') : top.n > 1 ? 'goles' : 'gol'}` });
  } else for (const x of data?.leaders ?? []) { const c = x.leaders?.[0], who = c?.leaders?.[0]; if (who?.athlete) best.push({ side: which(x.team?.id), name: String(who.athlete.shortName ?? who.athlete.displayName ?? ''), photo: faceOf(m.league, who.athlete), what: `${who.displayValue ?? ''} ${c.shortDisplayName ?? c.displayName ?? ''}`.trim() }); }
  const parts = (id: string | undefined): string[] => ((data?.header?.competitions?.[0]?.competitors ?? []).find((x: any) => String(x.id ?? x.team?.id) === id)?.linescores ?? []).slice(0, 12).map((x: any) => String(x.displayValue ?? x.value ?? ''));
  const official = (g.officials ?? []).find((x: any) => /referee|árbitro/i.test(String(x.position?.displayName ?? x.position?.name ?? ''))) ?? g.officials?.[0];
  return { plays, stats, lineups, best, last: { home: past(m.home?.id), away: past(m.away?.id) }, parts: m.league.sport === 'soccer' ? undefined : { home: parts(m.home?.id), away: parts(m.away?.id) },
    info: { venue: String(g.venue?.fullName ?? ''), crowd: Number(g.attendance) || 0, referee: String(official?.displayName ?? official?.fullName ?? '') } };
}
/** What is told of a match as it goes, the latest first. */
export function readComments(data: any): { minute: string; text: string; big: boolean }[] {
  const told = (data?.commentary ?? []).map((c: any, i: number) => ({ n: Number(c.sequence ?? i), minute: String(c.time?.displayValue ?? ''), text: String(c.text ?? ''), big: /goal|gol\b|¡gol|red card|roja/i.test(String(c.play?.type?.type ?? '') + ' ' + String(c.text ?? '').slice(0, 14)) }));
  const list = told.length ? told : (data?.plays ?? []).map((p: any, i: number) => ({ n: i, minute: [p.period?.displayValue, p.clock?.displayValue].filter(Boolean).join(' · '), text: String(p.text ?? ''), big: !!p.scoringPlay }));
  return list.filter((c: { text: string }) => c.text).sort((a: { n: number }, b: { n: number }) => b.n - a.n).slice(0, 150).map(({ n: _, ...c }: { n: number; minute: string; text: string; big: boolean }) => c);
}
export const summaryUrl = (m: Match) => `${B}/${m.league.sport}/${m.league.league}/summary?event=${m.eventId}`;

/** A league table, one block per group (conferences, groups). */
export interface Table { columns: string[]; groups: { name: string; rows: { pos: number; id: string; name: string; logo: string; cols: string[] }[] }[] }
export const tableUrl = (l: League) => `https://site.web.api.espn.com/apis/v2/sports/${l.sport}/${l.league}/standings`;
export function readTable(l: League, data: any, lang: string): Table {
  // The championship: its drivers and its teams, by their points.
  if (l.sport === 'racing') return { columns: ['Pts'], groups: (data?.children ?? []).map((g: any) => ({
    name: g?.standings?.entries?.[0]?.athlete ? (lang === 'en' ? 'Drivers' : 'Pilotos') : (lang === 'en' ? 'Teams' : 'Escuderías'),
    rows: (g?.standings?.entries ?? []).map((e: any, i: number) => ({ pos: Number(e.stats?.find((s: any) => s.name === 'rank')?.value) || i + 1, id: e.athlete ? String(e.athlete.id) : `t${e.team?.id}`, name: e.athlete?.displayName ?? e.team?.displayName ?? '', logo: '', cols: [String(e.stats?.find((s: any) => /^(championshipPts|points)$/.test(s.name))?.displayValue ?? '')] })),
  })).filter((g: any) => g.rows.length) };
  const soccer = l.sport === 'soccer';
  const names = soccer ? ['gamesPlayed', 'pointDifferential', 'points'] : ['wins', 'losses', 'winPercent'];
  const columns = soccer ? (lang === 'en' ? ['GP', 'GD', 'Pts'] : ['PJ', 'DG', 'Pts']) : (lang === 'en' ? ['W', 'L', '%'] : ['G', 'P', '%']);
  const blocks = data?.children?.length ? data.children : [data];
  const groups = blocks.map((g: any) => {
    const entries = g?.standings?.entries ?? [];
    const rows = entries.map((e: any, i: number) => {
      const stat = (n: string) => e.stats?.find((s: any) => s.name === n);
      return { pos: Number(stat('rank')?.value ?? stat('playoffSeed')?.value ?? i + 1) || i + 1, id: String(e.team?.id ?? ''), name: e.team?.shortDisplayName ?? e.team?.displayName ?? '', logo: crest(e.team?.logos?.[0]?.href, 40), cols: names.map((n) => String(stat(n)?.displayValue ?? '')) };
    }).sort((a: any, b: any) => (soccer ? a.pos - b.pos : Number(b.cols[2]) - Number(a.cols[2])));
    if (!soccer) rows.forEach((r: any, i: number) => (r.pos = i + 1));
    return { name: blocks.length > 1 ? String(g?.name ?? '') : '', rows };
  }).filter((g: any) => g.rows.length);
  return { columns, groups };
}

/** ESPN's headlines of a league, in Spanish for a Spanish panel. */
export interface Headline { title: string; link: string; image: string; when: number; league: string }
export const newsUrl = (l: League, lang: string) => `${B}/${l.sport}/${l.league}/news${lang === 'en' ? '' : '?lang=es&region=co'}`;
export function readNews(l: League, data: any): Headline[] {
  return (data?.articles ?? []).map((a: any) => ({
    title: String(a.headline ?? ''), link: String(a.links?.web?.href ?? ''), image: String(a.images?.[0]?.url ?? ''),
    when: Date.parse(a.published ?? '') || 0, league: l.name,
  })).filter((h: Headline) => h.title && /^https:\/\//.test(h.link));
}

/** The matches of a team's schedule, each with the league it belongs to. */
export const readSchedule = (l: League, data: any): Match[] => readScoreboard(l, { events: data?.events ?? [] });

/** ESPN's current scoreboard of a league: this round or this week, results and what's next. */
export const scoreboardUrl = (l: League) => `${B}/${l.sport}/${l.league}/scoreboard`;

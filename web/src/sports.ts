/** Leagues the sports widget can follow, from ESPN's public scoreboards (no account). */
export interface League { id: string; sport: string; league: string; name: string; group: Group }
/** Sports as someone looks for them. Those of the last ones are chosen by person, or come from other places. */
export const groups = ['soccer', 'basketball', 'football', 'baseball', 'hockey', 'mma', 'tennis', 'racing', 'rugby', 'esports'] as const;
export type Group = (typeof groups)[number];
export const byPerson = (g: Group) => g === 'mma' || g === 'tennis';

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

export interface Side { id: string; name: string; short: string; logo: string; color: string; score: string; form: string; winner: boolean }
export interface Play { minute: string; kind: 'goal' | 'red' | 'yellow' | 'sub' | 'game' | 'other'; who: string; side: 'home' | 'away' | ''; text: string }
export interface Match {
  id: string; eventId: string; league: League; state: 'pre' | 'in' | 'post'; when: number; detail: string;
  home: Side | null; away: Side | null; title: string; plays: Play[]; tv: string;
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
/** The league of a match that is part of another competition, like a cup. */
function competition(l: League, e: any): League {
  const slug = e.league?.slug;
  if (!slug || slug === l.league || !/^[\w.-]{1,40}$/.test(slug)) return l;
  return leagues.find((x) => x.sport === l.sport && x.league === slug) ?? { ...l, id: l.id, league: slug, name: String(e.league.shortName ?? e.league.name ?? '') };
}
const stateOf = (s: any): Match['state'] => (s?.state === 'in' ? 'in' : s?.state === 'post' ? 'post' : 'pre');

/** The fights of the nights in a UFC scoreboard, or the matches of the tennis tournaments: one by one, between two people. */
export function readDuels(l: League, data: any): Match[] {
  const out: Match[] = [];
  for (const e of data?.events ?? []) for (const c of [...(e.competitions ?? []), ...(e.groupings ?? []).flatMap((g: any) => g.competitions ?? [])]) {
    const [a, b] = c.competitors ?? [];
    if (!a?.athlete || !b?.athlete || (a.type && a.type !== 'athlete')) continue;
    const st = c.status?.type ?? e.status?.type ?? {}, first = Number(b.order ?? 2) < Number(a.order ?? 1) ? [b, a] : [a, b];
    const sets = (x: any) => String((x.linescores ?? []).filter((s: any) => s.winner).length);
    const [home, away] = first.map((x) => ({ ...side(x)!, id: String(x.id ?? ''), score: l.sport === 'tennis' ? sets(x) : '' }));
    const games = l.sport === 'tennis' && c.competitors.every((x: any) => x.linescores?.length) ? first[0].linescores.map((s: any, i: number) => `${s.value}-${first[1].linescores[i]?.value ?? 0}`).join('  ') : '';
    out.push({
      id: `${l.id}:${c.id}`, eventId: String(c.id), league: l, state: stateOf(st), when: Date.parse(c.date ?? e.date ?? '') || 0, detail: games || String(st.shortDetail ?? ''), home, away, title: '', plays: [],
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
    const st = e.status?.type ?? c?.status?.type ?? {};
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
      id: `${l.id}:${e.id}`, eventId: String(e.id), league: competition(l, e), state: st.state === 'in' ? 'in' : st.state === 'post' ? 'post' : 'pre',
      when: Date.parse(e.date ?? c?.date ?? '') || 0, detail: String(st.shortDetail ?? st.detail ?? ''), home, away,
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

/** What the detail window shows: plays minute by minute, both teams' numbers and who started. */
export interface Summary { plays: Play[]; stats: { label: string; home: string; away: string; /** The part of the first, when the numbers are written short. */ share?: number }[]; lineups: { home: string[]; away: string[] } }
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
    label: String(s.label ?? s.name ?? ''), home: String(s.displayValue ?? ''),
    away: String(awayBox?.statistics?.find((x: any) => x.name === s.name)?.displayValue ?? ''),
  })).filter((s: any) => s.label)
    .sort((a: any, b: any) => Number(/possession/i.test(b.label)) - Number(/possession/i.test(a.label)))
    .map((s: any) => (lang === 'en' ? s : { ...s, label: statNames[s.label.toLowerCase()] ?? s.label }));
  const starters = (teamId: string | undefined) => {
    const roster = (data?.rosters ?? []).find((r: any) => String(r.team?.id) === teamId)?.roster;
    if (roster) return roster.filter((p: any) => p.starter).map((p: any) => `${p.jersey ?? ''} ${p.athlete?.displayName ?? ''}`.trim());
    const box = (data?.boxscore?.players ?? []).find((r: any) => String(r.team?.id) === teamId)?.statistics?.[0]?.athletes ?? [];
    return box.filter((a: any) => a.starter).map((a: any) => `${a.athlete?.jersey ?? ''} ${a.athlete?.displayName ?? ''}`.trim());
  };
  return { plays, stats, lineups: { home: starters(m.home?.id), away: starters(m.away?.id) } };
}
export const summaryUrl = (m: Match) => `${B}/${m.league.sport}/${m.league.league}/summary?event=${m.eventId}`;

/** A league table, one block per group (conferences, groups). */
export interface Table { columns: string[]; groups: { name: string; rows: { pos: number; id: string; name: string; logo: string; cols: string[] }[] }[] }
export const tableUrl = (l: League) => `https://site.web.api.espn.com/apis/v2/sports/${l.sport}/${l.league}/standings`;
export function readTable(l: League, data: any, lang: string): Table {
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

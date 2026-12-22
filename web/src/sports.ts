/** Leagues the sports widget can follow, from ESPN's public scoreboards (no account). */
export interface League { id: string; sport: string; league: string; name: string; group: 'soccer' | 'basketball' | 'other' }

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
  { id: 'nba', sport: 'basketball', league: 'nba', name: 'NBA', group: 'basketball' },
  { id: 'wnba', sport: 'basketball', league: 'wnba', name: 'WNBA', group: 'basketball' },
  { id: 'nfl', sport: 'football', league: 'nfl', name: 'NFL', group: 'other' },
  { id: 'mlb', sport: 'baseball', league: 'mlb', name: 'MLB', group: 'other' },
  { id: 'nhl', sport: 'hockey', league: 'nhl', name: 'NHL', group: 'other' },
  { id: 'f1', sport: 'racing', league: 'f1', name: 'Fórmula 1', group: 'other' },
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
export interface Play { minute: string; kind: 'goal' | 'red' | 'yellow' | 'sub' | 'other'; who: string; side: 'home' | 'away' | ''; text: string }
export interface Match {
  id: string; eventId: string; league: League; state: 'pre' | 'in' | 'post'; when: number; detail: string;
  home: Side | null; away: Side | null; title: string; plays: Play[]; tv: string;
}

function side(x: any): Side | null {
  if (!x) return null;
  const team = x.team ?? {}, athlete = x.athlete ?? {};
  return {
    id: String(team.id ?? athlete.id ?? ''), name: team.displayName ?? athlete.displayName ?? '', short: team.shortDisplayName ?? athlete.shortName ?? team.abbreviation ?? '',
    logo: crest(team.logo ?? team.logos?.[0]?.href), color: /^[0-9a-f]{6}$/i.test(team.color ?? '') ? `#${team.color}` : '',
    score: String(x.score?.displayValue ?? x.score ?? ''), form: typeof x.form === 'string' ? x.form.slice(-5) : '', winner: !!x.winner,
  };
}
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
      id: `${l.id}:${e.id}`, eventId: String(e.id), league: l, state: st.state === 'in' ? 'in' : st.state === 'post' ? 'post' : 'pre',
      when: Date.parse(e.date ?? c?.date ?? '') || 0, detail: String(st.shortDetail ?? st.detail ?? ''), home, away,
      title: two ? '' : String(e.shortName ?? e.name ?? ''), plays, tv,
    });
  }
  return out;
}

const follows = (teams: string) => teams.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
export const isMine = (name: string, teams: string) => follows(teams).some((w) => name.toLowerCase().includes(w));

/** Live first, then what's coming soonest, then the latest results. Only the chosen teams, if any. */
export function arrange(all: Match[], teams: string): Match[] {
  const want = follows(teams);
  const mine = want.length ? all.filter((m) => isMine(`${m.home?.name} ${m.away?.name} ${m.home?.short} ${m.away?.short} ${m.title}`, teams)) : all;
  const rank = (m: Match) => (m.state === 'in' ? 0 : m.state === 'pre' ? 1 : 2);
  return [...mine].sort((a, b) => rank(a) - rank(b) || (a.state === 'post' ? b.when - a.when : a.when - b.when));
}

/** What the detail window shows: plays minute by minute, both teams' numbers and who started. */
export interface Summary { plays: Play[]; stats: { label: string; home: string; away: string }[]; lineups: { home: string[]; away: string[] } }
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

/** The followed team: found by name in a league's teams, then its schedule for the next and last match. */
export interface MyTeam { league: League; id: string; name: string; logo: string; color: string; next: Match | null; last: Match | null }
export const teamsUrl = (l: League) => `${B}/${l.sport}/${l.league}/teams`;
export function findTeam(data: any, name: string): { id: string; name: string; logo: string; color: string } | null {
  const want = name.trim().toLowerCase();
  if (!want) return null;
  const list = (data?.sports?.[0]?.leagues?.[0]?.teams ?? []).map((x: any) => x.team);
  const hit = list.find((x: any) => [x.displayName, x.shortDisplayName, x.name, x.abbreviation].some((n: string) => n?.toLowerCase() === want))
    ?? list.find((x: any) => `${x.displayName} ${x.shortDisplayName}`.toLowerCase().includes(want));
  return hit ? { id: String(hit.id), name: hit.displayName, logo: crest(hit.logos?.[0]?.href, 96), color: /^[0-9a-f]{6}$/i.test(hit.color ?? '') ? `#${hit.color}` : '' } : null;
}
export const scheduleUrl = (l: League, id: string) => `${B}/${l.sport}/${l.league}/teams/${id}/schedule`;
/** Soccer lists what's coming only as "fixtures", across every competition the team plays (cups included). */
export const fixturesUrl = (l: League, id: string) => (l.sport === 'soccer' ? `${B}/soccer/all/teams/${id}/schedule?fixture=true` : '');
export function readSchedule(l: League, data: any, now = Date.now()): { next: Match | null; last: Match | null } {
  const all = readScoreboard(l, { events: data?.events ?? [] });
  const next = all.filter((m) => m.state !== 'post' && m.when > now - 3 * 3600_000).sort((a, b) => a.when - b.when)[0] ?? null;
  const last = all.filter((m) => m.state === 'post').sort((a, b) => b.when - a.when)[0] ?? null;
  return { next, last };
}

/** ESPN's current scoreboard of a league: this round or this week, results and what's next. */
export const scoreboardUrl = (l: League) => `${B}/${l.sport}/${l.league}/scoreboard`;

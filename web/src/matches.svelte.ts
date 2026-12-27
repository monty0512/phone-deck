import { leagueOf, teamOf, type Fan } from '../../shared/fans.ts';
import type { CalendarView } from '../../shared/types.ts';
import { clocks } from './clocks.svelte.ts';
import { crestOf } from './crests.ts';
import { boardUrlOf, championsUrl, crestsIn, dotaArt, dotaGameUrl, dotaItemsUrl, dotaPersonUrl, heroesUrl, lolArt, lolItemsUrl, noArt, peopleUrlOf, versionsUrl, type Art, followUrls, gamesSummary, gamesUrlOf, hasGames, isEsport, lookUrls, needsKey, numberIn, readDotaGame, readEsport, readLolGames, teamsUrlOf } from './esports.ts';
import type { T } from './i18n.ts';
import { putBack, recall } from './keptback.ts';
import { fetchJson } from './net.ts';
import { readRoster, rosterUrl } from './teams.ts';
import { byPerson, isFriendly, leagues, otherLeague, readBoard, readComments, readSchedule, readSummary, scoreboardUrl, summaryUrl, type League, type Match, type Summary } from './sports.ts';

/**
 * The matches of whoever is followed, and the scoreboards of the leagues on screen: read once for every widget, the calendar and the
 * warnings. While one is on, its scoreboard is read every half minute; the rest changes slowly.
 */
const B = 'https://site.api.espn.com/apis/site/v2/sports', DAY = 864e5, MIN = 60_000;
export const leagueById = (id: string): League | undefined => leagues.find((l) => l.id === id) ?? otherLeague(id);
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

// ---- What other places answer, kept a while ----
const asked = new Map<string, { at: number; got: Promise<unknown> }>();
/** The wikis allow few requests: what they said outlives the page. */
const keep = 'esports';
function stored(url: string): { at: number; data: unknown } | null { try { return JSON.parse(localStorage[keep] || '{}')[url] ?? null; } catch { return null; } }
function store(url: string, data: unknown) {
  try {
    const all = Object.entries<{ at: number }>({ ...JSON.parse(localStorage[keep] || '{}'), [url]: { at: Date.now(), data } }).sort((a, b) => b[1].at - a[1].at).slice(0, 8);
    localStorage[keep] = JSON.stringify(Object.fromEntries(all));
  } catch { /* no room, or private browsing */ }
}
/** ESPN shuts the door for a while on whoever asks too much: nothing is asked meanwhile, so it opens sooner. */
let shut = 0;
const isEspn = (url: string) => /^https:\/\/site(\.web)?\.api\.espn\.com\//.test(url);
export async function read(url: string, ttl: number, slow = false): Promise<unknown> {
  const had = asked.get(url);
  if (had && Date.now() - had.at < ttl) return had.got;
  const old = slow ? stored(url) : null;
  if (old && Date.now() - old.at < ttl) return old.data;
  if (isEspn(url) && Date.now() < shut) { if (had) return had.got; throw new Error('resting'); }
  const got = fetchJson<any>(url).then(({ status, data }) => {
    if (status === 403 && isEspn(url)) shut = Date.now() + 10 * MIN;
    if (status >= 400 || (slow && data?.error)) throw new Error(`answer ${status}`);
    if (slow) store(url, data);
    return data as unknown;
  }).catch((e) => { asked.delete(url); if (old) return old.data; throw e; });
  asked.set(url, { at: Date.now(), got });
  if (asked.size > 60) asked.delete(asked.keys().next().value!);
  return got;
}

export const pandaKey = { get: () => { try { return localStorage.pandascore ?? ''; } catch { return ''; } }, set: (k: string) => { try { localStorage.pandascore = k.trim(); } catch { /* private browsing */ } } };

/** The fights of a stretch around now. By pieces: ESPN refuses a whole year in one go. */
const stretch = (l: League, spans: number[][], now: number) => Promise.allSettled(spans.map(([a, b]) => read(`${scoreboardUrl(l)}?dates=${day(now + a * DAY)}-${day(now + b * DAY)}`, 60 * MIN))).then((got) => {
  const fine = got.flatMap((g) => (g.status === 'fulfilled' ? [g.value as any] : []));
  if (!fine.length) throw new Error('board');
  return fine;
});
export const rosterOf = async (l: League, lang: string, now: number) => readRoster(l, l.sport === 'mma' ? { events: (await stretch(l, [[-370, -190], [-190, -1], [-1, 170]], now)).flatMap((d) => d.events ?? []) } : await read(rosterUrl(l), 12 * 60 * MIN), lang);

/** Its games come without the crests of who plays: the list of teams has them. */
async function withCrests(l: League, list: Match[], now: number): Promise<Match[]> {
  const teams = await read(teamsUrlOf(l, now, ''), 12 * 60 * MIN).then((d) => crestsIn(d)).catch(() => new Map<string, string>());
  const dress = (s: Match['home']) => (s && !s.logo ? { ...s, logo: teams.get(s.id) ?? '' } : s);
  return list.map((m) => ({ ...m, home: dress(m.home), away: dress(m.away) }));
}

async function boardOf(l: League, now: number, ttl: number): Promise<Match[]> {
  if (l.id === 'dota') return withCrests(l, readEsport(l, await read(boardUrlOf(l, now, ''), 20 * MIN), now), now);
  if (isEsport(l)) return needsKey(l) && !pandaKey.get() ? [] : readEsport(l, await read(boardUrlOf(l, now, pandaKey.get()), needsKey(l) ? Math.max(ttl, MIN) : 20 * MIN, !needsKey(l)), now);
  return readBoard(l, await read(scoreboardUrl(l), ttl));
}
/** The number PandaScore gives to a team chosen by its name. */
async function numberOf(l: League, name: string, key: string, now: number): Promise<string> {
  for (const url of [teamsUrlOf(l, now, key), ...lookUrls(l, name, key)]) { const n = numberIn(l, await read(url, 12 * 60 * MIN), name); if (n) return n; }
  return '';
}
/** Every match there is of one who is followed: the last ones and those to come. */
async function matchesOf(f: Fan, all: Fan[], now: number): Promise<Match[]> {
  const l = leagueById(leagueOf(f)), id = teamOf(f);
  if (!l) return [];
  const ttl = 15 * MIN;
  if (isEsport(l)) {
    const key = pandaKey.get();
    if (needsKey(l) && !key) return [];
    if (needsKey(l) && !/^\d+$/.test(id)) {
      const number = await numberOf(l, id, key, now);
      return number ? readEsport(l, await read(followUrls(l, [number], now, key)[0], 30 * MIN), now).filter((m) => m.home?.id === id || m.away?.id === id) : [];
    }
    const mates = l.id === 'dota' || needsKey(l) ? [id] : all.filter((x) => leagueOf(x) === l.id).map(teamOf);
    const got = await Promise.all(followUrls(l, mates, now, pandaKey.get()).map((u) => read(u, 30 * MIN, l.id !== 'dota')));
    return got.flatMap((d) => readEsport(l, d, now, { id, name: f.name, logo: f.logo })).filter((m) => m.home?.id === id || m.away?.id === id);
  }
  if (l.sport === 'mma' || l.sport === 'racing') {
    const list = (await stretch(l, l.sport === 'mma' ? [[-190, -1], [-1, 170]] : [[-120, 200]], now)).flatMap((d) => readBoard(l, d));
    return agenda([l.sport === 'racing' ? list : list.filter((m) => m.home?.id === id || m.away?.id === id)]);
  }
  if (byPerson(l.group)) return (await boardOf(l, now, ttl)).filter((m) => m.home?.id === id || m.away?.id === id);
  const own = l.sport === 'soccer' ? [`${B}/soccer/all/teams/${id}/schedule`, `${B}/soccer/all/teams/${id}/schedule?fixture=true`] : [`${B}/${l.sport}/${l.league}/teams/${id}/schedule`];
  const got = await Promise.allSettled(own.map((u) => read(u, l.sport === 'soccer' ? ttl : 60 * MIN)));
  if (got.every((g) => g.status === 'rejected')) throw new Error('schedule');
  return got.flatMap((g) => (g.status === 'fulfilled' ? readSchedule(l, g.value) : []));
}

/** There is a table to look for in it. */
export const tabled = (l: League) => !isEsport(l) && !isFriendly(l) && !['mma', 'tennis', 'racing'].includes(l.sport);
/** The same, and the championship of the drivers, where whoever is followed has a place. */
export const ranks = (l: League) => tabled(l) || l.sport === 'racing';
/** The last fights of the two who meet, from the nights of the past year. */
export async function fightsBefore(m: Match): Promise<NonNullable<Summary['last']>> {
  const list = agenda((await stretch(m.league, [[-370, -190], [-190, -1]], Date.now())).map((d) => readBoard(m.league, d))).filter((x) => x.state === 'post' && !x.off && x.when < m.when && x.id !== m.id).sort((a, b) => b.when - a.when);
  const of = (id = '') => list.filter((x) => id && (x.home?.id === id || x.away?.id === id)).slice(0, 5).map((x) => { const them = x.home?.id === id ? x.away : x.home; return { id: x.id, result: lastFive([x], id)[0], rival: them?.name ?? '', logo: them?.logo ?? '', score: '', when: x.when }; });
  return { home: of(m.home?.id), away: of(m.away?.id) };
}
/** What there is to tell of a match besides its score. */
export const tells = (m: Match) => !m.off && (isEsport(m.league) ? hasGames(m.league) && m.state === 'post' : !m.title && !['mma', 'tennis'].includes(m.league.sport));
export async function summaryOf(m: Match, lang: string, t: T): Promise<Summary> {
  // One that ended does not change: opened again soon, it is not asked for again.
  if (!isEsport(m.league)) return readSummary(m, await read(summaryUrl(m), m.state === 'in' ? 25_000 : 30 * MIN), lang);
  const art = await artOf(m.league.id).catch(() => noArt);
  const games = m.league.id === 'dota' ? (await Promise.all((m.games ?? []).slice(0, 7).map((id) => read(dotaGameUrl(id), 60 * MIN)))).map((x) => readDotaGame(m, x, art)) : readLolGames(m, await read(gamesUrlOf(m), 60 * MIN, true), await read(peopleUrlOf(m), 60 * MIN, true).catch(() => null), art);
  return gamesSummary(games, t, lang);
}
/** The pictures of the heroes and of what they carry change with each version of the game: once a day is enough. */
async function artOf(game: string): Promise<Art> {
  const slow = 24 * 60 * MIN;
  if (game === 'dota') { const [heroes, items] = await Promise.all([read(heroesUrl, slow), read(dotaItemsUrl, slow).catch(() => null)]); return dotaArt(heroes, items); }
  const v = String((await read(versionsUrl, slow) as string[])[0]);
  if (!/^[\d.]+$/.test(v)) return noArt;
  const [champions, items] = await Promise.all([read(championsUrl(v), slow), read(lolItemsUrl(v), slow).catch(() => null)]);
  return lolArt(v, champions, items);
}
/** The picture someone put on their Steam profile. */
export const avatarOf = async (id: string): Promise<string> => { const x = /^\d+$/.test(id) ? await read(dotaPersonUrl(id), 24 * 60 * MIN) as any : null, at = String(x?.profile?.avatarfull ?? ''); return at.startsWith('https://') ? at : ''; };
/** Told minute by minute, in the language of the panel: asked for only when someone goes to read it. */
export const commentsOf = async (m: Match, lang: string) => readComments(await read(`${summaryUrl(m)}${lang === 'en' ? '' : '&lang=es&region=co'}`, m.state === 'in' ? 25_000 : 30 * MIN));
/** The picture of who is followed: those chosen before their crest was known get it too. */
export const crestFor = (f: Fan) => f.logo || (isEsport(leagueById(leagueOf(f)) ?? leagues[0]) ? crestOf(f.name) : '');

/** Two readings of a match, and what is worth a warning between them. */
export function happened(was: Match, is: Match): 'goal' | 'end' | '' {
  if (is.off) return '';
  if (was.state !== 'post' && is.state === 'post' && was.state === 'in') return 'end';
  const sum = (m: Match) => Number(m.home?.score || 0) + Number(m.away?.score || 0);
  return was.state === 'in' && is.state === 'in' && sum(is) > sum(was) ? 'goal' : '';
}
export const hasGoals = (l: League | undefined) => l?.sport === 'soccer' || l?.sport === 'hockey';
/** What a warning says: "Faro FC 2 – 1 Puerto". */
export const line = (m: Match) => (m.home && m.away ? (m.state === 'pre' || !m.home.score ? `${m.home.short} – ${m.away.short}` : `${m.home.short} ${m.home.score} – ${m.away.score} ${m.away.short}`) : m.title);
export const before = 10 * MIN;
const code = (s: string) => { let h = 5381; for (const c of s) h = (h * 33 + c.codePointAt(0)!) >>> 0; return h.toString(36); };
const keyOf = (m: Match) => (m.eventId ? `${m.league.sport}:${m.eventId}` : m.id);

/** `read` is when the list was: it stays when it cannot be read again, also from one day to another. */
interface Read { list: Match[]; failed: boolean; at: number; read: number }
const shelf = 'matchesKept';
function reading(id: string, had: Read | undefined, got: Promise<Match[]>): Promise<Read> {
  return got.then((list) => {
    const now = Date.now(), near = list.filter((m) => Math.abs(m.when - now) < 45 * DAY).sort((a, b) => Math.abs(a.when - now) - Math.abs(b.when - now)).slice(0, 16);
    if (near.length) putBack(shelf, id, near, 14);
    return { list, failed: false, at: now, read: now };
  }).catch(() => {
    const was = had?.list.length ? { at: had.read, data: had.list } : recall<Match[]>(shelf, id), now = Date.now();
    // What was being played a while ago may have ended: it is no longer said to be on.
    return { list: (was?.data ?? []).filter((m) => m.state !== 'in' || now - was!.at < 15 * MIN), failed: true, at: now, read: was?.at ?? 0 };
  });
}

class Matches {
  private lists = $state.raw<Record<string, Read>>({});
  private boards = $state.raw<Record<string, Read>>({});
  private wanted = new Map<string, number>();
  private busy = new Set<string>();
  /** The panel says it. */
  tell: (kind: 'goal' | 'end', m: Match) => void = () => {};

  /** A widget shows these leagues; what it returns lets them go. */
  show(ids: string[]): () => void {
    for (const id of ids) this.wanted.set(id, (this.wanted.get(id) ?? 0) + 1);
    return () => { for (const id of ids) { const n = this.wanted.get(id)! - 1; if (n) this.wanted.set(id, n); else this.wanted.delete(id); } };
  }
  /** Called as time passes: asks for whatever is old, one thing of each kind at a time. Only the panel warns: the editor just shows it. */
  tick(fans: Fan[], now: number, warns = true): void {
    const going = new Set<string>();
    for (const f of fans) {
      const had = this.lists[f.id];
      if (!had || now - had.at > (had.failed ? 2 : 10) * MIN) this.job(`f:${f.id}`, async () => {
        const list = await reading(`f:${f.id}`, had, matchesOf(f, fans, Date.now()));
        this.lists = { ...this.lists, [f.id]: list };
      });
      for (const m of had?.list ?? []) if (m.state !== 'post' && m.when - 3 * MIN < now && now < m.when + 6 * 3600_000) { going.add(leagueById(m.league.id) ? m.league.id : leagueOf(f)); }
    }
    for (const id of new Set([...this.wanted.keys(), ...going])) {
      const l = leagueById(id), had = this.boards[id];
      if (!l) continue;
      const live = going.has(id) || had?.list.some((m) => m.state === 'in');
      if (had && now - had.at < (live ? 30_000 : had.failed ? 60_000 : 5 * MIN)) continue;
      this.job(`b:${id}`, async () => {
        const next = await reading(`b:${id}`, had, boardOf(l, Date.now(), 20_000));
        this.warn(had?.list ?? [], next.list, fans);
        this.boards = { ...this.boards, [id]: next };
      });
    }
    if (warns) this.remind(fans, now);
  }
  private job(id: string, run: () => Promise<void>) { if (this.busy.has(id)) return; this.busy.add(id); void run().finally(() => this.busy.delete(id)); }

  private warn(was: Match[], is: Match[], fans: Fan[]) {
    for (const m of is) {
      const old = was.find((x) => x.id === m.id), what = old && happened(old, m);
      if (!what) continue;
      if (fans.some((f) => (what === 'end' ? f.end : f.goals && hasGoals(m.league)) && this.plays(f, m))) this.tell(what, m);
    }
  }
  /** Whether someone followed is in that match. */
  plays(f: Fan, m: Match): boolean { const l = leagueById(leagueOf(f)); return !!l && l.sport === m.league.sport && (m.home?.id === teamOf(f) || m.away?.id === teamOf(f) || (!!m.title && l.sport === 'racing')); }

  /** The clock warns before each match, also with the app closed. Those of a team are put again as its schedule changes. */
  private remind(fans: Fan[], now: number) {
    const on = fans.filter((f) => f.start);
    // Until every list has been read nothing is taken away.
    if (on.some((f) => !this.lists[f.id])) return;
    const next = [...new Map(on.flatMap((f) => this.lists[f.id].list).filter((m) => m.state === 'pre' && m.when - before > now && m.when < now + 14 * DAY).map((m) => [keyOf(m), m])).values()].sort((a, b) => a.when - b.when).slice(0, 15);
    const want = next.map((m) => ({ id: `mf-${code(keyOf(m))}`, kind: 'match' as const, name: line(m).slice(0, 60), at: m.when - before }));
    const have = clocks.all.later.filter((r) => r.id.startsWith('mf-') && r.at > now);
    if (have.length === want.length && want.every((w) => have.some((h) => h.id === w.id && h.at === w.at && h.name === w.name))) return;
    clocks.change((c) => ({ ...c, later: [...c.later.filter((r) => !r.id.startsWith('mf-') || r.at <= now), ...want] }));
  }
  /** One match alone, asked for by hand. */
  reminded(m: Match): 'team' | 'match' | '' { const id = code(keyOf(m)); return clocks.all.later.some((r) => r.id === `mf-${id}`) ? 'team' : clocks.all.later.some((r) => r.id === `m-${id}`) ? 'match' : ''; }
  remindOf(m: Match) { const id = `m-${code(keyOf(m))}`; clocks.change((c) => ({ ...c, later: c.later.some((r) => r.id === id) ? c.later.filter((r) => r.id !== id) : [...c.later, { id, kind: 'match', name: line(m).slice(0, 60), at: m.when - before }] })); }

  /** The match behind an event of the calendar. */
  behind(event: string): Match | null { for (const { list } of Object.values(this.lists)) { const m = list.find((x) => `match:${keyOf(x)}` === event); if (m) return this.now(m); } return null; }
  /** Null while nothing is known. A scoreboard is fresher than a schedule. */
  of(f: Fan): Match[] | null {
    const had = this.lists[f.id];
    if (!had) return null;
    const list = had.list.map((m) => this.now(m));
    // In a tournament the next match appears first on its scoreboard.
    const l = leagueById(leagueOf(f));
    for (const m of l && byPerson(l.group) ? this.boards[l.id]?.list ?? [] : []) if (this.plays(f, m) && !list.some((x) => keyOf(x) === keyOf(m))) list.push(m);
    return list.sort((a, b) => a.when - b.when);
  }
  now(m: Match): Match {
    if (!m.eventId) return m;
    for (const b of Object.values(this.boards)) { const x = b.list.find((y) => y.eventId === m.eventId && y.league.sport === m.league.sport); if (x) return x; }
    return m;
  }
  failed(f: Fan): boolean { return !!this.lists[f.id]?.failed; }
  /** When what is shown of someone was read. */
  read(f: Fan): number { return this.lists[f.id]?.read ?? 0; }
  /** Asked for by hand: what failed is read again now. */
  async retry(fans: Fan[]): Promise<void> {
    shut = 0;
    const old = (r: Record<string, Read>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.failed ? { ...v, at: 0 } : v]));
    this.lists = old(this.lists); this.boards = old(this.boards);
    this.tick(fans, Date.now(), false);
    for (let i = 0; this.busy.size && i < 80; i++) await new Promise((r) => setTimeout(r, 100));
  }
  board(id: string): Read | null { return this.boards[id] ?? null; }
  /** Read again now: the key changed, or someone new. */
  again(league?: string): void { asked.clear(); this.lists = Object.fromEntries(Object.entries(this.lists).filter(([id]) => league && !id.startsWith(`${league}:`))); this.boards = {}; }
}
export const matches = new Matches();

/** All of them in one list, each match once. */
export const agenda = (lists: (Match[] | null)[]): Match[] => [...new Map(lists.flatMap((l) => l ?? []).map((m) => [keyOf(m), m])).values()].sort((a, b) => a.when - b.when);
/** The one to show large: on now, about to start, just ended (for half a day), the next, or the last. */
export function chief(list: Match[], now: number): Match | null {
  const on = list.filter((m) => m.state === 'in'), next = list.filter((m) => m.state === 'pre' && m.when > now - 3 * 3600_000), done = list.filter((m) => m.state === 'post' && !m.off);
  const last = done.at(-1);
  if (on.length) return on[0];
  if (last && now - last.when < 12 * 3600_000 && !(next[0] && next[0].when - now < 3 * 3600_000)) return last;
  return next[0] ?? last ?? null;
}
/** How the last five went for a side, the last one at the end. */
export const lastFive = (list: Match[], id: string): ('w' | 'l' | 'd')[] => list.filter((m) => m.state === 'post' && !m.off && m.home && m.away).slice(-5).map((m) => { const me = m.home!.id === id ? m.home! : m.away!, them = me === m.home ? m.away! : m.home!; return me.winner ? 'w' : them.winner ? 'l' : Number(me.score) === Number(them.score) ? 'd' : Number(me.score) > Number(them.score) ? 'w' : 'l'; });

/** The calendar with the matches of whoever was allowed on it. */
export function withMatches(view: CalendarView | null, fans: Fan[] | undefined): CalendarView | null {
  const on = (fans ?? []).filter((f) => f.cal);
  if (!on.length) return view;
  const events = on.flatMap((f) => (matches.of(f) ?? []).map((m) => ({ id: `match:${keyOf(m)}`, cal: `team:${f.id}`, title: line(m), start: m.when, end: m.when + 2 * 3600_000, allDay: false, join: false })));
  return {
    weekStart: view?.weekStart ?? 1, calendars: [...(view?.calendars ?? []), ...on.map((f) => ({ id: `team:${f.id}`, name: f.name, color: f.color || '#30d158' }))],
    events: [...(view?.events ?? []), ...new Map(events.map((e) => [e.id, e])).values()].sort((a, b) => a.start - b.start),
  };
}

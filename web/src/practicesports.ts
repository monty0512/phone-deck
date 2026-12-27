import type { Fan } from '../../shared/fans.ts';

/** The sports of the tutorial: invented teams that play now, said the way the real scoreboards say it. */
const teams = (es: boolean): Record<string, [string, string]> => ({
  1: ['Faro FC', '1b6ca8'], 2: ['Puerto', 'b8312f'], 3: [es ? 'Sierra Norte' : 'North Ridge', '2e7d32'], 4: [es ? 'Atlético Río' : 'River Athletic', 'e0a100'], 5: ['Club Marea', '6a3fb5'], 6: [es ? 'Unión Valle' : 'Valley Union', '0f8b8d'], 7: [es ? 'Real Pinar' : 'Pine Royals', '3d5a80'], 8: [es ? 'Costa Brava' : 'Wild Coast', 'd1495b'],
});
const DAY = 864e5, HOUR = 36e5;
export const practiceFans = (es: boolean): Fan[] => ['1', '5'].map((id) => { const [name, color] = teams(es)[id]; return { id: `laliga:${id}`, name, short: name, logo: '', color: `#${color}`, start: true, goals: true, end: false, cal: true }; });

const people = ['Bruno Salas', 'Dario Peña', 'Ivo Cano', 'Luis Mora', 'Teo Rivas', 'Hugo León', 'Saúl Ortiz', 'Nico Ruiz', 'Luna Prado', 'Mar Lago', 'Alba Soto', 'Gael Pinto', 'Leo Rey'], spots = ['G', 'RB', 'CD-R', 'CD-L', 'LB', 'RM', 'CM-R', 'CM-L', 'LM', 'CF-R', 'CF-L', 'SUB', 'SUB'];
/** What is told of a match, with everything the window shows. */
function told(a: string, b: string, all: Record<string, [string, string]>, es: boolean) {
  const at = Date.now(), numbers: [string, string, string, string][] = [['possessionPct', 'Possession', '58', '42'], ['totalShots', 'Shots', '14', '9'], ['shotsOnTarget', 'On goal', '6', '3'], ['wonCorners', 'Corner kicks', '7', '4'], ['foulsCommitted', 'Fouls', '9', '12'], ['saves', 'Saves', '2', '4']];
  const squad = (id: string, side: number) => ({ team: { id }, formation: '4-4-2', roster: people.map((_, i) => ({ starter: i < 11, jersey: String(i + 1), position: { abbreviation: spots[i] }, athlete: { id: `${id}-${i}`, displayName: people[(i + side * 5) % 13], shortName: people[(i + side * 5) % 13].replace(/^(.)\S+/, '$1.') },
    stats: [['totalGoals', i === 9 ? 2 - side : 0], ['goalAssists', i === 6 ? 1 : 0], ['totalShots', i > 4 ? (i * 3) % 5 : 0], ['shotsOnTarget', i > 7 ? 1 : 0], ['foulsCommitted', i % 3], ['saves', i ? 0 : 3]].map(([name, value]) => ({ name, value, displayValue: String(value) })) })) });
  const event = (text: string, minute: string, id: string, ...who: string[]) => ({ type: { text }, clock: { displayValue: `${minute}'` }, team: { id }, participants: who.map((displayName) => ({ athlete: { displayName } })) });
  const last = (id: string) => ({ team: { id }, events: ['W', 'W', 'D', 'L', 'W'].map((gameResult, i) => { const rival = Object.keys(all).filter((x) => x !== id)[i]; return { id: `${id}${i}`, gameDate: new Date(at - (i + 1) * 6 * DAY).toISOString(), gameResult, score: ['2-0', '3-1', '1-1', '0-1', '2-1'][i], opponent: { displayName: all[rival][0] } }; }) });
  return {
    keyEvents: [event('Goal', '23', a, 'Luna Prado'), event('Goal', '41', b, 'Teo Rivas'), event('Yellow Card', '49', b, 'Luis Mora'), event('Substitution', '55', a, 'Leo Rey', 'Mar Lago'), event('Goal', '58', a, 'Luna Prado')],
    boxscore: { teams: [0, 1].map((i) => ({ team: { id: i ? b : a }, statistics: numbers.map((n) => ({ name: n[0], label: n[1], displayValue: n[2 + i] })) })) },
    rosters: [squad(a, 0), squad(b, 1)], lastFiveGames: [last(a), last(b)], gameInfo: { venue: { fullName: es ? 'Estadio del Puerto' : 'Harbour Stadium' }, attendance: 38200, officials: [{ displayName: 'R. Mora' }] },
    commentary: (es ? ['Empieza el partido.', '¡Gol! Luna Prado marca de cabeza.', '¡Gol! Teo Rivas empata desde fuera del área.', '¡Gol! Luna Prado, otra vez, a pase de Saúl Ortiz.', 'Tiro de esquina.'] : ['The match starts.', 'Goal! Luna Prado scores with a header.', 'Goal! Teo Rivas ties it from outside the box.', 'Goal! Luna Prado again, set up by Saúl Ortiz.', 'Corner kick.']).map((text, i) => ({ sequence: i, time: { displayValue: ["1'", "23'", "41'", "58'", "66'"][i] }, text })),
  };
}

export function practiceSports(url: string, es: boolean): unknown {
  if (!url.startsWith('https://site.api.espn.com/') && !url.startsWith('https://site.web.api.espn.com/')) return undefined;
  const all = teams(es), now = Date.now(), soccer = url.includes('/soccer/');
  const team = (id: string) => ({ id, displayName: all[id][0], shortDisplayName: all[id][0], abbreviation: all[id][0].slice(0, 3).toUpperCase(), color: all[id][1] });
  const game = (id: number, a: string, b: string, at: number, x = '', y = '', goals: [string, string, string][] = [], cup = 'esp.1') => {
    const state = at > now ? 'pre' : now - at < 2 * HOUR ? 'in' : 'post';
    return { id: String(id), date: new Date(at).toISOString(), league: { slug: cup }, status: { type: { state, shortDetail: state === 'in' ? "67'" : state === 'post' ? 'FT' : '' } }, competitions: [{
      competitors: [{ homeAway: 'home', team: team(a), score: x, form: 'WWDLW', winner: state === 'post' && +x > +y }, { homeAway: 'away', team: team(b), score: y, form: 'LDWWL', winner: state === 'post' && +y > +x }],
      details: goals.map(([minute, who, name]) => ({ scoringPlay: true, clock: { displayValue: `${minute}'` }, team: { id: who }, athletesInvolved: [{ shortName: name }] })) }] };
  };
  const list = [game(1, '1', '2', now - 1.2 * HOUR, '2', '1', [['23', '1', 'L. Prado'], ['41', '2', 'T. Vega'], ['58', '1', 'M. Lago']]), game(2, '3', '4', now - 1.1 * HOUR, '0', '0'), game(3, '5', '6', now + 5 * HOUR), game(4, '7', '8', now + DAY),
    game(5, '4', '1', now + 6 * DAY), game(6, '1', '7', now - 26 * HOUR, '3', '1'), game(9, '3', '1', now - 5 * DAY, '0', '2', [], 'esp.copa_del_rey'), game(10, '1', '8', now - 12 * DAY, '1', '1', [], 'club.friendly'), game(11, '1', '6', now + 11 * DAY, '', '', [], 'esp.copa_del_rey'), game(7, '8', '5', now - 2.5 * HOUR, '1', '1'), game(8, '5', '3', now + 7 * DAY)];
  if (url.includes('/search/')) return { results: [{ contents: Object.keys(all).map((id) => ({ uid: `s:600~t:${id}`, displayName: all[id][0], sport: 'soccer', defaultLeagueSlug: 'esp.1' })) }] };
  if (url.includes('/schedule')) { const id = /teams\/(\d+)/.exec(url)?.[1]; return { events: url.includes('fixture') === false || soccer ? list.filter((g) => g.competitions[0].competitors.some((c) => c.team.id === id) && url.includes('fixture=true') === (Date.parse(g.date) > now)) : [] }; }
  if (url.includes('/summary')) { const g = list.find((x) => x.id === /event=(\d+)/.exec(url)?.[1]) ?? list[0], [a, b] = g.competitions[0].competitors.map((c) => c.team.id); return told(a, b, all, es); }
  if (url.includes('/standings')) return { standings: { entries: ['1', '5', '3', '2', '7', '4', '6', '8'].map((id, i) => ({ team: team(id), stats: [{ name: 'rank', value: i + 1 }, { name: 'gamesPlayed', displayValue: '16' }, { name: 'pointDifferential', displayValue: `${i < 4 ? '+' : ''}${14 - i * 4}` }, { name: 'points', displayValue: String(36 - i * 3) }] })) } };
  if (!soccer) return { events: [], sports: [], children: [] };
  if (url.includes('/scoreboard')) return { events: list };
  return url.endsWith('/teams') ? { sports: [{ leagues: [{ teams: Object.keys(all).map((id) => ({ team: team(id) })) }] }] } : {};
}

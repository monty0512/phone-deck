import type { Fan } from '../../shared/fans.ts';

/** The sports of the tutorial: invented teams that play now, said the way the real scoreboards say it. */
const teams = (es: boolean): Record<string, [string, string]> => ({
  1: ['Faro FC', '1b6ca8'], 2: ['Puerto', 'b8312f'], 3: [es ? 'Sierra Norte' : 'North Ridge', '2e7d32'], 4: [es ? 'Atlético Río' : 'River Athletic', 'e0a100'], 5: ['Club Marea', '6a3fb5'], 6: [es ? 'Unión Valle' : 'Valley Union', '0f8b8d'], 7: [es ? 'Real Pinar' : 'Pine Royals', '3d5a80'], 8: [es ? 'Costa Brava' : 'Wild Coast', 'd1495b'],
});
const DAY = 864e5, HOUR = 36e5;
export const practiceFans = (es: boolean): Fan[] => ['1', '5'].map((id) => { const [name, color] = teams(es)[id]; return { id: `laliga:${id}`, name, short: name, logo: '', color: `#${color}`, start: true, goals: true, end: false, cal: true }; });

export function practiceSports(url: string, es: boolean): unknown {
  if (!url.startsWith('https://site.api.espn.com/') && !url.startsWith('https://site.web.api.espn.com/')) return undefined;
  const all = teams(es), now = Date.now(), soccer = url.includes('/soccer/');
  const team = (id: string) => ({ id, displayName: all[id][0], shortDisplayName: all[id][0], abbreviation: all[id][0].slice(0, 3).toUpperCase(), color: all[id][1] });
  const game = (id: number, a: string, b: string, at: number, x = '', y = '', goals: [string, string, string][] = []) => {
    const state = at > now ? 'pre' : now - at < 2 * HOUR ? 'in' : 'post';
    return { id: String(id), date: new Date(at).toISOString(), league: { slug: 'esp.1' }, status: { type: { state, shortDetail: state === 'in' ? "67'" : state === 'post' ? 'FT' : '' } }, competitions: [{
      competitors: [{ homeAway: 'home', team: team(a), score: x, form: 'WWDLW', winner: state === 'post' && +x > +y }, { homeAway: 'away', team: team(b), score: y, form: 'LDWWL', winner: state === 'post' && +y > +x }],
      details: goals.map(([minute, who, name]) => ({ scoringPlay: true, clock: { displayValue: `${minute}'` }, team: { id: who }, athletesInvolved: [{ shortName: name }] })) }] };
  };
  const list = [game(1, '1', '2', now - 1.2 * HOUR, '2', '1', [['23', '1', 'L. Prado'], ['41', '2', 'T. Vega'], ['58', '1', 'M. Lago']]), game(2, '3', '4', now - 1.1 * HOUR, '0', '0'), game(3, '5', '6', now + 5 * HOUR), game(4, '7', '8', now + DAY),
    game(5, '4', '1', now + 6 * DAY), game(6, '1', '7', now - 26 * HOUR, '3', '1'), game(7, '8', '5', now - 2.5 * HOUR, '1', '1'), game(8, '5', '3', now + 7 * DAY)];
  if (url.includes('/schedule')) { const id = /teams\/(\d+)/.exec(url)?.[1]; return { events: url.includes('fixture') === false || soccer ? list.filter((g) => g.competitions[0].competitors.some((c) => c.team.id === id) && url.includes('fixture=true') === (Date.parse(g.date) > now)) : [] }; }
  if (url.includes('/summary')) return { keyEvents: [{ type: { text: 'Goal' }, clock: { displayValue: "23'" }, team: { id: '1' }, participants: [{ athlete: { displayName: 'Luna Prado' } }] }], boxscore: { teams: [['1', '56', '14', '6'], ['7', '44', '8', '3']].map(([id, ball, shots, goal]) => ({ team: { id }, statistics: [['possessionPct', 'Possession', ball], ['totalShots', 'Shots', shots], ['shotsOnTarget', 'Shots on Target', goal]].map(([name, label, displayValue]) => ({ name, label, displayValue })) })) } };
  if (!soccer) return { events: [], sports: [], children: [] };
  if (url.includes('/scoreboard')) return { events: list };
  return url.endsWith('/teams') ? { sports: [{ leagues: [{ teams: Object.keys(all).map((id) => ({ team: team(id) })) }] }] } : {};
}

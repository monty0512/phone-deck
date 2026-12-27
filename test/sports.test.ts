/** Sports and esports: who is followed, their matches and what each moment shows. The teams and people are invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { areFans, isFan, type Fan } from '../shared/fans.ts';
import { place } from '../shared/layout.ts';
import { cupName, leagues, linesOf, readBoard, readComments, readScoreboard, readSummary, readTable, type League, type Match } from '../web/src/sports.ts';
import { practiceFans, practiceSports } from '../web/src/practicesports.ts';
import { gamesSummary, gamesUrlOf, followUrls, lookUrls, numberIn, readDota, readDotaGame, readLolGames, readEsport, readPanda, readTeams, readWiki } from '../web/src/esports.ts';
import { knownTeams } from '../web/src/known.ts';
import { fanOf, initials, oneEach, readRoster } from '../web/src/teams.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const H = 3600_000, now = Date.now(), of = (id: string): League => leagues.find((l) => l.id === id)!;
const names: Record<string, [string, string]> = { 1: ['Faro FC', '1b6ca8'], 2: ['Puerto', 'b8312f'], 3: ['Sierra Norte', '2e7d32'], 4: ['Atlético Río', 'e0a100'], 11: ['Club Marea', '6a3fb5'] };
const team = (id: string) => ({ id, displayName: names[id][0], shortDisplayName: names[id][0], abbreviation: names[id][0].slice(0, 3).toUpperCase(), color: names[id][1] });
const game = (id: string, a: string, b: string, at: number, state = 'pre', score = ['0', '0'], extra = {}) => ({
  id, date: new Date(at).toISOString(), league: { slug: 'esp.1' }, status: { type: { state, shortDetail: state === 'in' ? "67'" : state === 'post' ? 'FT' : '' } },
  competitions: [{ competitors: [{ homeAway: 'home', team: team(a), score: score[0], form: 'WWDLW', winner: state === 'post' && +score[0] > +score[1] }, { homeAway: 'away', team: team(b), score: score[1], form: 'LDWWL', winner: state === 'post' && +score[1] > +score[0] }], ...extra }],
});
const goals = { details: [{ scoringPlay: true, clock: { displayValue: "23'" }, team: { id: '1' }, athletesInvolved: [{ shortName: 'L. Prado' }] }, { scoringPlay: true, clock: { displayValue: "41'" }, team: { id: '2' }, athletesInvolved: [{ shortName: 'T. Vela' }] }, { scoringPlay: true, clock: { displayValue: "60'" }, team: { id: '1' }, athletesInvolved: [{ shortName: 'I. Mar' }] }] };

test('who is followed is checked, on the PC and on the phone', () => {
  const f: Fan = fanOf(of('laliga'), { id: '1', name: 'Faro FC', short: 'Faro', logo: '', color: '#1b6ca8' });
  assert.equal(f.id, 'laliga:1');
  assert.ok(areFans([f, { ...f, id: "lol:Nothin'Here" }]));
  for (const bad of [[f, f], [{ ...f, logo: 'http://x' }], [{ ...f, cal: 1 }], [{ ...f, extra: 1 }], [{ ...f, id: 'x' }], [{ ...f, name: '' }], 'x']) assert.equal(areFans(bad), false);
  const java = fs.readFileSync(new URL('../android/app/src/main/java/app/deskpilot/Link.java', import.meta.url), 'utf8');
  assert.match(java, /key\.equals\("fans"\)[\s\S]{0,300}length\(\) > 40/);
  assert.equal(initials('Faro FC'), 'FF'); assert.equal(initials('Puerto'), 'PU');
});
test('matches of a cup belong to it, and fights and races are read too', () => {
  const [m] = readScoreboard(of('laliga'), { events: [{ ...game('9', '1', '2', now), league: { slug: 'uefa.champions', name: 'x' } }] });
  assert.equal(m.league.id, 'champions');
  const fight = { id: 'f1', date: new Date(now).toISOString(), status: { type: { state: 'post' } }, competitors: [{ id: '7', type: 'athlete', order: 2, winner: true, athlete: { displayName: 'Ana Roble', shortName: 'A. Roble' } }, { id: '8', type: 'athlete', order: 1, winner: false, athlete: { displayName: 'Lía Cedro', shortName: 'L. Cedro' } }] };
  const [u] = readBoard(of('ufc'), { events: [{ name: 'Noche 1', competitions: [fight] }] });
  assert.deepEqual([u.home?.id, u.away?.id, u.away?.winner, u.home?.score, u.part], ['8', '7', true, '', 'Noche 1']);
  const set = (value: number, winner: boolean) => ({ value, winner });
  const [p] = readBoard(of('atp'), { events: [{ name: 'Abierto', groupings: [{ competitions: [{ ...fight, competitors: [{ ...fight.competitors[0], linescores: [set(6, true), set(6, true)] }, { ...fight.competitors[1], linescores: [set(3, false), set(4, false)] }] }] }] }] });
  assert.deepEqual([p.home?.score, p.away?.score, p.detail], ['0', '2', '3-6  4-6']);
  const [r] = readBoard(of('f1'), { events: [{ id: '5', shortName: 'GP del Faro', competitions: [{ type: { abbreviation: 'Qual' }, date: '2026-01-01T00:00Z' }, { type: { abbreviation: 'Race' }, date: '2026-01-02T00:00Z', status: { type: { state: 'post' } }, competitors: [{ id: '2', order: 2, athlete: { shortName: 'B' } }, { id: '1', order: 1, athlete: { shortName: 'A' } }] }] }] });
  assert.deepEqual([r.title, r.state, r.order?.map((x) => x.name)], ['GP del Faro', 'post', ['A', 'B']]);
});
test('who can be chosen: by weight, by table and by league', () => {
  const ranks = (id: string, displayName: string) => ({ athlete: { id, displayName } });
  const bout = (weight: string, ...who: [string, string][]) => ({ type: { abbreviation: weight }, competitors: who.map(([id, displayName]) => ({ id, athlete: { displayName } })) });
  const ufc = readRoster(of('ufc'), { events: [{ competitions: [bout('Flyweight', ['1', 'Ana Roble'], ['3', 'Mar Olmo']), bout('Light Heavyweight', ['2', 'Leo Sauce'], ['4', 'Sol Pino']), bout('Flyweight', ['1', 'Ana Roble'], ['5', 'Luz Haya'])] }] }, 'es');
  assert.deepEqual(ufc.map((g) => [g.name, g.teams.length]), [['Semipesado', 2], ['Mosca', 3]]);
  const f1 = readRoster(of('f1'), { children: [{ standings: { entries: [ranks('1', 'Ana Roble')] } }, { standings: { entries: [{ team: { id: '9', displayName: 'Equipo Faro', color: '00D2BE' } }] } }] }, 'es');
  assert.deepEqual(f1.map((g) => [g.name, g.teams[0].id, g.teams[0].color]), [['Pilotos', '1', ''], ['Escuderías', 't9', '#00D2BE']]);
  const row = (Team1: string, OverviewPage: string) => ({ title: { Team1, OverviewPage } });
  assert.deepEqual(readTeams(of('lol'), { cargoquery: [row('Faro Gaming', 'LEC/2027 Season'), row('Marea', 'LCK/2027'), row('Faro Gaming', 'LEC/2026'), row('Otro', 'Copa X/1')] }, now).map((g) => [g.name, g.teams.length]), [['LCK', 1], ['LEC', 1]]);
});
test('esports: from a schedule, from games one by one and with a key', () => {
  const t = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' '), row = (at: number, w: string | null, a = '0', b = '0') => ({ title: { Team1: 'Faro &amp; Co', Team2: 'Marea', 'DateTime UTC': t(at), Winner: w, Team1Score: a, Team2Score: b, BestOf: '5', OverviewPage: 'LEC/2027 Season' } });
  const list = readWiki(of('lol'), { cargoquery: [row(now - 30 * H, '2', '1', '3'), row(now - H, null), row(now - 9 * H, null), row(now + H, null)] }, now);
  assert.deepEqual(list.map((m) => [m.state, m.home?.score, m.away?.winner]), [['post', '1', true], ['in', '', false], ['post', '', false], ['pre', '', false]]);
  assert.deepEqual([list[0].home?.name, list[0].part], ['Faro & Co', 'LEC · Bo5']);
  assert.throws(() => readWiki(of('lol'), { error: { code: 'ratelimited' } }, now));
  const g = (id: number, at: number, win: boolean) => ({ match_id: id, start_time: at / 1000, radiant: true, radiant_win: win, league_name: 'Copa', opposing_team_id: 5, opposing_team_name: 'Marea' });
  const [s, ...more] = readDota(of('dota'), [g(3, now, true), g(2, now - H, false), g(1, now - 2 * H, true)], { id: '4', name: 'Faro' });
  assert.deepEqual([more.length, s.home?.score, s.away?.score, s.home?.winner], [0, '2', '1', true]);
  const [p] = readPanda(of('cs'), [{ id: 1, status: 'running', begin_at: t(now), opponents: [{ opponent: { id: 1, name: 'Faro' } }, { opponent: { id: 2, name: 'Marea' } }], results: [{ team_id: 1, score: 1 }, { team_id: 2, score: 0 }], league: { name: 'Copa' }, number_of_games: 3 }]);
  assert.deepEqual([p.state, p.home?.score, p.part], ['in', '1', 'Copa · Bo3']);
  assert.throws(() => readPanda(of('cs'), { error: 'x' }));
  // One question for all the teams of a game, with their quotes tamed.
  const urls = followUrls(of('lol'), ["Nothin'Here", 'Marea'], now, ''); assert.equal(urls.length, 1); assert.ok(new URL(urls[0]).searchParams.get('where')!.includes("'Nothin\\'Here'"));
});

test('a soccer team is one in all its competitions, with every warning it had', () => {
  const f = (id: string, x: Partial<Fan> = {}): Fan => ({ id, name: 'Sierra Norte', short: 'Sierra', logo: '', color: '', start: false, goals: false, end: false, cal: false, ...x });
  const got = oneEach([f('worldcup:3', { start: true }), f('nba:3'), f('eliminatorias:3', { cal: true, logo: 'https://a.test/x.png' }), f('wnba:3'), f('copaamerica:3', { end: true })]);
  assert.deepEqual(got.map((x) => x.id), ['worldcup:3', 'nba:3', 'wnba:3']); assert.deepEqual([got[0].start, got[0].goals, got[0].end, got[0].cal, got[0].logo], [true, false, true, true, 'https://a.test/x.png']); assert.ok(areFans(got));
  // A cup that is not among the leagues goes by its own name, and its scoreboard can be read.
  const [m] = readScoreboard(of('laliga'), { events: [{ ...game('5', '1', '2', now), league: { slug: 'esp.copa_del_rey', name: 'Spanish Copa del Rey' } }] });
  assert.deepEqual([m.league.id, m.league.name, cupName(m.league, 'es')], ['+esp.copa_del_rey', 'Copa del Rey', 'Copa del Rey']); assert.equal(cupName(of('worldcup'), 'en'), 'World Cup');
});

test('a match told whole: who played and where, the place of each on the pitch and what is missing', () => {
  const m = { ...readScoreboard(of('laliga'), practiceSports('https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard', true))[0] }, s = readSummary(m, practiceSports('https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/summary?event=1', true), 'es');
  const lines = linesOf(s.lineups.home)!; assert.deepEqual(lines.map((l) => l.map((p) => p.pos)), [['G'], ['LB', 'CD-L', 'CD-R', 'RB'], ['LM', 'CM-L', 'CM-R', 'RM'], ['CF-L', 'CF-R']]);
  assert.equal(linesOf({ ...s.lineups.home, formation: '4-3-2' }), null); assert.deepEqual([s.best![0].what, s.last!.home.length, s.info], ['2 goles', 5, { venue: 'Estadio del Puerto', crowd: 38200, referee: 'R. Mora' }]);
  assert.equal(s.lineups.home.players[0].photo, '', 'an invented one has no picture to ask for');
  const bare = readSummary(m, {}, 'es'); assert.deepEqual([bare.plays, bare.stats, bare.lineups.home.players, bare.best, bare.last!.home], [[], [], [], [], []]);
  // Other sports: everybody from the box score, whoever was on the bench last.
  const nba = readSummary({ ...m, league: of('nba') }, { boxscore: { players: [{ team: { id: m.home!.id }, statistics: [{ labels: ['MIN', 'PTS'], athletes: [{ starter: true, stats: ['30', '22'], athlete: { id: '9', displayName: 'Ana Ruiz', jersey: '7', headshot: { href: 'https://a.espncdn.com/i/headshots/nba/players/full/9.png' } } }] }] }] } }, 'es').lineups.home.players[0];
  assert.deepEqual([nba.number, nba.stats[1], nba.photo], ['7', { label: 'PTS', value: '22' }, 'https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/9.png&w=192&h=140']);
  assert.equal(readComments(practiceSports('https://site.api.espn.com/x/soccer/esp.1/summary?event=1', true))[0].text, 'Tiro de esquina.');
});

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`a team with all its competitions, ${size.join(' × ')}`, { skip: !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  pc.online((url, image) => (image ? undefined : { body: JSON.stringify(practiceSports(url, true) ?? {}) }));
  const until = async (what: string) => { for (let i = 0; i < 200 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (process.env.SHOTS) { await p.wait(250); fs.writeFileSync(`${process.env.SHOTS}/${name}-${size[0]}.png`, await p.picture()); } };
  const tab = (name: string) => p.run(`[...document.querySelectorAll('.matchfull nav button')].find(b=>b.textContent===${JSON.stringify(name)}).click()`), fits = () => p.run<number>("[...document.querySelectorAll('.pop button, .sportsapp button, .matchfull .page:not([inert]) .view > *')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&(r.left<-1||(r.right>innerWidth+1&&!b.closest('.chips,.who,.sports-row,.leagues,.row')))}).length");
  /** The part named on top is the one in front. */
  const still = () => until("(()=>{const a=document.querySelector('.matchfull .page:not([inert])').getBoundingClientRect(),b=document.querySelector('.matchfull .pages').getBoundingClientRect();return Math.abs(a.left-b.left)<1})()");
  try {
    const [one] = practiceFans(true); pc.sets({ fans: [one, { ...one, id: 'copaamerica:1' }, { ...one, id: 'champions:1' }] });
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('s', 'sports', 8, 8), h: 8 }], phone: [{ ...place('s', 'sports', 8, 4), h: 4 }] }]);
    await p.size(...size); await p.open(pc.url); await until("document.querySelector('.sports .match.in')"); assert.equal(await p.run("document.querySelectorAll('.sports .fan').length"), 0, 'three times the same one is one');
    await p.run("document.querySelector('.sports .now .whole').click()"); await until("/3.º|1.º/.test(document.querySelector('.fanpage .place')?.textContent)"); await shot('team'); assert.equal(await fits(), 0);
    assert.deepEqual(await p.run("[...document.querySelectorAll('.sportsapp .chips button')].map(b=>b.textContent)"), ['Todos', 'LaLiga', 'Copa del Rey', 'Amistosos']);
    await p.run("document.querySelectorAll('.sportsapp .chips button')[2].click()"); await until("document.querySelectorAll('.fanpage .past .one').length===1");
    await p.run("document.querySelectorAll('.sportsapp .chips button')[0].click()"); await p.run("document.querySelector('.fanpage [data-see]').click()"); await until("document.querySelectorAll('.matchfull .pitch button').length===22"); await shot('match-summary'); assert.equal(await fits(), 0);
    await p.run("[...document.querySelectorAll('.matchfull .pitch button')].find(b=>b.ariaLabel==='Mar Lago').click()"); await until("/Mar Lago/.test(document.querySelector('.matchfull .one')?.textContent)"); await shot('match-players'); assert.equal(await fits(), 0);
    for (const [name, css] of [['Minuto a minuto', '.said'], ['Tabla', '.line.mine'], ['Últimos partidos', '.past'], ['Estadísticas', '.stat'], ['Marcador', '.big']]) { await tab(name); await until(`document.querySelector('.matchfull ${css}')`); await still(); await shot(`match-${css.slice(1).replace('.', '-')}`); assert.equal(await fits(), 0, name); }
    // With the finger too: the name on top follows.
    const named = () => p.run<string>("document.querySelector('.matchfull nav [aria-pressed=true]').textContent");
    await p.run("(()=>{const t=document.querySelector('.matchfull .pages');t.scrollTo({left:t.children[1].offsetLeft,behavior:'instant'})})()"); await until("document.querySelector('.matchfull nav [aria-pressed=true]').textContent==='Minuto a minuto'"); await still(); await until("document.querySelector('.matchfull .page:not([inert]) .said')");
    // A finger that starts on one of the boxes also takes the page with it, forward and back.
    const swipe = async (on: string, by: number) => {
      const [x, y] = await p.run<[number, number]>(`(()=>{const r=document.querySelector('.matchfull .page:not([inert]) ${on}').getBoundingClientRect();return [innerWidth/2-(${by})/2,r.top+Math.min(r.height/2,60)]})()`);
      await p.touch('touchStart', x, y); for (let i = 1; i <= 10; i++) { await p.touch('touchMove', x + (by * i) / 10, y); await p.wait(16); } await p.touch('touchEnd');
    };
    const far = size[0] * 0.7;
    await tab('Últimos partidos'); await still(); await until("document.querySelector('.matchfull .page:not([inert]) .past')"); await swipe('.box', far); await until("document.querySelector('.matchfull nav [aria-pressed=true]').textContent==='Tabla'"); await still();
    await swipe('.line.mine', far); await until("document.querySelector('.matchfull nav [aria-pressed=true]').textContent==='Alineaciones'"); await still(); await swipe('.view > *', far); await until("document.querySelector('.matchfull nav [aria-pressed=true]').textContent==='Estadísticas'"); await still();
    await tab('Resumen'); await still(); await swipe('.box', -far); await until("document.querySelector('.matchfull nav [aria-pressed=true]').textContent==='Minuto a minuto'"); await still();
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))"); await until("document.querySelector('.matchfull nav [aria-pressed=true]').textContent==='Estadísticas'"); await still(); assert.equal(await named(), 'Estadísticas');
    await p.run("document.querySelector('.matchfull .close').click()"); await p.run("document.querySelector('.sportsapp .close').click()"); await until("!document.querySelector('.sportsapp')");
    // Beside the match on now, how the team is doing.
    await until("document.querySelector('.sports [data-fact=place]')"); await shot('team-facts');
    const fact = (x: string) => p.run<string>(`document.querySelector('.sports [data-fact=${x}]').textContent.trim()`);
    assert.match(await fact('next'), /^Próximo partido ?vs Atlético Río/); assert.match(await fact('last'), /^Último resultado ?G ?3 – 1 vs Real Pinar/); assert.match(await fact('place'), /^Tabla ?1\.º de 8/); assert.match(await fact('form'), /^Racha ?E ?G ?G$/);
    await p.run("document.querySelector('.sports [data-fact=place]').click()"); await until("document.querySelector('.sportsapp .row.mine')"); await shot('app-table'); assert.equal(await fits(), 0);
    // From one of them to their table, and a step back each time: the table, them, and all of them.
    const back = () => p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    await p.run("document.querySelector('.sportsapp [data-tab=mine]').click()"); await until("document.querySelector('.sportsapp .mine .fan')"); await p.run("document.querySelector('.sportsapp .mine .fan').click()"); await until("document.querySelector('.fanpage .place')"); await p.run("document.querySelector('.fanpage .place').click()"); await until("document.querySelector('.sportsapp .row.mine')"); await back(); await until("document.querySelector('.fanpage')"); await back(); await until("document.querySelector('.sportsapp .mine .fan')&&!document.querySelector('.fanpage')");
    for (const x of ['news', 'mine', 'today']) { await p.run(`document.querySelector('.sportsapp [data-tab=${x}]').click()`); await p.wait(500); await shot(`app-${x}`); assert.equal(await fits(), 0, x); }
    // The one on now is large, with what is happening in it, and one tap shows all of it; one step back each time.
    await until("/58%?/.test(document.querySelector('.sportsapp .ball')?.textContent)"); assert.match(await p.run<string>("document.querySelector('.sportsapp .large').textContent"), /Faro FC.*2 – 1.*Puerto/s);
    await p.run("document.querySelector('.sportsapp .go').click()"); await until("document.querySelector('.matchfull')"); await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.matchfull')");
    assert.ok(await p.run("!!document.querySelector('.sportsapp')")); await p.run("document.querySelector('.sportsapp .lens').click()"); await until("document.querySelector('.pop .find input')"); await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.pop')"); assert.ok(await p.run("!!document.querySelector('.sportsapp')"));
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.sportsapp')");
    assert.deepEqual(p.errors, []);
  } finally { pc.sets({ fans: [] }); await p.stop(); pc.stop(); }
});
test('the championship of the drivers says their names and their points', () => {
  const entry = (who: object, rank: number, name: string, pts: string) => ({ ...who, stats: [{ name: 'rank', value: rank }, { name, displayValue: pts }] });
  const got = readTable(of('f1'), { children: [{ name: 'Driver Standings', standings: { entries: [entry({ athlete: { id: '7', displayName: 'Ana Roble' } }, 1, 'championshipPts', '210')] } }, { name: 'Constructor Standings', standings: { entries: [entry({ team: { id: '9', displayName: 'Marea' } }, 1, 'points', '380')] } }] }, 'es');
  assert.deepEqual(got, { columns: ['Pts'], groups: [{ name: 'Pilotos', rows: [{ pos: 1, id: '7', name: 'Ana Roble', logo: '', cols: ['210'] }] }, { name: 'Escuderías', rows: [{ pos: 1, id: 't9', name: 'Marea', logo: '', cols: ['380'] }] }] });
});
test('two who fight have a fight, with their record and their last ones', { skip: !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', timeout: 60_000 * patience }, async () => {
  const D = 864e5, who = (id: string, name: string, order: number, winner = false) => ({ id, type: 'athlete', order, winner, athlete: { displayName: name, shortName: name }, records: [{ summary: id === '7' ? '18-2-0' : '' }] });
  const bout = (id: string, at: number, a: [string, string], b: [string, string], won = '') => ({ id: `n${id}`, name: `Noche ${id}`, date: new Date(at).toISOString(), competitions: [{ id, date: new Date(at).toISOString(), status: { type: { state: at > now ? 'pre' : 'post' } }, competitors: [who(...a, 1, won === a[0]), who(...b, 2, won === b[0])] }] });
  const ana: [string, string] = ['7', 'Ana Roble'], all = [bout('1', now + 3 * D, ana, ['8', 'Mar Olmo']), bout('2', now - 40 * D, ana, ['9', 'Luz Haya'], '7'), bout('3', now - 90 * D, ['5', 'Sol Pino'], ana, '5'), bout('4', now - 60 * D, ['8', 'Mar Olmo'], ['9', 'Luz Haya'], '8')];
  assert.deepEqual(readBoard(of('ufc'), { events: all })[0].home!.record, '18-2-0'); assert.equal(readBoard(of('ufc'), { events: all })[0].away!.record, undefined);
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  pc.online((url, image) => (image ? undefined : { body: JSON.stringify(url.includes('/mma/') ? { events: all } : {}) }));
  const until = async (what: string) => { for (let i = 0; i < 200 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (process.env.SHOTS) { await p.wait(350); fs.writeFileSync(`${process.env.SHOTS}/${name}.png`, await p.picture()); } };
  try {
    pc.sets({ fans: [{ ...practiceFans(true)[0], id: 'ufc:7', name: 'Ana Roble', short: 'Ana Roble' }] });
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('s', 'sports', 8, 8), h: 8 }], phone: [{ ...place('s', 'sports', 8, 4), h: 4 }] }]);
    await p.size(800, 360); await p.open(pc.url); await until("document.querySelector('.sports .match.pre')"); await shot('fight');
    assert.match(await p.run<string>("document.querySelector('.sports [data-fact=last]').textContent"), /Última pelea ?G ?vs Luz Haya/); assert.match(await p.run<string>("document.querySelector('.sports .now').textContent"), /18-2-0/);
    await p.run("document.querySelector('.sports .match .whole').click()"); await until("document.querySelector('.fanpage [data-see]')"); await p.run("document.querySelector('.fanpage [data-see]').click()"); await until("document.querySelectorAll('.matchfull nav button').length===2");
    assert.deepEqual(await p.run("[...document.querySelectorAll('.matchfull nav button')].map(b=>b.textContent)"), ['Pelea', 'Últimas peleas']); await shot('fight-in');
    await p.run("document.querySelectorAll('.matchfull nav button')[1].click()"); await until("document.querySelectorAll('.matchfull .past').length===3"); await shot('fight-last');
    assert.doesNotMatch(await p.run<string>('document.body.textContent'), /partido/i);
    // On the whole screen, a fighter has their record and no table.
    await p.run("document.querySelector('.matchfull .close').click()"); await p.run("document.querySelector('.fanpage .close').click()"); await until("!document.querySelector('.sportsapp')"); await p.run("document.querySelector('.sports .title').click()"); await until("document.querySelector('.sportsapp [data-tab=mine]')"); await p.run("document.querySelector('.sportsapp [data-tab=mine]').click()"); await until("/Pelea en 3 días/.test(document.querySelector('.sportsapp .fan')?.textContent)"); await p.run("document.querySelector('.sportsapp .fan').click()"); await until("document.querySelector('.fanpage .past .one')"); await shot('fight-app');
    assert.match(await p.run<string>("document.querySelector('.fanpage header').textContent"), /18-2-0/); assert.equal(await p.run("document.querySelectorAll('.fanpage .place').length"), 0); assert.match(await p.run<string>("document.querySelector('.fanpage').textContent"), /Próxima pelea.*Ver pelea/s); assert.doesNotMatch(await p.run<string>('document.body.textContent'), /partido/i);
    assert.deepEqual(p.errors, []);
  } finally { pc.sets({ fans: [] }); await p.stop(); pc.stop(); }
});

test('esports: what happened in each game of a series', () => {
  const t = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const [m] = readWiki(of('lol'), { cargoquery: [{ title: { Team1: 'Faro', Team2: 'Marea', 'DateTime UTC': t(now - 30 * H), Winner: '1', Team1Score: '2', Team2Score: '0', BestOf: '3', OverviewPage: 'LEC/2027 Season' } }] }, now);
  assert.match(new URL(gamesUrlOf(m)).searchParams.get('where')!, /Team1 IN \('Faro','Marea'\)/);
  // The sides change from one game to the next.
  const row = (a: string, b: string, k: [number, number]) => ({ title: { Team1: a, Team2: b, WinTeam: 'Faro', Gamelength: '31:05', Team1Kills: k[0], Team2Kills: k[1], Team1Gold: 60000, Team2Gold: 50000, Team1Players: `${a}1 (Ana Ruiz),${a}2`, Team2Players: `${b}1,${b}2` } });
  const s = gamesSummary(readLolGames(m, { cargoquery: [row('Faro', 'Marea', [20, 9]), row('Marea', 'Faro', [5, 15])] }), (k) => k, 'es');
  assert.deepEqual(s.plays.map((p) => [p.minute, p.side, p.text]), [['es_game 1', 'home', '20 – 9 · 31:05'], ['es_game 2', 'home', '15 – 5 · 31:05']]);
  assert.deepEqual([s.stats[0], s.lineups.home.players.map((p) => p.name), s.lineups.away.players.map((p) => p.name)], [{ label: 'es_kills', home: '35', away: '14', share: 35 / 49 }, ['Faro1', 'Faro2'], ['Marea1', 'Marea2']]);
  const [d] = readDota(of('dota'), [{ match_id: 7, start_time: now / 1000, radiant: false, radiant_win: false, league_name: 'Copa', opposing_team_id: 5, opposing_team_name: 'Marea' }], { id: '4', name: 'Faro', logo: 'https://a.test/f.png' });
  assert.deepEqual([d.games, d.home?.logo], [['7'], 'https://a.test/f.png']);
  const g = readDotaGame(d, { radiant_team_id: 5, dire_team_id: 4, radiant_win: false, radiant_score: 11, dire_score: 30, duration: 1893, tower_status_radiant: 4, tower_status_dire: 2047, players: [{ isRadiant: true, name: 'Ola', net_worth: 10 }, { isRadiant: false, personaname: 'Luz', net_worth: 30 }] });
  assert.deepEqual([g.won, g.kills, g.long, g.counts.es_towers, g.counts.es_gold, g.people], ['home', [30, 11], '31:33', [10, 0], [30, 10], [['Luz'], ['Ola']]]);
});

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`a past match, opened from the calendar, ${size.join(' × ')}`, { skip: !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', timeout: 60_000 * patience }, async () => {
  const t = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' '), at = now - 48 * H;
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  pc.online((url, image) => image ? undefined : { body: JSON.stringify(
    url.includes('/teams/1/schedule') ? { events: url.includes('fixture') ? [] : [game('90', '4', '1', at, 'post', ['0', '2'])] }
    : url.includes('/summary') ? { keyEvents: [{ type: { text: 'Goal' }, clock: { displayValue: "23'" }, team: { id: '1' }, participants: [{ athlete: { displayName: 'Luna Prado' } }] }], boxscore: { teams: [{ team: { id: '1' }, statistics: [{ name: 'possessionPct', label: 'Possession', displayValue: '58' }] }, { team: { id: '4' }, statistics: [{ name: 'possessionPct', displayValue: '42' }] }] } }
    : url.includes('versions.json') ? ['16.1.1'] : url.includes('champion.json') ? { data: { Demo: { id: 'Demo', name: "De'Mo" } } } : url.includes('item.json') ? { data: { 1001: { name: 'Boots' } } }
    : url.includes('ScoreboardPlayers') ? { cargoquery: [['Ola', 'Faro', 'Mid'], ['Luz', 'Faro', 'Top'], ['Sal', 'Marea', 'Top'], ['Mar', 'Marea', 'Mid']].map(([Link, Team, IngameRole]) => ({ title: { GameId: 'g1', Team, Link, IngameRole, Champion: "De'Mo", Kills: '8', Deaths: '1', Assists: '6', CS: '210', Gold: '15100', DamageToChampions: '21400', Items: 'Boots;Nothing' } })) }
    : url.includes('ScoreboardGames') ? { cargoquery: [{ title: { GameId: 'g1', Team1: 'Faro', Team2: 'Marea', WinTeam: 'Faro', Gamelength: '31:05', Team1Kills: '20', Team2Kills: '9', Team1Gold: '60000', Team2Gold: '50000', Team1Players: 'Ola,Luz', Team2Players: 'Sal,Mar' } }] }
    : url.includes('fandom.com') ? { cargoquery: [{ title: { Team1: 'Faro', Team2: 'Marea', 'DateTime UTC': t(at), Winner: '1', Team1Score: '1', Team2Score: '0', BestOf: '1', OverviewPage: 'LEC/2027 Season' } }] } : {}) });
  const until = async (what: string) => { for (let i = 0; i < 200 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (process.env.SHOTS) { await p.wait(250); fs.writeFileSync(`${process.env.SHOTS}/${name}-${size[0]}.png`, await p.picture()); } };
  const fan = (id: string, name: string) => ({ id, name, short: name, logo: '', color: '#2f7de1', start: false, goals: false, end: false, cal: true });
  const pane = async (name: string) => p.run(`[...document.querySelectorAll('.matchfull nav button')].find(b=>b.textContent===${JSON.stringify(name)}).click()`);
  try {
    pc.sets({ fans: [fan('laliga:1', 'Faro FC'), fan('lol:Faro', 'Faro')] });
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('c', 'calendar', 8, 8), h: 8, look: 'full' }], phone: [{ ...place('c', 'calendar', 8, 4), h: 4, look: 'full' }] }]);
    await p.size(...size); await p.open(pc.url);
    await until("document.querySelector('.cal .d.now')"); await p.run("document.querySelector('.cal .d.now').click()"); await until("document.querySelector('.pop .turn')");
    for (let i = 0; i < 4 && (await p.run<number>("document.querySelectorAll('.pop .match').length")) < 2; i++) { await p.run("document.querySelector('.pop .turn').click()"); await p.wait(200); }
    await until("document.querySelectorAll('.pop .match').length===2"); await shot('past-day');
    await p.run("[...document.querySelectorAll('.pop .match')].find(b=>/Sierra|Puerto|FC/.test(b.textContent)&&/2/.test(b.textContent)).click()"); await until("document.querySelector('.matchfull.post .summary .what')"); await shot('past-score');
    await pane('Estadísticas'); await until("/58/.test(document.querySelector('.matchfull .stat')?.textContent)");
    assert.ok(await p.run("(()=>{const r=document.querySelector('.matchfull .close').getBoundingClientRect();return !!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2).closest('.matchfull')})()"));
    // One step back returns to the day.
    await p.run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.matchfull')"); await until("document.querySelectorAll('.pop .match').length===2");
    await p.run("[...document.querySelectorAll('.pop .match')].find(b=>/Marea/.test(b.textContent)).click()"); await until("document.querySelector('.matchfull')");
    await pane('Serie'); await until("/20 – 9/.test(document.querySelector('.matchfull .play')?.textContent)&&/60.*mil/.test(document.querySelector('.matchfull .series')?.textContent)"); await shot('past-games');
    // Who played each game, by their place in it, with whom and how they did.
    await pane('Partida 1'); await until("document.querySelectorAll('.matchfull .row').length===4"); assert.match(await p.run<string>("document.querySelector('.matchfull .team.home .row').textContent"), /LuzDe'Mo.*8\/1\/6.*15.1k/);
    assert.equal(await p.run<boolean>("[...document.querySelectorAll('.matchfull .row img')].some(i=>decodeURIComponent(i.src).includes('/img/champion/Demo.png'))"), true);
    await p.run("document.querySelector('.matchfull .row').click()"); await until("/21.4k/.test(document.querySelector('.matchfull .one')?.textContent)&&document.querySelectorAll('.matchfull .items img').length===1"); await shot('past-esports');
    assert.deepEqual(p.errors, []);
  } finally { pc.sets({ fans: [] }); await p.stop(); pc.stop(); }
});

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`following teams, ${size.join(' × ')}`, { skip, timeout: 100_000 * patience }, async () => {
  let score = ['2', '1'], ended = false;
  const live = () => game('100', '1', '2', now - 1.2 * H, ended ? 'post' : 'in', score, goals);
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), row = (id: string) => ({ team: team(id) });
  const page = (url: string): string | null => {
    if (url.includes('/teams/1/schedule')) return JSON.stringify({ events: url.includes('fixture') ? [game('103', '3', '1', now + 50 * H), game('104', '1', '4', now + 200 * H)] : [live(), game('90', '4', '1', now - 170 * H, 'post', ['0', '2'])] });
    if (url.includes('/teams/11/schedule')) return JSON.stringify({ events: url.includes('fixture') ? [game('110', '11', '3', now + 26 * H)] : [game('91', '11', '4', now - 100 * H, 'post', ['1', '1'])] });
    if (url.includes('/teams')) return JSON.stringify({ sports: [{ leagues: [{ teams: ['1', '2', '3', '4', '11'].map(row) }] }] });
    if (url.includes('/scoreboard')) return JSON.stringify({ events: [live(), game('105', '3', '4', now + 5 * H)] });
    if (url.includes('/standings')) return JSON.stringify({ standings: { entries: ['1', '2'].map((id, i) => ({ team: team(id), stats: [{ name: 'rank', value: i + 1 }, { name: 'points', displayValue: String(40 - i) }] })) } });
    if (url.includes('/summary')) return JSON.stringify({ keyEvents: [{ type: { text: 'Goal' }, clock: { displayValue: "23'" }, team: { id: '1' }, participants: [{ athlete: { displayName: 'Luna Prado' } }] }], boxscore: { teams: [{ team: { id: '1' }, statistics: [{ name: 'possessionPct', label: 'Possession', displayValue: '58' }] }, { team: { id: '2' }, statistics: [{ name: 'possessionPct', displayValue: '42' }] }] } });
    return null;
  };
  pc.online((url, image) => (image ? undefined : { body: page(url) ?? '{}' }));
  // As the PC does: what is saved comes back to every panel.
  let seen = 0;
  const saved = () => pc.asked.filter((x) => x.startsWith('PATCH /api/edit/settings ')).map((x) => JSON.parse(x.slice(25)));
  /** The last teams saved, as soon as they are the ones expected: a slow computer takes its time. */
  const fans = async (as: (f: Fan) => unknown, wanted: unknown) => { let last: unknown; for (let i = 0; i < 100; i++) { last = saved().at(-1)?.fans?.map(as); if (JSON.stringify(last) === JSON.stringify(wanted)) return; await p.wait(80); } assert.deepEqual(last, wanted); };
  const echo = setInterval(() => { const all = saved(); for (; seen < all.length; seen++) pc.sets(all[seen]); }, 40);
  const until = async (what: string) => { for (let i = 0; i < 200 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) { await p.wait(250); fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); } };
  const click = async (text: string, css: string) => { await until(`[...document.querySelectorAll('${css}')].some(b=>b.textContent.includes(${JSON.stringify(text)}))`); await p.run(`[...document.querySelectorAll('${css}')].find(b=>b.textContent.includes(${JSON.stringify(text)})).click()`); await p.wait(200); };
  try {
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('s', 'sports', 8, 8), h: 8, source: 'laliga' }, { ...place('c', 'calendar', 4, 4), h: 4, look: 'line' }], phone: [{ ...place('s', 'sports', 8, 4), h: 4, source: 'laliga' }] }]);
    await p.size(...size); await p.open(pc.url);
    // Nobody yet: the match that is on.
    await until("document.querySelector('.sports .now > .match.in')"); await shot('sports-nobody');
    assert.match(await p.run("document.querySelector('.sports .now > .match').textContent"), /Faro FC.*2 – 1.*Puerto/s);
    await p.run("document.querySelector('.sports .add').click()"); await click('LaLiga', '.pop .leagues button'); await shot('sports-folders');
    // Two in a row, and one that was not meant: the calendar is asked about once, at the end.
    for (const x of ['Faro FC', 'Club Marea', 'Puerto', 'Puerto']) await click(x, '.pop .grid .pick'); assert.equal(await p.run("!!document.querySelector('.pop .ask')"), false); await click('Listo', '.pop [data-ready]');
    await until("document.querySelector('.pop .ask')"); await shot('sports-ask'); assert.match(await p.run("document.querySelector('.pop .ask').textContent"), /¿Agregar los partidos de Faro FC y Club Marea a tu calendario\?/);
    await click('Ahora no', '.pop .two button'); await fans((f) => [f.id, f.cal], [['laliga:1', false], ['laliga:11', false]]);
    // Each one's warnings, behind its crest.
    await p.run("document.querySelector('.sports .add').click()"); await until("document.querySelectorAll('.pop .mine-one').length===2"); await p.run("document.querySelector('.pop [data-fan=\"laliga:1\"] .open').click()"); await until("document.querySelector('.pop .bells')"); await p.run("[...document.querySelectorAll('.pop .bells input')].at(-1).click()");
    await fans((f) => [f.id, f.cal], [['laliga:1', true], ['laliga:11', false]]);
    await p.wait(200); await p.run("[...document.querySelectorAll('.pop .bells input')].slice(0,3).forEach(i=>i.click())"); await p.wait(300); await shot('sports-choose');
    await fans((f) => [f.start, f.goals, f.end], [[true, true, true], [false, false, false]]); await p.run("[...document.querySelectorAll('.pop .close')].at(-1).click()"); await until("!document.querySelector('.pop .bells')");
    // Written, it is looked for in every league; Counter-Strike has its teams before any key, with the key one tap away.
    await p.run("(()=>{const i=document.querySelector('.pop .find input');i.value='sierra';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await until("[...document.querySelectorAll('.pop .all .pick')].some(b=>/Sierra/.test(b.textContent))"); await shot('sports-find');
    await p.run("(()=>{const i=document.querySelector('.pop .find input');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await p.run("document.querySelector('.pop [data-sport=esports]').click()"); await click('Counter-Strike', '.pop .leagues button'); await until("document.querySelectorAll('.pop .grid .pick').length>20"); await shot('sports-cs');
    await p.run("document.querySelector('.pop .need button').click()"); await until("document.querySelector('.pop .key input')"); await shot('sports-key');
    assert.deepEqual(await p.run("(()=>{const b=document.querySelector('.pop').getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight})()"), true);
    await p.run("document.querySelector('.pop [data-ready]').click()"); await until("!document.querySelector('.pop')&&document.querySelector('.sports .fan.live')"); await p.wait(300); await shot('sports-all');
    assert.deepEqual(await p.run("[...document.querySelectorAll('.sports .fan')].map(b=>b.dataset.fan)"), ['laliga:1', 'laliga:11']); assert.match(await p.run<string>("document.querySelector('.sports [data-fan=\"laliga:11\"]').textContent"), /Club Marea.*contra Sierra Norte/s);
    const see = async (css: string) => { await until(`[...document.querySelectorAll('${css}')].some(x=>x.offsetWidth)`); await p.run(`[...document.querySelectorAll('${css}')].find(x=>x.offsetWidth).click()`); };
    // Warned before each match of the one that asked for it, by the clock.
    assert.equal(await p.run("JSON.parse(localStorage.clocks).later.filter(r=>r.kind==='match').length"), 2);
    if (size[0] === 1280) assert.match(await p.run("document.querySelector('.cal').textContent"), /Faro/);
    await see('.sports [data-fan="laliga:11"]'); await until("document.querySelector('.fanpage .match.pre')"); await shot('sports-before');
    await p.run("document.querySelector('.fanpage .tell').click()"); await until("document.querySelector('.fanpage .tell[aria-pressed=true]')");
    // The arrow goes round to the other one, whose match is on.
    await p.run("document.querySelector('.fanpage [data-turn=\"1\"]').click()"); await until("document.querySelector('.fanpage .match.in')"); await p.run("document.querySelector('.fanpage .match .whole').click()"); await until("document.querySelector('.matchfull .summary .what')"); await shot('sports-full'); await click('Marcador', '.matchfull nav button'); await until("document.querySelector('.matchfull .big')"); await shot('sports-score');
    await click('Estad', '.matchfull nav button'); await until("document.querySelector('.matchfull .stat')"); await shot('sports-stats');
    assert.deepEqual(await p.run("[...document.querySelectorAll('.matchfull button, .matchfull .big, .matchfull .duel')].filter(b=>{const n=b.closest('nav');if(n&&n.scrollWidth>n.clientWidth)return false;const r=b.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1}).length"), 0);
    if (size[0] === 800) {
      // A goal and the end are said on the panel.
      await p.run("document.querySelector('.matchfull .close').click()"); await p.run("document.querySelector('.fanpage .close').click()"); await until("!document.querySelector('.sportsapp')"); score = ['3', '1'];
      for (let i = 0; i < 90 && !(await p.run<boolean>("/¡Gol!/.test(document.body.textContent)")); i++) await p.wait(500);
      await shot('sports-goal'); assert.match(await p.run("document.body.textContent"), /Faro FC 3 – 1 Puerto/);
    } else {
      await p.run("document.querySelector('.matchfull .close').click()"); await p.run("document.querySelector('.fanpage .close').click()"); await until("!document.querySelector('.sportsapp')");
      { await p.run("document.querySelector('.sports .title').click()"); await until("document.querySelector('.sportsapp .match')"); await click('Tablas', '.sportsapp .tabs button'); await until("document.querySelector('.sportsapp .row.mine')"); await shot('sports-table'); }
    }
    assert.deepEqual(p.errors, []);
  } finally { clearInterval(echo); pc.sets({ fans: [] }); await p.stop(); pc.stop(); }
});

test('a team of Counter-Strike chosen without a key is found once there is one', () => {
  const cs = leagues.find((l) => l.id === 'cs')!, without = knownTeams('cs').flatMap((g) => g.teams);
  assert.ok(without.length > 20 && without.every((x) => x.id && x.color && (!x.logo || x.logo.startsWith('https://')))); assert.ok(without.filter((x) => x.logo).length >= 16);
  assert.ok(knownTeams('valorant').flatMap((g) => g.teams).filter((x) => x.logo).length >= 25);
  const side = (id: number, name: string, image_url: string | null = null) => ({ opponent: { id, name, image_url, acronym: null } });
  const data = [{ id: 9, status: 'not_started', begin_at: '2027-01-02T10:00:00Z', opponents: [side(3455, 'Team Vitality', 'https://example.com/v.png'), side(77, 'Marea Gaming')], league: { name: 'Copa' }, number_of_games: 3 }, { id: 10, status: 'not_started', begin_at: '2027-01-03T10:00:00Z', opponents: [side(3455, 'Vitality'), side(78, 'Vitality Academy')] }];
  assert.equal(numberIn(cs, data, 'Vitality'), '3455'); assert.equal(numberIn(cs, [{ id: 5, name: 'NAVI' }, { id: 6, name: 'NAVI Junior' }], 'Natus Vincere'), '5'); assert.equal(numberIn(cs, data, 'Astralis'), '');
  const [m, n] = readEsport(cs, data, 0); assert.deepEqual([m.home!.id, m.away!.id, n.home!.id, n.away!.id], ['Vitality', '77', 'Vitality', '78']); assert.match(n.home!.logo, /^https:/);
  const groups = readTeams(cs, data, 0); assert.equal(groups[0].teams.find((x) => x.id === 'Vitality')!.logo, 'https://example.com/v.png'); assert.deepEqual(groups.at(-1)!.teams.map((x) => x.name), ['Marea Gaming', 'Vitality Academy']);
  assert.ok(lookUrls(cs, 'Liquid', 'k').every((u) => u.startsWith('https://api.pandascore.co/csgo/teams?')));
  assert.ok(isFan(fanOf(cs, without[0])));
});

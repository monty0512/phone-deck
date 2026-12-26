/** Sports and esports: who is followed, their matches and what each moment shows. The teams and people are invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { areFans, isFan, type Fan } from '../shared/fans.ts';
import { place } from '../shared/layout.ts';
import { leagues, readBoard, readScoreboard, type League, type Match } from '../web/src/sports.ts';
import { gamesSummary, gamesUrlOf, followUrls, lookUrls, numberIn, readDota, readDotaGame, readLolGames, readEsport, readPanda, readTeams, readWiki } from '../web/src/esports.ts';
import { knownTeams } from '../web/src/known.ts';
import { fanOf, initials, readRoster } from '../web/src/teams.ts';
import { browser, openPage } from './browser.ts';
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

test('esports: what happened in each game of a series', () => {
  const t = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const [m] = readWiki(of('lol'), { cargoquery: [{ title: { Team1: 'Faro', Team2: 'Marea', 'DateTime UTC': t(now - 30 * H), Winner: '1', Team1Score: '2', Team2Score: '0', BestOf: '3', OverviewPage: 'LEC/2027 Season' } }] }, now);
  assert.match(new URL(gamesUrlOf(m)).searchParams.get('where')!, /Team1 IN \('Faro','Marea'\)/);
  // The sides change from one game to the next.
  const row = (a: string, b: string, k: [number, number]) => ({ title: { Team1: a, Team2: b, WinTeam: 'Faro', Gamelength: '31:05', Team1Kills: k[0], Team2Kills: k[1], Team1Gold: 60000, Team2Gold: 50000, Team1Players: `${a}1 (Ana Ruiz),${a}2`, Team2Players: `${b}1,${b}2` } });
  const s = gamesSummary(readLolGames(m, { cargoquery: [row('Faro', 'Marea', [20, 9]), row('Marea', 'Faro', [5, 15])] }), (k) => k, 'es');
  assert.deepEqual(s.plays.map((p) => [p.minute, p.side, p.text]), [['es_game 1', 'home', '20 – 9 · 31:05'], ['es_game 2', 'home', '15 – 5 · 31:05']]);
  assert.deepEqual([s.stats[0], s.lineups], [{ label: 'es_kills', home: '35', away: '14', share: 35 / 49 }, { home: ['Faro1', 'Faro2'], away: ['Marea1', 'Marea2'] }]);
  const [d] = readDota(of('dota'), [{ match_id: 7, start_time: now / 1000, radiant: false, radiant_win: false, league_name: 'Copa', opposing_team_id: 5, opposing_team_name: 'Marea' }], { id: '4', name: 'Faro', logo: 'https://a.test/f.png' });
  assert.deepEqual([d.games, d.home?.logo], [['7'], 'https://a.test/f.png']);
  const g = readDotaGame(d, { radiant_team_id: 5, dire_team_id: 4, radiant_win: false, radiant_score: 11, dire_score: 30, duration: 1893, tower_status_radiant: 4, tower_status_dire: 2047, players: [{ isRadiant: true, name: 'Ola', net_worth: 10 }, { isRadiant: false, personaname: 'Luz', net_worth: 30 }] });
  assert.deepEqual([g.won, g.kills, g.long, g.counts.es_towers, g.counts.es_gold, g.people], ['home', [30, 11], '31:33', [10, 0], [30, 10], [['Luz'], ['Ola']]]);
});

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`a past match, opened from the calendar, ${size.join(' × ')}`, { skip: !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', timeout: 60_000 }, async () => {
  const t = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' '), at = now - 48 * H;
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  pc.online((url, image) => image ? undefined : { body: JSON.stringify(
    url.includes('/teams/1/schedule') ? { events: url.includes('fixture') ? [] : [game('90', '4', '1', at, 'post', ['0', '2'])] }
    : url.includes('/summary') ? { keyEvents: [{ type: { text: 'Goal' }, clock: { displayValue: "23'" }, team: { id: '1' }, participants: [{ athlete: { displayName: 'Luna Prado' } }] }], boxscore: { teams: [{ team: { id: '1' }, statistics: [{ name: 'possessionPct', label: 'Possession', displayValue: '58' }] }, { team: { id: '4' }, statistics: [{ name: 'possessionPct', displayValue: '42' }] }] } }
    : url.includes('ScoreboardGames') ? { cargoquery: [{ title: { Team1: 'Faro', Team2: 'Marea', WinTeam: 'Faro', Gamelength: '31:05', Team1Kills: '20', Team2Kills: '9', Team1Gold: '60000', Team2Gold: '50000', Team1Players: 'Ola,Luz', Team2Players: 'Sal,Mar' } }] }
    : url.includes('fandom.com') ? { cargoquery: [{ title: { Team1: 'Faro', Team2: 'Marea', 'DateTime UTC': t(at), Winner: '1', Team1Score: '1', Team2Score: '0', BestOf: '1', OverviewPage: 'LEC/2027 Season' } }] } : {}) });
  const until = async (what: string) => { for (let i = 0; i < 200; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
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
    await p.run("[...document.querySelectorAll('.pop .match')].find(b=>/Sierra|Puerto|FC/.test(b.textContent)&&/2/.test(b.textContent)).click()"); await until("document.querySelector('.matchfull.post .big')"); await shot('past-score');
    await pane('Estadísticas'); await until("/58/.test(document.querySelector('.matchfull .stat')?.textContent)");
    assert.ok(await p.run("(()=>{const r=document.querySelector('.matchfull .close').getBoundingClientRect();return !!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2).closest('.matchfull')})()"));
    // One step back returns to the day.
    await p.run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.matchfull')"); await until("document.querySelectorAll('.pop .match').length===2");
    await p.run("[...document.querySelectorAll('.pop .match')].find(b=>/Marea/.test(b.textContent)).click()"); await until("document.querySelector('.matchfull')");
    await pane('Partidas'); await until("/20 – 9/.test(document.querySelector('.matchfull .play')?.textContent)"); await shot('past-games');
    await pane('Estadísticas'); await until("/60.*mil/.test(document.querySelector('.matchfull .stats')?.textContent)"); await shot('past-esports'); await pane('Alineaciones'); await until("/Luz/.test(document.querySelector('.matchfull .lineups')?.textContent)");
    assert.deepEqual(p.errors, []);
  } finally { pc.sets({ fans: [] }); await p.stop(); pc.stop(); }
});

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`following teams, ${size.join(' × ')}`, { skip, timeout: 100_000 }, async () => {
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
  const until = async (what: string) => { for (let i = 0; i < 200; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) { await p.wait(250); fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); } };
  const click = async (text: string, css: string) => { await until(`[...document.querySelectorAll('${css}')].some(b=>b.textContent.includes(${JSON.stringify(text)}))`); await p.run(`[...document.querySelectorAll('${css}')].find(b=>b.textContent.includes(${JSON.stringify(text)})).click()`); await p.wait(200); };
  try {
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('s', 'sports', 8, 8), h: 8, source: 'laliga' }, { ...place('c', 'calendar', 4, 4), h: 4, look: 'line' }], phone: [{ ...place('s', 'sports', 8, 4), h: 4, source: 'laliga' }] }]);
    await p.size(...size); await p.open(pc.url);
    // Nobody yet: the match that is on.
    await until("document.querySelector('.sports .now > .match.in')"); await shot('sports-nobody');
    assert.match(await p.run("document.querySelector('.sports .now > .match').textContent"), /Faro FC.*2 – 1.*Puerto/s);
    await p.run("document.querySelector('.sports .add').click()"); await click('LaLiga', '.pop .leagues .item'); await shot('sports-folders'); await click('Faro FC', '.pop .grid button');
    await until("document.querySelector('.pop .ask')"); await shot('sports-ask'); assert.match(await p.run("document.querySelector('.pop .ask').textContent"), /¿Agregar los partidos de Faro FC a tu calendario\?/);
    await click('Sí', '.pop .two button'); await click('Club Marea', '.pop .grid button'); await click('Ahora no', '.pop .two button');
    await fans((f) => [f.id, f.cal], [['laliga:1', true], ['laliga:11', false]]);
    await p.run("document.querySelector('.pop [data-mine]').click()"); await p.wait(200); await shot('sports-mine'); await p.run("[...document.querySelectorAll('.pop .bells input')].slice(0,3).forEach(i=>i.click())"); await p.wait(300); await shot('sports-choose');
    await fans((f) => [f.start, f.goals, f.end], [[true, true, true], [false, false, false]]);
    // Written, it is looked for in every league; Counter-Strike has its teams before any key, with the key one tap away.
    await p.run("(()=>{const i=document.querySelector('.pop .find input');i.value='sierra';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await until("[...document.querySelectorAll('.pop .all .item')].some(b=>/Sierra/.test(b.textContent))"); await shot('sports-find');
    await p.run("(()=>{const i=document.querySelector('.pop .find input');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await p.run("document.querySelector('.pop [data-sport=esports]').click()"); await click('Counter-Strike', '.pop .leagues .item'); await until("document.querySelectorAll('.pop .grid .item').length>20"); await shot('sports-cs');
    await p.run("document.querySelector('.pop .need button').click()"); await until("document.querySelector('.pop .key input')"); await shot('sports-key');
    assert.deepEqual(await p.run("(()=>{const b=document.querySelector('.pop').getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight})()"), true);
    await p.run("[...document.querySelectorAll('.pop .close')].at(-1).click()"); await until("document.querySelector('.sports .who .dot')"); await p.wait(300); await shot('sports-all');
    assert.equal(await p.run("document.querySelectorAll('.sports .who button').length"), 3);
    // Warned before each match of the one that asked for it, by the clock.
    assert.equal(await p.run("JSON.parse(localStorage.clocks).later.filter(r=>r.kind==='match').length"), 2);
    if (size[0] === 1280) assert.match(await p.run("document.querySelector('.cal').textContent"), /Faro/);
    await p.run("document.querySelectorAll('.sports .who button')[2].click()"); await until("document.querySelector('.sports .now > .match.pre')"); await shot('sports-before');
    await p.run("document.querySelector('.sports .tell').click()"); await until("document.querySelector('.sports .tell[aria-pressed=true]')");
    await p.run("document.querySelectorAll('.sports .who button')[1].click()"); await until("document.querySelector('.sports .now > .match.in')"); await p.run("document.querySelector('.sports .now > .match .whole').click()"); await until("document.querySelector('.matchfull .big')"); await shot('sports-full');
    await click('Estad', '.matchfull nav button'); await until("document.querySelector('.matchfull .stat')"); await shot('sports-stats');
    assert.deepEqual(await p.run("[...document.querySelectorAll('.matchfull button, .matchfull .big, .matchfull .duel')].filter(b=>{const r=b.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1}).length"), 0);
    if (size[0] === 800) {
      // A goal and the end are said on the panel.
      await p.run("document.querySelector('.matchfull .close').click()"); score = ['3', '1'];
      for (let i = 0; i < 90 && !(await p.run<boolean>("/¡Gol!/.test(document.body.textContent)")); i++) await p.wait(500);
      await shot('sports-goal'); assert.match(await p.run("document.body.textContent"), /Faro FC 3 – 1 Puerto/);
    } else {
      await p.run("document.querySelector('.matchfull .close').click()");
      if (await p.run("!!document.querySelector('.sports .more')?.offsetParent")) { await click('Ver todo', '.sports .more'); await until("document.querySelector('.pop .match')"); await click('Tabla', '.pop .tabs button'); await until("document.querySelector('.pop .row.mine')"); await shot('sports-table'); }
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

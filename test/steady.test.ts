/** What someone found using it: the song's window that blinked, the search for a team that shut the door of the scores, and what was never played. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { place } from '../shared/layout.ts';
import { leagues, readScoreboard, readSummary, type League } from '../web/src/sports.ts';
import { readFound } from '../web/src/teams.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', H = 3600_000, now = Date.now();
const of = (id: string): League => leagues.find((l) => l.id === id)!;
const found = (uid: string, displayName: string, sport: string, defaultLeagueSlug?: string, subtitle?: string) => ({ uid, displayName, sport, defaultLeagueSlug, subtitle });
const ready = (p: Awaited<ReturnType<typeof openPage>>) => async (what: string) => { for (let i = 0; i < 150 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };

test('what the search of ESPN finds: teams of any league, people only where they are followed, each once', () => {
  const got = readFound({ results: [{ contents: [found('s:600~t:1', 'Faro FC', 'soccer', 'esp.1'), found('s:600~t:1', 'Faro FC', 'soccer', 'uefa.champions'), found('s:600~t:77', 'Faro del Sur', 'soccer', 'zzz.1', 'Liga del Sur'), found('s:600~a:9', 'Luna Faro', 'soccer', 'esp.1'),
    found('s:40~l:46~t:13', 'Faro Lakes', 'basketball', 'nba'), found('s:40~l:41~t:13', 'Faro College', 'basketball', 'mens-college-basketball'), found('s:3301~a:5', 'Mar Faro', 'mma'), found('s:850~l:851~a:6', 'Sol Faro', 'tennis', 'atp')] }, { contents: null }, null] });
  assert.deepEqual(got.map((f) => [f.l.id, f.x.id, f.where]), [['laliga', '1', 'LaLiga'], ['champions', '77', 'Liga del Sur'], ['nba', '13', 'NBA'], ['ufc', '5', ''], ['atp', '6', 'ATP']]);
  assert.deepEqual(readFound({}), []); assert.deepEqual(readFound(null), []);
});

const side = (id: string, homeAway: string, score: string) => ({ homeAway, score, team: { id, displayName: id === '1' ? 'Faro FC' : `Club ${id}`, shortDisplayName: id === '1' ? 'Faro FC' : `Club ${id}` } });
const game = (id: string, name: string, state: string, at: number, a = '0', b = '0', rival = '2') => ({ id, date: new Date(at).toISOString(), league: { slug: 'esp.1' }, status: { type: { name, state } }, competitions: [{ competitors: [side('1', 'home', a), side(rival, 'away', b)] }] });
const events = [game('a', 'STATUS_FULL_TIME', 'post', now - 50 * H, '2', '1'), game('b', 'STATUS_POSTPONED', 'post', now - 2 * H, '0', '0', '3'), game('c', 'STATUS_CANCELED', 'post', now - H, '0', '0', '4')];

test('a match put off or called off has no result: it is not a draw', () => {
  const list = readScoreboard(of('laliga'), { events: [...events, game('d', 'STATUS_DELAYED', 'in', now - 4 * H, '1', '0')] });
  assert.deepEqual(list.map((m) => [m.off, m.state, m.home!.score]), [[undefined, 'post', '2'], ['postponed', 'post', ''], ['cancelled', 'post', ''], [undefined, 'in', '1']]);
});

test('nor the last one of a team, and one to come shows no numbers of its own', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), until = ready(p), next = game('n', 'STATUS_SCHEDULED', 'pre', now + 60 * H, '0', '0', '5');
  const stats = [{ name: 'possessionPct', label: 'Possession', displayValue: '58' }];
  pc.online((url, image) => (image ? undefined : { body: JSON.stringify(url.includes('/schedule') ? { events: url.includes('fixture') ? [next] : events } : url.includes('/summary') ? { boxscore: { teams: [{ team: { id: '1' }, statistics: stats }, { team: { id: '5' }, statistics: stats }] }, lastFiveGames: [{ team: { id: '1' }, events: [{ id: '9', gameDate: new Date(now - 90 * H).toISOString(), gameResult: 'W', score: '2-0', opponent: { displayName: 'Club 9' } }] }] } : {}) }));
  const click = (text: string, css: string) => p.run(`[...document.querySelectorAll('${css}')].find(b=>b.textContent.includes(${JSON.stringify(text)})).click()`);
  try {
    pc.sets({ fans: [{ id: 'laliga:1', name: 'Faro FC', short: 'Faro FC', logo: '', color: '#1b6ca8', start: false, goals: false, end: false, cal: false }] });
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('s', 'sports', 8, 8), h: 8 }], phone: [{ ...place('s', 'sports', 8, 4), h: 4 }] }]);
    await p.size(800, 360); await p.open(pc.url); await until("document.querySelector('.sports .now > .match.pre')");
    await p.run("document.querySelector('.sports .now .whole').click()"); await until("document.querySelectorAll('.fanpage .past .one').length===3");
    const told = await p.run<string>("document.querySelector('.fanpage .past').textContent"); assert.match(told, /Aplazado/); assert.match(told, /Cancelado/); assert.match(told, /2 – 1/); assert.doesNotMatch(told, /0 – 0/);
    assert.equal(await p.run("document.querySelectorAll('.fanpage header .five i').length"), 1);
    await click('Aplazado', '.fanpage .past .one'); await until("document.querySelector('.matchfull')"); await p.wait(400); assert.match(await p.run<string>("document.querySelector('.matchfull').textContent"), /Aplazado/); assert.equal(await p.run("document.querySelectorAll('.matchfull nav button').length"), 0);
    await p.run("document.querySelector('.matchfull .close').click()"); await p.run("document.querySelector('.fanpage [data-see]').click()"); await until("[...document.querySelectorAll('.matchfull nav button')].some(b=>/Últimos/.test(b.textContent))");
    assert.deepEqual(await p.run("[...document.querySelectorAll('.matchfull nav button')].map(b=>b.textContent)"), ['Marcador', 'Tabla', 'Últimos partidos']);
    assert.deepEqual(p.errors, []);
  } finally { pc.sets({ fans: [] }); await p.stop(); pc.stop(); }
});

test('two numbers with the same name in Spanish are one', () => {
  const [m] = readScoreboard(of('laliga'), { events: [{ id: '1', competitions: [{ competitors: [{ team: { id: '1' } }, { team: { id: '2' } }] }] }] });
  const stats = [['a', 'Shots'], ['b', 'Total Shots'], ['c', 'Fouls']].map(([name, label]) => ({ name, label, displayValue: '3' }));
  assert.deepEqual(readSummary(m, { boxscore: { teams: [{ team: { id: '1' }, statistics: stats }, { team: { id: '2' }, statistics: stats }] } }).stats.map((s) => s.label), ['Tiros', 'Faltas']);
});

for (const [w, h, kw, kh] of [[800, 360, 752, 170], [390, 800, 390, 430]]) test(`looking for a team by name asks once, and the window stays with the keyboard open, ${w} × ${h}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), until = ready(p), asked: string[] = [];
  let down = false;
  pc.online((url, image) => {
    if (image) return undefined;
    asked.push(url);
    if (url.includes('/search/')) return down ? { body: 'no', status: 403 } as never : { body: JSON.stringify({ results: [{ contents: [found('s:600~t:1', 'Faro FC', 'soccer', 'esp.1'), found('s:3301~a:5', 'Mar Faro', 'mma')] }] }) };
    return { body: '{}' };
  });
  const type = (x: string) => p.run(`(()=>{const i=document.querySelector('.pop .find input');i.focus();i.value=${JSON.stringify(x)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  try {
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('s', 'sports', 8, 8), h: 8 }], phone: [{ ...place('n', 'notes', 8, 4), h: 2 }, { ...place('s', 'sports', 8, 4), h: 4 }] }]);
    await p.size(w, h); await p.open(pc.url); await until("document.querySelector('.sports .add')"); await p.run("document.querySelector('.sports .add').click()"); await until("document.querySelector('.pop .find input')"); await p.wait(500);
    const before = asked.length;
    await p.run("(async()=>{const i=document.querySelector('.pop .find input');i.focus();for(const x of ['f','fa','far','faro']){i.value=x;i.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,60))}})()");
    await p.size(kw, kh); await p.wait(600);
    await until("document.querySelectorAll('.pop .all .pick').length===2"); assert.equal(await p.run("document.querySelector('.pop .find input').value"), 'faro');
    const after = asked.slice(before).filter((x) => !x.includes('/scoreboard')); assert.deepEqual([after.length, after[0]?.includes('/search/')], [1, true], after.join('\n'));
    await p.size(w, h); await p.wait(300); assert.equal(await p.run("document.querySelectorAll('.pop .all .pick').length"), 2);
    down = true; await type('marea'); await until("/No se pudo buscar/.test(document.querySelector('.pop .all')?.textContent)");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

test('a song without words does not go back and forth between them and its sound', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), until = ready(p);
  pc.online((_, image) => (image ? undefined : { body: '{}' }));
  try {
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('l', 'lyrics', 4, 4), h: 4, source: 'on' }], phone: [{ ...place('l', 'lyrics', 4, 4), h: 4, source: 'on' }] }]);
    await p.size(800, 360); await p.open(pc.url); await until("document.querySelector('.cell')"); await p.wait(500);
    await p.run("dispatchEvent(new Event('music-open'))"); await until("document.querySelector('.music .cover img')"); await p.wait(2500);
    await p.run("window.seen=new Set();window.turns=0;new MutationObserver(l=>{turns+=l.length}).observe(document.querySelector('.music'),{childList:true});window.look=setInterval(()=>seen.add(Math.round(document.querySelector('.music .cover').getBoundingClientRect().height)),16)");
    await p.wait(4500);
    assert.deepEqual(await p.run("[seen.size,turns]"), [1, 0]);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

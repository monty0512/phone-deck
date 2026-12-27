/** The clock app: alarms, timers, laps and the hours of the world. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { answer, apart, cities, due, findCities, lapsOf, nextAt, nextDue, noClocks, readClocks, said, snooze, stale, type Clocks } from '../shared/clock.ts';
import { place } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
test('an alarm rings at its hour, once or on its days', () => {
  // 24 December 2026 is a Thursday.
  assert.equal(nextAt('07:30', [], at(24, 6)), at(24, 7, 30));
  assert.equal(nextAt('07:30', [], at(24, 7, 30)), at(25, 7, 30));
  assert.equal(nextAt('07:30', [1, 3], at(24, 6)), at(28, 7, 30));
  assert.equal(nextAt('07:30', [4], at(24, 8)), at(31, 7, 30));
  const c: Clocks = { ...noClocks(), alarms: [{ id: 'a', time: '17:00', days: [], name: 'Llamar al taller', on: true, at: at(24, 17) }, { id: 'b', time: '17:00', days: [4, 5], name: '', on: true, at: at(24, 17) }], timers: [{ id: 't', name: 'Pasta', total: 60_000, left: 60_000, end: at(24, 17, 1) }] };
  assert.equal(due(c, at(24, 16)), c);
  assert.equal(nextDue(c), at(24, 17));
  const one = due(c, at(24, 17));
  assert.deepEqual(one.alarms.map((a) => [a.on, a.at]), [[false, at(24, 17)], [true, at(25, 17)]]);
  assert.deepEqual(one.ringing.map((r) => [r.id, r.name]), [['a', 'Llamar al taller'], ['b', '']]);
  const later = answer(one, 'a', true, at(24, 17));
  assert.deepEqual([later.ringing.length, later.later[0].at - at(24, 17)], [1, snooze]);
  const two = due(answer(later, 'b', false, at(24, 17)), at(24, 17, 10));
  assert.deepEqual(two.ringing.map((r) => [r.id, r.kind]), [['t', 'timer'], ['a', 'alarm']]);
  assert.deepEqual([two.timers[0].end, two.timers[0].left, two.later.length], [null, 60_000, 0]);
  // With the phone off all that time, it is not worth ringing.
  assert.equal(due(c, at(24, 17) + stale + 120_000).ringing.length, 0);
  assert.deepEqual(readClocks(JSON.parse(JSON.stringify(two))), two);
  assert.deepEqual(readClocks({ alarms: [{ id: 'x', time: '25:00', days: [], name: '', on: true, at: 1 }, null], timers: 3, watch: { from: 'x' } }), noClocks());
});
test('laps, cities and hours', () => {
  const laps = lapsOf({ from: null, kept: 65_000, laps: [20_000, 32_000, 60_000] }, 0);
  assert.deepEqual(laps.map((l) => [l.n, l.time, l.mark]), [[4, 5000, ''], [3, 28_000, 'worst'], [2, 12_000, 'best'], [1, 20_000, '']]);
  assert.deepEqual([said(0, ','), said(83_450, ','), said(3_723_000)], ['00:00,00', '01:23,45', '1:02:03']);
  for (const c of cities) assert.ok(new Intl.DateTimeFormat('en', { timeZone: c.zone }), c.zone);
  assert.deepEqual(findCities('tok', 'es'), ['Asia/Tokyo']);
  assert.deepEqual(findCities('milan', 'es'), ['Europe/Rome']);
  assert.deepEqual(findCities('reyk', 'es', ['Atlantic/Reykjavik', 'UTC']), ['Atlantic/Reykjavik']);
  assert.deepEqual(apart('Asia/Tokyo', Date.UTC(2026, 11, 24, 20), 'America/Bogota'), { minutes: 14 * 60, day: 1 });
  assert.deepEqual(apart('Asia/Kolkata', Date.UTC(2026, 11, 24, 12), 'UTC'), { minutes: 330, day: 0 });
});
test('the phone rings by the same rules', () => {
  const java = fs.readFileSync(new URL('../android/app/src/main/java/app/deskpilot/Clock.java', import.meta.url), 'utf8');
  assert.match(java, /SNOOZE = 10 \* 60_000, STALE = 15 \* 60_000/);
  assert.equal(snooze, 600_000); assert.equal(stale, 900_000);
});

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`the clock opens and rings, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); };
  const click = async (text: string, css: string) => { await p.run(`[...document.querySelectorAll('${css}')].find(b=>b.textContent.trim().startsWith(${JSON.stringify(text)})).click()`); await p.wait(200); };
  const inside = async () => assert.deepEqual(await p.run("[...document.querySelectorAll('.clockapp button, .clockapp .big, .clockapp .huge, .clockapp input')].filter(b=>!b.closest('.list')).filter(b=>{const r=b.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1}).map(b=>b.className+b.textContent)"), []);
  try {
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('c', 'clock', 6, 4), h: 4 }], phone: [{ ...place('c', 'clock', 4, 4), h: 4 }] }]); await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell .clock')");
    await p.run("document.querySelector('.pager article.cell .clock').click()"); await until("document.querySelector('.clockapp')"); await p.wait(300); await inside();
    await click('Agregar una ciudad', '.clockapp .none'); await p.run("(()=>{const i=document.querySelector('.pop .seek');i.value='mad';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await p.wait(200); await shot('clock-city'); await click('Madrid', '.pop .found button');
    await p.run("document.querySelector('.clockapp .plus').click()"); await p.wait(200); await click('Tokio', '.pop .found button'); await p.wait(200); await shot('clock-world');
    assert.deepEqual(await p.run("[...document.querySelectorAll('.clockapp .line b')].map(b=>b.textContent)"), ['Madrid, Barcelona', 'Tokio']);
    await click('Alarmas', '.clockapp nav button'); await click('Agregar una alarma', '.clockapp .none');
    await p.run("(()=>{const i=document.querySelector('.alarm .seek');i.value='Llamar al taller';i.dispatchEvent(new Event('input',{bubbles:true}));const w=document.querySelectorAll('.alarm .turn');w[0].scrollTop=17*40;w[1].scrollTop=0})()"); await p.wait(500); await shot('clock-alarm');
    await click('Guardar', '.pop button'); await shot('clock-alarms');
    assert.match(await p.run("document.querySelector('.clockapp .alarms').textContent"), /17:00.*Llamar al taller, (Hoy|Mañana)/);
    await click('Cronómetro', '.clockapp nav button'); await click('Iniciar', '.clockapp .round'); await p.wait(400); await click('Vuelta', '.clockapp .round'); await p.wait(700); await click('Vuelta', '.clockapp .round'); await p.wait(200); await click('Detener', '.clockapp .round'); await shot('clock-watch'); await inside();
    assert.equal(await p.run("document.querySelectorAll('.clockapp .laps .line').length"), 3);
    assert.equal(await p.run("document.querySelectorAll('.clockapp .laps .best, .clockapp .laps .worst').length"), 2);
    await click('Temporizadores', '.clockapp nav button'); await p.wait(200); await shot('clock-timers'); await inside();
    await p.run("(()=>{const i=document.querySelector('.clockapp .start input');i.value='Pasta';i.dispatchEvent(new Event('input',{bubbles:true}));const w=document.querySelectorAll('.clockapp .turn');w[1].scrollTop=0;w[2].scrollTop=2*40})()"); await p.wait(500);
    await click('Iniciar', '.clockapp .round'); await p.wait(300); await shot('clock-going');
    await until("document.querySelector('.pop .ring')"); await p.wait(200); await shot('clock-ring');
    assert.match(await p.run("document.querySelector('.pop .ring').textContent"), /Pasta/);
    await click('10 min', '.pop .ring button'); assert.equal(await p.run("!!document.querySelector('.pop .ring')"), false);
    assert.equal(await p.run("JSON.parse(localStorage.clocks).later.length"), 1);
    await p.run("document.querySelector('.clockapp .close').click()"); await p.wait(200); assert.equal(await p.run("!!document.querySelector('.clockapp')"), false);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

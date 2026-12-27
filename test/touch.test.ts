/** What the finger does: notices that slide away, a widget pulled by any of its sides, a button taken into another group; and the pictures of the weather and the music. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { siteOf } from '../shared/actions.ts';
import { place, type Page } from '../shared/layout.ts';
import { issueUrl } from '../shared/update.ts';
import { edgeAt } from '../web/src/edges.ts';
import { cityMinute, minuteOf, rainAt, uvName } from '../web/src/weather.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const w = (id: string, type: Parameters<typeof place>[1], cols: number, h: number, x: object = {}) => ({ ...place(id, type, cols, 4), h, ...x });

async function panel(pages: Page[], size: [number, number] = [844, 390]) {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  pc.show(pages);
  await p.size(...size); await p.open(pc.url);
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await until("document.querySelector('.pager article.cell')");
  const box = (css: string) => p.run<[number, number, number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()`);
  const slide = async (a: [number, number], b: [number, number], ms = 16) => { for (let i = 1; i <= 10; i++) { await p.touch('touchMove', a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10); await p.wait(ms); } };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}.png`, await p.picture()); };
  return { pc, p, until, box, slide, shot, stop: async () => { await p.stop(); pc.stop(); } };
}

test('small facts: sides, hours of the city, sites and the report', () => {
  const r = { left: 100, top: 100, right: 300, bottom: 200 };
  assert.deepEqual([[200, 150], [104, 150], [296, 150], [200, 104], [200, 196], [104, 104], [296, 104], [104, 196], [296, 196], [93, 150], [80, 150]].map(([x, y]) => edgeAt(r, x, y, true)), ['', 'w', 'e', 'n', 's', 'nw', 'ne', 'sw', 'se', 'w', '']);
  assert.equal(edgeAt(r, 115, 150, false), '');
  // The smallest widget still has a middle to move it by.
  assert.equal(edgeAt({ left: 0, top: 0, right: 80, bottom: 60 }, 40, 30, true), '');
  assert.equal(minuteOf('2026-12-23T05:58'), 358); assert.equal(minuteOf(undefined), null);
  const base = { city: 'X', temp: 1, code: 0, days: [] };
  assert.equal(cityMinute({ ...base, offset: -5 * 3600 }, Date.UTC(2026, 0, 1, 12, 30)), 450);
  assert.equal(rainAt({ ...base, hours: [{ time: 'a', temp: 1, code: 0, day: true, rain: 20 }, { time: 'b', temp: 1, code: 61, day: true, rain: 60 }] })?.time, 'b');
  assert.equal(rainAt(base), null);
  assert.deepEqual([0, 4, 6, 9, 12].map(uvName), ['uvLow', 'uvMid', 'uvHigh', 'uvVery', 'uvMax']);
  assert.equal(siteOf([{ type: 'url', url: 'https://www.netflix.com/browse' }]), 'www.netflix.com');
  assert.equal(siteOf([]), '');
  const url = new URL(issueUrl('No & abre', 'línea 1\n#2'));
  assert.deepEqual([url.host + url.pathname, url.searchParams.get('title'), url.searchParams.get('body')], ['github.com/monty0512/phone-deck/issues/new', 'No & abre', 'línea 1\n#2']);
});

test('the weather service gives everything, and what it leaves empty is left out', async () => {
  const { fetchWeather } = await import('../agent/weather.ts');
  const real = globalThis.fetch;
  let asked = '';
  globalThis.fetch = (async (u: string) => { asked = String(u); return new Response(JSON.stringify({ utc_offset_seconds: -18000, current: { temperature_2m: 17, weather_code: 61, is_day: 1, apparent_temperature: 16, relative_humidity_2m: 80, wind_speed_10m: null },
    hourly: { time: ['2026-01-01T10:00'], temperature_2m: [17], weather_code: [61], is_day: [1], precipitation_probability: [70] },
    daily: { time: ['2026-01-01'], weather_code: [61], temperature_2m_max: [20], temperature_2m_min: [9], precipitation_probability_max: [null], sunrise: ['2026-01-01T06:00'], sunset: ['2026-01-01T18:00'], uv_index_max: [6.4] } })); }) as typeof fetch;
  try {
    const got = JSON.parse(JSON.stringify(await fetchWeather({ units: 'F', city: { name: 'Madrid, España', lat: 1, lon: 2 } } as never)));
    assert.deepEqual(got, { city: 'Madrid', temp: 17, code: 61, day: true, feels: 16, humidity: 80, uv: 6.4, offset: -18000, hours: [{ time: '2026-01-01T10:00', temp: 17, code: 61, day: true, rain: 70 }],
      days: [{ date: '2026-01-01', code: 61, max: 20, min: 9, sunrise: '2026-01-01T06:00', sunset: '2026-01-01T18:00' }] });
    assert.match(asked, /wind_speed_unit=mph/);
  } finally { globalThis.fetch = real; }
});

test('a notice slides away to either side, and comes back when let go too soon', { skip, timeout: 60_000 * patience }, async () => {
  const { pc, p, until, box, slide, shot, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('a', 'clock', 4, 4)] }]);
  const count = () => p.run<number>("document.querySelectorAll('.notice').length");
  try {
    for (const id of ['n1', 'n2']) pc.tells('notice', { id, app: 'Chat', who: `Persona ${id}`, text: 'Un mensaje inventado', time: Date.now(), reply: false });
    await until("document.querySelectorAll('.notice').length===2"); await p.wait(400);
    const [l, t, r, b] = await box('.notice'), y = (t + b) / 2, x = (l + r) / 2;
    await p.touch('touchStart', x, y); await slide([x, y], [x + 60, y], 40); await p.wait(200); await shot('notice');
    assert.ok(await p.run<boolean>("Number(document.querySelector('.notice').style.opacity)<1"));
    await p.touch('touchEnd'); await p.wait(400);
    assert.equal(await count(), 2);
    await p.touch('touchStart', x, y); await slide([x, y], [x + 260, y]); await p.touch('touchEnd'); await until("document.querySelectorAll('.notice').length===1"); await p.wait(400);
    await p.touch('touchStart', x, y); await slide([x, y], [x - 260, y]); await p.touch('touchEnd'); await until("document.querySelectorAll('.notice').length===0"); await p.wait(400);
    // A tap sends it away too, fading.
    pc.tells('notice', { id: 'n3', app: 'Chat', who: 'Persona n3', text: 'Otro inventado', time: Date.now(), reply: true });
    await until("document.querySelectorAll('.notice').length===1"); await p.wait(400);
    const [l3, , , b3] = await box('.notice .body');
    await p.touch('touchStart', l3 + 20, b3 - 8); await p.touch('touchEnd');
    await until("document.querySelectorAll('.notice').length===0");
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('the banner of Claude leaves when it is touched, and does not come back', { skip, timeout: 60_000 * patience }, async () => {
  const { pc, p, until, box, shot, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('a', 'clock', 4, 4)] }]);
  const ask = (id: string) => ({ id, session: 'claude:9', project: 'web', tool: 'AskUserQuestion', text: '', cut: false, always: '', since: Date.now(), questions: [{ question: '¿Cuál?', header: 'Color', multi: false, options: [{ label: 'Azul', about: '' }, { label: 'Verde', about: '' }] }] });
  const state = (permissions: object[]) => ({ on: { claude: true, codex: false, copilot: false, github: false, chat: true, tasks: true }, claude: null, sessions: [], permissions });
  const banner = "document.querySelector('.strip .open')", tap = async (css: string) => { const [l, t, , b] = await box(css); await p.touch('touchStart', l + 15, (t + b) / 2); await p.touch('touchEnd'); };
  try {
    pc.tells('ai', state([ask('q-1')])); await until(banner); await p.wait(400); await shot('banner');
    await tap('.strip .open'); await until(`!${banner}`); await until("document.querySelector('[aria-modal=true]')");
    await p.wait(2300);
    assert.equal(await p.run(`!!${banner}`), false, 'still waiting for an answer, but already seen');
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await p.wait(300);
    // Another question is another banner; opened from its notification, it needs none.
    pc.tells('ai', state([ask('q-1'), ask('q-2')])); await until(banner);
    await p.run("dispatchEvent(new CustomEvent('ai-open',{detail:{view:'ask',id:'q-2'}}))"); await until(`!${banner}`);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('notices and banners fade even with less motion, leave by themselves one by one, and one closed stays closed after opening the panel again', { skip, timeout: 90_000 * patience }, async () => {
  const { pc, p, until, box, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('a', 'clock', 4, 4)] }]);
  const less = () => p.run("(()=>{const m=matchMedia.bind(window);window.matchMedia=(q)=>q.includes('reduced-motion')?{matches:true,addEventListener(){},removeEventListener(){}}:m(q)})()");
  const tap = async (css: string) => { const [l, t, , b] = await box(css); await p.touch('touchStart', l + 15, (t + b) / 2); await p.touch('touchEnd'); };
  /** How many different half-seen moments it went through while leaving. */
  const watch = (css: string) => p.run(`(()=>{window.half=new Set();const f=()=>{const e=document.querySelector('${css}');if(e){const o=Number(getComputedStyle(e).opacity);if(o>.05&&o<.95)half.add(o.toFixed(2))}requestAnimationFrame(f)};f()})()`);
  const half = () => p.run<number>('half.size');
  const notice = (id: string) => pc.tells('notice', { id, app: 'Chat', who: `Persona ${id}`, text: 'Inventado', time: Date.now(), reply: false });
  const words = () => p.run<string>("document.querySelector('.strip .words')?.textContent??''");
  const session = (id: string, state: string) => ({ id, tool: 'claude', project: id, state, since: Date.now() });
  const ai = (sessions: object[], percent = 10) => ({ on: { claude: true, codex: false, copilot: false, github: false, chat: true, tasks: true }, claude: { quotas: [{ label: 'week', percent, resets: null }] }, sessions, permissions: [] });
  try {
    await less(); notice('n1'); await until("document.querySelector('.notice')"); await p.wait(500);
    await watch('.notice'); await tap('.notice .body'); await until("!document.querySelector('.notice')");
    assert.ok(await half() >= 3, 'the notice fades');

    // Others that keep arriving do not make the first one stay; and two that end together are told one after the other.
    pc.tells('ai', ai([session('uno', 'working'), session('dos', 'working')])); await p.wait(1500);
    pc.tells('ai', ai([session('uno', 'done'), session('dos', 'done')]));
    notice('m1'); await until("document.querySelector('.strip')"); const first = await words(), began = Date.now();
    // The moment between the two is short: the page itself notes it, since asking from outside can miss it.
    await p.run("(()=>{window.gap=0;new MutationObserver(()=>{if(!gap&&!document.querySelector('.strip'))gap=Date.now()}).observe(document.body,{childList:true,subtree:true})})()");
    await p.wait(5000); notice('m2'); await p.wait(5000); notice('m3');
    await until('gap'); assert.ok(await p.run<number>('gap') - began > 9000);
    await until("document.querySelector('.strip')"); assert.notEqual(await words(), first);
    await p.wait(Math.max(0, 16_500 - (Date.now() - began)));
    assert.equal(await p.run("[...document.querySelectorAll('.notice b')].some(b=>b.textContent.includes('m1'))"), false, 'the first one left at its time');
    await watch('.strip'); await tap('.strip .open'); await until("!document.querySelector('.strip')"); assert.ok(await half() >= 3, 'the banner fades');
    await p.wait(1500); assert.equal(await words(), '');

    // The limit goes on, but it was already closed: opening the panel again does not bring it back.
    pc.tells('ai', ai([], 85)); await until("document.querySelector('.strip')"); await p.wait(400);
    await tap('.strip .words'); await until("!document.querySelector('.strip')");
    await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
    pc.tells('ai', ai([], 86)); await p.wait(2500); assert.equal(await words(), '');
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('a widget is pulled by any side or corner, moves by its middle, and shows its four corners', { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, box, slide, shot, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('b', 'vitals', 3, 2, { at: { x: 2, y: 1, s: 0, r: 4 } })] }]);
  const cell = '.editor [data-id=b]', where = () => p.run<string>(`(()=>{const s=document.querySelector('${cell}').style;return s.gridColumn+' '+s.gridRow})()`);
  try {
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until(`document.querySelector('${cell}')`); await p.wait(500);
    const start = await where(), [c, cs, r, rs] = start.match(/\d+/g)!.map(Number);
    const tap = async () => { const [l, t, rr, b] = await box(cell); await p.touch('touchStart', (l + rr) / 2, (t + b) / 2); await p.touch('touchEnd'); await p.wait(300); };
    await tap();
    const sx = (await box(cell)).reduce((a, v, i) => a + [-v, 0, v, 0][i], 0) / cs, sy = (await box(cell)).reduce((a, v, i) => a + [0, -v, 0, v][i], 0) / rs;
    const undo = async () => { await p.run("document.querySelector('.edits .x')?.click()"); await p.wait(200); await p.run("[...document.querySelectorAll('.editor header .act')].find(b=>b.textContent.includes('Deshacer')).click()"); await p.wait(400); };
    for (const way of ['w', 'e', 'n', 's', 'nw', 'se', 'ne', 'sw']) {
      const [l, t, rr, b] = await box(cell), h = way.includes('w') ? -1 : way.includes('e') ? 1 : 0, v = way.includes('n') ? -1 : way.includes('s') ? 1 : 0;
      const a: [number, number] = [h < 0 ? l + 5 : h ? rr - 5 : (l + rr) / 2, v < 0 ? t + 5 : v ? b - 5 : (t + b) / 2];
      await p.touch('touchStart', ...a); await slide(a, [a[0] + h * sx * .95, a[1] + v * sy * .95]); await p.wait(120);
      if (way === 'nw') await shot('edge');
      assert.match(await p.run<string>("document.querySelector('.measure').textContent"), new RegExp(`${cs + Math.abs(h)} × ${rs + Math.abs(v)}`));
      await p.touch('touchEnd'); await p.wait(350);
      assert.equal(await where(), `${c - (h < 0 ? 1 : 0)} / span ${cs + Math.abs(h)} ${r - (v < 0 ? 1 : 0)} / span ${rs + Math.abs(v)}`, way);
      await undo(); assert.equal(await where(), start, `undo ${way}`);
      if (!(await p.run("!!document.querySelector('.editor .cell.on')"))) await tap();
    }
    const [l, t, rr, b] = await box(cell), m: [number, number] = [(l + rr) / 2, (t + b) / 2];
    await p.touch('touchStart', ...m); await p.wait(330); await slide(m, [m[0] - sx, m[1]]); await p.wait(150); await p.touch('touchEnd'); await p.wait(400);
    assert.equal(await where(), `${c - 1} / span ${cs} ${r} / span ${rs}`);
    assert.equal(await p.run("document.querySelectorAll('.editor .cell.on .edge').length"), 4);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('held over another group a button goes into it, and is left where it is wanted', { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, box, slide, shot, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('a', 'buttons', 8, 4)] }]);
  const names = () => p.run<string[]>("[...document.querySelectorAll('.keys [data-sort]')].map(x=>x.dataset.sort)"), now = () => p.run<string>("document.querySelector('.tabs [aria-pressed=true]').dataset.sort");
  try {
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'buttons'}))"); await until("document.querySelector('.keys [data-sort]')"); await p.wait(500);
    const before = await names(), [l, t, r, b] = await box('.keys [data-sort]'), a: [number, number] = [(l + r) / 2, (t + b) / 2];
    const [tl, tt, tr, tb] = await box('.tabs [data-into]'), tab: [number, number] = [(tl + tr) / 2, (tt + tb) / 2], into = await p.run<string>("document.querySelector('.tabs [data-into]').dataset.sort");
    // Timed in the page: how long one more step of the test takes depends on the computer.
    await p.run(`(()=>{const tab=document.querySelector('.tabs [data-sort="${into}"]');window.held=[0,0];
      addEventListener('pointermove',(e)=>{const r=tab.getBoundingClientRect();if(!held[0]&&e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom)held[0]=performance.now()},true);
      new MutationObserver(()=>{held[1]||=performance.now()}).observe(tab,{attributes:true,attributeFilter:['aria-pressed']})})()`);
    await p.touch('touchStart', ...a); await p.wait(330); await slide(a, tab); await p.wait(200); await shot('group-1');
    await until('held[1]'); await p.wait(200);
    const held = await p.run<number>('held[0]?held[1]-held[0]:0');
    assert.ok(held > 500, `too soon: ${held} ms`);
    assert.equal(await now(), into);
    const there = await names();
    assert.equal(there.at(-1), before[0]);
    // On to the second place, without having let go.
    const [l2, t2, r2, b2] = await box(`.keys [data-sort="${there[1]}"]`), to: [number, number] = [(l2 + r2) / 2, (t2 + b2) / 2];
    await slide(tab, to); await p.wait(400); await shot('group-2');
    await p.touch('touchEnd'); await p.wait(500); await shot('group-3');
    assert.equal((await names()).indexOf(before[0]), 1);
    await p.run("document.querySelector('.undo button').click()"); await p.wait(400);
    assert.deepEqual(await names(), before);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('the music has eight pictures and the weather opens its landscape', { skip, timeout: 60_000 * patience }, async () => {
  const looks = ['', 'columns', 'mirror', 'wave', 'filled', 'round', 'dots', 'cover'] as const;
  const { p, until, box, shot, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [...looks.map((look, i) => w(`v${i}`, 'visualizer', 2, 2, { look }))] }, { id: 'two', name: 'Dos', fine: true, tablet: [], phone: [w('c', 'weather', 4, 4), w('d', 'weather', 1, 1)] }]);
  try {
    await until("document.querySelectorAll('.viz canvas').length===8"); await p.wait(2500); await shot('eq');
    const pictures = await p.run<string[]>("[...document.querySelectorAll('.viz canvas')].map(c=>c.toDataURL())");
    assert.equal(new Set(pictures).size, 8);
    for (const x of pictures) assert.ok(x.length > 1500, 'empty');
    await p.run("document.querySelector('[data-type=weather]').scrollIntoView({behavior:'instant',inline:'start'})"); await p.wait(700);
    const [l, t, r, b] = await box('[data-type=weather]');
    await p.touch('touchStart', (l + r) / 2, (t + b) / 2); await p.touch('touchEnd'); await until("document.querySelector('.pop .scene')");
    const text = await p.run<string>("document.querySelector('.pop').innerText");
    for (const x of ['Madrid', 'Sensación 20°', 'Humedad', '58 %', '12 km/h', 'UV', 'moderado', 'Ahora']) assert.ok(text.includes(x), x);
    await p.run("document.querySelector('.pop .close').click()"); await p.wait(300);
    await p.run("document.querySelector('[data-mini=weather] button').click()"); await p.wait(400);
    assert.ok(await p.run("!!document.querySelector('.pop .scene')"));
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

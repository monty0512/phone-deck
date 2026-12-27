/** The knob turned with a finger, whatever it controls; and the pages put in order by holding one in the bar below. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { allPages, defaultPages, place, type Page } from '../shared/layout.ts';
import { appOf, appSource, turned } from '../web/src/knob.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
/** Everything the page sends, kept in the page. */
const spy = "window.sent=[];window.going=0;{const f=window.fetch;window.fetch=(u,o)=>{if(o&&o.method&&o.method!=='GET'){window.sent.push([String(u),JSON.parse(o.body||'{}')]);window.going++;return f(u,o).finally(()=>{window.going--})}return f(u,o)}};";

test('how far it turns, and what it controls', () => {
  assert.equal(turned(50, 0, 27), 60); assert.equal(turned(50, 170, -163), 60, 'across half a turn'); assert.equal(turned(50, -170, 163), 40);
  assert.equal(turned(98, 0, 90), 100); assert.equal(turned(2, 0, -90), 0);
  assert.deepEqual(appOf(appSource('C:\\a.exe', 'Mi app')), { id: 'C:\\a.exe', name: 'Mi app' });
  assert.equal(appOf('mic'), null); assert.equal(appOf(''), null); assert.ok(appSource('x'.repeat(150), 'y'.repeat(150)).length <= 200);
});

async function panel(pages: Page[], size: [number, number], first = '') {
  const pc = await demo(), p = await openPage(`try{localStorage.guide='1';localStorage.tips='off'}catch{};${spy}${first}`);
  pc.show(pages); pc.hears(() => true);
  await p.size(...size); await p.open(pc.url);
  const until = async (what: string) => { for (let i = 0; i < 100 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await until("document.querySelector('.pager article.cell')"); await p.wait(500);
  // One request goes after another: a slow computer is still sending them when the finger has gone.
  const quiet = async () => { for (let n = -1, same = 0; same < 4;) { await p.wait(100); const now = await p.run<number>('window.sent.length+window.going*1000'); same = now === n && now < 1000 ? same + 1 : 0; n = now; } };
  return { pc, p, until, sent: async () => { await quiet(); return p.run<[string, Record<string, unknown>][]>('window.sent.filter(x=>/audio|screens|order/.test(x[0]))'); }, clear: async () => { await quiet(); await p.run('void(window.sent=[])'); },
    shot: async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); }, stop: async () => { await p.stop(); pc.stop(); } };
}
const knob = (id: string, source: string, w = 2, h = 2) => ({ ...place(id, 'knob', w, w), h, source });

for (const size of [[800, 360], [360, 740]] as [number, number][]) test(`turned with a finger, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const phone = [knob('a', '', 2, 2), knob('b', appSource('spotify', 'Spotify')), knob('c', 'mic', 1, 1), knob('d', 'light', 1, 1), knob('e', appSource('nope', 'Otra app'), 2, 1), knob('f', '', 2, 1)];
  const { p, until, sent, clear, shot, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, phone, tablet: [] }], size);
  const dial = (i: number) => `document.querySelectorAll('.pager [role=slider]')[${i}]`, now = (i: number) => p.run<number>(`Number(${dial(i)}.getAttribute('aria-valuenow'))`);
  const at = (i: number) => p.run<[number, number, number]>(`(()=>{const r=${dial(i)}.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.width/2]})()`);
  const turn = async (i: number, from: number, by: number) => {
    const [x, y, r] = await at(i), go = (a: number) => [x + r * .8 * Math.cos(a * Math.PI / 180), y + r * .8 * Math.sin(a * Math.PI / 180)] as const;
    await p.touch('touchStart', ...go(from)); await p.wait(60);
    const still = await now(i);
    for (let n = 1; n <= 12; n++) { await p.touch('touchMove', ...go(from + by * n / 12)); await p.wait(16); }
    await p.wait(60); await p.touch('touchEnd'); await p.wait(80);
    return still;
  };
  try {
    await until(`${dial(3)}.getAttribute('aria-valuenow')==='70'`); await shot('knob');
    assert.deepEqual([await now(0), await now(1), await now(2)], [64, 55, 80]);
    // Touched far from where it is, it stays; then it turns as much as the finger.
    const still = await p.run<number>("document.querySelector('.pager').scrollLeft");
    assert.equal(await turn(0, 80, -54), 64); let v = await now(0); assert.ok(Math.abs(v - 44) <= 2, `64 - 20 = ${v}`);
    let all = await sent(); assert.ok(all.every(([u, b]) => u === '/api/audio' && b.target === 'master')); assert.equal(all.at(-1)![1].volume, v);
    assert.equal(await p.run("document.querySelector('.pager').scrollLeft"), still, 'the panel stays'); assert.equal(await p.run("!!document.querySelector('.editor')"), false);
    await clear(); await turn(1, 0, 60); v = await now(1); assert.ok(Math.abs(v - 77) <= 2, `55 + 22 = ${v}`); assert.deepEqual((await sent()).at(-1), ['/api/audio', { target: 'app:spotify', volume: v }]);
    // The middle silences and brings it back; the edge alone does nothing.
    await clear(); const [x, y, r] = await at(0), tap = async (tx: number, ty: number) => { await p.touch('touchStart', tx, ty); await p.wait(40); await p.touch('touchEnd'); await p.wait(150); };
    await tap(x + r * .85, y); assert.deepEqual(await sent(), []);
    await tap(x, y); assert.deepEqual(await sent(), [['/api/audio', { target: 'master', muted: true }]]); assert.equal(await p.run(`${dial(0)}.closest('.knob').classList.contains('muted')`), true); await shot('knob-muted');
    await tap(x, y); assert.deepEqual((await sent()).at(-1), ['/api/audio', { target: 'master', muted: false }]);
    // The sample's microphone is muted: turning it is asking to hear it.
    await clear(); await turn(2, 0, -40); all = await sent(); assert.deepEqual(all[0], ['/api/audio', { target: 'mic', muted: false }]); assert.equal(all.at(-1)![1].target, 'mic');
    await clear(); await turn(3, 0, 40); all = await sent(); assert.ok(all.length && all.every(([u, b]) => u === '/api/screens' && b.id === 'a')); assert.equal(all.at(-1)![1].brightness, await now(3));
    { const [lx, ly] = await at(3); await clear(); await tap(lx, ly); assert.deepEqual(await sent(), [], 'brightness is not silenced'); }
    // An app that plays nothing says so and sends nothing.
    assert.equal(await p.run(`${dial(4)}.getAttribute('aria-valuetext')`), 'No suena ahora'); await turn(4, 0, 60); assert.deepEqual(await sent(), []);
    // With keys.
    await clear(); v = await now(1); await p.run(`${dial(1)}.focus()`); for (const key of ['ArrowRight', 'ArrowDown', 'Enter']) await p.run(`${dial(1)}.dispatchEvent(new KeyboardEvent('keydown',{key:'${key}',bubbles:true,cancelable:true}))`);
    await p.wait(200); all = await sent(); assert.deepEqual(all.filter(([, b]) => 'muted' in b).map(([, b]) => b), [{ target: 'app:spotify', muted: true }]); assert.ok(all.some(([, b]) => b.volume === v), 'two up and two down');
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('what it controls is chosen while editing', { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, shot, stop } = await panel([{ id: 'one', name: 'Uno', fine: true, phone: [knob('a', '')], tablet: [] }], [800, 360]);
  try {
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until("document.querySelector('.editor .screens .cell')"); await p.wait(400);
    const [x, y] = await p.run<number[]>("(()=>{const r=document.querySelector('.editor .screens .cell').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    await p.touch('touchStart', x, y); await p.wait(50); await p.touch('touchEnd'); await p.wait(500);
    // The part of the widget's window about what it shows.
    if (!await p.run("!!document.querySelector('.content .ticks')")) { await p.run("[...document.querySelectorAll('.editor button')].find(b=>/Personalizar/.test(b.textContent+b.ariaLabel))?.click()"); }
    await until("document.querySelector('.pop [data-tab=told]')"); await p.run("document.querySelector('.pop [data-tab=told]').click()"); await until("document.querySelector('.content .ticks')"); await p.wait(300); await shot('knob-edit');
    assert.deepEqual(await p.run("[...document.querySelectorAll('.content .ticks button')].map(b=>b.textContent)"), ['Volumen general', 'Micrófono', 'Brillo', 'Spotify', 'Google Chrome', 'Discord', 'Juego']);
    await p.run("[...document.querySelectorAll('.content .ticks button')][3].click()"); await p.wait(200);
    assert.equal(await p.run("document.querySelector('.content .ticks [aria-pressed=true]').textContent"), 'Spotify');
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

const names = "[...document.querySelectorAll('nav button')].map(b=>b.getAttribute('aria-label'))";
const middle = (i: number) => `(()=>{const r=document.querySelectorAll('nav button')[${i}].getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`;

for (const size of [[800, 360], [360, 740]] as [number, number][]) test(`holding a page below puts it elsewhere, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, sent, shot, stop } = await panel(defaultPages(), size);
  const go = async (x: number, tx: number, y: number) => { for (let i = 1; i <= 10; i++) { await p.touch('touchMove', x + (tx - x) * i / 10, y); await p.wait(16); } };
  try {
    const was = await p.run<string[]>(names), here = await p.run<string>("document.querySelector('nav [aria-current]').getAttribute('aria-label')");
    // A quick slide runs through them, and nothing changes place.
    let [x, y] = await p.run<number[]>(middle(1)); await p.touch('touchStart', x, y); await go(x, x + 90, y); await p.touch('touchEnd'); await p.wait(500);
    assert.deepEqual(await p.run(names), was); assert.notEqual(await p.run("document.querySelector('nav [aria-current]').getAttribute('aria-label')"), here); assert.deepEqual(await sent(), []);
    // Held: it comes loose with its name, and there is a place waiting for it.
    [x, y] = await p.run<number[]>(middle(5)); await p.touch('touchStart', x, y); await until("document.querySelector('nav .gap')"); await p.wait(150); assert.equal(await p.run("document.querySelector('nav .bubble').textContent"), was[5]);
    const slot = await p.run<number>("document.querySelector('nav .gap').offsetWidth"); await go(x, x - slot * 3, y); await p.wait(200); await shot('order');
    // Near a border it goes faster than the finger: where the gap is, is where it goes.
    const gap = await p.run<number>("(()=>{const g=document.querySelector('nav .gap').getBoundingClientRect(),c=g.left+g.width/2;return [...document.querySelectorAll('nav button:not(.held)')].filter(b=>{const r=b.getBoundingClientRect();return r.left+r.width/2<c}).length})()"); assert.ok(gap <= 2, `${gap}`);
    await p.touch('touchEnd'); await until("window.sent.some(x=>x[0]==='/api/order')"); await p.wait(400);
    const want = [...was]; want.splice(gap, 0, ...want.splice(5, 1));
    assert.deepEqual(await p.run(names), want); await shot('ordered');
    assert.equal((await sent()).length, 1); assert.equal(((await sent())[0][1].pages as string[]).length, was.length);
    assert.equal(await p.run("!!document.querySelector('nav .gap')"), false);
    // Held and left where it was: nothing to keep, and no page is opened.
    const now = await p.run("document.querySelector('nav [aria-current]').getAttribute('aria-label')");
    [x, y] = await p.run<number[]>(middle(6)); await p.touch('touchStart', x, y); await until("document.querySelector('nav .gap')"); await p.wait(150); await p.touch('touchEnd'); await p.wait(400);
    assert.equal((await sent()).length, 1); assert.equal(await p.run("document.querySelector('nav [aria-current]').getAttribute('aria-label')"), now); assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('with the panel locked nothing moves; with many pages they all show while one is held', { skip, timeout: 60_000 * patience }, async () => {
  const many: Page[] = Array.from({ length: 22 }, (_, i) => ({ ...allPages()[i % 8], id: `p${i}`, name: `Hoja ${i + 1}` }));
  const locked = await panel(defaultPages(), [800, 360], 'window.PhoneDeckApp={lock(){},locked:()=>true};');
  try {
    const { p } = locked, was = await p.run(names), [x, y] = await p.run<number[]>(middle(3));
    await p.touch('touchStart', x, y); await p.wait(600); assert.equal(await p.run("!!document.querySelector('nav .gap')"), false);
    for (let i = 1; i <= 8; i++) await p.touch('touchMove', x + i * 12, y); await p.touch('touchEnd'); await p.wait(300);
    assert.deepEqual(await p.run(names), was); assert.deepEqual(await locked.sent(), []);
  } finally { await locked.stop(); }
  const { p, until, shot, stop } = await panel(many, [360, 740]);
  try {
    const hidden = "[...document.querySelectorAll('nav button')].filter(b=>getComputedStyle(b).opacity<.05||getComputedStyle(b).visibility==='hidden').length";
    assert.ok(await p.run<number>(hidden) > 3);
    const [x, y] = await p.run<number[]>(middle(1)); await p.touch('touchStart', x, y); await until("document.querySelector('nav .gap')"); await p.wait(150);
    await p.wait(300); assert.equal(await p.run(hidden), 0);
    assert.equal(await p.run("[...document.querySelectorAll('nav button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1})"), true);
    for (let i = 1; i <= 10; i++) { await p.touch('touchMove', x + (355 - x) * i / 10, y); await p.wait(16); } await p.wait(200); await shot('order-many');
    assert.equal(await p.run("(()=>{const r=document.querySelector('nav .bubble').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()"), true, 'its name is whole');
    assert.ok(await p.run<number>("Math.abs(document.querySelector('nav .gap').getBoundingClientRect().right-document.querySelector('nav .row').getBoundingClientRect().right)") < 2, 'the place waiting is the last one');
    await p.touch('touchEnd'); await until("window.sent.some(x=>x[0]==='/api/order')"); await p.wait(300);
    assert.equal((await p.run<string[]>(names)).at(-1), 'Hoja 2'); assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('a section always stops whole in its place, however it is reached', { skip, timeout: 60_000 * patience }, async () => {
  const { p, stop } = await panel(defaultPages(), [853, 390]);
  const off = () => p.run<number>("(()=>{const g=document.querySelector('.pager'),x=g.scrollLeft/g.clientWidth;return Math.abs(x-Math.round(x))*g.clientWidth})()");
  try {
    for (const i of [1, 0, 2, 6, 0, 3]) { await p.run(`document.querySelectorAll('nav .row button')[${i}].click()`); await p.wait(1300); assert.ok(await off() < 1, `${i}: ${await off()} px away`); }
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

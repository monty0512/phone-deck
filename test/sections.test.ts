/** Sections: made from nothing or ready, cut in two, put in order and gone through while editing, on the phone and in the settings of the PC. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { defaults } from '../agent/config.ts';
import { readPages } from '../agent/pages.ts';
import { place, type Page, type Placed, type WidgetType } from '../shared/layout.ts';
import { shapeOf } from '../web/src/layout.ts';
import { drawn, nextName, splitPage } from '../web/src/screens.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const w = (id: string, type: WidgetType, wide: number, h: number, more: Partial<Placed> = {}): Placed => ({ ...place(id, type, wide, wide), w: wide, h, ...more });
const pages = (): Page[] => [
  { id: 'one', name: 'Uno', fine: true, tablet: [w('t', 'clock', 4, 4)], phone: [w('a', 'vitals', 8, 4), w('b', 'clock', 8, 4), w('c', 'note', 8, 4)] },
  { id: 'two', name: 'Dos', fine: true, tablet: [], phone: [w('m', 'media', 8, 4)] }, { id: 'three', name: 'Tres', fine: true, tablet: [], phone: [w('n', 'weather', 8, 4)] }];

test('a section is cut from a screen on; the other kind of device keeps its own', () => {
  const shape = shapeOf('phone', false, [8, 4, 4, 8]), ids = (p: Page) => drawn(p.phone, shape, 4).map((o) => o.spots.map((x) => x.w.id).join());
  const next = splitPage(pages(), 'one', 'phone', shape, 4, 1, { id: 'new', name: 'Uno 2' });
  assert.deepEqual(next.map((p) => p.id), ['one', 'new', 'two', 'three']);
  assert.deepEqual([ids(next[0]), ids(next[1])], [['a'], ['b', 'c']]);
  assert.deepEqual(next[1].phone.map((x) => x.at!.s), [0, 1]);
  assert.deepEqual([next[0].tablet.length, next[1].tablet.length], [1, 0]);
  assert.equal(readPages(next).length, 4);
  const same = pages();
  assert.equal(splitPage(same, 'one', 'phone', shape, 4, 3, { id: 'x', name: 'x' }), same);
  assert.equal(splitPage(same, 'one', 'phone', shape, 4, 0, { id: 'x', name: 'x' }), same);
  assert.deepEqual([nextName('Uno', ['Uno']), nextName('Uno', ['Uno', 'Uno 2']), nextName('Uno 2', ['Uno', 'Uno 2'])], ['Uno 2', 'Uno 3', 'Uno 3']);
  assert.ok(nextName('x'.repeat(30), []).length <= 30);
  // An icon is kept; one this version does not know is only left out.
  assert.equal(readPages([{ ...pages()[0], icon: 'plane' }])[0].icon, 'plane');
  assert.equal('icon' in readPages([{ ...pages()[0], icon: 'later' }])[0], false);
});

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`sections while editing on the device, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), tablet = size[0] > 1000;
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/sec-${name}-${size[0]}.png`, await p.picture()); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(550); };
  const names = () => p.run<string[]>("[...document.querySelectorAll('.editor nav .row button')].map(b=>b.getAttribute('aria-label').replace('Opciones de ',''))");
  const now = () => p.run<string>("document.querySelector('.editor nav .row [aria-current]').getAttribute('aria-label').replace('Opciones de ','')");
  /** The screen slides there: on a slow machine it takes longer. */
  const arrives = async (name: string) => { for (let i = 0; i < 60 && (await now()) !== name; i++) await p.wait(80); assert.equal(await now(), name); await p.wait(120); };
  /** Everything there is to touch, whole on the screen and not one over another. */
  const whole = async (where: string) => assert.deepEqual(await p.run(`(()=>{const all=[...document.querySelectorAll('.editor header button,.editor .plus,.editor nav [aria-current],.pop button:not(.icons *),.pop input')].filter(b=>b.offsetParent).map(b=>[b.textContent.trim()||b.ariaLabel,b.getBoundingClientRect()]);const out=all.filter(([,r])=>r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1).map(([n])=>n);const top=all.filter(([,r])=>r.top<50);top.forEach(([n,a],i)=>top.slice(i+1).forEach(([m,b])=>{if(a.left<b.right-1&&b.left<a.right-1&&!document.querySelector('.pop'))out.push(n+' over '+m)}));return out})()`), [], where);
  try {
    pc.show(tablet ? pages().map((x) => ({ ...x, tablet: x.phone, phone: [] })) : pages()); await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until("document.querySelector('.editor nav .plus')"); await p.wait(500); await shot('start'); await whole('start');
    assert.deepEqual(await names(), ['Uno', 'Dos', 'Tres']);
    // By its icon, and with the arrows screen by screen; after the last comes the first.
    assert.equal(await p.run("!!document.querySelector('.editor .turn.left')"), true);
    await click('.editor nav .row button:nth-child(3)'); await arrives('Tres'); assert.equal(await p.run("!!document.querySelector('.editor .turn.right')"), true);
    await click('.editor .turn.left'); await arrives('Dos'); await click('.editor .turn.left'); await arrives('Uno');
    // One screen of several becomes a section of its own.
    const many = await p.run<number>("document.querySelectorAll('.editor .screens>section').length") - 2;
    if (many > 1) {
      await click('.editor nav [aria-current]'); await until("document.querySelector('.pop [data-split]')"); await shot('menu'); await whole('menu');
      await click('.pop [data-split]'); assert.deepEqual(await names(), ['Uno', 'Uno 2', 'Dos', 'Tres']); await arrives('Uno 2');
      await p.run("(()=>{const i=document.querySelector('.pop input');i.value='Reloj';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await click('.pop [data-icon=plane]'); await shot('named'); await click('.pop .close');
      await arrives('Reloj');
      for (let i = 0; i < 3; i++) await click('.editor .back-one');
      assert.deepEqual(await names(), ['Uno', 'Dos', 'Tres']);
    }
    // From nothing: it waits, empty, for its first widget.
    await click('.editor .plus'); await until("document.querySelector('.pop .ways')"); await shot('add'); await whole('add'); assert.equal(await p.run("document.querySelectorAll('.pop .ways button').length"), 2);
    await click('.pop [data-way=section]'); await until("document.querySelector('.pop .starts')"); await click('.pop [data-way=music]'); await shot('new-music'); await whole('new-music'); await click('.pop [data-way=copy]'); await shot('new-copy'); await whole('new-copy'); await click('.pop [data-way=blank]'); await click('.pop .face'); await p.run("(()=>{const i=document.querySelector('.pop input');i.value='Mía';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await shot('new'); await whole('new'); await click('.pop [data-done]');
    // Its name and icon, and then every place there is, to be touched.
    assert.ok(await p.run<number>("document.querySelectorAll('.editor .screens>section:last-child button.hole').length") >= 24); await shot('squares');
    await arrives('Mía'); await click('.editor nav .row button:first-child'); assert.deepEqual(await names(), ['Uno', 'Dos', 'Tres', 'Mía']); await click('.editor nav .row button:last-of-type');
    await click('.editor .plus'); await click('.pop [data-way=widget]'); await until("document.querySelector('.pop .offer .show')"); await click('.pop .offer .show'); if (await p.run("!!document.querySelector('.pop .close')")) await click('.pop .close');
    assert.equal(await p.run("document.querySelectorAll('.editor .screens>section:last-child article').length"), 1); await click('.edits .x');
    // A ready one.
    await click('.editor .plus'); await click('.pop [data-way=section]'); await click('.pop [data-way=ready]'); await click('.pop [data-ready=pg_sound]'); await click('.pop .head .pill'); await click('.pop .step'); await click('.pop .close');
    await arrives('Sonido'); await shot('ready');
    // Held, an icon goes to another place; and the menu takes a section away.
    const at = (n: number) => p.run<[number, number]>(`(()=>{const r=document.querySelector('.editor nav .row button:nth-child(${n})').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
    /** Once the row turns no more, to take one where it is. */
    const rest = async () => { const spots = () => p.run<string>("[...document.querySelectorAll('.editor nav .row button')].map(b=>Math.round(b.getBoundingClientRect().left)).join()"); for (let i = 0, a = ''; i < 40; i++) { const b = await spots(); if (a === b) return; a = b; await p.wait(120); } };
    await rest();
    const [x, y] = await at(1);
    // Until the place waiting for it is the second.
    const before = () => p.run<number>("(()=>{const g=document.querySelector('.editor nav .gap').getBoundingClientRect(),c=g.left+g.width/2;return [...document.querySelectorAll('.editor nav .row button:not(.held)')].filter(b=>{const r=b.getBoundingClientRect();return r.left+r.width/2<c}).length})()");
    await p.touch('touchStart', x, y); await until("document.querySelector('.editor nav .gap')"); await p.wait(300); for (let i = 1; i <= 20 && await before() < 1; i++) { await p.touch('touchMove', x + i * 6, y); await p.wait(150); } await shot('order'); await p.touch('touchEnd'); await p.wait(500);
    assert.deepEqual((await names()).slice(0, 2), ['Dos', 'Uno']);
    await rest();
    const [cx, cy] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.editor nav [aria-current]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    // Up to the middle of the screen, the bin takes it whole.
    const was = await names(); await p.touch('touchStart', cx, cy); await until("document.querySelector('.editor nav .gap')"); await p.wait(100); for (let i = 1; i <= 8; i++) { await p.touch('touchMove', cx + (size[0] / 2 - cx) * i / 8, cy + (size[1] * .42 - cy) * i / 8); await p.wait(20); } await shot('bin'); await p.touch('touchEnd'); await p.wait(400);
    assert.equal((await names()).length, was.length - 1); await click('.undo button'); assert.deepEqual(await names(), was); await rest();
    await p.touch('touchStart', cx, cy); await p.wait(40); await p.touch('touchEnd'); await click('.pop [data-drop]'); assert.deepEqual(await names(), ['Dos', 'Uno', 'Tres', 'Mía']);
    await click('.editor header > .soft'); await until("document.querySelector('.editor header .hint')"); await shot('leaving'); await whole('leaving');
    await click('.editor header .go'); await until("!document.querySelector('.editor')");
    const sent = JSON.parse(pc.asked.findLast((a) => a.startsWith('PUT /api/edit/pages'))!.slice('PUT /api/edit/pages '.length)) as Page[];
    assert.deepEqual(sent.map((q) => q.name), ['Dos', 'Uno', 'Tres', 'Mía']); readPages(sent);
    // One made in the list of sections goes on to its places too.
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'pages'}))"); await click('.sheet .foot > .soft'); await click('.pop [data-way=blank]'); const puts = () => pc.asked.filter((x) => x.startsWith('PUT /api/edit/pages')), had = puts().length; await click('.pop [data-done]');
    for (let i = 0; i < 30 && puts().length === had; i++) await p.wait(50);
    pc.show(JSON.parse(puts().at(-1)!.slice('PUT /api/edit/pages '.length))); await until("document.querySelector('.editor .screens>section:last-child button.hole')"); await p.wait(400); await arrives('Sección nueva'); await shot('from-list');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

for (const size of [[1366, 720], [1920, 950]] as [number, number][]) test(`sections in the settings of the PC, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage('');
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/pc-${name}-${size[0]}.png`, await p.picture()); };
  const names = () => p.run<string[]>("[...document.querySelectorAll('.frame nav .row button')].map(b=>b.getAttribute('aria-label').replace('Opciones de ',''))");
  const mouse = (type: string, x: number, y: number) => p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const middle = (css: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  /** The phone's place on the page: the same whatever is open. */
  const where = () => p.run<string>("(()=>{const r=document.querySelector('.frame').getBoundingClientRect();return [r.left,r.top+scrollY,r.width,r.height,document.documentElement.scrollHeight].map(Math.round).join()})()");
  let still = '';
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(300); assert.equal(await where(), still, css); };
  const drag = async (a: [number, number], ways: [number, number, number?][], name = '') => { await mouse('mousePressed', ...a); let from = a; for (const [x, y, rest = 0] of ways) { for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', from[0] + (x - from[0]) * i / 8, from[1] + (y - from[1]) * i / 8); await p.wait(20); } from = [x, y]; await p.wait(rest); } if (name) await shot(name); await mouse('mouseReleased', ...from); await p.wait(400); };
  try {
    pc.sets({ lang: 'es', theme: 'midnight' }); pc.online((url) => (url.includes('api.github.com') ? { body: JSON.stringify({ tag_name: 'v9.1.0', body: '## Novedades\n- **Algo nuevo:** así es' }), head: { 'X-Status': '200' } } : undefined));
    const kept = pc.admin({ pages: pages(), phone: 'MI-PC', screen: { long: 851, short: 393, cells: [8, 4, 4, 8] }, design: '', designs: [] }, defaults().control);
    await p.size(...size); await p.open(pc.url.replace('/panel', '/settings')); await until("document.querySelector('.frame [data-cell=a]')"); await p.wait(500); still = await where(); await shot('start');
    assert.equal(await p.run("[...document.querySelectorAll('.options button')].some(b=>/Agregar/.test(b.textContent))"), false, 'one single way to add');
    // The arrows, one screen at a time and then the next section.
    for (const id of ['b', 'c', 'm', 'n']) { await click('.turn[data-turn="1"]'); assert.ok(await p.run(`!!document.querySelector('.frame [data-cell=${id}]')`), id); }
    assert.equal(await p.run("document.querySelectorAll('.frame [data-cell]').length"), 1);
    for (const id of ['m', 'c', 'b']) { await click('.turn[data-turn="-1"]'); assert.ok(await p.run(`!!document.querySelector('.frame [data-cell=${id}]')`), id); }
    // This screen and the one after it, a section of their own.
    await click('.frame nav [aria-current]'); await shot('section'); await click('.options [data-split]'); await until("document.querySelector('.pop .icons')"); assert.deepEqual(await names(), ['Uno', 'Uno 2', 'Dos', 'Tres']); await shot('split');
    await click('.pop [data-icon=plane]'); await click('.pop [data-done]');
    // Pulled with the mouse, an icon changes place on the phone itself.
    const [x, y] = await middle('.frame nav .row button:nth-child(4)'), [tx] = await middle('.frame nav .row button:nth-child(1)');
    await drag([x, y], [[tx, y]], 'order'); assert.deepEqual(await names(), ['Tres', 'Uno', 'Uno 2', 'Dos']); assert.equal(await where(), still, 'order');
    // A widget held over the arrow goes to another screen.
    const last = await middle('.frame nav .row button:nth-child(4)'); await mouse('mousePressed', ...last); await mouse('mouseReleased', ...last); await until("document.querySelector('[data-cell=m]')");
    const from = await middle('[data-cell=m]'), arrow = await middle('.turn[data-turn="1"]');
    await drag(from, [[arrow[0], arrow[1], 650], [from[0], from[1], 200]], 'carry'); assert.equal(await where(), still, 'carry');
    // From nothing and ready.
    await click('.frame .plus'); await until("document.querySelector('.pop .ways')"); await shot('add'); await click('.pop [data-way=section]'); await until("document.querySelector('.pop .starts')"); await click('.pop [data-way=pg_work]'); await shot('new-work'); await click('.pop [data-way=blank]'); await shot('new'); await click('.pop [data-done]'); assert.equal((await names()).at(-1), 'Sección nueva');
    // Then every place there is: one touched opens the window, and what is chosen goes right in it.
    assert.equal(await p.run("document.querySelectorAll('.frame button.hole').length"), 32); await shot('squares'); await click('.frame button.hole:nth-of-type(12)'); await until("document.querySelector('.pop .gallery .show') && document.querySelector('.frame .hole.held-open')"); await shot('fits');
    assert.equal(await p.run("document.querySelectorAll('.frame button.hole').length"), 32); await click('.pop .close'); assert.equal(await p.run("!!document.querySelector('.gallery')"), false);
    await click('.frame button.hole'); await click('.pop .gallery .show'); assert.equal(await p.run("document.querySelectorAll('.frame [data-cell]').length"), 1); await shot('placed');
    // The same window as on the phone.
    await click('.edits .go'); await until("document.querySelector('.pop [data-part=size]')"); await shot('one'); await click('.pop [data-size=large]'); await click('.pop [data-done]'); assert.match(await p.run("document.querySelector('.frame [data-cell]').getAttribute('style')"), /span 4.*span 4/);
    await click('header .round'); assert.doesNotMatch(await p.run("document.querySelector('.frame [data-cell]').getAttribute('style')"), /span 4.*span 4/); 
    await click('.frame nav .row button:nth-child(2)'); const a = await middle('.frame [data-cell=a]'); await mouse('mousePressed', ...a); await mouse('mouseReleased', ...a); await p.wait(200); await click('.edits .go'); await until("document.querySelector('.pop [data-tab=form]')"); await click('.pop [data-tab=form]'); await shot('form'); await click('.pop [data-tab=size]'); await shot('size');
    assert.deepEqual(await p.run("(()=>{const b=document.querySelector('.pop').getBoundingClientRect();return [...document.querySelectorAll('.pop button,.pop .pull')].filter(e=>{const r=e.getBoundingClientRect();return r.left<b.left||r.right>b.right+1||r.bottom>b.bottom+1}).map(e=>e.textContent.trim())})()"), []);
    await click('.pop [data-done]'); await click('.frame nav .row button:last-of-type'); const placed = await middle('.frame [data-cell]'); await mouse('mousePressed', ...placed); await mouse('mouseReleased', ...placed); await p.wait(200);
    // Its bar is the one of a widget: name, main button, copy and way out.
    const bar = () => p.run<string>("JSON.stringify([...document.querySelectorAll('.strip .edits .who,.strip .edits .act.go,.strip .edits .act.x')].map(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return [Math.round(r.height),c.backgroundColor,c.borderRadius,c.fontSize,c.fontWeight,e.classList.contains('who')?0:Math.round(r.width)]}))");
    const ofWidget = await bar(); await click('.edits .x'); await click('.frame nav [aria-current]'); assert.equal(await bar(), ofWidget); await shot('bar');
    await click('[data-section] [data-double]'); assert.equal((await names()).at(-1), 'Sección nueva 2'); assert.equal(await p.run("document.querySelectorAll('.frame [data-cell]').length"), 1);
    await click('[data-section] .go'); await until("document.querySelector('.pop .acts')"); await shot('custom'); await click('.pop [data-drop]'); await click('.back [data-yes]'); assert.deepEqual((await names()).slice(-1), ['Sección nueva']); await click('.frame nav .row button:last-of-type');
    await click('.frame .plus'); await click('.pop [data-way=widget]'); await until("document.querySelector('.pop .offer .show')"); await shot('widgets'); assert.equal(await where(), still);
    // Pulled out of the window it goes where it is left.
    const card = await middle('.pop .offer:nth-child(4) .show'), far = await middle('.frame button.hole:last-of-type'); await drag(card, [[far[0], far[1], 200]], 'bring');
    assert.equal(await p.run("document.querySelectorAll('.frame [data-cell]').length"), 2); assert.equal(await p.run("!!document.querySelector('.gallery')"), false);
    // A section, its icon left in the bin, goes whole; and comes back.
    const all = await names(), icon = await middle('.frame nav .row button:nth-child(1)'); await drag(icon, [[size[0] / 2, size[1] * .42, 100]], 'bin'); assert.deepEqual(await names(), all.slice(1));
    await click('.undo button'); assert.deepEqual(await names(), all); await click('.frame nav .row button:last-of-type');
    await click('.frame .plus'); await click('.pop [data-way=section]'); await click('.pop [data-way=ready]'); await click('.pop [data-ready=pg_sound]'); await click('.pop .head .pill'); await click('.pop .step'); await click('.pop .close'); assert.equal((await names()).at(-1), 'Sonido');
    await p.wait(1500); const saved = kept.pages as Page[]; assert.deepEqual(saved.map((q) => q.name || q.id), ['Tres', 'Uno', 'Uno 2', 'Dos', 'Sección nueva', 'pg_sound']); assert.equal(saved[2].icon, 'plane'); readPages(saved);
    // Whether there is a newer version, from here too.
    await p.run("document.querySelector('header [data-tool]').click()"); await until("document.querySelector('.row.version button')"); await p.run("document.querySelector('.row.version button').click()"); await until("document.querySelector('.row.version .new')"); await shot('version');
    await p.run("document.querySelector('.row.version button').click()"); await until("document.querySelector('.pop li')"); assert.match(await p.run("[...document.querySelectorAll('.pop')].at(-1).textContent"), /celular/); await shot('newer');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

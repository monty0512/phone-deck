/** An app of the PC inside the panel: the part of it that is seen, moved and stretched with the finger, chosen and shown whole. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { carryView, findWindow, fitView, heightOf, isWhole, least, sourceOf, wholeView, zoomView } from '../web/src/appview.ts';
import { browser, openPage } from './browser.ts';
import { built, demo, drawn } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('the part that is seen stays inside the window, and never stretched', () => {
  for (const app of [16 / 9, .6, 1, 3]) for (const box of [.4, 1, 2, 16 / 9]) {
    const all = wholeView(app, box);
    assert.ok(isWhole(all, app, box)); near(Math.max(1 / all.w, 1 / heightOf(all, app, box)), 1);
    for (const v of [{ x: -3, y: -3, w: .3 }, { x: 5, y: 5, w: .3 }, { x: .2, y: .1, w: 9 }, { x: 0, y: 0, w: 0 }]) {
      const f = fitView(v, app, box), h = heightOf(f, app, box);
      assert.ok(f.w >= least - 1e-9 && f.w <= all.w + 1e-9);
      if (f.w <= 1) assert.ok(f.x >= 0 && f.x + f.w <= 1 + 1e-9);
      if (h <= 1) assert.ok(f.y >= 0 && f.y + h <= 1 + 1e-9);
    }
    // What is between the fingers stays there.
    const v = fitView({ x: .3, y: .3, w: .3 }, app, box), z = zoomView(v, 1.5, { x: .5, y: .5 }, app, box);
    near(z.x + z.w / 2, v.x + v.w / 2); near(z.y + heightOf(z, app, box) / 2, v.y + heightOf(v, app, box) / 2);
    // On a screen of another shape nothing of the piece is lost, while it fits.
    for (const to of [.5, 2.2]) { const c = carryView(v, app, box, to); assert.ok(c.w >= v.w - 1e-9 && heightOf(c, app, to) >= Math.min(1, heightOf(v, app, box)) - 1e-6); }
  }
});

test('a widget finds its window again', () => {
  const w = (id: string, exe: string, title: string, min = false) => ({ id, exe, title, app: exe.toUpperCase(), min });
  const list = [w('1', 'notes', 'a', true), w('2', 'notes', 'b'), w('3', 'maps', 'c')], notes = sourceOf(list[0]);
  assert.equal(notes, 'notes|NOTES');
  assert.equal(findWindow(list, notes, { id: '1' })?.id, '1');
  assert.equal(findWindow(list, notes, { id: '9', title: 'a' })?.id, '1');
  assert.equal(findWindow(list, notes, { id: '3', title: 'z' })?.id, '2');
  assert.equal(findWindow(list, 'other|Other', {}), null);
});

test('chosen, framed, moved with the finger, seen whole, closed and open again', { skip, timeout: 90_000 }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const win = (id: string, app: string, exe: string, min = false) => ({ id, pid: 5, app, exe, title: `${app} de ejemplo`, min, max: false, front: false, screen: '', icon: '' });
  const list = [win('11', 'Correo', 'mail'), win('12', 'Mapas', 'maps')];
  let status = 0, looked = 0, video = false;
  pc.shows(list, (q) => { looked++; return status || (!video && q.seen ? 204 : 0) || { body: drawn(q), about: `1600,900,${String(looked).padStart(32, '0')}` }; });
  const cell = place('v', 'app', 4, 4), pages = (source: string): Page[] => [{ id: 'p1', name: 'Uno', icon: '', phone: [{ ...cell, h: 4, source }, { ...place('n', 'note', 4, 4), h: 4 }], tablet: [] } as unknown as Page, { id: 'p2', name: 'Dos', icon: '', phone: [{ ...place('c', 'clock', 8, 4), h: 4 }], tablet: [] } as unknown as Page];
  pc.show(pages(''));
  const until = async (what: string) => { for (let i = 0; i < 80; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}.png`, await p.picture()); };
  /** Which place of the window is in the middle of what is seen. */
  const middle = (where: string) => p.run<[number, number]>(`(()=>{const c=document.querySelector('${where} canvas'),d=c.getContext('2d').getImageData(c.width/2|0,c.height/2|0,1,1).data;return [d[0]/255,d[1]/255]})()`);
  const box = (css: string) => p.run<{ x: number; y: number; w: number; h: number }>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()`);
  const slide = async (x: number, y: number, dx: number, dy: number) => { await p.touch('touchStart', x, y); for (let i = 1; i <= 10; i++) { await p.touch('touchMove', x + dx * i / 10, y + dy * i / 10); await p.wait(16); } await p.touch('touchEnd'); };
  const click = (css: string, text = '') => p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].find((b)=>b.textContent.includes(${JSON.stringify(text)})).click()`);
  try {
    await p.size(844, 390); await p.open(pc.url);
    await until("document.querySelector('[data-type=app] .ask')");
    await click('[data-type=app] .ask');
    await until("document.querySelectorAll('.back .wins button').length===2");
    await shot('app-pick');
    await click('.wins button', 'Mapas');
    await until("document.querySelector('.back .frame')");
    const saved = pc.asked.find((a) => a.startsWith('PUT /api/edit/pages'))!;
    assert.ok(saved.includes('maps|Mapas'), saved.slice(0, 200)); assert.ok(!saved.includes('de ejemplo'), 'a title is not kept in the design');
    pc.show(pages('maps|Mapas'));
    await p.wait(500);
    const all = await box('.back .all'), before = await box('.back .frame');
    const own = await p.run<number>("(()=>{const r=document.querySelector('[data-type=app] .place').getBoundingClientRect();return r.width/r.height})()");
    near(before.w / before.h, own, .08);
    await slide(before.x + before.w / 2, before.y + before.h / 2, -400, -300);
    await slide(...await box('.back .frame').then((f): [number, number, number, number] => [f.x + f.w, f.y + f.h, -before.w * .3, -before.h * .3]));
    const frame = await box('.back .frame');
    assert.ok(frame.w < before.w * .85 && frame.x < before.x && frame.x >= all.x - 1 && frame.y >= all.y - 1, JSON.stringify({ all, before, frame }));
    await shot('app-zone');
    await click('.back button', 'Listo');
    await until("!document.querySelector('.back')");
    await until("document.querySelector('[data-type=app] .on')");
    await p.wait(600);
    const at = await middle('[data-type=app]');
    assert.ok(at[0] < .45 && at[1] < .45, `${at}`);
    await shot('app-widget');

    // The finger goes all over the window without leaving the page.
    const place1 = await box('[data-type=app] .place');
    for (let i = 0; i < 5; i++) await slide(place1.x + place1.w * .5, place1.y + place1.h * .9, 0, -place1.h * .8);
    for (let i = 0; i < 2; i++) await slide(place1.x + place1.w * .9, place1.y + place1.h * .5, -place1.w * .7, 0);
    const end = await middle('[data-type=app]');
    assert.ok(end[0] > .6 && end[1] > .6 && end[0] > at[0], `${at} -> ${end}`);
    assert.equal(await p.run("Math.round(document.querySelector('.pager').scrollLeft)"), 0);
    assert.equal(await p.run("getComputedStyle(document.querySelector('[data-type=app] .live')).touchAction"), 'pan-right');
    await p.wait(300);
    // Drawn again, it is where it was left.
    await p.open(pc.url); await until("document.querySelector('[data-type=app] .on')"); await p.wait(600);
    const again = await middle('[data-type=app]');
    near(again[0], end[0], .03); near(again[1], end[1], .03);

    // A touch shows it whole on the screen, several times a second.
    const p2 = await box('[data-type=app] .place');
    await p.touch('touchStart', p2.x + 60, p2.y + 60); await p.touch('touchEnd');
    await until("document.querySelector('.whole canvas')");
    const full = await box('.whole .live');
    assert.deepEqual([full.x, full.y, full.w, full.h], [0, 0, 844, 390]);
    await p.wait(400); await shot('app-full');
    await p.touch('touchStart', 420, 300); await p.touch('touchEnd'); await until("document.querySelector('.whole .bar.off')");
    await p.touch('touchStart', 420, 300); await p.touch('touchEnd'); await until("!document.querySelector('.whole .bar.off')");
    // What stays still is looked at calmly; a video, many times a second.
    looked = 0; await p.wait(1500); assert.ok(looked > 8 && looked < 20, `${looked} pictures of something still`);
    video = true; await p.wait(700); looked = 0; await p.wait(1500); assert.ok(looked > 25, `only ${looked} pictures of a video`); video = false;
    await click('.whole button', 'frente'); await p.wait(200);
    assert.ok(pc.asked.some((a) => a === 'POST /api/windows {"id":"12","action":"focus"}'), pc.asked.filter((a) => a.includes('/api/windows')).join());
    assert.equal(pc.asked.filter((a) => a.startsWith('POST /api/windows')).length, 1);
    await click('.whole button.close'); await until("!document.querySelector('.whole')");

    // With the panel in sight, about once a second; on another page, not at all.
    await p.wait(1700); looked = 0; await p.wait(3000); assert.ok(looked >= 2 && looked <= 5, `${looked} in three seconds`);
    video = true; await p.wait(1800); looked = 0; await p.wait(2000); assert.ok(looked > 22, `only ${looked} of a video in the widget`);
    video = false; await p.wait(1500); looked = 0; await p.wait(2000); assert.ok(looked <= 4, `${looked} once it stops`);
    await p.run("document.querySelector('.pager').scrollTo({left:9999,behavior:'instant'})"); await p.wait(1500);
    looked = 0; await p.wait(1500); assert.equal(looked, 0);
    await p.run("document.querySelector('.pager').scrollTo({left:0,behavior:'instant'})");

    // Stopped, nothing more is asked for, not even after opening the panel again; until it is wanted.
    await click('[data-type=app] .stop'); await until("document.querySelector('[data-type=app] .see')"); await p.wait(400); await shot('app-stopped');
    looked = 0; await p.wait(1500); assert.equal(looked, 0);
    await p.open(pc.url); await until("document.querySelector('[data-type=app] .see')"); await p.wait(1500); assert.equal(looked, 0);
    await click('[data-type=app] .see'); await until("document.querySelector('[data-type=app] .on')");
    const p3 = await box('[data-type=app] .place');
    await p.touch('touchStart', p3.x + 60, p3.y + 60); await p.touch('touchEnd'); await until("document.querySelector('.whole canvas')"); await p.wait(400);
    await p.run("document.querySelector('.whole [aria-label=Detener]').click()"); await until("!document.querySelector('.whole') && document.querySelector('[data-type=app] .see')");
    looked = 0; await p.wait(1200); assert.equal(looked, 0);
    await click('[data-type=app] .see'); await until("document.querySelector('[data-type=app] .on')");

    status = 409; await until("document.querySelector('[data-type=app] .note')?.textContent.includes('Minimizada')"); await shot('app-min');
    const gone = list.splice(1, 1)[0]; status = 404;
    await until("document.querySelector('[data-type=app] .note')?.textContent.includes('cerrada')");
    list.push({ ...gone, id: '77' }); status = 0;
    await until("document.querySelector('[data-type=app] .on') && !document.querySelector('[data-type=app] .note')");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

/** An app of the PC inside the panel: the part of it that is seen, moved and stretched with the finger, chosen and shown whole. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { readTouch } from '../shared/desk.ts';
import { carryView, findWindow, fitView, heightOf, isWhole, least, sourceOf, wholeView, zoomView } from '../web/src/appview.ts';
import { browser, openPage, patience } from './browser.ts';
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

test('only what a finger can do gets to a window', () => {
  const good = { id: '12', kind: 'click', x: .5, y: 1 };
  assert.deepEqual(readTouch(good), { ...good, dx: 0, dy: 0, text: '' });
  assert.equal(readTouch({ id: '12', kind: 'text', text: 'a\nb\u001bc' })?.text, 'a b c');
  for (const bad of [null, {}, { ...good, id: 'x' }, { ...good, kind: 'keys' }, { ...good, x: 1.1 }, { ...good, y: '0' }, { ...good, x: NaN }, { id: '1', kind: 'scroll', dy: 5000 }, { id: '1', kind: 'scroll', dy: 1.5 }, { id: '1', kind: 'text' }, { id: '1', kind: 'text', text: 'x'.repeat(2001) }]) assert.equal(readTouch(bad), null);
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

test('chosen, framed, moved with the finger, seen whole, closed and open again', { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const win = (id: string, app: string, exe: string, min = false) => ({ id, pid: 5, app, exe, title: `${app} de ejemplo`, min, max: false, front: false, screen: '', icon: '' });
  const list = [win('11', 'Correo', 'mail'), win('12', 'Mapas', 'maps')];
  let status = 0, looked = 0, video = false;
  pc.shows(list, (q) => { looked++; return status || (!video && q.seen ? 204 : 0) || { body: drawn(q), about: `1600,900,${String(looked).padStart(32, '0')}` }; });
  const cell = place('v', 'windows', 4, 4), pages = (source: string): Page[] => [{ id: 'p1', name: 'Uno', icon: '', phone: [{ ...cell, h: 4, source }, { ...place('n', 'note', 4, 4), h: 4 }], tablet: [] } as unknown as Page, { id: 'p2', name: 'Dos', icon: '', phone: [{ ...place('c', 'clock', 8, 4), h: 4 }], tablet: [] } as unknown as Page];
  pc.show(pages(''));
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}.png`, await p.picture()); };
  /** Which place of the window is in the middle of what is seen. */
  const middle = (where: string) => p.run<[number, number]>(`(()=>{const c=document.querySelector('${where} canvas'),d=c.getContext('2d').getImageData(c.width/2|0,c.height/2|0,1,1).data;return [d[0]/255,d[1]/255]})()`);
  const box = (css: string) => p.run<{ x: number; y: number; w: number; h: number }>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()`);
  const slide = async (x: number, y: number, dx: number, dy: number) => { await p.touch('touchStart', x, y); for (let i = 1; i <= 10; i++) { await p.touch('touchMove', x + dx * i / 10, y + dy * i / 10); await p.wait(16); } await p.touch('touchEnd'); };
  const click = (css: string, text = '') => p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].find((b)=>b.textContent.includes(${JSON.stringify(text)})).click()`);
  try {
    await p.size(844, 390); await p.open(pc.url);
    // All the windows; a touch on the one in the middle opens it, and the pin keeps it in the widget.
    await until("document.querySelectorAll('[data-type=windows] .card').length===2");
    await shot('app-pick');
    await click('[data-type=windows] .card'); await until("document.querySelector('.whole canvas')");
    assert.equal(pc.asked.filter((a) => a.startsWith('POST /api/windows')).length, 0, 'seen here, not brought to the front there');
    await click('.whole button.close'); await until("!document.querySelector('.whole')");
    await click('[data-type=windows] .card:nth-of-type(2)'); await until("document.querySelector('[data-type=windows] .top b').textContent==='Mapas'");
    await click('[data-type=windows] .pin');
    await until("document.querySelector('[data-type=windows] .on')");
    const saved = pc.asked.find((a) => a.startsWith('PUT /api/edit/pages'))!;
    assert.ok(saved.includes('maps|Mapas'), saved.slice(0, 200)); assert.ok(!saved.includes('de ejemplo'), 'a title is not kept in the design');
    pc.show(pages('maps|Mapas'));
    await p.wait(500);
    await click('[data-type=windows] .crop'); await until("document.querySelector('.back .frame')");
    const all = await box('.back .all'), before = await box('.back .frame');
    const own = await p.run<number>("(()=>{const r=document.querySelector('[data-type=windows] .place').getBoundingClientRect();return r.width/r.height})()");
    near(before.w / before.h, own, .08);
    await slide(before.x + before.w / 2, before.y + before.h / 2, -400, -300);
    await slide(...await box('.back .frame').then((f): [number, number, number, number] => [f.x + f.w, f.y + f.h, -before.w * .3, -before.h * .3]));
    const frame = await box('.back .frame');
    assert.ok(frame.w < before.w * .85 && frame.x < before.x && frame.x >= all.x - 1 && frame.y >= all.y - 1, JSON.stringify({ all, before, frame }));
    await shot('app-zone');
    await click('.back button', 'Listo');
    await until("!document.querySelector('.back')");
    await until("document.querySelector('[data-type=windows] .on')");
    await p.wait(600);
    const at = await middle('[data-type=windows]');
    assert.ok(at[0] < .45 && at[1] < .45, `${at}`);
    await shot('app-widget');

    // The finger goes all over the window without leaving the page.
    const place1 = await box('[data-type=windows] .place'), start = await p.run<number>("Math.round(document.querySelector('.pager').scrollLeft)");
    for (let i = 0; i < 5; i++) await slide(place1.x + place1.w * .5, place1.y + place1.h * .9, 0, -place1.h * .8);
    for (let i = 0; i < 2; i++) await slide(place1.x + place1.w * .9, place1.y + place1.h * .5, -place1.w * .7, 0);
    const end = await middle('[data-type=windows]');
    assert.ok(end[0] > .6 && end[1] > .6 && end[0] > at[0], `${at} -> ${end}`);
    assert.equal(await p.run("Math.round(document.querySelector('.pager').scrollLeft)"), start, 'the panel stays');
    assert.equal(await p.run("getComputedStyle(document.querySelector('[data-type=windows] .live')).touchAction"), 'pan-right');
    await p.wait(300);
    // Drawn again, it is where it was left.
    await p.open(pc.url); await until("document.querySelector('[data-type=windows] .on')"); await p.wait(600);
    const again = await middle('[data-type=windows]');
    near(again[0], end[0], .03); near(again[1], end[1], .03);

    // A touch shows it whole on the screen, several times a second.
    const p2 = await box('[data-type=windows] .place');
    await p.touch('touchStart', p2.x + 60, p2.y + 60); await p.touch('touchEnd');
    await until("document.querySelector('.whole canvas')");
    const full = await box('.whole .live');
    assert.deepEqual([full.x, full.y, full.w, full.h], [0, 0, 844, 390]);
    await p.wait(400); await shot('app-full');
    await p.touch('touchStart', 420, 300); await p.touch('touchEnd'); await until("document.querySelector('.whole .bar.off')");
    await p.touch('touchStart', 420, 300); await p.touch('touchEnd'); await until("!document.querySelector('.whole .bar.off')");
    // What stays still is looked at calmly; a video, many times a second.
    looked = 0; await p.wait(1500); assert.ok(looked > 5 && looked < 20, `${looked} pictures of something still`);
    video = true; await p.wait(700); for (let i = 0; i < 4; i++) { looked = 0; await p.wait(1500); if (looked > 25) break; } assert.ok(looked > 20, `only ${looked} pictures of a video`); video = false;
    await click('.whole button', 'frente'); await p.wait(200);
    assert.ok(pc.asked.some((a) => a === 'POST /api/windows {"id":"12","action":"focus"}'), pc.asked.filter((a) => a.includes('/api/windows')).join());
    assert.equal(pc.asked.filter((a) => a.startsWith('POST /api/windows')).length, 1);
    await click('.whole button.close'); await until("!document.querySelector('.whole')");

    // Until it is asked for, nothing touches the app; then a tap is a click just there, and a finger turns the wheel.
    const touches = () => pc.asked.filter((a) => a.startsWith('touch ')).map((a) => JSON.parse(a.slice(6)));
    const tapAt = async (x: number, y: number) => { await p.touch('touchStart', x, y); await p.touch('touchEnd'); };
    assert.equal(touches().length, 0);
    await p.touch('touchStart', p2.x + 60, p2.y + 60); await p.touch('touchEnd'); await until("document.querySelector('.whole canvas')"); await p.wait(400);
    await click('.whole button', 'Todo'); await click('.whole button', 'Tocar'); await until("document.querySelector('.whole.touching .hint')"); await p.wait(300);
    const pic = await box('.whole .live'), bar = await box('.whole .bar');
    assert.ok(pic.x + pic.w <= bar.x + 1 && pic.y + pic.h <= 391, 'the bar does not lie over the picture: ' + JSON.stringify({ pic, bar }));
    await tapAt(pic.x + pic.w / 2, pic.y + pic.h * .25); await until("document.querySelector('.whole .mark')"); await shot('app-touch'); await p.wait(500);
    assert.equal(touches().length, 1); const one = touches()[0]; assert.equal(one.id, '12'); assert.equal(one.kind, 'click'); near(one.x, .5, .01); near(one.y, .25, .01);
    // Two quick taps nearby are a double click: at the very same point.
    await tapAt(pic.x + pic.w / 2, pic.y + 60); await tapAt(pic.x + pic.w / 2 + 9, pic.y + 66); await p.wait(300);
    const [, a, b] = touches(); assert.deepEqual([b.x, b.y], [a.x, a.y]);
    // Beside the picture there is no app.
    await p.wait(500); await tapAt(pic.x + 4, pic.y + 100); await p.wait(200); assert.equal(touches().length, 3);
    await slide(pic.x + pic.w / 2, pic.y + pic.h * .8, 0, -pic.h * .5); await p.wait(300);
    const rolled = touches().slice(3); assert.ok(rolled.length && rolled.every((r) => r.kind === 'scroll' && r.dy < 0 && r.dy % 120 === 0 && !r.dx), JSON.stringify(rolled));
    near(rolled.reduce((n, r) => n + r.dy, 0), -480, 121);
    await click('.whole button', 'Escribir'); await until("document.activeElement?.matches('.whole .write input')"); await until("document.querySelector('.write .go').textContent.includes('Enter')");
    await p.run("(()=>{const i=document.querySelector('.write input');i.value='Año nuevo 🙂';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await p.wait(100); await shot('app-write');
    await click('.write button', 'Enviar a la PC'); await until("document.querySelector('.write input').value===''"); await click('.write button', 'Enter'); await p.wait(200);
    assert.deepEqual(touches().slice(-2).map((r) => [r.kind, r.text]), [['text', 'Año nuevo 🙂'], ['enter', undefined]]);
    await click('.write button.close'); pc.answers('admin'); await tapAt(pic.x + pic.w / 2, pic.y + 60); await until("document.querySelector('.toast.show')?.textContent.includes('administrador')"); pc.answers('ok');
    await p.size(390, 844); await p.wait(400); await shot('app-touch-tall'); assert.ok(await p.run("document.querySelector('.whole .bar').scrollWidth<=390")); await click('.whole button', 'Tocar'); await p.wait(300); await shot('app-full-tall'); assert.ok(await p.run("document.querySelector('.whole .bar').scrollWidth<=390")); await p.size(844, 390); await p.wait(300);
    // Off again: a tap only shows and hides the bar.
    const before2 = touches().length; await tapAt(420, 300); await p.wait(200); assert.equal(touches().length, before2);
    await p.run("document.querySelector('.whole button.close').click()"); await until("!document.querySelector('.whole')");

    // With the panel in sight, about once a second; on another page, not at all.
    await p.wait(1700); looked = 0; await p.wait(3000); assert.ok(looked >= 2 && looked <= 5, `${looked} in three seconds`);
    video = true; await p.wait(1800); looked = 0; await p.wait(2000); assert.ok(looked > 12, `only ${looked} of a video in the widget`);
    video = false; await p.wait(1500); looked = 0; await p.wait(2000); assert.ok(looked <= 4, `${looked} once it stops`);
    await p.run("document.querySelector('.pager').scrollBy({left:1*document.querySelector('.pager').clientWidth,behavior:'instant'})"); await p.wait(1500);
    looked = 0; await p.wait(1500); assert.equal(looked, 0);
    await p.run("document.querySelector('.pager').scrollBy({left:-1*document.querySelector('.pager').clientWidth,behavior:'instant'})");

    // Stopped, nothing more is asked for, not even after opening the panel again; until it is wanted.
    await click('[data-type=windows] .stop'); await until("document.querySelector('[data-type=windows] .see')"); await p.wait(400); await shot('app-stopped');
    looked = 0; await p.wait(1500); assert.equal(looked, 0);
    await p.open(pc.url); await until("document.querySelector('[data-type=windows] .see')"); await p.wait(1500); assert.equal(looked, 0);
    await click('[data-type=windows] .see'); await until("document.querySelector('[data-type=windows] .on')");
    const p3 = await box('[data-type=windows] .place');
    await p.touch('touchStart', p3.x + 60, p3.y + 60); await p.touch('touchEnd'); await until("document.querySelector('.whole canvas')"); await p.wait(400);
    await click('.whole button.close'); await until("!document.querySelector('.whole')"); await until("document.querySelector('[data-type=windows] .on')");

    status = 409; await until("document.querySelector('[data-type=windows] .note')?.textContent.includes('Minimizada')"); await shot('app-min');
    const gone = list.splice(1, 1)[0]; status = 404;
    await until("document.querySelector('[data-type=windows] .note')?.textContent.includes('cerrada')");
    list.push({ ...gone, id: '77' }); status = 0;
    await until("document.querySelector('[data-type=windows] .on') && !document.querySelector('[data-type=windows] .note')");
    // A widget of before 0.8, that only showed an app, is this one with its window pinned; without the pin, all of them again.
    pc.show(pages('maps|Mapas').map((x) => ({ ...x, phone: x.phone.map((w) => (w.type === 'windows' ? { ...w, type: 'app' } : w)) })));
    await until("document.querySelector('[data-type=app] .on')");
    await click('[data-type=app] .pin'); await until("document.querySelectorAll('[data-type=app] .card').length===2");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

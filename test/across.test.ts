/** Two gestures that have to work everywhere: holding any widget edits the design, and on the PC a widget can be taken to another section. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCertificate } from '../agent/certificate.ts';
import { Store } from '../agent/config.ts';
import { App } from '../agent/server.ts';
import { place, type Page, type WidgetType } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const both = (id: string, name: string, list: Page['phone']): Page => ({ id, name, fine: true, phone: list, tablet: list } as Page);

for (const size of [[800, 360], [360, 740]] as [number, number][]) test(`holding any widget edits the design, ${size.join(' × ')}`, { skip, timeout: 120_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off';localStorage.guide='1'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(60); } throw new Error(`never: ${what}`); };
  // In the middle, where most have a button or a cover, and in a small one too.
  const all: [WidgetType, number, number][] = [['media', 8, 4], ['sports', 8, 4], ['vitals', 8, 4], ['clock', 4, 4], ['weather', 4, 4], ['mixer', 8, 4], ['agenda' as WidgetType, 8, 4], ['calendar', 8, 4], ['news', 8, 4], ['processes' as WidgetType, 8, 4], ['volume', 1, 1], ['media', 1, 1], ['media', 2, 1]];
  try {
    await p.size(...size);
    for (const [type, w, h] of all) {
      pc.show([both('one', 'Uno', [{ ...place('x', type, 8, 4), w, h }])]); await p.open(pc.url); await until("document.querySelector('.pager article.cell')"); await p.wait(250);
      const n = pc.asked.length;
      // The middle of the largest thing that answers a tap, or of the widget itself. A slider is dragged: it does not count.
      const [x, y, on] = await p.run<[number, number, string]>("(()=>{const c=document.querySelector('.pager article.cell'),b=[...c.querySelectorAll('button,.cover,[role=button]')].filter(e=>e.offsetWidth&&!e.closest('[role=slider],.tab')).sort((a,b)=>b.offsetWidth*b.offsetHeight-a.offsetWidth*a.offsetHeight)[0]??c,r=b.getBoundingClientRect();return [Math.min(innerWidth-5,r.left+r.width/2),Math.min(innerHeight-60,r.top+r.height/2),b.className]})()");
      await p.touch('touchStart', x, y); await p.wait(650); await p.touch('touchEnd');
      await until("document.querySelector('.editor .screens .cell')").catch(() => { throw new Error(`${type} ${w}×${h} on "${on}"`); }); await p.wait(250);
      assert.equal(await p.run("!!document.querySelector('.pop,.matchfull,.musicfull')"), false, `${type}: nothing else opens`);
      assert.deepEqual(pc.asked.slice(n).filter((q) => !q.startsWith('GET')), [], `${type}: nor does its button do anything`);
    }
    // A tap on something that goes away under the finger is still a tap.
    pc.show([both('one', 'Uno', [{ ...place('x', 'media', 8, 4), w: 8, h: 4 }])]); await p.open(pc.url); await until("document.querySelector('.pager article.cell')"); await p.wait(250);
    const [x, y] = await p.run<[number, number]>("(()=>{const c=document.querySelector('.pager article.cell'),r=c.getBoundingClientRect(),b=document.createElement('button');b.id='gone';b.style.cssText='position:absolute;inset:0;z-index:9';b.onpointerdown=()=>setTimeout(()=>b.remove(),30);c.append(b);return [r.left+r.width/2,r.top+r.height/2]})()");
    await p.touch('touchStart', x, y); await p.wait(90); await p.touch('touchEnd'); await p.wait(700); assert.equal(await p.run("!!document.querySelector('#gone,.editor')"), false);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

test('on the PC a widget goes to another section, by an arrow or by its icon, and back with Undo', { skip, timeout: 120_000 * patience }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-across-')), port = 18990, store = new Store(dir);
  store.config.connection.port = port + 100; store.config.connection.wifi = false; store.config.settings.lang = 'es'; store.config.settings.ping = false;
  store.config.pages = [both('one', 'Uno', [{ ...place('a', 'calendar', 4, 4), w: 4, h: 4 }, { ...place('b', 'clock', 4, 4), w: 4, h: 2 }]), both('two', 'Dos', [{ ...place('v', 'vitals', 4, 4), w: 4, h: 2 }]), both('three', 'Tres', [{ ...place('b', 'clock', 4, 4), w: 4, h: 2 }])];
  store.config.devices = [{ id: 'd1', key: 'k', name: 'Teléfono de prueba', browser: 'App', created: 1, lastSeen: 1, via: 'wifi', pages: null, theme: '' } as never];
  const app = new App({ store, cert: await loadCertificate(dir), webDir: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist'), version: 't', adminPort: port });
  await app.start();
  const p = await openPage('');
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const middle = (css: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  const mouse = (type: string, x: number, y: number) => p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const move = async (from: [number, number], to: [number, number]) => { for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await p.wait(15); } };
  const where = () => store.config.pages.map((x) => `${x.id}:${x.phone.map((w) => (w.id.length > 3 ? w.type : w.id)).sort().join()}`).join(' ');
  const kept = async (wanted: string) => { for (let i = 0; i < 60 && where() !== wanted; i++) await p.wait(100); assert.equal(where(), wanted); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/across-${name}.png`, await p.picture()); };
  const seen = (id: string) => until(`document.querySelector('.frame [data-cell="${id}"]')`);
  try {
    await p.size(1280, 800); await p.open(`http://localhost:${port}/`); await seen('b'); await p.wait(500);
    // The arrow at the right: the next section opens, and it is left there.
    let at = await middle('.frame [data-cell=b]'), to = await middle('.turn[data-turn="1"]');
    await mouse('mousePressed', ...at); await move(at, to); await seen('v'); const c = await middle('.frame .grid'); await move(to, c); await p.wait(120); await shot('arrow'); await mouse('mouseReleased', ...c);
    await kept('one:a two:b,v three:b');
    // One step back undoes all of it.
    await p.run("document.activeElement?.blur()"); await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 }); await kept('one:a,b two:v three:b');
    // Its icon in the bar below, where there is already one called the same: both are there. And let go on the icon itself it stays too.
    await p.run("document.querySelector('.bar [data-goes=one]').click()"); await seen('a'); await p.wait(600);
    at = await middle('.frame [data-cell=b]'); to = await middle('.bar [data-goes=three]');
    await mouse('mousePressed', ...at); await move(at, to); await until("document.querySelector('.frame .top b').textContent==='Tres'"); await p.wait(700); await shot('icon');
    assert.equal(await p.run("document.querySelector('.frame .top b').textContent"), 'Tres', 'it stays there, though the icons move'); await mouse('mouseReleased', ...to);
    await kept('one:a two:v three:b,clock');
    // Escape: everything as it was, in the section it came from.
    at = await middle('.frame [data-cell=b]'); to = await middle('.turn[data-turn="-1"]');
    await mouse('mousePressed', ...at); await move(at, to); await seen('v'); await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await mouse('mouseReleased', ...to);
    await until("document.querySelector('.frame .top b').textContent==='Tres'"); await p.wait(900); await kept('one:a two:v three:b,clock');
    // The last one of a section, on the phone: its tablet has its own and stays.
    await p.run("document.querySelector('.bar [data-goes=two]').click()"); await seen('v'); await p.wait(600);
    at = await middle('.frame [data-cell=v]'); to = await middle('.turn[data-turn="-1"]');
    await mouse('mousePressed', ...at); await move(at, to); await seen('a'); const c2 = await middle('.frame .grid'); await move(to, c2); await mouse('mouseReleased', ...c2);
    await kept('one:a,v two: three:b,clock'); assert.equal(store.config.pages[1].tablet.length, 1, 'the tablet keeps its own');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

/** The pictures of the games: put from the PC by choosing, dragging or pasting, kept by Phone Deck and seen on its panels. On an agent of its own, with invented games. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadCertificate } from '../agent/certificate.ts';
import { defaults, Store } from '../agent/config.ts';
import { App } from '../agent/server.ts';
import { makeBackup, readBackup } from '../shared/backup.ts';
import { place } from '../shared/layout.ts';
import { isGameArt, picturesOf } from '../shared/pictures.ts';
import type { Game } from '../shared/types.ts';
import { browser, openPage, patience } from './browser.ts';
import { built } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const game = (id: string, name: string, days: number): Game => ({ id, store: 'epic', app: id.slice(5), name, played: Date.now() - days * 86_400_000, minutes: 100 });
const list = ['Castillos', 'Carreras del desierto', 'Naves', 'Montaña', 'Bosque', 'Robots', 'Piratas', 'Arena', 'Leyendas', 'Tácticas'].map((n, i) => game(`epic:${900001 + i}`, n, i));

test('which picture each game has: only games and pictures, and they go in the backup', () => {
  const id = 'a'.repeat(32);
  assert.ok(isGameArt({})); assert.ok(isGameArt({ 'steam:1': id, 'riot:t.live': id }));
  for (const bad of [null, [], 'x', { x: id }, { 'steam:1': 'x' }, { 'steam:1': 3 }, { '../a': id }, Object.fromEntries(Array.from({ length: 401 }, (_, i) => [`steam:${i}`, id]))]) assert.ok(!isGameArt(bad), JSON.stringify(bad)?.slice(0, 40));
  const c = defaults(); assert.deepEqual(picturesOf(c.settings), []);
  c.settings.gameArt = { 'steam:1': id, 'steam:2': id }; assert.deepEqual(picturesOf(c.settings), [id]);
  assert.deepEqual(readBackup(JSON.stringify(makeBackup({ ...c, devices: [] }, [], [], '', 1)))!.settings.gameArt, c.settings.gameArt);
});

for (const [w, h] of [[1280, 800], [1920, 1000], [700, 900]] as const) test(`a picture for a game from the PC, ${w} × ${h}`, { skip, timeout: 90_000 * patience }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-gamepics-')), port = 19300 + (w % 97), store = new Store(dir), at = `http://localhost:${port}`;
  store.config.connection.port = port + 100; store.config.connection.wifi = false;
  store.config.settings.lang = 'es'; store.config.settings.ping = false; store.config.settings.updates = false;
  const it = [{ ...place('g', 'games', 8, 4), w: 8, h: 4 }]; store.config.pages = [{ id: 'one', name: 'Uno', fine: true, phone: it, tablet: it } as never];
  store.config.devices = [{ id: 'd1', key: 'k', name: 'Teléfono de prueba', browser: 'App', created: 1, lastSeen: 1, via: 'wifi', pages: null, theme: '' } as never];
  const app = new App({ store, cert: await loadCertificate(dir), webDir: path.resolve(import.meta.dirname, '..', 'web', 'dist'), version: 't', adminPort: port });
  Object.assign((app as unknown as { sampler: { desktop: object } }).sampler.desktop, { games: async () => list, gameCover: async () => null });
  await app.start();
  const p = await openPage("try{localStorage.tips='off'}catch{}"), art = () => store.config.settings.gameArt, count = () => Object.keys(art()).length;
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const kept = async (what: () => boolean, why: string) => { for (let i = 0; i < 60 * patience && !what(); i++) await p.wait(100); assert.ok(what(), why); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/gp-${name}-${w}.png`, await p.picture()); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(120); };
  /** A picture of one colour, in the ways a person gives it. */
  const give = (how: string, colour: string) => p.run(`(async()=>{const c=document.createElement('canvas');c.width=500;c.height=300;const g=c.getContext('2d');g.fillStyle='${colour}';g.fillRect(0,0,500,300);const b=await new Promise(r=>c.toBlob(r)),d=new DataTransfer();d.items.add(new File([b],'a.png',{type:'image/png'}));${how}})()`);
  const drag = "const z=document.querySelector('.zone');for(const n of ['dragover','drop'])z.dispatchEvent(new DragEvent(n,{bubbles:true,cancelable:true,dataTransfer:d}));";
  const paste = "document.body.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));";
  const choose = "const i=document.querySelector('.zone input');i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}));";
  try {
    await p.size(w, h); await p.open(`${at}/`);
    await until("document.querySelector('.frame [data-cell=g]')"); await p.wait(400);
    const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.frame [data-cell=g]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    for (const type of ['mousePressed', 'mouseReleased']) await p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
    await click('.edits .go'); await click('.pop [data-tab=art]'); await until("document.querySelectorAll('.gamepics .one').length===10"); await p.wait(300); await shot('tab');
    assert.deepEqual(await p.run("(()=>{const o=document.querySelector('.pop').getBoundingClientRect(),z=document.querySelector('.zone');return [z,...z.querySelectorAll('b,span,button')].filter(e=>{const r=e.getBoundingClientRect();return r.left<o.left||r.right>o.right||r.bottom>o.bottom+1||e.scrollWidth>e.clientWidth+1&&e.tagName!=='SPAN'}).map(e=>e.tagName+e.textContent)})()"), [], 'all of it in sight');
    // Dragged, to the one that is chosen: the last one played.
    await give(drag, '#cc2030'); await kept(() => count() === 1, 'the dragged one is saved'); assert.ok(art()['epic:900001']);
    await until("document.querySelector('.one[aria-pressed=true] img.full')?.naturalWidth===400"); await until("document.querySelector('.frame [data-cell=g] img.full')"); await shot('dragged');
    // Pasted, to another one found by its name.
    await p.run("(()=>{const i=document.querySelector('.gamepics input[type=search]');i.value='tacti';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await until("document.querySelectorAll('.gamepics .one').length===1"); await click('.gamepics .one');
    await until("document.querySelector('.zone b').textContent==='Tácticas'"); await give(paste, '#2060cc'); await kept(() => count() === 2 && !!art()['epic:900010'], 'the pasted one is saved');
    // Chosen, in place of the one it had.
    const old = art()['epic:900010']; await until("!document.querySelector('.zone .go').disabled"); await give(choose, '#20aa60'); await kept(() => !!art()['epic:900010'] && art()['epic:900010'] !== old, 'the chosen one takes its place');
    // What is not a picture changes nothing.
    await until("!document.querySelector('.zone .go').disabled"); await p.run("(()=>{const d=new DataTransfer();d.items.add(new File(['hola'],'a.txt'));document.querySelector('.zone').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:d}))})()");
    await until("document.querySelector('.zone .bad')"); assert.equal(count(), 2);
    // Taken away.
    await click('.zone .do button:not(.go)'); await kept(() => count() === 1 && !art()['epic:900010'], 'taken away');
    await click('.pop [data-done]'); await until("!document.querySelector('.back')");

    // A panel shows it; one that this device kept by itself since before joins the rest, once.
    await p.size(850, 390); await p.run("(()=>{const c=document.createElement('canvas');c.width=300;c.height=450;localStorage['game:epic:900003']=c.toDataURL('image/webp');localStorage.guide='1'})()");
    await p.open(`${at}/panel`); await until("document.querySelector('.games .box[title=Castillos] img.full')?.naturalWidth===400");
    await kept(() => !!art()['epic:900003'], 'the one from before is kept with the rest'); await until("!localStorage['game:epic:900003']"); assert.equal(count(), 2); await shot('panel');
    // On the phone, in the window where the widget is changed.
    for (const size of [[850, 390], [390, 800]] as [number, number][]) {
      await p.size(...size); await p.open(`${at}/panel`); await until("document.querySelector('.games .box')"); await p.wait(400);
      await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until("document.querySelector('.editor .screens [data-id=g]')"); await p.wait(500);
      const [cx, cy] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.editor .screens [data-id=g]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
      await p.touch('touchStart', cx, cy); await p.touch('touchEnd'); await click('.edits .go');
      await click('.pop [data-tab=art]'); await until("document.querySelectorAll('.gamepics .one').length===10"); await p.wait(300); await shot(`phone${size[0]}`);
      assert.deepEqual(await p.run("(()=>{const o=document.querySelector('.pop').getBoundingClientRect();return [...document.querySelectorAll('.zone,.zone button')].filter(e=>{const r=e.getBoundingClientRect();return r.left<o.left||r.right>o.right}).map(e=>e.textContent)})()"), []);
      await p.run("document.querySelector('.zone .go').scrollIntoView({block:'nearest'})"); await p.wait(100); assert.ok(await p.run("(r=>r.bottom<=innerHeight&&r.top>=0)(document.querySelector('.zone .go').getBoundingClientRect())"), 'its button can be reached');
    }
    await p.size(850, 390); await p.open(`${at}/panel`); await until("document.querySelector('.games .box img[src^=data]')");
    // Taken away on the PC, it goes from the panel at once.
    await fetch(`${at}/api/admin/settings`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Origin: at }, body: JSON.stringify({ gameArt: {} }) }); await until("!document.querySelector('.games .box img[src^=data]')");
    assert.deepEqual(p.errors.filter((e) => !/404/.test(String(e))), []);
  } finally { await p.stop(); await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

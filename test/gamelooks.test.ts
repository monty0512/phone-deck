/** The styles of the library and of the game being played: whole at every size, and doing what the usual ones do; on the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { place, type Look } from '../shared/layout.ts';
import type { Game, Store } from '../shared/types.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const game = (store: Store, app: string, name: string, days: number, minutes: number): Game => ({ id: `${store}:${app}`, store, app, name, played: days < 0 ? 0 : Date.now() - days * 86_400_000, minutes });
const list = [...['Castillos', 'Carreras del desierto', 'Naves', 'Montaña', 'Bosque', 'Robots', 'Piratas'].map((n, i) => game('steam', String(i + 1), n, i * i, 12_700 - i * 1900)),
  ...['Arena', 'Leyendas'].map((n) => game('riot', `${n[0].toLowerCase()}.live`, n, -1, 0))];
const cover = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'web', 'public', 'sample.svg'));
const sizes: [number, number][] = [[850, 390], [390, 800]];

/** Every piece of text and every button is inside its card and none is cut in height. */
const whole = (type: string) => `[...document.querySelectorAll('.pager .cell[data-type="${type}"]')].flatMap((c)=>{const o=c.getBoundingClientRect();return [...c.querySelectorAll('b,small,.muted,.few span,.go,.allow,.which,svg text')].filter((e)=>e.getClientRects().length&&!e.closest('.rest,.rail,.list,.shelf')).filter((e)=>{const r=e.getBoundingClientRect();return r.width&&(r.left<o.left-1||r.right>o.right+1||r.top<o.top-1||r.bottom>o.bottom+1)}).map((e)=>e.className+' '+e.textContent)})`;

for (const size of sizes) test(`the styles of the games, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), tall = size[1] > size[0];
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); };
  const show = (type: 'games' | 'game', look: Look, w: number, h: number) => pc.show([{ id: 'g', name: 'Juegos', fine: true, tablet: [], phone: [{ ...place('g', type, w, 8), h, look }] }]);
  const full: [number, number] = tall ? [4, 6] : [8, 4];
  try {
    pc.online(() => undefined); pc.plays(list, () => ({ type: 'image/svg+xml', body: cover }));
    await p.size(...size);
    let first = true;
    const see = async (type: 'games' | 'game', look: Look, w: number, h: number) => {
      show(type, look, w, h); if (first) { await p.open(pc.url); first = false; }
      await until(`document.querySelector('.pager .cell[data-type="${type}"]')`); await p.wait(700); await shot(`gm-${type}-${look}-${w}x${h}`);
      assert.deepEqual(await p.run(whole(type)), [], `${type} ${look} ${w}x${h}`);
    };
    const small: [number, number][] = [[4, 4], [4, 2], [2, 2], [2, 4]];
    for (const look of ['featured', 'carousel', 'list'] as Look[]) for (const [w, h] of [full, ...small]) {
      await see('games', look, w, h);
      if (w === full[0] && h === full[1]) assert.ok(await p.run(`!!document.querySelector('.games.styled .${look}')`), look);
      assert.ok(await p.run("document.querySelectorAll('.games .box, .games .go').length") as number >= 1);
    }
    // The one that is large is opened with its button, and the stores can still be chosen.
    await see('games', 'featured', ...full); assert.equal(await p.run("document.querySelector('.featured .name').textContent"), 'Castillos');
    await p.run("document.querySelector('.featured .go').click()"); await p.wait(200); assert.deepEqual(pc.asked, ['POST /api/games {"id":"steam:1"}']);
    await p.run("document.querySelector('.games .which').click()"); await until("document.querySelector('.pop .stores')"); await p.run("[...document.querySelectorAll('.pop .stores button')].find(b=>b.textContent.includes('Riot')).click()");
    await until("document.querySelector('.featured .name').textContent==='Arena'"); assert.ok(!(await p.run<string>("document.querySelector('.featured').textContent")).includes(' h '), 'no hours where the store gives none');
    await p.run("document.querySelector('.games .which').click()"); await until("document.querySelector('.pop .stores')"); await p.run("document.querySelector('.pop .stores button').click()");
    // The carousel starts with the last one played in the middle; one at its side comes to the middle, and there it is opened.
    await see('games', 'carousel', ...full); const mid = "document.querySelector('.rail .d0')";
    assert.equal(await p.run(`${mid}.title`), 'Castillos');
    assert.ok(Math.abs(await p.run<number>(`(()=>{const a=${mid}.getBoundingClientRect(),b=document.querySelector('.rail').getBoundingClientRect();return a.left+a.right-b.left-b.right})()`)) < 6, 'in the middle');
    const before = pc.asked.length;
    await p.run("[...document.querySelectorAll('.rail .d1')].at(-1).click()"); await until(`${mid}.title==='Carreras del desierto'`); assert.equal(pc.asked.length, before, 'the first tap only brings it');
    await p.wait(600); await p.run(`${mid}.click()`); await p.wait(200); assert.equal(pc.asked.at(-1), 'POST /api/games {"id":"steam:2"}');
    // It has no end: on and on in one direction all of them pass, the first one comes again, and there are covers at both sides.
    await until(`${mid}.title==='Carreras del desierto'`); await p.wait(400);
    const names = ['Carreras del desierto', 'Castillos', ...list.slice(2).map((g) => g.name)], filled = `(()=>{const r=document.querySelector('.rail').getBoundingClientRect(),b=[...document.querySelectorAll('.rail .slot')].map(x=>x.getBoundingClientRect());return b.some(x=>x.left<=r.left+8&&x.right>r.left)&&b.some(x=>x.right>=r.right-8&&x.left<r.right)})()`;
    const next = async (by: 1 | -1) => { const want = names[(names.indexOf(await p.run<string>(`${mid}.title`)) + by + names.length) % names.length]; await p.run(`[...document.querySelectorAll('.rail .d1')].at(${by === 1 ? -1 : 0}).click()`); await until(`${mid}.title===${JSON.stringify(want)}`); await p.wait(650); assert.equal(await p.run(`${mid}.title`), want, 'stays when it settles'); assert.ok(await p.run(filled), `covers at both sides of ${want}`); };
    for (let i = 0; i < 10; i++) await next(1);
    for (let i = 0; i < 3; i++) await next(-1);
    // And with the finger, over and over.
    const [mx, my] = await p.run<[number, number]>(`(()=>{const r=${mid}.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`), seen = new Set<string>(), opened = pc.asked.length;
    for (let i = 0; i < 9; i++) { await p.touch('touchStart', mx + 60, my); for (let k = 1; k <= 8; k++) { await p.touch('touchMove', mx + 60 - k * 22, my); await p.wait(16); } await p.touch('touchEnd'); await p.wait(800); seen.add(await p.run<string>(`${mid}.title`)); assert.ok(await p.run(filled), `covers at both sides after swipe ${i}`); }
    assert.ok(seen.size >= 4, `moves: ${[...seen]}`); assert.equal(pc.asked.length, opened, 'swiping opens nothing'); assert.equal(await p.run("document.querySelector('.pager').scrollLeft"), 0);
    // Held, any of them can be given a picture.
    await see('games', 'list', ...full);
    const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.list .row').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    await p.touch('touchStart', x, y); await p.wait(1200); await p.touch('touchEnd'); await until("document.querySelector('.pop input[type=file]')"); await p.run("document.querySelector('.pop .close').click()");

    pc.says({ fps: { value: 118, denied: false } });
    for (const look of ['board', 'poster', 'giant'] as Look[]) for (const [w, h] of [full, ...small]) {
      await see('game', look, w, h);
      assert.ok(await p.run("document.querySelector('.cell[data-type=\"game\"]').textContent.includes('118')"), `${look} ${w}x${h} says the FPS`);
      if (w === full[0] && h === full[1]) assert.ok(await p.run(`!!document.querySelector('.big.${look}')`), look);
    }
    // Without the permission, the temperature takes the place of the FPS and the button is there.
    pc.says({ fps: { value: null, denied: true } });
    await until("document.querySelector('.cell[data-type=\"game\"] .allow')");
    for (const look of ['board', 'poster', 'giant'] as Look[]) for (const [w, h] of [full, [4, 2]] as [number, number][]) { await see('game', look, w, h); assert.ok(await p.run("!!document.querySelector('.cell[data-type=\"game\"] .allow')"), `${look} ${w}x${h} asks for the FPS`); }
    assert.ok(!(await p.run<string>("document.querySelector('.cell[data-type=\"game\"]').textContent")).includes('—'));
    pc.says({ game: null }); await until("document.querySelector('.game.idle')");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

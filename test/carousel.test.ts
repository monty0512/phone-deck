import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const pg = (id: string, name: string): Page => ({ id, name, fine: true, tablet: [{ ...place(`${id}1`, 'clock', 4, 4), h: 4 }, { ...place(`${id}2`, 'vitals', 4, 4), h: 4 }], phone: [{ ...place(`${id}1`, 'clock', 4, 4), h: 4 }, { ...place(`${id}2`, 'vitals', 4, 4), h: 4 }] });

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`the sections as a carousel, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.guide='1';localStorage.taught='99'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(150); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/car-${name}-${size[0]}.png`, await p.picture()); };
  const names = () => p.run<string[]>("[...document.querySelectorAll('.wheel [data-sort] .who span')].map(x=>x.textContent)");
  const mid = () => p.run<string>("document.querySelector('.wheel .mid').dataset.sort ?? '+'");
  const spot = (css: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/3]})()`);
  /** Once the row slides no more, to touch a card where it is. */
  const rest = async (css: string) => { for (let i = 0, a = ''; i < 40; i++) { const b = String(await spot(css)); if (a === b) return; a = b; await p.wait(120); } };
  const finger = (type: string, x: number, y: number) => p.cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const inside = async (name: string) => assert.deepEqual(await p.run(`(()=>{const b=document.querySelector('.pop').getBoundingClientRect(),y=document.querySelector('.pop .body');return [b.top>=0,b.bottom<=innerHeight,y.scrollHeight<=y.clientHeight+1,[...document.querySelectorAll('.pop .head *')].every(e=>e.getBoundingClientRect().right<=b.right+1)]})()`), [true, true, true, true], name);
  const saved = () => JSON.parse(pc.asked.findLast((x) => x.startsWith('PUT /api/edit/pages'))!.slice('PUT /api/edit/pages '.length)) as Page[];
  try {
    pc.sets({ lang: 'es' }); pc.show([pg('a', 'Uno'), pg('b', 'Dos'), pg('c', 'Tres'), pg('d', 'Cuatro')]);
    await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await p.size(...size); await p.open(pc.url); await until("document.querySelectorAll('.pager article.cell').length");
    await click('.where'); await until("document.querySelector('.wheel .mid')"); await p.wait(300); assert.equal(await mid(), 'a'); await inside('open'); await shot('open');
    assert.equal(await p.run("!!document.querySelector('.wheel .ti-arrow, .wheel [data-arrow]')"), false);
    // A finger slides it, one at a time; the one in the middle is the biggest.
    const [x, y] = await spot('.wheel .mid'); const wide = await p.run<number>("document.querySelector('.wheel .card').offsetWidth");
    await finger('touchStart', x + wide / 3, y); for (let i = 1; i <= 10; i++) { await finger('touchMove', x + wide / 3 - (wide * .95 * i) / 10, y); await p.wait(20); } await p.wait(120); await finger('touchEnd', 0, 0); await p.wait(700);
    assert.equal(await mid(), 'b'); await shot('second');
    assert.ok(await p.run("(()=>{const w=s=>document.querySelector('.wheel [data-sort='+s+'] .face').getBoundingClientRect().width;return w('b')>w('a')*1.15&&w('b')>w('c')*1.15})()"));
    // One at the side comes to the middle; that one opens.
    await click('.wheel [data-sort=c] .open'); await p.wait(600); assert.equal(await mid(), 'c');
    await click('.wheel [data-sort=c] .open'); await until("!document.querySelector('.wheel')"); await until("document.querySelector('.where').textContent.includes('Tres')");
    // Editing: put in order by holding one.
    await click('.where'); await click('[data-edit]'); await p.wait(400); assert.equal(await mid(), 'c'); await inside('edit'); await shot('edit');
    const lift = async (css: string, to: [number, number][], name = '') => { await rest(css); const [hx, hy] = await spot(css); await finger('touchStart', hx, hy); await p.wait(700); for (const [tx, ty] of to) { for (let i = 1; i <= 8; i++) { await finger('touchMove', hx + (tx - hx) * i / 8, hy + (ty - hy) * i / 8); await p.wait(25); } await p.wait(250); } if (name) await shot(name); await finger('touchEnd', 0, 0); await p.wait(500); };
    const [cx, cy] = await spot('.wheel .mid'); await lift('.wheel .mid .who', [[Math.max(75, cx - wide * .75), cy + 20]]);
    assert.deepEqual(await names(), ['Uno', 'Tres', 'Dos', 'Cuatro']);
    // To the round bin, and back.
    await lift('.wheel .mid .who', [[size[0] / 2, size[1] - 30]], 'bin'); assert.equal((await names()).length, 3); await click('.undo button'); assert.equal((await names()).length, 4);
    // Its name.
    const m = await mid(); await click('.wheel .mid .who'); await until("document.querySelector('.pop .icons')");
    await p.run("(()=>{const i=[...document.querySelectorAll('.pop input')].at(-1);i.value='Nueva';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await p.run("[...document.querySelectorAll('.back')].at(-1).querySelector('.close').click()"); await p.wait(150);
    await click('[data-edit]'); await p.wait(300); assert.equal(saved().find((q) => q.id === m)!.name, 'Nueva'); assert.equal(saved().length, 4);
    // The widgets of one, and a new one from its places.
    pc.show(saved()); await click('[data-edit]'); await click('.wheel .widgets'); await until("document.querySelector('.editor')"); assert.equal(await p.run("document.querySelector('.editor nav [aria-current]').getAttribute('aria-label').replace('Opciones de ','')"), await p.run("''+'" + saved().find((q) => q.id === m)!.name + "'"));
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:''}))"); await until("!document.querySelector('.editor')");
    await click('.where'); await click('[data-edit]'); await click('.wheel .new'); await until("document.querySelector('.pop .starts')"); await shot('new'); await click('.pop [data-way=blank]'); await click('.pop [data-done]'); await p.wait(300);
    assert.equal(saved().length, 5); pc.show(saved()); await until("document.querySelector('.editor')"); await p.wait(200); await shot('blank');
    // Settings are one tap away.
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:''}))"); await click('.where'); await click('.pop .tool:not([data-edit])'); await until("document.querySelector('.sheet .doors')"); await click('.sheet .step'); await until("document.querySelector('.wheel .mid')"); await click('.pop .tool:not([data-edit])'); await click('[data-door=themes]'); await until("document.querySelector('.sheet')");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

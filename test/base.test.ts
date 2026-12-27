import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { basePages } from '../shared/designs.ts';
import { browser, openPage, patience } from './browser.ts';
import { demo } from './demo.ts';

const skip = !browser && 'needs Chrome or Edge', shots = process.env.SHOTS;

for (const [width, height] of [[800, 360], [932, 430], [390, 844], [1280, 800]] as const) test(`${width} × ${height}: restoring a design, section by section with the finger`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const base = basePages('windows');
  try {
    // One changed, one of the person's own and one missing.
    const mine = [...base.slice(0, 3).map((x, i) => (i === 1 ? { ...x, phone: x.phone.map((y) => ({ ...y, type: "notes" as const })), tablet: x.tablet.map((y) => ({ ...y, type: "notes" as const })) } : x)), { ...base[3], id: 'own', name: 'Mía' }, ...base.slice(4)];
    pc.show(mine); pc.had([mine, base.slice(0, 2)]); await p.size(width, height); await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'pages'}))"); await until("document.querySelector('.sheet [data-restore]')"); await p.run("document.querySelector('.sheet [data-restore]').click()"); await until("document.querySelector('.pop .track')"); await p.wait(400);
    const which = () => p.run<string>("document.querySelector('.pop .which').textContent"), snap = async (n: string) => { if (shots) fs.writeFileSync(`${shots}/base-${width}-${n}.png`, await p.picture()); };
    const total = base.length + 1; assert.match(await which(), new RegExp(`1 de ${total} · queda igual`)); await snap('1');
    const drag = async (by: number) => {
      const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.pop .track').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
      const at = (dx: number) => [{ x: x - by / 2 + dx, y }];
      await p.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let i = 1; i <= 8; i++) { await p.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at((by * i) / 8) }); await p.wait(16); }
      await p.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.wait(700);
    };
    const far = await p.run<number>("document.querySelector('.pop .track').clientWidth*.65");
    await drag(-far); assert.match(await which(), new RegExp(`2 de ${total} · cambia`)); await snap('2');
    await drag(far); assert.match(await which(), /1 de/);
    await p.run("document.querySelector('.pop .dots button:last-child').click()"); await until("/se quita/.test(document.querySelector('.pop .which').textContent)"); await p.wait(500); await snap('last');
    // Nothing is cut nor left to look for further down.
    assert.deepEqual(await p.run("(()=>{const b=document.querySelector('.pop .body'),r=document.querySelector('.pop').getBoundingClientRect();return [b.scrollHeight-b.clientHeight<=1,r.top>=0&&r.bottom<=innerHeight]})()"), [true, true]);
    // One of those there were before; and only one section of it.
    await until("document.querySelector('.pop [data-from=\"0\"]')"); await p.run("document.querySelector('.pop [data-from=\"0\"]').click()"); await until(`/1 de ${base.length} · queda igual/.test(document.querySelector('.pop .which').textContent)`); await snap('before');
    assert.ok(await p.run("document.querySelector('.pop [data-one]').disabled")); await p.run("document.querySelector('.pop [data-from=base]').click()"); await p.wait(200); await p.run("document.querySelector('.pop .dots button:nth-child(2)').click()"); await until("!document.querySelector('.pop [data-one]').disabled"); await p.wait(300);
    await p.run("document.querySelector('.pop [data-one]').click()"); await until("!document.querySelector('.pop .track')");
    const put = pc.asked.findLast((x) => x.startsWith('PUT /api/edit/pages'))!; assert.ok(put.includes('"own"'), 'the others stay');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

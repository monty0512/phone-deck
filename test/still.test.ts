/** Windows over the panel do not blink: one stays while another opens over it, and nothing behind them moves. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { place } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { demo } from './demo.ts';

for (const [w, h] of [[850, 390], [390, 800]] as const) test(`adding a button changes no window for another, ${w} × ${h}`, { skip: browser ? false : 'needs Chrome or Edge', timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const box = (i: number) => p.run<string>(`(r=>[r.x,r.y,r.width,r.height].map(Math.round).join())(document.querySelectorAll('.back .pop')[${i}].getBoundingClientRect())`);
  try {
    pc.show([{ id: 'b', name: 'Botones', fine: true, tablet: [], phone: [{ ...place('b', 'buttons', w > h ? 8 : 4, 8), h: 4 }] }]);
    await p.size(w, h); await p.open(pc.url); await until("document.querySelector('.panel .tile')");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'buttons'}))"); await until("document.querySelector('.back .keys .add')");
    await p.run("window.first=document.querySelector('.back')"); await p.run("document.querySelector('.back .keys .add').click()"); await until("document.querySelectorAll('.back').length===2");
    assert.ok(await p.run("first.isConnected"), 'the first window stays');
    assert.equal(await box(0), await box(1), 'one covers the other whole');
    assert.equal(await p.run("getComputedStyle(document.querySelectorAll('.back')[1]).backgroundColor"), 'rgba(0, 0, 0, 0)', 'the rest is dimmed once');
    await until("document.querySelectorAll('.back')[1].querySelector('.offer .square')");
    assert.equal(await p.run("getComputedStyle(document.querySelectorAll('.back')[1].querySelector('.offer .square')).transitionProperty+getComputedStyle(document.querySelectorAll('.back')[1].querySelector('.offer .square')).transitionDuration"), 'none0s');
    assert.equal(await p.run("[...document.querySelectorAll('.panel *')].filter(e=>getComputedStyle(e).animationPlayState.includes('running')).length"), 0, 'nothing moves behind');
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await p.wait(150);
    assert.equal(await p.run("document.querySelectorAll('.back').length"), 1, 'Back closes only the one on top');
    assert.ok(await p.run("first.isConnected"));
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await p.wait(150);
    assert.equal(await p.run("document.querySelectorAll('.back').length+'/'+document.documentElement.classList.contains('covered')"), '0/false');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

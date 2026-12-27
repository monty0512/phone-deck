/** The score of whoever is followed at the top of the panel, and the panel in the colours of what plays. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { defaultPages, place } from '../shared/layout.ts';
import { contrast, toHsl } from '../web/src/blur.ts';
import { pick } from '../web/src/cover.ts';
import { tonesOf } from '../web/src/palette.ts';
import { dressOf } from '../web/src/songdress.ts';
import { practiceFans, practiceSports } from '../web/src/practicesports.ts';
import { browser, openPage, patience } from './browser.ts';
import { demo } from './demo.ts';

const skip = browser ? false : 'needs Chrome or Edge', shots = process.env.SHOTS;

test('the colours of a cover can be read on, whatever the cover', () => {
  const paint = (...parts: [number, number, number, number][]) => Uint8ClampedArray.from(parts.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat()));
  const plain = [[230, 30, 40], [240, 200, 20], [30, 220, 60], [20, 200, 230], [40, 50, 240], [220, 60, 220], [128, 128, 128], [255, 255, 255], [4, 4, 4]].map(([r, g, b]) => paint([r, g, b, 1]));
  const mixed = [paint([226, 95, 124, 640], [43, 31, 85, 350], [255, 223, 158, 80]), paint([47, 143, 131, 500], [19, 78, 87, 400], [244, 179, 82, 60]), paint([250, 250, 250, 900], [220, 20, 30, 90]), paint([10, 10, 10, 900], [250, 250, 250, 100])];
  for (const px of [...plain, ...mixed]) {
    const d = dressOf(tonesOf(px));
    assert.ok(contrast(d.text, d.card) >= 4.5, `text ${d.text} on ${d.card}`); assert.ok(contrast(d.muted, d.card) >= 3.8, `muted ${d.muted} on ${d.card}`);
    for (const x of d.accents) { assert.ok(contrast(x, d.card) >= 3, `${x} on ${d.card}`); assert.ok(contrast(d.on, x) >= 4.5, `${d.on} on ${x}`); }
  }
  // Several colours of the cover, and not one alone.
  const hues = dressOf(tonesOf(mixed[0])).accents.map((x) => toHsl(x)[0]); assert.ok(new Set(hues.map((h) => Math.round(h / 20))).size >= 2, hues.join());
  assert.equal(new Set(dressOf(tonesOf(plain[8])).accents).size, 3);
  // The window of the song: one in black and white is not painted red.
  assert.match(pick(paint([128, 128, 128, 4]))!.accent, / 0% 82%/);
});

for (const [w, h] of [[800, 360], [390, 800], [1280, 800]] as const) test(`the score at the top and the colours of the song, ${w} × ${h}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off';localStorage.guide='1'}catch{};window.skew=0;const real=Date.now.bind(Date);Date.now=()=>real()+window.skew;");
  const until = async (what: string) => { for (let i = 0; i < 150 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(path.join(shots, `score-${name}-${w}.png`), await p.picture()); };
  const tidy = () => p.run<string[]>("(()=>{const l=[...document.querySelectorAll('header .first > *, header .where, header .last > *')].map(e=>[e.className,e.getBoundingClientRect()]).filter(x=>x[1].width),bad=[];for(let i=1;i<l.length;i++)if(l[i][1].left<l[i-1][1].right-14)bad.push(l[i-1][0]+' / '+l[i][0]);if(l.some(x=>x[1].left<0||x[1].right>innerWidth+8))bad.push('out');return bad})()");
  let goals = 0;
  try {
    // One goal more for the first side in every match that is on.
    const more = (x: any): any => { if (Array.isArray(x)) return x.map(more); if (!x || typeof x !== 'object') return x; const o = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, more(v)])); if (o.homeAway === 'home' && o.score !== undefined) { if (typeof o.score === 'object') o.score = { ...o.score, displayValue: String(Number(o.score.displayValue) + goals) }; else o.score = String(Number(o.score) + goals); } return o; };
    pc.online((url, image) => (image ? undefined : { body: JSON.stringify(more(practiceSports(url, true)) ?? {}) }));
    pc.sets({ lang: 'es', theme: 'ocean', fans: practiceFans(true) }); pc.show(defaultPages()); await p.size(w, h); await p.open(pc.url);
    await until("document.querySelector('header .score')"); await p.wait(400); await shot('on');
    assert.match(await p.run("document.querySelector('.score b').textContent"), /^2 – 1$/); assert.deepEqual(await tidy(), []);
    // Read just before the clock jumps, a goal is already old: then there is another one.
    let skew = 0; const seen = async () => { for (let i = 0; i < 50 * patience; i++) { if (await p.run<boolean>("!!document.querySelector('.score.goal')")) return true; await p.wait(100); } return false; };
    do { goals++; skew += 40_000; await p.run(`window.skew=${skew}`); } while (!(await seen()) && goals < 3);
    await until("document.querySelector('.score.goal')"); await p.wait(350); await shot('goal');
    assert.equal(await p.run("document.querySelector('.score b').textContent"), `${2 + goals} – 1`); assert.deepEqual(await tidy(), []);
    await p.run(`window.skew=${skew + 20_000}`); await until("!document.querySelector('.score.goal')");
    await p.run("document.querySelector('.score').click()"); await until("document.querySelector('.matchfull')"); await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.matchfull')");
    // Held, the whole of the sports opens, and the match does not.
    await p.run("(()=>{const e=document.querySelector('.score'),r=e.getBoundingClientRect(),o={bubbles:true,clientX:r.x+9,clientY:r.y+9};e.dispatchEvent(new PointerEvent('pointerdown',o));setTimeout(()=>{e.dispatchEvent(new PointerEvent('pointerup',o));e.click()},750)})()"); await until("document.querySelector('.sportsapp .match')"); await p.wait(500); assert.equal(await p.run("!!document.querySelector('.matchfull')"), false); await shot('held');
    await p.run("document.querySelector('.sportsapp .close').click()"); await until("!document.querySelector('.sportsapp')");
    pc.sets({ score: false }); await until("!document.querySelector('.score')"); pc.sets({ score: true }); await until("document.querySelector('.score')");

    // The colours of what plays, and without it the theme there was.
    const accent = () => p.run<string>("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()"), was = await accent();
    pc.sets({ theme: 'cover' }); await until("document.documentElement.dataset.theme==='cover'&&document.documentElement.style.getPropertyValue('--s-accent')"); await p.wait(1200); await shot('song');
    assert.notEqual(await accent(), was); assert.match(await p.run("getComputedStyle(document.body).backgroundImage"), /^url\("data:image/);
    // The colours chosen for a widget wait while the cover gives them.
    const card = () => p.run<string>("getComputedStyle(document.querySelector('.pager .cell')).getPropertyValue('--card').trim()"), dress = await card();
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [], ...Object.fromEntries(['tablet', 'phone'].map((f) => [f, [{ ...place('v', 'vitals', 4, 4), h: 2, background: '#ff0000', accent: '#00ff00' }, { ...place('b', 'buttons', 4, 4), h: 4, source: 'g1' }]])) } as never]);
    await until("document.querySelector('.cell[data-type=vitals]')"); await p.wait(300); assert.equal(await card(), dress); await shot('song-own');
    pc.sets({ theme: 'ocean' }); await until("document.documentElement.dataset.theme==='ocean'"); assert.equal(await card(), '#ff0000'); pc.sets({ theme: 'cover' }); await until("document.documentElement.dataset.theme==='cover'");
    pc.says({ media: null }); await until("document.documentElement.dataset.theme==='ocean'"); assert.equal(await accent(), was);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

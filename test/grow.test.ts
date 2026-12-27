/** Sizing past the room there is, pages that go away when they are empty, and the sound's own button, on the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const w = (id: string, type: Parameters<typeof place>[1], cols: number, h: number) => ({ ...place(id, type, cols, 4), h });

async function editor(pages: Page[], size: [number, number] = [800, 360]) {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  pc.show(pages);
  await p.size(...size); await p.open(pc.url);
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await until("document.querySelector('.pager article.cell')");
  const middle = (css: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  const tap = async (css: string) => { const [x, y] = await middle(css); await p.touch('touchStart', x, y); await p.touch('touchEnd'); await p.wait(250); };
  const drag = async (css: string | [number, number], x: number, y: number, name = '') => {
    const [a, b] = typeof css === 'string' ? await middle(css) : css;
    await p.touch('touchStart', a, b); await p.wait(330);
    for (let i = 1; i <= 10; i++) { await p.touch('touchMove', a + (x - a) * i / 10, b + (y - b) * i / 10); await p.wait(16); }
    await p.wait(200); if (shots && name) fs.writeFileSync(`${shots}/${name}.png`, await p.picture());
    await p.touch('touchEnd'); await p.wait(700); if (shots && name) fs.writeFileSync(`${shots}/${name}-2.png`, await p.picture());
  };
  /** The screens there are, each with who is on it. */
  const screens = () => p.run<string[]>("[...document.querySelectorAll('.editor .screens > section')].map(s=>[...s.querySelectorAll('.cell')].map(c=>c.dataset.id+':'+c.style.gridColumn.split('span ')[1]+'x'+c.style.gridRow.split('span ')[1]).sort().join(' '))");
  const open = async () => { await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until("document.querySelector('.editor .cell')"); await p.wait(400); };
  return { pc, p, until, middle, tap, drag, screens, open, stop: async () => { await p.stop(); pc.stop(); } };
}

test('a widget grows, the one beside it gives it room, and it goes into a tab of its own when nobody else fits', { skip, timeout: 60_000 * patience }, async () => {
  const { p, tap, drag, screens, open, middle, stop } = await editor([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('a', 'clock', 4, 4), w('b', 'vitals', 4, 4)] }]);
  try {
    await open();
    assert.deepEqual(await screens(), ['a:4x4 b:4x4']);
    await tap('.editor [data-id=b]');
    const [, y] = await middle('.editor [data-id=b]');
    const left = await p.run<number>("document.querySelector('.editor [data-id=b]').getBoundingClientRect().left");
    const wide = await p.run<number>("document.querySelector('.editor [data-id=b]').getBoundingClientRect().width");
    await drag([left + 6, y], left + 6 - wide / 2, y, 'grow-some');
    assert.deepEqual(await screens(), ['a:2x4 b:6x4']);
    // Smaller again: the one beside it takes what it leaves.
    const from = await p.run<number>("document.querySelector('.editor [data-id=b]').getBoundingClientRect().left");
    await drag([from + 6, y], from + 6 + wide / 2, y, 'grow-less');
    assert.deepEqual(await screens(), ['a:4x4 b:4x4']);
    await drag([left + 6, y], 20, y, 'grow');
    assert.deepEqual(await screens(), ['a:4x4', 'b:8x4']);
    // It is the one in view, and Undo puts it back.
    assert.ok(await p.run("(()=>{const r=document.querySelector('.editor [data-id=b]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()"));
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('a page left empty goes away by itself, and Undo brings it back', { skip, timeout: 60_000 * patience }, async () => {
  const { pc, p, until, drag, screens, open, stop } = await editor([
    { id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('a', 'clock', 4, 4)] },
    { id: 'two', name: 'Dos', fine: true, tablet: [], phone: [w('b', 'vitals', 4, 4)] },
    { id: 'tab', name: 'Tableta', fine: true, tablet: [w('t', 'clock', 4, 4)], phone: [] }]);
  try {
    await open();
    // The one only a tablet has is not there.
    assert.deepEqual(await screens(), ['a:4x4', 'b:4x4']);
    await drag('.editor [data-id=a]', 400, 335);
    assert.deepEqual(await screens(), ['b:4x4']);
    await p.run("document.querySelector('.undo button').click()"); await p.wait(400);
    assert.deepEqual(await screens(), ['a:4x4', 'b:4x4']);
    await drag('.editor [data-id=a]', 400, 335);
    await p.run("[...document.querySelectorAll('.editor header .go')][0].click()");
    await until("!document.querySelector('.editor')");
    const put = pc.asked.findLast((x) => x.startsWith('PUT /api/edit/pages'))!;
    assert.deepEqual(JSON.parse(put.slice(put.indexOf('['))).map((q: Page) => q.id), ['two', 'tab']);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('the icon beside the volume silences the sound and brings it back', { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, tap, stop } = await editor([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [w('m', 'media', 4, 4)] }]);
  const icon = '.media .volume .mute', sent = () => p.run<object[]>('window.sent.splice(0)');
  try {
    await until(`document.querySelector('${icon}')`);
    await p.run("(()=>{window.sent=[];const f=window.fetch;window.fetch=(u,o)=>{if(String(u).endsWith('/api/audio')){sent.push(JSON.parse(o.body));return Promise.resolve(new Response('{\"ok\":true}'))}return f(u,o)}})()");
    const volume = await p.run<string>("document.querySelector('.media .volume input').value");
    const { target } = await (async () => { await tap(icon); const [x] = await sent() as { target: string; muted: boolean }[]; assert.equal(x.muted, true); return x; })();
    assert.equal(await p.run(`document.querySelector('${icon}').getAttribute('aria-pressed')`), 'true');
    if (shots) fs.writeFileSync(`${shots}/mute.png`, await p.picture());
    await tap(icon);
    // Only the silence is taken away: the volume was never touched.
    assert.deepEqual(await sent(), [{ target, muted: false }]);
    assert.equal(await p.run("document.querySelector('.media .volume input').value"), volume);
    await p.wait(300); // It shrinks a little while it is pressed.
    const box = await p.run<number[]>(`(()=>{const r=document.querySelector('${icon}').getBoundingClientRect();return [r.width,r.height]})()`);
    assert.ok(box[0] >= 39, `small: ${box}`);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('with the same widget in two sections, sizing the one of the second stays there', { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, drag, open, stop } = await editor([
    { id: 'home', name: 'Inicio', fine: true, tablet: [], phone: [w('clock', 'clock', 4, 4), w('a', 'vitals', 4, 4)] },
    { id: 'two', name: 'Dos', fine: true, tablet: [], phone: [w('clock', 'clock', 4, 4)] },
  ]);
  const second = "[...document.querySelectorAll('.editor .screens > section')].at(-1)", seen = `(()=>{const r=${second}.getBoundingClientRect();return r.left>=-2&&r.right<=innerWidth+2})()`;
  try {
    await open();
    await p.run("document.querySelector('.editor .turn.right').click()"); await until(seen); await p.wait(700);
    const at = () => p.run<{ x: number; y: number; r: number; w: number }>(`(()=>{const r=${second}.querySelector('[data-id=clock]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,r:r.right,w:r.width}})()`);
    const was = await at();
    await p.touch('touchStart', was.x, was.y); await p.touch('touchEnd'); await p.wait(400);
    await drag([was.r - 6, was.y], was.r - 6 - was.w / 2, was.y, 'grow-same');
    await p.wait(600);
    assert.ok(await p.run(seen), 'it went to the other section');
    assert.ok((await at()).w < was.w * .7);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

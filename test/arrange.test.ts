/** Things put in order with a finger, passed to another group and thrown in the bin, on the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const stack = { ...place('s', 'stack', 4, 4), h: 4, stack: [place('p1', 'clock', 4, 4), place('p2', 'vitals', 4, 4), place('p3', 'note', 4, 4)] };
const pages: Page[] = [
  { id: 'one', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('b', 'buttons', 4, 4), h: 4 }, { ...place('c', 'clock', 4, 4), h: 2 }, { ...place('v', 'vitals', 4, 4), h: 2 }] },
  { id: 'two', name: 'Dos', fine: true, tablet: [], phone: [stack] }, { id: 'three', name: 'Tres', fine: true, tablet: [], phone: [place('m', 'media', 4, 4)] }];

async function panel(size: [number, number] = [800, 360]) {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  pc.show(pages);
  await p.size(...size); await p.open(pc.url);
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await until("document.querySelector('.pager .keys .tile')");
  await p.wait(500);
  const middle = (css: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}.png`, await p.picture()); };
  /** Holds what is there, takes it along these places and lets go. */
  async function drag(css: string, ways: [number, number][], name = '', rest = 330) {
    let [x, y] = await middle(css);
    await p.touch('touchStart', x, y); await p.wait(330);
    for (const [i, [tx, ty]] of ways.entries()) {
      // Let go on arrival: all of it goes at once, so a slow computer does not leave the finger there.
      if (!rest && i === ways.length - 1) { await Promise.all([...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => p.touch('touchMove', x + (tx - x) * k / 8, y + (ty - y) * k / 8)), p.touch('touchEnd')]); await p.wait(420); return; }
      for (let i = 1; i <= 8; i++) { await p.touch('touchMove', x + (tx - x) * i / 8, y + (ty - y) * i / 8); await p.wait(16); }
      [x, y] = [tx, ty];
      await p.wait(rest);
    }
    if (name) await shot(name);
    await p.touch('touchEnd'); await p.wait(420);
  }
  const words = (css: string) => p.run<string[]>(`[...document.querySelectorAll(${JSON.stringify(css)})].map(x=>x.dataset.sort??x.dataset.page??x.dataset.id)`);
  const click = (text: string, css = 'button') => p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`);
  const bin: [number, number] = [size[0] / 2, size[1] - 28];
  return { pc, p, until, middle, shot, drag, words, click, bin, stop: async () => { await p.stop(); pc.stop(); } };
}

for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`buttons and groups, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const { pc, p, until, middle, shot, drag, words, click, bin, stop } = await panel(size), tag = size[0];
  const buttons = '.pop .keys [data-sort]', groups = '.pop .tabs [data-sort]';
  try {
    // A picture Android can drag by itself takes the finger away before the hold counts. Only a real phone does it, so the rule is what is checked.
    assert.equal(await p.run("(()=>{const i=document.body.appendChild(new Image()),d=getComputedStyle(i).webkitUserDrag;i.remove();return d})()"), 'none');
    const [x, y] = await middle('.pager .keys .tile');
    await p.touch('touchStart', x, y); await p.wait(700); await p.touch('touchEnd');
    await until("document.querySelector('.pop .keys')"); await p.wait(400); await shot(`sort-${tag}`);
    const [g1, g2, g3] = await words(groups);
    // One goes where another is, and the ones between make room.
    await drag(`${buttons}[data-sort=b1]`, [await middle(`${buttons}[data-sort=b3]`)], `sort-drag-${tag}`);
    assert.deepEqual(await words(buttons), ['b2', 'b3', 'b1', 'b4', 'b5', 'b6', 'b7', 'b8']);
    // To another group.
    await drag(`${buttons}[data-sort=b2]`, [await middle(`${groups}[data-sort="${g2}"]`)], `sort-into-${tag}`, 0); // Held there longer, the group opens.
    assert.deepEqual(await words(buttons), ['b3', 'b1', 'b4', 'b5', 'b6', 'b7', 'b8']);
    // To the bin, and back.
    await drag(`${buttons}[data-sort=b4]`, [bin], `sort-bin-${tag}`); await shot(`sort-undo-${tag}`);
    assert.deepEqual(await words(buttons), ['b3', 'b1', 'b5', 'b6', 'b7', 'b8']);
    await click('Deshacer');
    await p.wait(100);
    assert.ok((await words(buttons)).includes('b4'));
    await drag(`${buttons}[data-sort=b8]`, [bin]);
    assert.ok(!(await words(buttons)).includes('b8'));
    // A group past the one beside it, and another one out.
    await drag(`${groups}[data-sort="${g1}"]`, [await middle(`${groups}[data-sort="${g2}"]`).then(([a, b]) => [a + 50, b] as [number, number])], `sort-group-${tag}`);
    assert.deepEqual((await words(groups)).slice(0, 2), [g2, g1]);
    await p.run(`document.querySelector('${groups}[data-sort="${g3}"]').scrollIntoView({inline:'center',block:'nearest'})`); await p.wait(100);
    await drag(`${groups}[data-sort="${g3}"]`, [bin]);
    assert.deepEqual(await words(groups), [g2, g1]);
    await click('Guardar', '.pop button'); await p.wait(400);
    const sent = JSON.parse(pc.asked.at(-1)!.replace('POST /api/order ', ''));
    assert.deepEqual(sent.groups.map((g: { id: string }) => g.id), [g2, g1]);
    assert.equal(sent.groups[0].buttons.at(-1), 'b2');
    assert.deepEqual([...sent.groups[1].buttons].sort(), ['b1', 'b3', 'b4', 'b5', 'b6', 'b7']);
    assert.deepEqual(sent.gone.groups, [g3]);
    assert.ok(sent.gone.buttons.includes('b8') && !sent.gone.buttons.includes('b4'));
    assert.equal(await p.run("document.querySelectorAll('.pop').length"), 0);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('pages, widgets and the ones in a stack go in the bin too', { skip, timeout: 90_000 * patience }, async () => {
  const { pc, p, until, shot, drag, words, click, bin, stop } = await panel();
  const open = (tool: string) => p.run(`dispatchEvent(new CustomEvent('config-open',{detail:'${tool}'}))`);
  try {
    await open('pages'); await until("document.querySelector('.sheet [data-page]')"); await p.wait(500);
    await drag('.sheet [data-page=one]', [bin], 'pages-bin');
    assert.deepEqual(await words('.sheet [data-page]'), ['two', 'three']);
    await shot('pages-undo');
    await click('Deshacer'); await p.wait(200);
    assert.deepEqual(await words('.sheet [data-page]'), ['one', 'two', 'three']);
    await drag('.sheet [data-page=two]', [bin]);
    assert.deepEqual(await words('.sheet [data-page]'), ['one', 'three']);
    await p.run("document.querySelector('.sheet [data-cancel]').click()"); await p.wait(300);

    await open('editor'); await until("document.querySelector('.editor [data-id=c]')"); await p.wait(700);
    await drag('.editor [data-id=c]', [[600, 150], bin], 'editor-bin');
    assert.ok(!(await words('.editor [data-id]')).includes('c'));
    await shot('editor-undo');
    await click('Deshacer', '.undo button'); await p.wait(300);
    assert.ok((await words('.editor [data-id]')).includes('c'));
    const redo = '.editor header .redo', can = () => p.run<boolean>(`!document.querySelector('${redo}').disabled`), press = async (css: string) => { await p.run(`document.querySelector('${css}').click()`); await p.wait(250); };
    assert.equal(await can(), true); await shot('editor-redo'); await press(redo); assert.ok(!(await words('.editor [data-id]')).includes('c')); assert.equal(await can(), false);
    await click('Deshacer', '.editor header button'); await p.wait(250); assert.ok((await words('.editor [data-id]')).includes('c')); assert.equal(await can(), true);
    await drag('.editor [data-id=v]', [bin]); assert.equal(await can(), false, 'another change ends it'); await click('Deshacer', '.undo button'); await p.wait(300); assert.ok((await words('.editor [data-id]')).includes('v'));
    await p.run("(()=>{const b=document.querySelector('.editor .screens');b.scrollTo({left:b.clientWidth,behavior:'instant'})})()"); await p.wait(700);
    const cell = await p.run<[number, number]>("(()=>{const r=document.querySelector('.editor [data-id=s]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    await p.touch('touchStart', ...cell); await p.wait(60); await p.touch('touchEnd'); await p.wait(400);
    await shot('stack-chosen');
    await click('Pila de widgets', '.editor footer button'); await p.wait(300);
    const parts = '.editor .drawer [data-sort]';
    assert.deepEqual(await words(parts), ['p1', 'p2', 'p3']);
    await drag(`${parts}[data-sort=p1]`, [await p.run("(()=>{const r=document.querySelector('.editor .drawer [data-sort=p3]').getBoundingClientRect();return [r.right-12,r.top+r.height/2]})()")], 'stack-sort');
    assert.equal((await words(parts)).at(-1), 'p1');
    await drag(`${parts}[data-sort=p2]`, [bin], 'stack-bin');
    assert.deepEqual(await words(parts), ['p3', 'p1']);
    await click('Deshacer', '.undo button'); await p.wait(300);
    assert.deepEqual(await words(parts), ['p2', 'p3', 'p1']);
    assert.equal(pc.asked.length, 0);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

/** Each screen has its own cells, always the same ones; a design made on another goes into them in proportion. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { isCells, readPages } from '../agent/pages.ts';
import { allPages, homePage, place, type Cells, type Page, type Placed } from '../shared/layout.ts';
import { cellSizes, cellsFor, fitPage, fitPages, formFor } from '../web/src/cells.ts';
import { drawn } from '../web/src/screens.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const sizes: [number, number][] = [[851, 393], [640, 360], [915, 412], [568, 320], [1280, 800], [1024, 768], [1440, 960], [960, 600], [1480, 924], [673, 841]];
/** The screens of a page, checked: nobody on top of another, nobody outside, nobody lost. */
function seen(p: Page, w: number, h: number, c: Cells, upright: boolean) {
  const form = formFor(w, h), columns = c[upright ? 2 : 0], rows = c[upright ? 3 : 1], screens = drawn(p[form], { form, columns, upright, cells: c }, rows);
  let n = 0;
  for (const s of screens) {
    const used = new Set<string>();
    for (const o of s.spots) { n++; for (let y = o.row; y < o.row + o.rows; y++) for (let x = o.col; x < o.col + o.cols; x++) { assert.ok(x >= 1 && x <= columns && y >= 1 && y <= s.rows, 'outside'); assert.ok(!used.has(`${x},${y}`), 'on top'); used.add(`${x},${y}`); } }
  }
  assert.equal(n, p[form].length);
  return screens;
}

test('the cells come from the room there is, are easy to touch, and the usual phone keeps its own', () => {
  assert.deepEqual(cellsFor(851, 393), [8, 4, 4, 12]);
  assert.deepEqual(cellsFor(393, 851), cellsFor(851, 393));
  // The same inches, other proportions.
  assert.notDeepEqual(cellsFor(1440, 960), cellsFor(1280, 800));
  for (const [w, h] of sizes) {
    const all = cellSizes.map((s) => cellsFor(w, h, s)), [long, short] = [Math.max(w, h), Math.min(w, h)];
    for (const c of all) {
      assert.ok(isCells(c));
      for (const [cols, rows, a, b] of [[c[0], c[1], long, short], [c[2], c[3], short, long]]) assert.ok((a - 16) / cols - 12 >= 44 && (b - 69) / rows - 12 >= 44, `${w}×${h}: ${c}`);
    }
    const [large, normal, small] = all.map((c) => c[0] * c[1]);
    assert.ok(large < normal && small >= normal, `${w}×${h}`);
  }
});

test('every design goes into every screen whole, and stays as it is where it was made', () => {
  for (const [w, h] of sizes) for (const size of cellSizes) {
    const c = cellsFor(w, h, size), form = formFor(w, h), pages = fitPages(allPages(), form, c);
    for (const p of pages) for (const upright of [false, true]) seen(p, w, h, c, upright);
    assert.equal(fitPages(pages, form, c), pages);
    // And it can be kept.
    assert.deepEqual(JSON.parse(JSON.stringify(readPages(pages))).map((p: Page) => p.grid), JSON.parse(JSON.stringify(pages)).map((p: Page) => p.grid));
  }
  const pages = allPages();
  assert.equal(fitPages(pages, 'phone', cellsFor(851, 393)), pages);
  assert.equal(fitPages(pages, 'tablet', cellsFor(1280, 800)), pages);
});

test('a design from another screen keeps its proportions', () => {
  const at = (id: string, x: number, y: number, w: number, h: number): Placed => ({ ...place(id, 'note', w), h, at: { x, y, s: 0, r: 8 } });
  const p: Page = { id: 'p', name: '', fine: true, phone: [], tablet: [at('a', 0, 0, 6, 4), at('b', 6, 0, 6, 4), at('c', 0, 4, 12, 4)] };
  const [s] = seen(fitPage(p, 'tablet', [18, 14, 14, 20]), 1440, 960, [18, 14, 14, 20], false);
  assert.deepEqual(s.spots.map((o) => [o.w.id, o.col, o.row, o.cols, o.rows].join()), ['a,1,1,9,7', 'b,10,1,9,7', 'c,1,8,18,7']);
  // Nothing becomes too small to be of use: with no room left it goes on to the next screen.
  const many: Page = { ...p, tablet: Array.from({ length: 24 }, (_, i) => at(`w${i}`, (i % 6) * 2, Math.floor(i / 6) * 2, 2, 2)) };
  const less = seen(fitPage(many, 'tablet', [8, 6, 6, 8]), 1024, 768, [8, 6, 6, 8], false);
  assert.ok(less.length === 2 && less.every((o) => o.spots.every((x) => x.cols === 2 && x.rows === 2)));
});

test('a tablet page of before, with as many rows as it took, is cut where the screen ends', () => {
  const old = (rows: number): Page => ({ id: 'p', name: '', fine: true, phone: [], tablet: Array.from({ length: rows / 2 }, (_, i) => ({ ...place(`w${i}`, 'note', 12), at: { x: 0, y: i * 2, s: 0, r: 60 } })) });
  const c = cellsFor(1280, 800), ids = (n: number) => seen(fitPage(old(n), 'tablet', c), 1280, 800, c, false).map((s) => s.spots.map((o) => o.w.id).join(' '));
  assert.deepEqual(ids(6), ['w0 w1 w2']);
  assert.deepEqual(ids(8), ['w0 w1 w2 w3']);
  assert.deepEqual(ids(12), ['w0 w1 w2 w3', 'w4 w5']);
});

test('only good cells are kept', () => {
  assert.throws(() => readPages([{ ...homePage(), grid: { phone: [8, 4] } } as never]), /grid/);
  assert.throws(() => readPages([{ ...homePage(), grid: { tablet: [80, 4, 4, 4] } } as never]), /grid/);
  assert.deepEqual(readPages([{ ...homePage(), grid: { tablet: [14, 10, 10, 16], other: 1 } } as never])[0].grid, { tablet: [14, 10, 10, 16] });
});

async function panel(width: number, height: number, first = '', pages?: Page[]) {
  const pc = await demo(), p = await openPage(`try{localStorage.tips='off';${first}}catch{}`);
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } assert.fail(`never: ${what}`); };
  const shot = async (name: string) => { if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/cells-${name}-${width}.png`, await p.picture()); };
  if (pages) pc.show(pages);
  await p.size(width, height); await p.open(pc.url);
  await until("document.querySelector('.pager article.cell')"); await p.wait(400);
  return { pc, p, until, shot, stop: async () => { await p.stop(); pc.stop(); } };
}
const cellsIn = (root: string) => `Object.fromEntries([...document.querySelectorAll('${root} article.cell')].map(c=>{const r=c.getBoundingClientRect();return [c.dataset.id??c.dataset.type,[Math.round(r.width),Math.round(r.height)]]}))`;

/** With a gap below the one that is pulled; when there is none its neighbours make room (grow.test.ts). */
const roomy = (): Page[] => { const all = (k: number, r: number): Placed[] => [['glance', 0, r], ['vitals', 4 * k, r / 2]].map(([type, x, h]) => ({ ...place(type as 'glance', type as 'glance', 4 * k, 2), h: h as number, at: { s: 0, x: x as number, y: 0, r }, up: { s: 0, x: x ? 4 : 0, y: 0, r, w: 4, h: h as number } })); return [{ id: 'home', name: '', fine: true, phone: all(1, 4), tablet: all(1.5, 8) }]; };
for (const [width, height] of [[1280, 800], [960, 600], [1440, 960], [800, 1280], [851, 393]]) test(`with room, pulling one widget changes only that one, ${width} × ${height}`, { skip, timeout: 90_000 * patience }, async () => {
  const { p, until, shot, stop } = await panel(width, height, '', roomy());
  try {
    assert.ok(await p.run("(()=>{const g=document.querySelector('.pager .grid');return g.scrollHeight<=g.clientHeight+1})()"));
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))");
    await until("document.querySelector('.editor article.cell')"); await p.wait(500);
    const was = await p.run<Record<string, [number, number]>>(cellsIn('.editor')), rows = await p.run<string>("document.querySelector('.editor .grid').style.gridTemplateRows");
    const edge = (way: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector('.editor [data-id=vitals]').getBoundingClientRect();return [r.left+r.width/2,${way}]})()`);
    const [x, y] = await edge('r.top+r.height/2');
    await p.touch('touchStart', x, y); await p.wait(60); await p.touch('touchEnd'); await p.wait(400);
    const [ex, ey] = await edge('r.bottom-4');
    await p.touch('touchStart', ex, ey); await p.wait(60);
    for (let i = 1; i <= 10; i++) { await p.touch('touchMove', ex, ey + i * 12); await p.wait(20); }
    await p.wait(200); await shot('pull');
    const during = await p.run<Record<string, [number, number]>>(cellsIn('.editor'));
    await p.touch('touchEnd'); await p.wait(700); await shot('pulled');
    const now = await p.run<Record<string, [number, number]>>(cellsIn('.editor'));
    for (const after of [during, now]) for (const id of Object.keys(was)) {
      if (id === 'vitals') assert.ok(after[id][1] > was[id][1] + 20, `${after[id]} from ${was[id]}`);
      else assert.ok(Math.abs(after[id][0] - was[id][0]) <= 2 && Math.abs(after[id][1] - was[id][1]) <= 2, `${id}: ${was[id]} → ${after[id]}`);
    }
    assert.equal(await p.run("document.querySelector('.editor .grid').style.gridTemplateRows"), rows);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

for (const [width, height] of [[1280, 800], [851, 393], [393, 851]]) test(`the first time it says how the screen is divided, and the editor changes it, ${width} × ${height}`, { skip, timeout: 90_000 * patience }, async () => {
  const { p, until, shot, stop } = await panel(width, height, 'if(!sessionStorage.on){localStorage.removeItem("screen");sessionStorage.on=1}');
  const click = (text: string, css: string) => p.run(`[...document.querySelectorAll('${css}')].find(b=>b.textContent.includes(${JSON.stringify(text)})).click()`);
  const grid = () => p.run<string>("(()=>{const s=document.querySelector('.pager .grid').style;return s.gridTemplateColumns.match(/\\d+/)[0]+'x'+s.gridTemplateRows.match(/\\d+/)[0]})()");
  try {
    await until("document.querySelector('.pop .sizes')"); await p.wait(300); await shot('first');
    assert.equal(await p.run("document.querySelector('.pop [aria-checked=true] b').textContent"), 'Recomendada');
    // In the middle of the screen, and whole.
    const [l, t, r, b, over] = await p.run<number[]>("(()=>{const e=document.querySelector('.pop'),r=e.getBoundingClientRect(),y=e.querySelector('.body');return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom,y.scrollHeight-y.clientHeight]})()");
    assert.ok(Math.abs(l - r) <= 2 && Math.abs(t - b) <= 2 && t >= 0 && over <= 1, [l, t, r, b, over].join());
    const usual = await grid();
    await click('Grande', '.sizes button'); await click('Listo', '.pop button');
    await until("!document.querySelector('.pop')"); await p.wait(300);
    const large = await grid();
    assert.notEqual(large, usual);
    // It is asked once, and remembered.
    await p.run('location.reload()'); await p.wait(500); await until("document.querySelector('.pager article.cell')"); await p.wait(700);
    assert.ok(await p.run("!document.querySelector('.pop')"));
    assert.equal(await grid(), large);
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))");
    await until("document.querySelector('.editor .grid-size')"); await p.wait(300); await shot('editor');
    await p.run("document.querySelector('.editor .grid-size').click()"); await until("document.querySelector('.pop .sizes')");
    await click('Recomendada', '.sizes button'); await click('Listo', '.pop button'); await p.wait(400);
    assert.ok((await p.run<string>("document.querySelector('.editor .grid-size').textContent")).includes(usual.replace('x', ' × ')));
    assert.equal(await grid(), usual);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

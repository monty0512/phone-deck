/** The widget gallery and the small widgets on the built panel: filling a hole, adding by tap and by drag, and changing what was added. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { place, widgetTypes, type Page, type Placed, type WidgetType } from '../shared/layout.ts';
import { isMini, shapeOf } from '../web/src/layout.ts';
import { minis, miniTypes } from '../web/src/minis.ts';
import { drawn, putIn } from '../web/src/screens.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const wide = shapeOf('phone', false);
const sized = (id: string, type: WidgetType, w: number, h: number): Placed => ({ ...place(id, type, w, w), h });

test('what is added goes over the square that was touched, or to the next place with room', () => {
  const list = [{ ...sized('a', 'vitals', 4, 2), at: { s: 0, x: 0, y: 0, r: 4 } }, { ...sized('b', 'media', 4, 4), at: { s: 0, x: 4, y: 0, r: 4 } }, { ...sized('c', 'volume', 1, 1), at: { s: 0, x: 0, y: 2, r: 4 } }];
  const goes = (w: number, h: number, x: number, y: number) => { const o = drawn(putIn(list, sized('n', 'mic', w, h), wide, 4, 0, x, y), wide, 4).flatMap((q, s) => q.spots.filter((v) => v.w.id === 'n').map((v) => [s, v.col - 1, v.row - 1, v.cols, v.rows]))[0]; return o; };
  assert.deepEqual(goes(1, 1, 2, 3), [0, 2, 3, 1, 1]); assert.deepEqual(goes(2, 2, 3, 3), [0, 2, 2, 2, 2]); assert.deepEqual(goes(4, 1, 2, 3), [0, 0, 3, 4, 1]);
  // Those there make room for it on the same screen.
  assert.deepEqual(goes(4, 4, 2, 3), [0, 4, 0, 4, 4]);
  const full = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x, i) => ({ ...sized(x, 'note', 2, 2), at: { s: 0, x: (i % 4) * 2, y: i > 3 ? 2 : 0, r: 4 } }));
  // With nobody able to get smaller, on another one.
  assert.deepEqual(drawn(putIn(full, sized('n', 'note', 2, 2), wide, 4, 0, 7, 3), wide, 4).map((q) => q.spots.length), [8, 1]);
});

test('33 widgets have a small face, and only they go below two by two', () => {
  assert.equal(miniTypes.length, 33);
  // Every widget has a face for one cell; only a stack shows those of what it holds.
  assert.deepEqual(widgetTypes.filter((x) => !minis[x]), ['stack']);
  assert.deepEqual([isMini(sized('a', 'cpu', 1, 1), wide), isMini(sized('a', 'cpu', 2, 2), wide), isMini(sized('a', 'lock', 2, 2), wide)], [true, false, true]);
});

const pages: Page[] = [{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [sized('a', 'vitals', 4, 2), sized('b', 'media', 4, 4), sized('c', 'cpu', 1, 1), sized('d', 'volume', 1, 1), sized('e', 'net', 2, 1), sized('f', 'clock', 2, 1)] }];

for (const size of [[844, 390], [390, 844]] as [number, number][]) test(`the widget gallery, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(150); };
  const act = async (text: string) => { await p.run(`[...document.querySelectorAll('.edits .act')].find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`); await p.wait(150); };
  const types = () => p.run<string[]>("[...document.querySelectorAll('.editor .screens article.cell')].map(c=>c.dataset.type)");
  const inside = (css: string) => p.run<boolean>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1&&r.height>20})()`);
  try {
    pc.show(pages); await p.size(...size); await p.open(pc.url);
    await until("document.querySelectorAll('.pager article.cell').length===6");
    // A small one opens its large version.
    await click('.pager [data-type=cpu] button'); await until("document.querySelector('.pop')"); await click('.pop .close'); await until("!document.querySelector('.pop')");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))");
    if (size[0] > size[1]) {
      // A square opens the window with all of them; the squares stay as they were. Upright, the page fills the screen and leaves none.
      const holes = await p.run<number>("document.querySelectorAll('.editor button.hole').length");
      await click('.editor button.hole'); await until("document.querySelector('.gallery .show')");
      assert.equal(await p.run("document.querySelectorAll('.editor button.hole').length"), holes); assert.equal(await p.run("document.querySelectorAll('.editor .hole.here').length"), 1);
      const offered = await p.run<string[]>("[...document.querySelectorAll('.gallery [data-widget]')].map(x=>x.dataset.widget)");
      assert.ok(offered.length > 5 && offered.every((x) => widgetTypes.includes(x as WidgetType)));
      await click('.gallery .kinds button:nth-child(8)'); await until("document.querySelector('.gallery [data-widget=mic] .show')"); await click('.gallery [data-widget=mic] .show');
    } else {
      await click('.editor .plus'); await click('.pop [data-way=widget]'); await until("document.querySelector('.gallery [data-widget=mic] .show')"); await click('.gallery [data-widget=mic] .show');
      if (await p.run("!!document.querySelector('.pop .close')")) await click('.pop .close');
    }
    assert.ok((await types()).includes('mic'));
    // The bar of the one just added, with its way out always in sight.
    assert.ok(await inside('.edits .x'));
    await act('Duplicar'); assert.equal((await types()).filter((x) => x === 'mic').length, 2);
    await p.run("document.querySelector('.edits .x').click()"); await p.wait(150); await p.run("[...document.querySelectorAll('.editor header .act')].find(b=>b.textContent.trim()==='Deshacer').click()"); await p.wait(200); assert.equal((await types()).filter((x) => x === 'mic').length, 1);
    // The whole gallery: looked for with another word, then added at the size chosen.
    await click('.editor .plus'); await click('.pop [data-way=widget]'); await until("document.querySelectorAll('.gallery [data-widget]').length>6");
    assert.ok(await inside('.pop'));
    await p.run("{const i=document.querySelector('.pop input[type=search]');i.value='temperatura';i.dispatchEvent(new Event('input',{bubbles:true}))}"); await p.wait(200);
    assert.ok((await p.run<string[]>("[...document.querySelectorAll('.gallery [data-widget]')].map(x=>x.dataset.widget)")).includes('temp'));
    await click('.gallery [data-widget=temp] .show');
    assert.ok((await types()).includes('temp'));
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

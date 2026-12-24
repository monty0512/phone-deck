/** The widget gallery and the small widgets on the built panel: filling a hole, adding by tap and by drag, and changing what was added. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { place, widgetTypes, type Page, type Placed, type WidgetType } from '../shared/layout.ts';
import { isMini, shapeOf } from '../web/src/layout.ts';
import { minis, miniTypes } from '../web/src/minis.ts';
import { drawn, holeAt } from '../web/src/screens.ts';
import { browser, openPage } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const wide = shapeOf('phone', false);
const sized = (id: string, type: WidgetType, w: number, h: number): Placed => ({ ...place(id, type, w, w), h });

test('a hole is the largest free place around the finger', () => {
  const [screen] = drawn([{ ...sized('a', 'vitals', 4, 2), at: { s: 0, x: 0, y: 0, r: 4 } }, { ...sized('b', 'media', 4, 4), at: { s: 0, x: 4, y: 0, r: 4 } }, { ...sized('c', 'volume', 1, 1), at: { s: 0, x: 0, y: 2, r: 4 } }], wide, 4);
  assert.deepEqual(holeAt(screen, 8, 2, 2), { x: 1, y: 2, w: 3, h: 2 });
  assert.deepEqual(holeAt(screen, 8, 0, 3), { x: 0, y: 3, w: 4, h: 1 });
  assert.equal(holeAt(screen, 8, 5, 1), null);
});

test('32 widgets have a small face, and only they go below two by two', () => {
  assert.equal(miniTypes.length, 32);
  // Every widget has a face for one cell; only a stack shows those of what it holds.
  assert.deepEqual(widgetTypes.filter((x) => !minis[x]), ['stack']);
  assert.deepEqual([isMini(sized('a', 'cpu', 1, 1), wide), isMini(sized('a', 'cpu', 2, 2), wide), isMini(sized('a', 'lock', 2, 2), wide)], [true, false, true]);
});

const pages: Page[] = [{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [sized('a', 'vitals', 4, 2), sized('b', 'media', 4, 4), sized('c', 'cpu', 1, 1), sized('d', 'volume', 1, 1), sized('e', 'net', 2, 1), sized('f', 'clock', 2, 1)] }];

for (const size of [[844, 390], [390, 844]] as [number, number][]) test(`the widget gallery, ${size.join(' × ')}`, { skip, timeout: 90_000 }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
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
      // A hole offers only what fits, and stays in sight. Upright, the page fills the screen and leaves none.
      await click('.editor button.hole'); await until("document.querySelector('.gallery.here .show')");
      assert.ok(await inside('.editor .hole.here'));
      const offered = await p.run<string[]>("[...document.querySelectorAll('.gallery.here [data-widget]')].map(x=>x.dataset.widget)");
      assert.ok(offered.length > 5 && offered.every((x) => widgetTypes.includes(x as WidgetType)));
      await click('.gallery.here [data-widget=mic] .show');
    } else {
      await click('.editor footer .go'); await until("document.querySelector('.gallery [data-widget=mic] .show')"); await click('.gallery [data-widget=mic] .show');
      if (await p.run("!!document.querySelector('.pop .close')")) await click('.pop .close');
    }
    assert.ok((await types()).includes('mic'));
    // The bar of the one just added, with its way out always in sight.
    assert.ok(await inside('.edits .go'));
    await act('Duplicar'); assert.equal((await types()).filter((x) => x === 'mic').length, 2);
    await act('Quitar'); assert.equal((await types()).filter((x) => x === 'mic').length, 1);
    if (await p.run("!!document.querySelector('.edits .go')")) await click('.edits .go');
    // The whole gallery: looked for with another word, then added at the size chosen.
    await click('.editor footer .go'); await until("document.querySelectorAll('.gallery [data-widget]').length>6");
    assert.ok(await inside('.pop'));
    await p.run("{const i=document.querySelector('.pop input[type=search]');i.value='temperatura';i.dispatchEvent(new Event('input',{bubbles:true}))}"); await p.wait(200);
    assert.ok((await p.run<string[]>("[...document.querySelectorAll('.gallery [data-widget]')].map(x=>x.dataset.widget)")).includes('temp'));
    await click('.gallery [data-widget=temp] .show');
    assert.ok((await types()).includes('temp'));
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

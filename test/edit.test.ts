/** Changing a widget: one window for all of it, pulling it from its corners and two of them in one place. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { maxStack, place, type Page, type Placed } from '../shared/layout.ts';
import { joined } from '../web/src/join.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const id = (x: string) => `${x}'`;
test('two widgets become one stack in the larger place', () => {
  const small: Placed = { ...place('a', 'clock', 2, 2), h: 2 }, large: Placed = { ...place('b', 'vitals', 4, 4), h: 4 }, other = place('c', 'note', 2, 2);
  const out = joined([small, large, other], 'a', 'b', id);
  assert.deepEqual(out.map((w) => [w.id, w.type]), [['b', 'stack'], ['c', 'note']]);
  assert.deepEqual([out[0].w, out[0].h, out[0].stack!.map((x) => x.id)], [4, 4, ["b'", "a'"]]);
  // Into one that is a stack already, up to as many as fit.
  const again = joined(out, 'c', 'b', id);
  assert.deepEqual(again.map((w) => w.stack?.length), [3]);
  const full = { ...place('f', 'stack', 4, 4), stack: Array.from({ length: maxStack }, (_, i) => place(`p${i}`, 'clock', 4, 4)) };
  assert.equal(joined([full, small], 'a', 'f', id).length, 2);
  assert.equal(joined([small], 'a', 'b', id).length, 1);
});

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const pages: Page[] = [{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('v', 'vitals', 4, 4), h: 4 }, { ...place('c', 'clock', 4, 4), h: 2 }, { ...place('n', 'note', 2, 2), h: 2, text: 'hola' }] }];
for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`all of a widget in one window, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); };
  const touch = async (css: string) => { const [x, y] = await p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`); await p.touch('touchStart', x, y); await p.touch('touchEnd'); await p.wait(350); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(150); };
  const undo = async () => { await p.run("[...document.querySelectorAll('.editor header button')].find(b=>b.textContent.trim()==='Deshacer').click()"); await p.wait(150); };
  /** Everything that is not in a bar that slides is whole on the screen. */
  const whole = async (where: string) => assert.deepEqual(await p.run("(()=>{const b=document.querySelector('.pop').getBoundingClientRect();return [...document.querySelectorAll('.pop .pair button,.pop .pull,.pop [data-size]')].filter(e=>{const r=e.getBoundingClientRect();return r.width<20||r.left<b.left||r.right>b.right+1||r.top<b.top||r.bottom>b.bottom+1}).map(e=>e.className+e.textContent.trim())})()"), [], where);
  /** Once nothing slides to its place any more, which takes longer on a slow machine. */
  const still = async () => { await until("!document.getAnimations().some(a=>a.playState==='running'&&a.effect?.getComputedTiming().iterations!==Infinity)"); await p.wait(60); };
  const cell = (x: string) => `.editor .screens [data-id=${x}]`;
  try {
    pc.show(pages); await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until(`document.querySelector('${cell('v')}')`); await p.wait(500);
    await touch(cell('v')); await shot('edit-bar');
    // The three, whole and in sight, with the way out.
    assert.deepEqual(await p.run("[...document.querySelectorAll('.edits .act')].filter(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&b.scrollWidth<=b.clientWidth+1}).map(b=>b.textContent.trim())"), ['Personalizar', 'Duplicar', 'Juntar con otro', '']);
    assert.equal(await p.run(`document.querySelectorAll('${cell('v')} .edge').length`), 4);
    // Touched again it opens too.
    await touch(cell('v')); await until("document.querySelector('.pop [data-part=size]') && document.querySelector('.pop .pull')"); await p.wait(200); await whole('open');
    // In parts: its form and its colours, always beside its own section; then its size.
    assert.deepEqual(await p.run("[...document.querySelectorAll('.pop [data-tab]')].map(b=>b.dataset.tab)"), ['size', 'form', 'color']);
    await click('.pop [data-tab=form]'); await p.wait(200); await shot('custom-form'); assert.ok(await p.run("!!document.querySelector('.pop .pull')"));
    await click('.pop [data-look=ring]'); await click('.pop [data-tab=color]'); await click('.pop .dot[title="#143d33"]');
    assert.match(await p.run(`document.querySelector('${cell('v')}').getAttribute('style')`), /143d33|20, 61, 51/);
    await click('.pop [data-tab=size]'); await until("document.querySelector('.pop [data-part=size]')"); await p.wait(200); await shot('custom-size'); await whole('size');
    const sizeOf = () => p.run<string>("document.querySelector('.pop .said .now').textContent"), places = () => p.run<string>("[...document.querySelectorAll('.pop .stage article:not([data-id=v])')].map(a=>a.dataset.id+a.style.gridArea).sort().join()");
    // The neighbours fill what it leaves, so each size is compared with itself.
    await click('.pop [data-size=large]'); await p.wait(200); const was = await places();
    assert.equal(await p.run("document.querySelectorAll('.pop .stage article').length"), 3, 'the others are there');
    await click('.pop [data-size=medium]'); assert.match(await sizeOf(), /^4 columnas x 2 filas$/); await click('.pop [data-size=full]'); await shot('custom-full'); await whole('full'); assert.match(await p.run("document.querySelector('.pop .said').textContent"), /propia pantalla/);
    await click('.pop [data-size=large]'); assert.equal(await places(), was, 'whoever made room is back where it was');
    // Pulled from its corner, it grows right there.
    await still();
    const [hx, hy] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.pop .pull').getBoundingClientRect();return [r.right-5,r.bottom-5]})()"), one = await p.run<number>("(()=>{const r=document.querySelector('.pop .pull').getBoundingClientRect();return r.height/4})()");
    await p.touch('touchStart', hx, hy); for (let i = 1; i <= 6; i++) { await p.touch('touchMove', hx, hy - one * 2 * i / 6); await p.wait(20); } await shot('custom-pull'); await p.touch('touchEnd'); await p.wait(150); assert.match(await sizeOf(), /^4 columnas x 2 filas$/);
    // Pulled from its left side, its right one stays where it was; and from above, its foot.
    await click('.pop [data-size=large]');
    await still();
    const box = () => p.run<number[]>("(()=>{const r=document.querySelector('.pop .pull').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})()"), b0 = await box(), wide = (b0[2] - b0[0]) / 4;
    await p.touch('touchStart', b0[0] + 5, (b0[1] + b0[3]) / 2); for (let i = 1; i <= 6; i++) { await p.touch('touchMove', b0[0] + 5 + wide * 2 * i / 6, (b0[1] + b0[3]) / 2); await p.wait(20); } await p.touch('touchEnd'); await p.wait(150);
    const b1 = await box(); assert.match(await sizeOf(), /^2 columnas x 4 filas$/); assert.ok(Math.abs(b1[2] - b0[2]) < 3 && b1[0] > b0[0] + wide, 'the right side stays'); await shot('custom-left');
    await p.touch('touchStart', (b1[0] + b1[2]) / 2, b1[1] + 5); for (let i = 1; i <= 6; i++) { await p.touch('touchMove', (b1[0] + b1[2]) / 2, b1[1] + 5 + one * 2 * i / 6); await p.wait(20); } await p.touch('touchEnd'); await p.wait(150);
    const b2 = await box(); assert.match(await sizeOf(), /^2 columnas x 2 filas$/); assert.ok(Math.abs(b2[3] - b1[3]) < 3, 'the foot stays');
    await click('.pop [data-tab=form]'); await until("document.querySelector('.pop [data-look=ring][aria-pressed=true]')"); await click('.pop [data-done]'); await until("!document.querySelector('.pop')");
    // All of its sizes were one step back; its colour and its form, two more.
    for (let i = 0; i < 3; i++) await undo(); assert.equal(await p.run("[...document.querySelectorAll('.editor header button')].find(b=>b.textContent.trim()==='Deshacer').disabled"), true); await touch(cell('v'));
    // Cancel asks, and then leaves it as it was when the window opened.
    const looked = () => p.run<string>(`(()=>{const c=document.querySelector('${cell('v')}');return c.getAttribute('style')+c.className})()`), before = await looked();
    await touch(cell('v')); await until("document.querySelector('.pop [data-part=size]')"); await click('.pop [data-size=large]'); await click('.pop [data-tab=color]'); await click('.pop .dot[title="#3a2458"]'); await p.wait(150); assert.notEqual(await looked(), before);
    await click('.pop [data-cancel]'); await until("document.querySelector('.pop .drop')"); await shot('custom-ask'); await click('.pop .drop'); await until("!document.querySelector('.pop')"); assert.equal(await looked(), before);
    if (!(await p.run("!!document.querySelector('.edits')"))) await touch(cell('v'));
    // Joined with another one: the larger place, and the one being changed is the one that shows.
    await p.run("[...document.querySelectorAll('.edits .act')].find(b=>b.textContent.includes('Juntar')).click()"); await p.wait(150); await shot('join');
    await touch(cell('c')); await until("document.querySelector('.editor .drawer [data-sort]')"); await shot('joined');
    assert.deepEqual(await p.run("[...document.querySelectorAll('.editor .screens article.cell')].map(c=>c.dataset.type).sort()"), ['note', 'stack']);
    assert.equal(await p.run("document.querySelectorAll('.editor .drawer [data-sort]').length"), 2);
    await p.run("document.querySelector('.edits .x').click()"); await p.wait(150); assert.equal(await p.run("!!document.querySelector('.edits')"), false);
    await undo();
    assert.equal(await p.run("document.querySelectorAll('.editor .screens article.cell').length"), 3);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

// What can be changed in each kind of widget: its size and its colour always, a form or something to be told in some.
const kinds = ['disk', 'news', 'calendar', 'clock', 'sports', 'note', 'temp', 'weather', 'visualizer', 'buttons', 'discord'] as const;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`customizing each kind of widget, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), form = size[0] > 1000 ? 'tablet' : 'phone';
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  try {
    await p.size(...size);
    for (const type of kinds) {
      const mine = [{ ...place('x', type, 4, 4), h: 4 }, { ...place('y', 'vitals', 4, 4), h: 4 }];
      pc.show([{ id: 'one', name: 'Uno', fine: true, phone: form === 'phone' ? mine : [], tablet: form === 'tablet' ? mine : [] }]);
      await p.open(pc.url); await until("document.querySelector('.pager article.cell')"); await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until("document.querySelector('.editor .screens [data-id=x]')"); await p.wait(350);
      const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.editor .screens [data-id=x]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
      await p.touch('touchStart', x, y); await p.touch('touchEnd'); await until("document.querySelector('.edits .go')"); await p.run("document.querySelector('.edits .go').click()"); await until("document.querySelector('.pop .custom')"); await p.wait(250);
      const has = () => p.run<string>("[...document.querySelectorAll('.pop .tabrow [data-tab]')].map(b=>b.dataset.tab).join()");
      if (shots) fs.writeFileSync(`${shots}/kind-${type}-${size[0]}.png`, await p.picture());
      assert.equal(await has(), { disk: 'size,form,color,told', news: 'size,form,topics,outlets,color,more', clock: 'size,form,color,told', calendar: 'size,form,color', visualizer: 'size,form,color', weather: 'size,color' }[type as string] ?? 'size,color,told', type);
      assert.deepEqual(await p.run("(()=>{const b=document.querySelector('.pop').getBoundingClientRect();return [b.left<0||b.right>innerWidth||b.bottom>innerHeight,[...document.querySelectorAll('.pop .pair button,.pop .pull')].some(e=>{const r=e.getBoundingClientRect();return r.right>b.right||r.bottom>b.bottom||r.width<20})]})()"), [false, false], type);
      if (type !== 'note') continue;
      // Its title is changed by touching it.
      await p.run("document.querySelector('.pop .named').click()"); await until("document.activeElement.matches('.pop input.name')"); await p.run("(()=>{const i=document.querySelector('.pop input.name');i.value='Compras';i.dispatchEvent(new Event('input',{bubbles:true}));i.blur()})()"); await until("document.querySelector('.pop .named').textContent.includes('Compras')");
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

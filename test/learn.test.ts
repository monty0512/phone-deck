/** The grid of sizes and the themes that can be deleted, on the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { mergeSettings, defaults } from '../agent/config.ts';
import { place, type Page } from '../shared/layout.ts';
import { builtInThemes, type Settings } from '../shared/types.ts';
import { shownThemes, withoutTheme } from '../web/src/themes.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const pages: Page[] = [{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('v', 'vitals', 4, 4), w: 4, h: 2 }, { ...place('m', 'media', 4, 4), h: 4 }] }, { id: 'two', name: 'Dos', fine: true, tablet: [], phone: [place('c', 'clock', 4, 4)] }];

test('deleting themes: the next one takes over, and one always stays', () => {
  const s: Settings = { ...defaults().settings, dayTheme: 'light', nightTheme: 'midnight' };
  assert.deepEqual(shownThemes(s).slice().sort(), [...builtInThemes].sort());
  const patch = withoutTheme(s, 'midnight')!;
  assert.deepEqual([patch.hiddenThemes, patch.theme, patch.nightTheme, patch.dayTheme], [['midnight'], 'oled', 'oled', undefined]);
  assert.equal(mergeSettings(s, patch), null);
  while (shownThemes(s).length > 1) { const gone = withoutTheme(s, shownThemes(s)[0])!; assert.ok(gone); assert.equal(mergeSettings(s, gone), null); assert.ok([s.theme, s.dayTheme, s.nightTheme].every((x) => shownThemes(s).includes(x))); }
  assert.equal(withoutTheme(s, shownThemes(s)[0]), null);
  for (const bad of [['nope'], ['oled', 'oled'], 'oled', [1]]) assert.equal(mergeSettings(s, { hiddenThemes: bad }), 'hiddenThemes');
});

async function panel(size: [number, number], first: string) {
  const pc = await demo(), p = await openPage(first);
  pc.show(pages); pc.sets({ theme: 'midnight', hiddenThemes: [], themes: [] });
  await p.size(...size); await p.open(pc.url);
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await until("document.querySelector('.pager article.cell')");
  return { pc, p, until, tag: size[0],
    shot: async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); },
    click: async (css: string, text = '') => { await until(`[...document.querySelectorAll(${JSON.stringify(css)})].some(b=>b.textContent.includes(${JSON.stringify(text)}))`); await p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].find(b=>b.textContent.includes(${JSON.stringify(text)})).click()`); await p.wait(150); },
    open: (tool: string) => p.run(`dispatchEvent(new CustomEvent('config-open',{detail:${JSON.stringify(tool)}}))`),
    middle: (css: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`),
    stop: async () => { await p.stop(); pc.stop(); } };
}

for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`the size grid and the theme bin, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const { pc, p, until, shot, click, open, middle, stop } = await panel(size, "try{localStorage.tips='off'}catch{}");
  try {
    await open('editor'); await until("document.querySelector('.editor [data-id=v]')"); await p.wait(300);
    const [x, y] = await middle('.editor [data-id=v]'); await p.touch('touchStart', x, y); await p.touch('touchEnd'); await until("document.querySelector('.edits')");
    await click('.edits .act', 'Personalizar'); await until("document.querySelector('.pop .pull')"); await p.wait(300);
    // The finger pulls it to one cell: the smallest there is.
    const now = () => p.run<string>("document.querySelector('.pop .said .now').textContent"), [w0, h0, a, b] = await p.run<number[]>("(()=>{const r=document.querySelector('.pop .pull').getBoundingClientRect();return [r.width,r.height,r.right-6,r.bottom-6]})()");
    await p.touch('touchStart', a, b); await p.wait(60); for (let i = 1; i <= 8; i++) { await p.touch('touchMove', a - w0 * i / 8, b - h0 * i / 8); await p.wait(20); } await shot('grid'); await p.touch('touchEnd'); await p.wait(100);
    assert.match(await now(), /^1 columna x 1 fila$/); await shot('grid-one');
    await click('.pop [data-done]'); await until("document.querySelector('.editor [data-id=v] .small, .editor [data-id=v] .in')");
    assert.match(await p.run("document.querySelector('.editor [data-id=v]').getAttribute('style')"), /\/ span 1 \/ span 1/);

    await open('themes'); await until("document.querySelector('.theme[data-sort=oled]')"); await p.wait(300);
    const [tx, ty] = await middle('.theme[data-sort=midnight]');
    await p.touch('touchStart', tx, ty); await until("document.querySelector('.bin.on')"); await p.wait(100);
    for (let i = 1; i <= 8; i++) { await p.touch('touchMove', tx + (size[0] / 2 - tx) * i / 8, ty + (size[1] - 28 - ty) * i / 8); await p.wait(20); }
    await p.wait(200); await shot('theme-bin'); await p.touch('touchEnd'); await p.wait(700);
    // A busy computer may take longer to send it.
    const saved = () => pc.asked.find((x) => x.startsWith('PATCH /api/edit/settings'));
    for (let i = 0; i < 50 && !saved(); i++) await p.wait(100);
    const sent = JSON.parse(saved()!.replace('PATCH /api/edit/settings ', ''));
    assert.deepEqual([sent.hiddenThemes, sent.theme], [['midnight'], 'oled']);
    pc.sets(sent); await until("!document.querySelector('.theme[data-sort=midnight]')"); await p.wait(200); await shot('theme-gone');
    await click('.recover', 'Recuperar temas (1)');
    assert.match(pc.asked.at(-1)!, /"hiddenThemes":\[\]/);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('a window opens at once, whole: nothing of it moves, and the touch leaves no square', { skip, timeout: 60_000 * patience }, async () => {
  const x = await panel([800, 360], "try{localStorage.tips='off'}catch{}");
  try {
    x.pc.show([{ id: 'sky', name: 'Cielo', fine: true, tablet: [], phone: [{ ...place('s', 'weather', 4, 4), h: 2 }] }]);
    await x.click('article.cell .open'); await x.until("document.querySelector('.back .pop')");
    assert.deepEqual(await x.p.run(`[...document.querySelectorAll('.back,.pop')].map(e=>e.getAnimations().length+getComputedStyle(e).animationName)`), ['0none', '0none']);
    assert.equal(await x.p.run(`getComputedStyle(document.querySelector('.pop button')).webkitTapHighlightColor`), 'rgba(0, 0, 0, 0)');
  } finally { await x.stop(); }
});

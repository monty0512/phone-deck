/** The tutorial, the grid of sizes and the themes that can be deleted, on the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { mergeSettings, defaults } from '../agent/config.ts';
import { place, type Page } from '../shared/layout.ts';
import { builtInThemes, type Settings } from '../shared/types.ts';
import { shownThemes, withoutTheme } from '../web/src/themes.ts';
import { browser, openPage } from './browser.ts';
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
  const until = async (what: string) => { for (let i = 0; i < 60; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await until("document.querySelector('.pager article.cell')");
  return { pc, p, until, tag: size[0],
    shot: async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); },
    click: async (css: string, text = '') => { await until(`[...document.querySelectorAll(${JSON.stringify(css)})].some(b=>b.textContent.includes(${JSON.stringify(text)}))`); await p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].find(b=>b.textContent.includes(${JSON.stringify(text)})).click()`); await p.wait(150); },
    open: (tool: string) => p.run(`dispatchEvent(new CustomEvent('config-open',{detail:${JSON.stringify(tool)}}))`),
    middle: (css: string) => p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`),
    stop: async () => { await p.stop(); pc.stop(); } };
}

for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`the tutorial, ${size.join(' × ')}`, { skip, timeout: 90_000 }, async () => {
  const { pc, p, until, shot, click, open, stop } = await panel(size, "try{localStorage.guide='1'}catch{};window.PhoneDeckApp={is:false,locked(){return this.is},lock(on){this.is=on;dispatchEvent(new CustomEvent('phonedeck-lock',{detail:{on,asked:on}}))}}");
  /** Waits for the bubble about this, looks that it is whole on screen and off what it points at, and says it was understood. */
  const tip = async (id: string, words: string) => {
    await until(`document.querySelector('.teach p')?.textContent.includes(${JSON.stringify(words)})`); await p.wait(250); await shot(`tip-${id}`);
    const fit = await p.run<[boolean, boolean]>("(()=>{const b=document.querySelector('.teach .bubble').getBoundingClientRect(),h=document.querySelector('.teach .hole')?.getBoundingClientRect();return [b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,!!h&&h.width>0]})()");
    assert.deepEqual(fit, [true, true], id);
    await click('.teach button', 'Entendido'); await until("!document.querySelector('.teach')");
  };
  try {
    await tip('pages', 'cambiar de página');
    await open('editor'); await tip('editor', 'moverlo');
    await click('.editor footer .go'); await tip('widget', 'agregarlo');
    await click('.gallery [data-widget] .size'); await tip('size', 'cuadrícula'); await click('.pop .done');
    await click('.pop .close'); await open('themes'); await tip('themes', 'probarlo');
    await open('buttons'); await tip('buttons', 'ordenarlo');
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:''}))");
    pc.tells('notice', { id: 'n1', app: 'Chat', who: 'Persona', text: 'Un mensaje inventado', time: Date.now(), reply: false }); await tip('notice', 'Deslízalo');
    await click('.lock'); await tip('lock', 'mantén pulsado el candado'); await p.run('PhoneDeckApp.lock(false)');
    // Once each.
    await open('themes'); await p.wait(900); assert.equal(await p.run("!!document.querySelector('.teach')"), false);
    // Asked for again from the settings, and then skipped: all of it.
    await open('settings'); await click('.row button', 'Ver otra vez'); await until("document.querySelector('.teach')");
    await click('.teach button', 'Saltar'); await open('editor'); await p.wait(900);
    assert.equal(await p.run("!!document.querySelector('.teach')"), false); assert.equal(await p.run('localStorage.tips'), 'off');
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`the size grid and the theme bin, ${size.join(' × ')}`, { skip, timeout: 90_000 }, async () => {
  const { pc, p, until, shot, click, open, middle, stop } = await panel(size, "try{localStorage.tips='off'}catch{}");
  try {
    const wide = size[0] > size[1], columns = wide ? 8 : 4;
    await open('editor'); await until("document.querySelector('.editor [data-id=v]')"); await p.wait(300);
    const [x, y] = await middle('.editor [data-id=v]'); await p.touch('touchStart', x, y); await p.touch('touchEnd'); await until("document.querySelector('.edits')");
    await click('.edits .act', 'Tamaño'); await until("document.querySelector('.pop .cells')"); await p.wait(300);
    // The finger slides to one cell: the smallest there is.
    const spot = (c: number, r: number) => p.run<[number, number]>(`(()=>{const e=document.querySelectorAll('.pop .cells i')[${r * columns + c}].getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]})()`);
    const a = await spot(2, 1), b = await spot(0, 0);
    await p.touch('touchStart', ...a); await p.wait(60); assert.match(await p.run("document.querySelector('.pop .now').textContent"), /^3 columnas x 2 filas$/); await shot('grid');
    await p.touch('touchMove', ...b); await p.touch('touchEnd'); await p.wait(100);
    assert.match(await p.run("document.querySelector('.pop .now').textContent"), /^1 columna x 1 fila$/); await shot('grid-one');
    await click('.pop .done'); await until("document.querySelector('.editor [data-id=v] .small, .editor [data-id=v] .in')");
    assert.match(await p.run("document.querySelector('.editor [data-id=v]').getAttribute('style')"), /\/ span 1 \/ span 1/);

    await open('themes'); await until("document.querySelector('.theme[data-sort=oled]')"); await p.wait(300);
    const [tx, ty] = await middle('.theme[data-sort=midnight]');
    await p.touch('touchStart', tx, ty); await p.wait(400);
    for (let i = 1; i <= 8; i++) { await p.touch('touchMove', tx + (size[0] / 2 - tx) * i / 8, ty + (size[1] - 28 - ty) * i / 8); await p.wait(20); }
    await p.wait(200); await shot('theme-bin'); await p.touch('touchEnd'); await p.wait(700);
    const sent = JSON.parse(pc.asked.find((x) => x.startsWith('PATCH /api/edit/settings'))!.replace('PATCH /api/edit/settings ', ''));
    assert.deepEqual([sent.hiddenThemes, sent.theme], [['midnight'], 'oled']);
    pc.sets(sent); await until("!document.querySelector('.theme[data-sort=midnight]')"); await p.wait(200); await shot('theme-gone');
    await click('.recover', 'Recuperar temas (1)');
    assert.match(pc.asked.at(-1)!, /"hiddenThemes":\[\]/);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('a window opens at once, whole: nothing of it moves, and the touch leaves no square', { skip, timeout: 60_000 }, async () => {
  const x = await panel([800, 360], "try{localStorage.tips='off'}catch{}");
  try {
    x.pc.show([{ id: 'sky', name: 'Cielo', fine: true, tablet: [], phone: [{ ...place('s', 'weather', 4, 4), h: 2 }] }]);
    await x.click('article.cell .open'); await x.until("document.querySelector('.back .pop')");
    assert.deepEqual(await x.p.run(`[...document.querySelectorAll('.back,.pop')].map(e=>e.getAnimations().length+getComputedStyle(e).animationName)`), ['0none', '0none']);
    assert.equal(await x.p.run(`getComputedStyle(document.querySelector('.pop button')).webkitTapHighlightColor`), 'rgba(0, 0, 0, 0)');
  } finally { await x.stop(); }
});

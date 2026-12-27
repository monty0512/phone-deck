/** Themes: made from nothing, from one of the app or from a picture, and what is kept of them. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { defaults, isCustomTheme } from '../agent/config.ts';
import { Pictures } from '../agent/pictures.ts';
import { makeBackup, readBackup, restoreSteps } from '../shared/backup.ts';
import { place, type Page } from '../shared/layout.ts';
import type { CustomTheme } from '../shared/types.ts';
import { reads, solids } from '../web/src/blur.ts';
import { accentsFor, behind, fromPicture, tonesOf } from '../web/src/palette.ts';
import { readTheme, writeTheme } from '../web/src/themefile.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const base: CustomTheme = { id: 'c-one', name: 'Uno', bg: '#101010', card: '#202020', accent: '#ff8800', text: '#ffffff', radius: 14, scale: 100 };
const paint = (...parts: [string, number][]) => new Uint8ClampedArray(parts.flatMap(([c, n]) => Array.from({ length: n }, () => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(255)).flat()));
/** Any bytes that begin as a JPEG does. */
const jpeg = (n = 200) => `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array.from({ length: n }, (_, i) => i % 251)]).toString('base64')}`;

test('the colours of a picture always leave something to read', () => {
  const night = tonesOf(paint(['#0a1a30', 500], ['#1c3c60', 300], ['#e08030', 90], ['#30b0a0', 40]));
  assert.equal(night.colors.length, 3); assert.ok(night.light < .3); assert.equal(night.vivid.length, 3);
  for (const px of [paint(['#0a1a30', 500], ['#e08030', 90]), paint(['#ffffff', 700], ['#f0e0d0', 200], ['#2060c0', 60]), paint(['#808080', 900]), paint(['#ff0000', 400], ['#00ff00', 400], ['#0000ff', 400]), paint(['#000000', 9])]) {
    const tones = tonesOf(px);
    for (const photo of [null, { id: 'a'.repeat(32), blur: 15, dark: tones.light > .6 ? 48 : 35 }]) {
      const t = fromPicture(base, tones, photo), seen = behind(t.blur!, t.photo);
      assert.ok(isCustomTheme(t), JSON.stringify(t)); assert.deepEqual(solids(seen), { text: t.text, bg: t.bg, card: t.card });
      assert.ok(accentsFor(seen, tones.vivid).length, 'there is always an accent');
      if (!photo) assert.ok(reads(seen, t.accent), JSON.stringify(t));
    }
  }
});

test('a theme with a picture: only a whole one is taken, and its file carries the picture', () => {
  const theme = fromPicture(base, tonesOf(paint(['#0a1a30', 500], ['#e08030', 90])), { id: 'b'.repeat(32), blur: 15, dark: 35 });
  for (const bad of [{ ...theme, photo: { ...theme.photo!, id: '../x' } }, { ...theme, photo: { ...theme.photo!, dark: 95 } }, { ...theme, photo: { id: theme.photo!.id } }, { ...theme, blur: undefined }, { ...theme, more: 1 }]) assert.equal(isCustomTheme(JSON.parse(JSON.stringify(bad))), false);
  const file = readTheme(writeTheme(theme, jpeg()))!;
  assert.equal(file.picture, jpeg()); assert.deepEqual(file.theme.photo, { id: '', blur: 15, dark: 35 }); assert.equal('id' in file.theme, false);
  assert.equal(readTheme(writeTheme(base))!.theme.bg, '#101010');
  const text = JSON.parse(writeTheme(theme, jpeg()));
  for (const bad of [{ ...text, picture: 'data:image/svg+xml;base64,AAAA' }, { ...text, picture: undefined }, { ...text, blur: undefined }, { ...text, deskpilot: 'page' }]) assert.equal(readTheme(JSON.stringify(bad)), null);
  assert.equal(readTheme('no'), null);
});

test('pictures are kept once, named by what they are, and go when no theme uses them', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-pictures-')), store = new Pictures(home);
  try {
    const id = store.put(jpeg())!;
    assert.match(id, /^[0-9a-f]{32}$/); assert.equal(store.put(jpeg()), id); assert.equal(store.get(id), jpeg());
    for (const bad of ['', 'hola', 5, null, `data:image/jpeg;base64,${Buffer.from('no es una imagen'.repeat(20)).toString('base64')}`, jpeg(700_000)]) assert.equal(store.put(bad), null);
    for (const bad of ['', '../config.json', id + '0']) assert.equal(store.get(bad), null);
    const file = path.join(home, 'pictures', id), old = new Date(Date.now() - 2 * 86_400_000);
    store.tidy(''); assert.ok(store.get(id), 'one just chosen stays a while');
    fs.utimesSync(file, old, old); store.tidy(`…${id}…`); assert.ok(store.get(id)); store.tidy(''); assert.equal(store.get(id), null);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('a backup carries the pictures of its themes and puts them back first', () => {
  const c = defaults();
  c.settings.themes = [fromPicture(base, tonesOf(paint(['#0a1a30', 5])), { id: 'b'.repeat(32), blur: 15, dark: 35 })];
  const s = { ...c, devices: [] }, b = readBackup(JSON.stringify(makeBackup(s, [], [], '', 1, { ['b'.repeat(32)]: jpeg() })))!;
  assert.deepEqual(restoreSteps(b, s)[0], ['POST', '/api/pictures', { data: jpeg() }]); assert.equal(restoreSteps(b, s)[1][1], '/api/admin/settings');
  assert.equal(readBackup(JSON.stringify({ ...b, pictures: { x: 'http://example.com' } })), null);
});

const pages: Page[] = [{ id: 'one', name: 'Uno', fine: true, tablet: [{ ...place('a', 'vitals', 4, 4), h: 4 }, { ...place('b', 'media', 4, 4), h: 4 }], phone: [{ ...place('a', 'vitals', 4, 4), h: 2 }, { ...place('b', 'media', 4, 4), h: 2 }, { ...place('c', 'clock', 2, 2), h: 2 }, { ...place('d', 'weather', 2, 2), h: 2 }, { ...place('e', 'volume', 2, 2), h: 2 }] }];

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`themes on the phone, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage('');
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(120); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/theme-${name}-${size[0]}.png`, await p.picture()); };
  const whole = async (name: string) => assert.deepEqual(await p.run(`(()=>{const b=document.querySelector('.pop').getBoundingClientRect();return [...document.querySelectorAll('.pop button,.pop input:not([hidden])')].filter(e=>!e.closest('.inks, .seen')).filter(e=>{const r=e.getBoundingClientRect();return r.left<b.left-1||r.right>b.right+1}).map(e=>e.className+e.textContent.trim())})()`), [], name);
  const sent = () => JSON.parse(pc.asked.findLast((a) => a.startsWith('PATCH /api/edit/settings'))!.slice('PATCH /api/edit/settings '.length));
  try {
    pc.sets({ lang: 'es', theme: 'midnight', themes: [] }); pc.show(pages); await p.size(...size); await p.open(pc.url); await until("document.querySelectorAll('.pager article.cell').length");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'themes'}))"); await until("document.querySelector('.grid-themes .new')"); await p.wait(200); await shot('all');
    assert.equal(await p.run("document.querySelectorAll('.new').length"), 1); assert.equal(await p.run("[...document.querySelector('.grid-themes').children].slice(0,2).map(e=>e.dataset.sort??e.className.split(' ')[0]).join()"), 'cover,new');
    // One kind at a time.
    await click('[data-tab=kindLight]'); assert.deepEqual(await p.run("[...document.querySelectorAll('.theme')].map(e=>e.dataset.sort)"), ['light', 'cream', 'pastel']); await click('[data-tab=all]');
    assert.equal(await p.run("document.querySelectorAll('.theme').length === document.querySelectorAll('.theme .edit').length"), true);
    // From nothing: blurred first, then plain, and back to what it was.
    await click('.new'); await until("document.querySelector('.theme-maker .fit .cell')"); await p.wait(200); await shot('blur'); await whole('blur');
    const tints = () => p.run<string>("getComputedStyle(document.querySelector('.theme-maker .fit')).backgroundImage"), was = await tints();
    await click('.theme-maker [data-tab=solid]'); await p.wait(80); await shot('solid'); await whole('solid'); assert.equal(await tints(), 'none');
    await click('[data-part="0"]'); await click('.tints .ink:nth-child(5)'); assert.equal(await p.run("getComputedStyle(document.querySelector('.theme-maker .fit')).backgroundColor"), 'rgb(7, 26, 38)');
    await click('.theme-maker [data-tab=blur]'); assert.equal(await tints(), was);
    // From a picture.
    await click('.theme-maker [data-tab=photo]'); await shot('empty'); await whole('empty');
    await p.run("(async()=>{const c=document.createElement('canvas');c.width=1600;c.height=900;const g=c.getContext('2d');const s=g.createLinearGradient(0,0,0,900);s.addColorStop(0,'#1b2a5c');s.addColorStop(.55,'#d9683f');s.addColorStop(.7,'#f7c873');s.addColorStop(.71,'#16324a');s.addColorStop(1,'#081826');g.fillStyle=s;g.fillRect(0,0,1600,900);g.fillStyle='#ffe9b8';g.beginPath();g.arc(1050,520,90,0,7);g.fill();const b=await new Promise(r=>c.toBlob(r,'image/jpeg'));const d=new DataTransfer();d.items.add(new File([b],'mar.jpg',{type:'image/jpeg'}));const i=document.querySelector('.theme-maker input[accept^=image]');i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()");
    await until("getComputedStyle(document.querySelector('.theme-maker .fit')).backgroundImage.startsWith('url(\"data:image/jpeg')"); await p.wait(250); await shot('photo'); await whole('photo');
    assert.ok(await p.run("document.querySelectorAll('.tints .ink').length >= 3"));
    await click('[data-use=tones]'); assert.match(await tints(), /^linear-gradient/); await p.wait(100); await shot('tones'); await whole('tones'); await click('[data-use=whole]');
    // A file with someone's picture in it is only made after saying so.
    await p.run("[...document.querySelectorAll('.theme-maker .act')].at(-1).click()"); await until("document.querySelector('.theme-maker .warn')"); await p.run("document.querySelector('.theme-maker .warn').scrollIntoView()"); await shot('warn'); await whole('warn');
    await p.run("(()=>{const i=document.querySelector('.pop .title');i.value='Mar';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await click('.pop .keep'); await until("!document.querySelector('.theme-maker')");
    const { themes, theme } = sent(); assert.equal(themes[0].name, 'Mar'); assert.equal(theme, themes[0].id); assert.ok(isCustomTheme(themes[0])); assert.ok(themes[0].photo!.id);
    // Worn by the whole panel, also after opening it again.
    pc.sets({ themes, theme }); await until("getComputedStyle(document.body).backgroundImage.startsWith('url(\"data')"); await p.wait(200); await shot('mine');
    await p.open(pc.url); await until("document.querySelector('.pager article.cell') && getComputedStyle(document.body).backgroundImage.startsWith('url(\"data')"); await p.wait(200); await shot('panel');
    // Its pencil changes it itself; that of one of the app makes a copy.
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'themes'}))"); await click('.theme.on .edit'); await until("document.querySelector('.pop .title')?.value === 'Mar'"); await click('.pop .close');
    await click('[data-sort=light] .edit'); await until("document.querySelector('.theme-maker')"); await p.wait(150); await shot('copy'); await click('.pop .keep'); await until("!document.querySelector('.theme-maker')");
    const next = sent().themes; assert.equal(next.length, 2); assert.equal(next[1].name, 'Claro 2'); assert.equal(next[1].bg, '#eef0f4');
    pc.sets({ themes: next }); await click('[data-tab=mine]'); await until("document.querySelectorAll('.theme').length === 2");
    await click('.theme.on .edit'); await click('.pop .gone'); await click('.pop .gone'); await until("!document.querySelector('.theme-maker')"); assert.deepEqual(sent().themes.map((x: CustomTheme) => x.name), ['Claro 2']);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { place, type Look, type Page, type Placed } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { demo } from './demo.ts';

const skip = !browser && 'needs Chrome or Edge', shots = process.env.SHOTS;
const song = { title: 'Luces de la costa', artist: 'Los Faroles', album: 'Verano lento', playing: true, length: 214_000, at: 79_000, seek: true, cover: 'a', source: 'chrome.exe' };
/** With another under it when it is not as tall as the screen. */
const list = (w: number, h: number, look: Look, by = 1): Placed[] => [{ ...place('v', 'media', w * by, w * by), h, look, at: { s: 0, x: 0, y: 0, r: 4 } }, ...(h < 4 ? [{ ...place('c', 'clock', w * by, w * by), h: 4 - h, at: { s: 0, x: 0, y: h, r: 4 } }] : [])];
const one = (w: number, h: number, look: Look = ''): Page => ({ id: 'm', name: 'Música', fine: true, tablet: list(w, h, look, 1.5), phone: list(w, h, look) });
/** The buttons that are not whole inside the widget, or are over another. */
const wrong = `(()=>{const c=document.querySelector('.pager .cell:has(.transport)'),b=c.getBoundingClientRect();
  const seen=[...c.querySelectorAll('.transport button, .volume .mute, .volume .device, .volume button:last-child')].filter((x,i,l)=>l.indexOf(x)===i&&x.checkVisibility());
  const r=seen.map((x)=>[x.getAttribute('aria-label')||x.className,x.getBoundingClientRect()]);
  return JSON.stringify({n:r.length,out:r.filter(([,x])=>x.left<b.left-1||x.right>b.right+1||x.top<b.top-1||x.bottom>b.bottom+1).map(([n])=>n),
    over:r.flatMap(([n,x],i)=>r.slice(i+1).filter(([,y])=>x.left<y.right-6&&y.left<x.right-6&&x.top<y.bottom-8&&y.top<x.bottom-8).map(([m])=>n+' × '+m))})})()`;

for (const [width, height] of [[800, 360], [850, 390], [932, 430], [390, 844], [1280, 800]] as const) test(`${width} × ${height}: every style of the music has all its buttons, whole`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), bad: string[] = [];
  try {
    pc.says({ media: { ...song, shuffle: false, repeat: 'off' } });
    let first = true;
    const upright = height > width;
    await p.size(width, height);
    for (const [w, h, look] of [...(['', 'cover', 'stage', 'vinyl'] as Look[]).map((l) => [8, 4, l] as const), [4, 4, ''], [4, 2, ''], [8, 2, '']] as [number, number, Look][]) {
        pc.show([one(w, h, look)]);
        if (first) { await p.open(pc.url); first = false; }
        for (let i = 0; i < 60 && !(await p.run("!!document.querySelector('.pager article.cell .transport')")); i++) await p.wait(100);
        await p.wait(450);
        for (let i = 0; i < 30 && !(await p.run("!!document.querySelector('.pager article.cell .transport')")); i++) await p.wait(100);
        const r = JSON.parse(await p.run(wrong)), name = `${width}-${w}x${h}-${look || 'whole'}`;
        if (shots) fs.writeFileSync(`${shots}/${name}.png`, await p.picture());
        // Shuffle, previous, play, next, repeat, silence and where it sounds.
        const least = upright || h === 4 || w === 8 || width > 1000 ? 7 : 6;
        if (r.n < least || r.out.length || r.over.length) bad.push(`${name}: ${JSON.stringify(r)}`);
    }
    assert.deepEqual(bad, []); assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

test('shuffle and repeat that are not allowed look dimmed and say why', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  try {
    pc.says({ media: { ...song, shuffle: null, repeat: null } }); pc.show([one(8, 4)]);
    await p.size(850, 390); await p.open(pc.url);
    for (let i = 0; i < 60 && !(await p.run("document.querySelectorAll('.transport .mode[aria-disabled=true]').length===2")); i++) await p.wait(100);
    for (const [n, words] of [[0, 'Chrome no permite el modo aleatorio'], [1, 'Chrome no permite repetir']] as const) {
      await p.run(`document.querySelectorAll('.transport .mode')[${n}].click()`); await p.wait(150);
      assert.equal(await p.run("document.querySelector('.toast.show').textContent"), words);
    }
    if (shots) fs.writeFileSync(`${shots}/dimmed.png`, await p.picture());
    assert.ok(!pc.asked.some((x) => x.includes('shuffle') || x.includes('repeat')));
    // On the whole screen too, with where it sounds.
    await p.run("dispatchEvent(new Event('music-open'))"); await p.wait(500);
    assert.equal(await p.run("document.querySelectorAll('.music .transport button').length"), 5);
    assert.ok(await p.run("[...document.querySelectorAll('.music .left .device')].some(x=>x.checkVisibility())"));
    if (shots) fs.writeFileSync(`${shots}/full.png`, await p.picture());
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

for (const [w, h] of [[850, 390], [390, 844]] as const) test(`${w} × ${h}: taking the whole screen, the music has its cover behind the panel`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (js: string) => { for (let i = 0; i < 80; i++) { if (await p.run(js)) return; await p.wait(100); } assert.fail(js); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/behind-${name}-${w}.png`, await p.picture()); };
  const text = () => p.run<string>("getComputedStyle(document.querySelector('header .where')).color"), last = () => p.run<string>("document.querySelector('.sung')?.style.background??''");
  const light = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).every((x) => +x > 170), away = "!document.querySelector('.sung')&&!document.querySelector('.cell.bare')";
  const clear = "getComputedStyle(document.querySelector('.cell.bare')).backgroundColor==='rgba(0, 0, 0, 0)'&&!document.querySelector('.cell.bare .tint')?.checkVisibility()";
  try {
    // A light theme: what is written has to become light too.
    pc.sets({ theme: 'light' }); pc.says({ media: { ...song, cover: 'loud' } }); pc.show([one(8, 4)]);
    await p.size(w, h); await p.open(pc.url); await until("document.querySelectorAll('.sung').length===1"); await until(clear); await p.wait(900); await shot('loud');
    const first = await last(); assert.match(first, /url\("data:image/); assert.ok(light(await text()));
    // Another song: another picture, and only one stays.
    pc.says({ media: { ...song, title: 'Otra', cover: 'white' } }); await until(`document.querySelectorAll('.sung').length===1&&document.querySelector('.sung').style.background!==${JSON.stringify(first)}`); await p.wait(900); assert.ok(light(await text())); await shot('white');
    pc.says({ media: { ...song, title: 'Gris', cover: 'grey' } }); await p.wait(2200); assert.ok(light(await text())); await shot('grey');
    for (const look of ['cover', 'stage', 'vinyl'] as Look[]) { pc.show([one(8, 4, look)]); await until(`document.querySelector('.cell.bare .big.${look === 'cover' ? 'large' : look}')`); await p.wait(400); await shot(look); }
    // Nothing playing, sharing the screen, or with a colour chosen for it: the theme's own.
    pc.says({ media: null }); await until(away); assert.ok(!light(await text())); assert.ok(await p.run("!document.querySelector('.media .tint')")); await shot('none');
    pc.says({ media: song }); await until("document.querySelector('.sung')");
    pc.show([one(8, 2)]); await until(away);
    const red = one(8, 4); for (const f of ['tablet', 'phone'] as const) red[f] = red[f].map((x) => ({ ...x, background: '#7a1020' })); pc.show([red]); await p.wait(700); assert.ok(await p.run(away));
    // Two sections: only behind that of the music.
    pc.show([one(8, 4), { ...one(8, 2), id: 'x', name: 'Otra', tablet: [{ ...place('c', 'clock', 12, 12), h: 4 }], phone: [{ ...place('c', 'clock', 8, 8), h: 4 }] }]); await until("document.querySelector('.sung')");
    await p.run("[...document.querySelectorAll('.panel nav button, .panel [role=tab]')].find(x=>/Otra/.test(x.getAttribute('aria-label')||x.textContent)).click()"); await until(away); await shot('other');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

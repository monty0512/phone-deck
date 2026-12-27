/** The games of every store: one store at a time, the ones without a cover, and somebody's own picture; on the built panel. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { place } from '../shared/layout.ts';
import { gameId, type Game, type Store } from '../shared/types.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const game = (store: Store, app: string, name: string, days: number): Game => ({ id: `${store}:${app}`, store, app, name, played: days ? Date.now() - days * 86_400_000 : 0, minutes: 0 });
const list = [...['Castillos', 'Carreras', 'Naves', 'Montaña', 'Bosque', 'Robots', 'Piratas'].map((n, i) => game('steam', String(i + 1), n, i + 1)),
  ...['Arena', 'Leyendas', 'Tácticas'].map((n) => game('riot', `${n[0].toLowerCase()}.live`, n, 0)), { ...game('epic', 'Isla', 'Isla', 30), art: 'https://cdn1.epicgames.com/isla.jpg' }, game('xbox', 'Casa.Granja_8wekyb3d8bbwe!Game', 'Granja', 0)];
const icon = "<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256'><rect x='28' y='28' width='200' height='200' rx='40' fill='#d8324a'/><path d='M70 90l58 90 58-90h-34l-24 42-24-42z' fill='#fff'/></svg>";
const cover = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'web', 'public', 'sample.svg'));

test('what a game may be called', () => {
  for (const ok of ['steam:620', 'riot:valorant.live', 'xbox:Casa.Granja_8wekyb3d8bbwe!Game', 'epic:Sugar', 'battlenet:fenris', 'ea:_1A-2B_', 'gog:1207658924']) assert.ok(gameId.test(ok), ok);
  for (const bad of ['steam:x', 'riot:a b', 'riot:"&calc', 'other:1', 'xbox:..\\x', 'steam:1\n', '']) assert.ok(!gameId.test(bad), bad);
});

test('Windows: the publisher of an Xbox game and the cover Epic tells of', { skip: process.platform !== 'win32' && 'Windows only', timeout: 60_000 * patience }, () => {
  const file = path.resolve(import.meta.dirname, '..', 'agent', 'native-windows.cs').replaceAll("'", "''");
  const refs = 'System.Drawing, System.Windows.Forms, System.Management, UIAutomationClient, UIAutomationTypes, WindowsBase, PresentationCore, System.Xaml, System.Data';
  const catalog = (host: string) => JSON.stringify([{ id: 'zz', keyImages: [{ type: 'DieselGameBoxTall', url: 'https://cdn1.epicgames.com/other.jpg' }] }, { id: 'it1', title: 'Isla', keyImages: [{ type: 'Thumbnail', url: 'https://cdn1.epicgames.com/t.jpg' }, { type: 'DieselGameBoxTall', url: `https://${host}/isla.jpg` }] }]);
  const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, PresentationCore; Add-Type -TypeDefinition ([IO.File]::ReadAllText('${file}')) -ReferencedAssemblies ${refs}
    [DeskPilot.Play]::PublisherId('CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US')
    "[$([DeskPilot.Play]::EpicArt($env:GOOD, 'it1'))]"; "[$([DeskPilot.Play]::EpicArt($env:BAD, 'it1'))]"; "[$([DeskPilot.Play]::EpicArt($env:GOOD, 'no'))]"
    $all = @([DeskPilot.Play]::Games()); @($all | Where-Object { $_.id -notmatch $env:RULE }).Count; [DeskPilot.Play]::Launch('riot:nothing.live')`],
  { encoding: 'utf8', env: { ...process.env, GOOD: catalog('cdn1.epicgames.com'), BAD: catalog('example.com'), RULE: gameId.source } }).trim().split(/\r?\n/);
  assert.deepEqual(out, ['8wekyb3d8bbwe', '[https://cdn1.epicgames.com/isla.jpg?h=600&w=450&resize=1&quality=medium]', '[]', '[]', '0', 'False']);
});

for (const size of [[850, 390], [390, 800]] as [number, number][]) test(`games by store, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); };
  const names = () => p.run<string[]>("[...document.querySelectorAll('.games .box')].map(b=>b.title)");
  const click = (css: string, text = '') => p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].filter(b=>b.offsetParent&&b.textContent.includes(${JSON.stringify(text)}))[0].click()`);
  const tall = size[1] > size[0];
  try {
    pc.online(() => undefined); pc.plays(list, (id) => (id.startsWith('steam') ? { type: 'image/svg+xml', body: cover } : id === 'xbox:Casa.Granja_8wekyb3d8bbwe!Game' ? null : { type: 'image/svg+xml', body: icon }));
    pc.show([{ id: 'g', name: 'Juegos', fine: true, tablet: [], phone: [{ ...place('g', 'games', tall ? 4 : 8, 8), h: tall ? 6 : 4 }] }, { id: 'h', name: 'Dos', fine: true, tablet: [], phone: [{ ...place('s', 'games', 4, 4), h: 2 }] }]);
    await p.size(...size); await p.open(pc.url); await until("document.querySelectorAll('.games .box').length"); await p.wait(700); await shot('games');
    const first = await names();
    assert.equal(first[0], 'Castillos'); assert.ok(first.length >= 12);
    if (!tall) {
      // Its letter is there until its logo is.
      await until("[...document.querySelectorAll('.stores button')].find(b=>b.textContent.includes('Riot')).querySelector('img')");
      assert.deepEqual(await p.run("[...document.querySelector('.stores').children].map(b=>b.textContent.replace(/\\s+/g,' ').trim())"), ['Todas12', 'Steam7', 'Riot3', 'EEpic1', 'Xbox1'], 'the row of stores');
      await click('.stores button', 'Riot');
    } else { await click('.which'); await until("document.querySelector('.pop .stores')"); await shot('games-stores'); await click('.pop .stores button', 'Riot'); }
    await until("document.querySelector('.games .box').title==='Arena'"); await p.wait(400); await shot('games-riot');
    assert.deepEqual((await names()).slice(0, 3), ['Arena', 'Leyendas', 'Tácticas']);
    assert.equal(await p.run("localStorage.gamesStore"), 'riot');
    // One that is opened comes first from then on.
    await p.run("document.querySelectorAll('.games .box')[2].click()"); await until("document.querySelector('.games .box').title==='Tácticas'");
    assert.deepEqual(pc.asked, ['POST /api/games {"id":"riot:t.live"}']);
    // Held: its own picture, tall whatever it was, and back.
    const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.games .box').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    await p.touch('touchStart', x, y); await p.wait(1200); await p.touch('touchEnd'); await until("document.querySelector('.pop input[type=file]')"); await p.wait(200); await shot('games-own');
    assert.equal(pc.asked.length, 1, 'holding does not open it');
    await p.run(`(async()=>{const c=document.createElement('canvas');c.width=400;c.height=200;c.getContext('2d').fillStyle='#2a8';c.getContext('2d').fillRect(0,0,400,200);const b=await new Promise(r=>c.toBlob(r)),d=new DataTransfer();d.items.add(new File([b],'a.png',{type:'image/png'}));const i=document.querySelector('.pop input[type=file]');i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await until("document.querySelector('.games .box img.full')&&document.querySelector('.pop .look img.full')?.naturalWidth"); assert.deepEqual(await p.run("(i=>[i.naturalWidth,i.naturalHeight])(document.querySelector('.pop .look img.full'))"), [400, 600]);
    await click('.pop .do button', 'Quitar'); await until("document.querySelector('.games .box .icon')"); await click('.pop .close');
    assert.equal(await p.run("localStorage['game:riot:t.live']??''"), '');
    if (shots) { await p.run("document.querySelector('.pager').scrollBy({left:1*document.querySelector('.pager').clientWidth,behavior:'instant'})"); await p.wait(500); await shot('games-small'); }
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});


test('without the permission to count frames, every size says how to turn FPS on', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const fits = `[...document.querySelectorAll('.game')].map((g)=>{const a=g.querySelector('.allow')?.getBoundingClientRect(),b=g.closest('.box').getBoundingClientRect(),n=g.querySelector('.info .name').getBoundingClientRect();return !!a&&a.width>30&&a.left>=b.left-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1&&a.top>=n.bottom-1&&!g.querySelector('.fps')?.offsetParent})`;
  try {
    pc.online(() => undefined);
    pc.show([{ id: 'g', name: 'Juegos', fine: true, tablet: [], phone: [{ ...place('a', 'game', 4, 4), h: 4 }, { ...place('b', 'game', 2, 2), h: 2 }, { ...place('c', 'game', 2, 4), h: 4 }] }]);
    await p.size(850, 390); await p.open(pc.url); await until("document.querySelectorAll('.game').length===3");
    for (const [fps, text] of [[{ value: null, denied: true }, 'Activar FPS'], [{ value: null, denied: true, waiting: true }, 'cierra sesión en Windows']] as const) {
      pc.says({ fps }); await until(`[...document.querySelectorAll('.game .allow')].filter((x)=>x.textContent.includes('${text}')).length===3`);
      if (shots) fs.writeFileSync(`${shots}/fps-${text.slice(0, 3)}.png`, await p.picture());
      assert.deepEqual(await p.run(fits), [true, true, true], text);
    }
    pc.says({ fps: { value: 118, denied: false } }); await until("[...document.querySelectorAll('.game .fps b')].filter((x)=>x.textContent==='118').length===3");
    assert.equal(await p.run("document.querySelectorAll('.game .allow').length"), 0);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

/** Looking for a newer version by hand, in Settings: what it says each time, in the browser and inside the app. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { ownSettings } from '../shared/designs.ts';
import { musicPage } from '../shared/layout.ts';
import { checkEvery, saidVersion } from '../shared/update.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const read = (f: string) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const mine = saidVersion((JSON.parse(read('package.json')) as { version: string }).version), row = '.sheet .row.version';
const answer = (tag: string) => ({ body: JSON.stringify({ tag_name: tag, body: '## Novedades\n- **Algo nuevo:** así es' }), head: { 'X-Status': '200' } });

test('the app and the page agree on how often it looks and on what a phone may change', () => {
  const java = (f: string) => read(`android/app/src/main/java/app/deskpilot/${f}.java`);
  assert.equal(checkEvery, 6 * 3600_000); assert.match(java('Updates'), /EVERY = 6 \* 3600_000L/);
  assert.deepEqual([.../> OWN = .*?asList\((.*?)\)/.exec(java('Link'))![1].matchAll(/"(\w+)"/g)].map((m) => m[1]).sort(), [...ownSettings].sort());
});

async function settings(size: [number, number], first = '') {
  const pc = await demo(), p = await openPage(`try{localStorage.guide='1';localStorage.taught='99.0.0';localStorage.tips='off'}catch{};${first}`);
  const until = async (what: string) => { for (let i = 0; i < 100 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what} · ${await p.run(`document.querySelector('${row}')?.innerText`)}`); };
  await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
  await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'settings:system'}))"); await until(`document.querySelector('${row}')`);
  return { pc, p, until, says: () => p.run<string[]>(`[document.querySelector('${row} small').textContent,document.querySelector('${row} button').textContent.trim()]`), press: () => p.run(`document.querySelector('${row} button').click()`),
    /** The row is whole and nothing in it is cut or on top of something else. */
    whole: async (when: string) => {
      await p.run(`document.querySelector('${row}').scrollIntoView({block:'center'})`);
      assert.equal(await p.run<boolean>(`(()=>{const r=document.querySelector('${row}'),a=r.firstElementChild.getBoundingClientRect(),b=r.lastElementChild,c=b.getBoundingClientRect(),o=r.getBoundingClientRect();return o.left>=0&&o.right<=innerWidth&&(a.right<=c.left+1||a.bottom<=c.top+1)&&c.right<=o.right&&b.scrollWidth<=b.clientWidth+1&&c.height>=44&&c.height<60})()`), true, when);
      if (shots) fs.writeFileSync(`${shots}/look-${when}-${size[0]}.png`, await p.picture());
    }, stop: async () => { await p.stop(); pc.stop(); } };
}

for (const size of [[800, 360], [360, 740]] as [number, number][]) test(`looking by hand, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const { pc, p, until, says, press, whole, stop } = await settings(size);
  let gives: 'none' | 'same' | 'new' = 'none', asked = 0, release = () => {};
  // The first answer waits, so what is seen meanwhile does not depend on how fast this computer is.
  const held = new Promise<void>((r) => (release = r));
  pc.online((url) => { if (!url.includes('api.github.com')) return undefined; asked++; return gives === 'none' ? held.then(() => ({ body: Buffer.from('{"message":"rate limit"}'), head: { 'X-Status': '403' } })) : answer(gives === 'same' ? `v${mine}` : 'v9.1.0'); });
  try {
    // The notices are off here, and it looks all the same.
    assert.deepEqual(await says(), [`Tienes la ${mine}`, 'Buscar actualización']); await whole('before');
    await press(); await until(`document.querySelector('${row} button').textContent.includes('Buscando')`); await whole('looking'); await press(); await p.wait(700); assert.equal((await says())[1], 'Buscando…'); release();
    await until(`document.querySelector('${row} .bad')`); assert.equal((await says())[1], 'Reintentar'); assert.equal(asked, 1, 'asked once, though pressed twice'); await whole('failed');
    gives = 'same'; await press(); await until(`document.querySelector('${row} .good')`); assert.deepEqual(await says(), [`La ${mine} es la última`, 'Al día']); await whole('last');
    gives = 'new'; await press(); await until(`document.querySelector('${row} button.new')`); assert.deepEqual(await says(), [`Tienes la ${mine} · salió la 9.1`, 'Ver la 9.1']); await whole('new'); assert.equal(await p.run(`(()=>{const c=(e)=>getComputedStyle(e).backgroundColor,b=document.querySelector('${row} button'),x=document.createElement('i');x.style.background='var(--accent)';b.after(x);const a=c(x);x.remove();return c(b)===a})()`), true, 'it stands out');
    // Turned on now, it was already told: no window by itself, only its button.
    pc.sets({ updates: true }); await p.wait(400); assert.equal(await p.run("!!document.querySelector('.pop li')"), false);
    await press(); await until("document.querySelector('.pop li')"); await p.wait(300); assert.equal(asked, 3);
    const at = await p.run<number[]>("(()=>{const r=document.querySelector('.pop').getBoundingClientRect();return [r.left+r.right-innerWidth,r.top+r.bottom-innerHeight]})()");
    assert.ok(Math.abs(at[0]) < 2 && Math.abs(at[1]) < 2, `in the middle: ${at}`); if (shots) fs.writeFileSync(`${shots}/look-window-${size[0]}.png`, await p.picture());
    assert.equal(await p.run("(()=>{const r=document.querySelector('.pop').getBoundingClientRect();return document.querySelector('.pop').contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()"), true, 'over the settings');
    await p.run("[...document.querySelectorAll('.pop button')].find(b=>b.textContent==='Más tarde').click()"); await until("!document.querySelector('.pop')");
    assert.equal(await p.run("!!document.querySelector('.sheet')"), true); assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('inside the app, the app itself looks and shows its window', { skip, timeout: 60_000 * patience }, async () => {
  const app = "window.told=0;window.had={own:true,version:'',at:Date.now()-3*3600_000};window.PhoneDeckApp={updateState:()=>JSON.stringify(had),lookUpdate(){setTimeout(()=>{had={own:true,version:next,at:Date.now()};dispatchEvent(new CustomEvent('phonedeck-looked',{detail:next!=='?'}))},50)},showUpdate(){told++}};window.next='';";
  const { pc, p, until, says, press, stop } = await settings([800, 360], app);
  let asked = 0;
  pc.online((url) => { if (url.includes('api.github.com')) asked++; return undefined; });
  try {
    assert.deepEqual(await says(), [`Tienes la ${mine} · buscado hace 3 h`, 'Buscar actualización']);
    await press(); await until(`document.querySelector('${row} .good')`);
    await p.run("next='9.1'"); await press(); await until(`document.querySelector('${row} button.new')`); await press();
    assert.equal(await p.run('told'), 1); assert.equal(await p.run("!!document.querySelector('.pop')"), false); assert.equal(asked, 0); assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

for (const size of [[800, 360], [390, 800], [340, 720], [1280, 800]] as [number, number][]) test(`the song on the whole screen keeps the picture someone chose, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 100 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const open = async () => { await p.open(pc.url); await until("document.querySelector('.cell[data-type=media] .cover')"); await p.wait(300); const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.cell[data-type=media] .cover').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); await p.touch('touchStart', x, y); await p.wait(40); await p.touch('touchEnd'); await until("document.querySelector('.music[role=dialog]')"); };
  try {
    pc.show([musicPage()]); await p.size(...size); await open();
    const out = () => p.run<number>("[...document.querySelectorAll('.music .views button, .music .cover, .music .out button, .music .transport button, .pop .look')].filter(b=>{const r=b.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1}).length"), tab = (n: number) => p.run(`document.querySelector('.music .views button:nth-child(${n})').click()`);
    const apart = () => p.run<boolean>("document.querySelector('.music .views').getBoundingClientRect().right<=(document.querySelector('.music .brush')??document.querySelector('.music .out')).getBoundingClientRect().left");
    const shot = async (name: string) => { await p.wait(500); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/music-${name}-${size[0]}.png`, await p.picture()); };
    // Its words, its sound and how loud each app is. The styles are not in the way: they open with the brush.
    assert.equal(await p.run("document.querySelectorAll('.music .views button').length"), 3);
    await tab(2); await until("document.querySelector('.music canvas')"); assert.equal(await p.run("document.querySelectorAll('.look').length"), 0); await shot('sound'); assert.equal(await out(), 0); assert.ok(await apart());
    await tab(3); await until("document.querySelectorAll('.music .right input[type=range], .music .right [role=slider]').length>2"); assert.equal(await p.run("!!document.querySelector('.music .brush')"), false); await shot('volume'); assert.equal(await out(), 0);
    await tab(2); await until("document.querySelector('.music .brush')"); await p.run("document.querySelector('.music .brush').click()"); await until("document.querySelectorAll('.pop .styles .look').length===8"); await shot('styles'); assert.equal(await out(), 0);
    // One step back closes the styles and not the song.
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.pop')"); assert.ok(await p.run("!!document.querySelector('.music[role=dialog]')"));
    await p.run("document.querySelector('.music .brush').click()"); await until("document.querySelector('.pop .look')"); await p.run("document.querySelector('.pop .look[aria-pressed=false]').click()"); await until("localStorage.musicLook&&!document.querySelector('.pop')"); const chosen = await p.run<string>('localStorage.musicLook');
    // Opened again on another day.
    await open(); await until("document.querySelector('.music .brush')"); await p.run("document.querySelector('.music .brush').click()"); await until("document.querySelector('.pop .look[aria-pressed=true]')"); assert.equal(await p.run("document.querySelector('.pop .look[aria-pressed=true]').dataset.look"), chosen);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

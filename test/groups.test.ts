/** A card with several groups of buttons slides like a carousel; news show several stories where there is little room; and a game has its picture. On the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { place, type Placed } from '../shared/layout.ts';
import { leastOf, marginsTo, pulled } from '../web/src/edges.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo, drawn } from './demo.ts';

test('what is held goes with the finger, inside the screen and never too small', () => {
  const b = { x: 100, y: 0, w: 200, h: 100 }, room = { w: 800, h: 300 }, least = leastOf({ sx: 100, sy: 75, gap: 10, left: 0, top: 0, ...room });
  assert.deepEqual(least, { w: 90, h: 65 });
  assert.deepEqual(pulled(b, 'e', 33, 50, room, least), { ...b, w: 233 });
  assert.deepEqual(pulled(b, 'w', 500, 0, room, least), { x: 210, y: 0, w: 90, h: 100 });
  assert.deepEqual(pulled(b, 'ne', 900, -40, room, least), { x: 100, y: 0, w: 700, h: 100 });
  assert.deepEqual(pulled(b, '', -500, 900, room, least), { ...b, x: 0, y: 200 });
  assert.equal(marginsTo(b, { x: 90, y: 5, w: 230, h: 95 }), 'margin:5.0px -20.0px 0.0px -10.0px');
});

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const of = (id: string, type: Placed['type'], w: number, h: number, look: Placed['look'] = '') => ({ ...place(id, type, w, w), h, look });
async function opened(size: [number, number], list: Placed[], ready: (pc: Awaited<ReturnType<typeof demo>>) => void = () => {}) {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), tablet = size[0] > 1000;
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  ready(pc);
  pc.show([{ id: 'one', name: 'Uno', fine: true, phone: tablet ? [] : list, tablet: tablet ? list : [] }]);
  await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')"); await p.wait(400);
  const slide = async (x: number, y: number, dx: number, dy = 0, before?: () => Promise<void>) => { await p.touch('touchStart', x, y); for (let i = 1; i <= 8; i++) { await p.touch('touchMove', x + dx * i / 8, y + dy * i / 8); await p.wait(16); } await before?.(); await p.touch('touchEnd'); await p.wait(420); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); };
  return { pc, p, until, slide, shot, stop: async () => { await p.stop(); pc.stop(); } };
}

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`groups of buttons slide like a carousel, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const { pc, p, slide, until, shot, stop } = await opened(size, [of('b', 'buttons', 4, 4), of('v', 'vitals', 4, 4)]);
  try {
    const now = () => p.run<string>("document.querySelector('.tab[aria-selected=true]').dataset.tab"), all = await p.run<string[]>("[...document.querySelectorAll('.tab')].map(x=>x.dataset.tab)");
    const [l, t, r, b] = await p.run<number[]>("(()=>{const r=document.querySelector('.wheel-of').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()"), x = (l + r) / 2, y = (t + b) / 2, half = (r - l) * .45;
    assert.equal(all.length, 3); assert.equal(await now(), all[0]);
    // Its name in the middle and whole, over none of its neighbours.
    const names = () => p.run<[number, number][]>("[...document.querySelectorAll('.tab')].filter(x=>getComputedStyle(x).visibility!=='hidden').map(x=>{const r=x.getBoundingClientRect();return [r.left,r.right]}).sort((a,b)=>a[0]-b[0])");
    const apart = async () => { const n = await names(); n.forEach((a, i) => { assert.ok(a[0] >= l - 2 && a[1] <= r + 2, JSON.stringify(n)); if (i) assert.ok(a[0] >= n[i - 1][1] - 21, JSON.stringify(n)); }); };
    await apart(); await shot('groups');
    // With the finger half way, two of them are seen.
    await slide(x, y, -half, 0, async () => { await shot('groups-half'); assert.equal(await p.run("[...document.querySelectorAll('.wheel-of .page')].filter(x=>x.style.visibility!=='hidden').length"), 2); });
    assert.equal(await now(), all[1]); await apart();
    await slide(x, y, half); await slide(x, y, half); assert.equal(await now(), all[2], 'before the first comes the last'); await slide(x, y, -half); assert.equal(await now(), all[0]);
    // Barely moved it comes back, and none of this pressed a button.
    await slide(x, y, -20); assert.equal(await now(), all[0]);
    assert.deepEqual(pc.asked.filter((a) => a.includes('/api/button')), []);
    // A neighbour's name brings it; its own name opens them all; held, it stays.
    await p.run(`document.querySelector('.tab[data-tab="${all[1]}"]').click()`); await p.wait(420); assert.equal(await now(), all[1]);
    await p.run("document.querySelector('.tab[aria-selected=true]').click()"); await until("document.querySelector('.pop .folder')"); await shot('groups-all'); await p.run("document.querySelectorAll('.pop .folder')[0].click()"); await p.wait(420); await until("Math.abs(parseFloat(/translateX\\((-?[\\d.]+)/.exec(document.querySelector('.tab[aria-selected=true]').style.transform)[1]))<1"); assert.equal(await now(), all[0]);
    const [nx, ny] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.tab[aria-selected=true]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    await until("!document.querySelector('.pop')"); await p.run("window.seen=[];for(const n of ['pointerdown','pointerup','pointercancel','contextmenu'])addEventListener(n,e=>seen.push(n+' '+(e.target.className||e.target.tagName)+' '+Math.round(performance.now())),true)");
    await p.touch('touchStart', nx, ny); await until("localStorage['groupPin:b']==='1'").catch(async (e) => { throw new Error(`${e.message}: ${await p.run('seen.join()')}`); }); await p.touch('touchEnd'); await p.wait(200); assert.equal(await p.run("!!document.querySelector('.pop')"), false);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('with only two groups, both are seen while one gives way to the other, to either side', { skip, timeout: 60_000 * patience }, async () => {
  const { p, slide, stop } = await opened([800, 360], [of('b', 'buttons', 4, 4)], (pc) => pc.groups(2));
  try {
    const [l, t, r, b] = await p.run<number[]>("(()=>{const r=document.querySelector('.wheel-of').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()"), x = (l + r) / 2, y = (t + b) / 2;
    const now = () => p.run<string>("document.querySelector('.tab[aria-selected=true]').dataset.tab"), where = () => p.run<number[]>("[...document.querySelectorAll('.wheel-of .page')].map(e=>Math.round(parseFloat(/translateX\\((-?[\\d.]+)/.exec(e.style.transform)[1])))");
    const all = await p.run<string[]>("[...document.querySelectorAll('.tab')].map(x=>x.dataset.tab)"); assert.equal(all.length, 2);
    for (const [part, other] of [[-.7, 1], [.7, 0], [.7, 1], [-.7, 0]]) {
      // Past the half too, the one under the finger goes on with it, and the other one follows close behind.
      await slide(x - part * (r - l) / 2, y, part * (r - l), 0, async () => { const w = await where(), held = w[1 - other], next = w[other]; assert.ok(Math.sign(held) === Math.sign(part) && Math.abs(held) > 50, JSON.stringify([part, w])); assert.equal(Math.abs(held - next), 100, JSON.stringify([part, w])); });
      assert.equal(await now(), all[other]); assert.equal((await where())[other], 0);
    }
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

const stories = ['Una biblioteca abre un taller de robots', 'El puerto estrena un tren', 'Hallan un jardín oculto', 'La feria llega con mil autores', 'Vuelve el festival de cometas'];
const feed = `<rss><channel><title>Diario Demo</title>${stories.map((x, i) => `<item><title>${x}</title><link>https://example.com/${i}</link><pubDate>${new Date(Date.now() - i * 600_000).toUTCString()}</pubDate><enclosure type="image/png" url="https://example.com/${i}.png"/></item>`).join('')}</channel></rss>`;
const web = (_: string, image: boolean) => (image ? undefined : { body: feed });
for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`news in little room show several stories and change topic, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, shot, stop } = await opened(size, [of('a', 'news', 4, 2), of('c', 'news', 4, 2, 'cards'), of('m', 'news', 4, 2, 'mosaic')], (pc) => pc.online(web));
  try {
    await until("document.querySelectorAll('.news .topic').length>=2"); await p.wait(400); await shot('news-low');
    const seen = await p.run<[string, number, boolean][]>(`[...document.querySelectorAll('.pager [data-type=news]')].map(c=>{const box=c.getBoundingClientRect();const e=[...c.querySelectorAll('.news button b')].filter(b=>{const r=b.getBoundingClientRect();return b.offsetParent&&r.width>20&&r.left<box.right-20&&r.top<box.bottom-8});return [c.querySelector('.slide,.one')?.className??'',e.length,[...c.querySelectorAll('.topic,[role=tab]')].some(b=>b.offsetParent&&b.getBoundingClientRect().bottom<box.bottom)]})`);
    for (const [id, n, topic] of seen) assert.ok(n >= 2 && topic, `${id}: ${n} ${topic}`);
    await p.run("document.querySelector('.pager [data-type=news] .topic').click()"); await until("document.querySelectorAll('.pop .topics button').length===4"); await shot('news-topics'); await p.run("document.querySelectorAll('.pop .topics button')[1].click()"); await p.wait(200);
    assert.equal(await p.run("document.querySelector('.pager [data-type=news] .topic span').textContent"), 'Colombia');
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

test('a game without a cover gets the picture of its page, or of the shop when the name is the same', { skip, timeout: 60_000 * patience }, async () => {
  const icon = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#fb0"/></svg>', picture = drawn({ x: 0, y: 0, w: .5, h: .4, px: 300 }), went: string[] = [];
  const playing = (id: string, name: string) => ({ game: { id: `riot:${id}`, store: 'riot', app: id, name, since: Date.now() - 900_000, minutes: 0 } });
  const { pc, p, until, shot, stop } = await opened([800, 360], [of('g', 'game', 4, 4), of('h', 'game', 4, 2), of('i', 'game', 2, 2)], (pc) => {
    pc.plays([], () => ({ type: 'image/svg+xml', body: icon })); pc.says(playing('t.live', 'Teamfight Tactics'));
    pc.online((url, image) => { went.push(url); if (image) return { body: picture, head: { 'Content-Type': 'image/png' } }; return url.includes('teamfight') ? { body: '<meta property="og:image" content="https://example.com/tft.jpg?w=1200">' } : url.includes('storesearch') ? { body: JSON.stringify({ items: [{ id: 5, name: 'Isla Lejana: extras' }, ...(url.includes('Isla') ? [{ id: 7, name: 'Isla Lejana™' }] : [])] }) } : { body: '{"7":{"data":{"header_image":"https://example.com/isla.jpg"}}}' }; });
  });
  try {
    const src = () => p.run<string>("decodeURIComponent(document.querySelector('.game .full')?.src??'')");
    await until("document.querySelector('.game .full')?.naturalWidth"); assert.match(await src(), /tft\.jpg/); await shot('game-art');
    // The words are whole over it: nothing is cut below the line.
    assert.deepEqual(await p.run("[...document.querySelectorAll('.game .name')].filter(e=>e.scrollHeight>e.clientHeight+1).length"), 0);
    pc.says(playing('isla', 'Isla Lejana')); await until("decodeURIComponent(document.querySelector('.game .full')?.src??'').includes('/apps/7/')");
    pc.says(playing('otra', 'Otra Cosa')); await until("!document.querySelector('.game .full')&&document.querySelector('.game .icon img')"); await shot('game-icon');
    assert.equal(went.filter((u) => u.includes('storesearch')).length, 2, 'asked for once each');
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

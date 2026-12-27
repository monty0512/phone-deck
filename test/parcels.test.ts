/** Packages: what is kept of each, the one that came, and the notice of the day; and the music with room for more than the song. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { hears, type Page, type Placed } from '../shared/layout.ts';
import { dayOf, daysSince, daysTo, inOrder, readParcels, stillKept, type Parcel } from '../shared/packages.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const day = 24 * 3600_000, base: Parcel = { id: 'a', name: 'Libros', carrier: 'dhl', number: '000000000019' };
const w = (type: Placed['type'], more: Partial<Placed> = {}): Placed => ({ id: type, type, w: 8, h: 4, title: '', source: '', text: '', background: '', look: '', plain: false, seconds: false, hours: '', ...more } as Placed);
const page = (...phone: Placed[]): Page => ({ id: 'p', name: 'P', fine: true, phone, tablet: phone });

test('what is kept of a package, what is not believed, and its days', () => {
  const whole = { ...base, added: 5, due: '2026-12-31', note: 'pagado', arrived: 9 };
  assert.deepEqual(readParcels([whole]), [whole]); assert.deepEqual(readParcels([base]), [base], 'as 0.7 saved it');
  assert.deepEqual(readParcels([{ ...base, added: 'x', due: 'mañana', note: ' ', arrived: null }]), [base]);
  assert.equal(readParcels([{ ...base, note: 'x'.repeat(200) }])![0].note!.length, 120); assert.equal(readParcels([{ ...base, number: '<b>' }]), null);
  const now = new Date(2026, 11, 26, 23, 50).getTime();
  assert.equal(daysTo('2026-12-27', now), 1); assert.equal(daysTo('2026-12-26', now), 0); assert.equal(daysTo('2026-12-20', now), -6); assert.equal(daysSince(new Date(2026, 11, 25, 0, 5).getTime(), now), 1); assert.equal(dayOf(now), '2026-12-26');
  assert.equal(stillKept({ ...base, arrived: now - 6 * day }, now), true); assert.equal(stillKept({ ...base, arrived: now - 7 * day }, now), false); assert.equal(stillKept(base, now), true);
  assert.deepEqual(inOrder([{ ...base, id: 'old', arrived: 1 }, { ...base, id: 'none' }, { ...base, id: 'late', due: '2026-12-30' }, { ...base, id: 'soon', due: '2026-12-27' }, { ...base, id: 'new', arrived: 2 }]).map((p) => p.id), ['soon', 'late', 'none', 'new', 'old']);
  const java = fs.readFileSync(new URL('../android/app/src/main/java/app/deskpilot/Link.java', import.meta.url), 'utf8');
  for (const k of ['added', 'due', 'note', 'arrived']) assert.ok(java.includes(`one.put("${k}"`), `the app keeps ${k} too`);
});

test('a computer listens to its sound only for what shows it', () => {
  assert.deepEqual([w('visualizer', { w: 2 }), w('player'), w('media'), w('media', { w: 4 }), w('clock')].map(hears), [true, true, true, false, false]);
});

async function opened(size: [number, number], pages: Page[], before?: (url: string) => Promise<unknown>) {
  const pc = await demo(), p = await openPage("try{localStorage.guide='1';localStorage.taught='99.0.0';localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await before?.(pc.url.replace('/panel', '')); pc.show(pages); await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); };
  return { pc, p, until, shot, stop: async () => { await p.stop(); pc.stop(); } };
}

for (const size of [[800, 360], [360, 740], [1280, 800]] as [number, number][]) test(`the package that came, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const today = dayOf(Date.now()), start: Parcel[] = [{ ...base, id: 'k0', name: 'Viejo', arrived: Date.now() - 8 * day }, { ...base, id: 'k1', name: 'Audífonos', due: today, added: Date.now() - 3 * day }, { ...base, id: 'k2', name: 'Teclado', added: Date.now() - 6 * day }];
  const { pc, p, until, shot, stop } = await opened(size, [page(w('parcels', { h: size[0] < 500 ? 8 : 4 }))], (at) => fetch(`${at}/api/parcels`, { method: 'PUT', body: JSON.stringify(start) }));
  const list = async () => (await (await fetch(pc.url.replace('/panel', '/api/parcels'))).json()) as Parcel[];
  try {
    await until("document.querySelectorAll('.item[data-parcel]').length===2"); assert.equal((await list()).length, 2, 'the one of a week ago went by itself');
    await until("document.querySelector('.notice')?.innerText.includes('Audífonos')"); assert.match(await p.run<string>("document.querySelector('.notice').innerText"), /Llega hoy/); await shot('parcels-notice');
    await p.run("document.querySelector('.notice .body').click()"); await until("!document.querySelector('.notice')");
    assert.match(await p.run<string>("document.querySelector('[data-parcel=k1]').innerText"), /llega hoy/); assert.match(await p.run<string>("document.querySelector('[data-parcel=k2]').innerText"), /esperando desde hace 6 días/); await shot('parcels-list');
    // All about one, and back on its way after a tick by mistake.
    await p.run("document.querySelector('[data-parcel=k2] .open').click()"); await until("document.querySelector('.pop .about')"); await p.wait(350); await shot('parcels-about');
    assert.equal(await p.run("(()=>{const b=document.querySelector('.pop .body')??document.querySelector('.pop');return b.scrollWidth<=b.clientWidth+1})()"), true, 'nothing goes over the side');
    await p.run(`(()=>{const i=document.querySelector('.about input[type=date]');i.value='${today}';i.dispatchEvent(new Event('change',{bubbles:true}))})()`); await until("document.querySelector('[data-parcel=k2]').innerText.includes('llega hoy')"); assert.equal((await list()).find((x) => x.id === 'k2')!.due, today);
    await p.run("document.querySelector('.about .primary').click()"); await until("document.querySelector('.item.came[data-parcel=k2]')"); assert.ok((await list()).find((x) => x.id === 'k2')!.arrived);
    await p.run("document.querySelector('[data-parcel=k2] .open').click()"); await until("document.querySelector('.pop .about')"); await p.run("[...document.querySelectorAll('.about .actions button')].at(-1).click()"); await until("!document.querySelector('.item.came')"); await p.run("document.querySelector('.pop button.x, .pop [aria-label=Cerrar]').click()"); await until("!document.querySelector('.pop')");
    // In its row: it came, and gone.
    await p.run("document.querySelector('[data-parcel=k1] .tick').click()"); await until("document.querySelector('.item.came[data-parcel=k1]')"); assert.equal(await p.run("[...document.querySelectorAll('.item')].at(-1).dataset.parcel"), 'k1', 'after those on their way'); await shot('parcels-came');
    await p.run("document.querySelector('[data-parcel=k1] .gone').click()"); await until("!document.querySelector('[data-parcel=k1]')"); assert.deepEqual((await list()).map((x) => x.id), ['k2']); assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

for (const size of [[800, 360], [360, 740], [1280, 800]] as [number, number][]) test(`the forms of the music, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const { pc, p, until, shot, stop } = await opened(size, [page(w('media', { h: size[0] < 500 ? 8 : 4 }))]);
  try {
    for (const look of ['', 'cover', 'stage', 'vinyl'] as const) {
      pc.show([page(w('media', { look, h: size[0] < 500 ? 8 : 4 }))]); await until(`document.querySelector('.big.${look === 'cover' ? 'large' : look || 'whole'}')`); await p.wait(500); await shot(`media-${look || 'whole'}`);
      // Everything is inside the widget, and nothing is on top of something else.
      const bad = await p.run<string[]>(`(()=>{const c=document.querySelector('.cell').getBoundingClientRect(),q=[...document.querySelectorAll('.big .cover, .big .song, .big .transport, .big .volume, .big .pills')].map(e=>[e.className,e.getBoundingClientRect()]).filter(([,r])=>r.width),o=[];for(const [n,r] of q)if(r.left<c.left-1||r.right>c.right+1||r.top<c.top-1||r.bottom>c.bottom+1)o.push('out '+n);for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){const a=q[i][1],b=q[j][1];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)o.push(q[i][0]+' / '+q[j][0])}return o})()`);
      assert.deepEqual(bad, [], look); assert.equal(await p.run("getComputedStyle(document.querySelector('.big .main')).visibility"), 'visible');
    }
    // Small, it is the usual one whatever its form.
    if (size[0] < 1000) { pc.show([page(w('media', { look: 'vinyl', w: 3, h: 2 }), w('clock', { w: 5, h: 2 }))]); await until("document.querySelector('.media .now')"); assert.equal(await p.run("!!document.querySelector('.big')"), false); }
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});
test('the stage has the visualizer chosen for that widget', { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, stop } = await opened([1280, 800], [page(w('media', { look: 'stage', h: 4 }))]);
  const on = "document.querySelector('.pop [data-behind] [aria-pressed=true]')?.dataset.look";
  try {
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until("document.querySelector('.editor .screens .cell[data-type=media]')");
    const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.editor .screens .cell[data-type=media]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); await p.touch('touchStart', x, y); await p.touch('touchEnd');
    await until("document.querySelector('.edits .go')"); await p.run("document.querySelector('.edits .go').click()"); await until("document.querySelector('.pop [data-tab=form]')"); await p.run("document.querySelector('.pop [data-tab=form]').click()");
    await until("document.querySelectorAll('.pop [data-behind] [data-look]').length===8"); assert.equal(await p.run(on), 'columns');
    await p.run("document.querySelector('.pop [data-behind] [data-look=wave]').click()"); await until(`${on}==='wave'`); assert.equal(await p.run("!!document.querySelector('.pop [data-look=stage][aria-pressed=true]')"), true, 'the style is still the stage');
    await p.run("document.querySelector('.pop [data-look=vinyl]').click()"); await until("!document.querySelector('.pop [data-behind]')");
    await p.run("document.querySelector('.pop [data-look=stage]').click()"); await until(`${on}==='wave'`);
    assert.deepEqual(p.errors, []);
  } finally { await stop(); }
});

/** When the news or the matches cannot be read: what was saved, with its hour, and a way to try again; with nothing saved, only that. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { practiceFans, practiceSports } from '../web/src/practicesports.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`with no way out, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off';localStorage.guide='1'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 120 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) { await p.wait(250); fs.writeFileSync(`${shots}/offline-${name}-${size[0]}.png`, await p.picture()); } };
  const press = (type: string) => p.run(`[...document.querySelectorAll('[data-type=${type}] [role=status] button')][0].click()`);
  const inside = () => p.run("[...document.querySelectorAll('[role=status]')].filter(e=>e.closest('article.cell')).every(e=>{const r=e.getBoundingClientRect(),c=e.closest('article.cell').getBoundingClientRect(),b=e.querySelector('button').getBoundingClientRect();return r.left>=c.left&&r.right<=c.right+1&&b.bottom<=c.bottom+1&&b.right<=c.right+1&&b.height>=33})");
  let on = false;
  const items = Array.from({ length: 6 }, (_, i) => `<item><title>Historia ${i}</title><link>https://ejemplo.com/${i}</link><pubDate>${new Date(Date.now() - i * 6e5).toUTCString()}</pubDate></item>`).join('');
  pc.online((url, image) => { if (!on) throw new Error('off'); return image ? undefined : { body: url.includes('espn') ? JSON.stringify(practiceSports(url, true) ?? {}) : `<rss><channel>${items}</channel></rss>` }; });
  const cells = (w: number) => [{ ...place('n', 'news', w, 4), h: 4, source: 'mine', text: 'https://ejemplo.com/rss' }, { ...place('s', 'sports', w, 4), h: 4 }];
  try {
    pc.sets({ fans: [practiceFans(true)[0]] }); pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: cells(6), phone: cells(4) }] as Page[]);
    await p.size(...size); await p.open(pc.url);
    for (const type of ['news', 'sports']) await until(`/No se pudo cargar/.test(document.querySelector('[data-type=${type}] .none[role=status]')?.textContent)`);
    assert.ok(await inside()); await shot('nothing');
    on = true; await press('news'); await press('sports');
    await until("document.querySelector('[data-type=news] .over, [data-type=news] .line') && document.querySelector('[data-type=sports] .match')"); assert.equal(await p.run("document.querySelectorAll('article.cell [role=status] button').length"), 0);
    // Another day, with no way out: the same, and when it was read.
    on = false; await p.open(pc.url);
    for (const type of ['news', 'sports']) await until(`/^Guardado a las \\d/.test(document.querySelector('[data-type=${type}] .saved')?.textContent)`);
    assert.ok(await p.run("!!document.querySelector('[data-type=news] .over b') && !!document.querySelector('[data-type=sports] .match')")); assert.ok(await inside()); await shot('saved');
    // Hours later nothing is said to be on now.
    await p.run("(()=>{const k=JSON.parse(localStorage.matchesKept);for(const x of Object.values(k))x.at-=5*36e5;localStorage.matchesKept=JSON.stringify(k)})()"); await p.open(pc.url);
    await until("document.querySelector('[data-type=sports] .saved')"); assert.equal(await p.run("!!document.querySelector('[data-type=sports] .match.in')"), false);
    on = true; await press('news'); await press('sports'); await until("!document.querySelector('article.cell .saved')");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

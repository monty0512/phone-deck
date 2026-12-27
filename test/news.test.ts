/** News from the outlets' own feeds: what is chosen, how they mix, and how they show with and without pictures. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { place, type Look, type Page } from '../shared/layout.ts';
import { restyled } from '../web/src/looks.ts';
import { mix, outletsOf, readNews, sections, switchNews, writeNews, type Item } from '../web/src/newsfeed.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';

test('sections and outlets are chosen, and at least one of each stays', () => {
  const old = { source: 'top,sports', look: 'here' };
  assert.deepEqual(readNews(old), { sections: ['top', 'sports'], off: [], here: true });
  // Choosing a style keeps that they open on the phone, which used to be in its place.
  const w = restyled({ ...place('n', 'news'), ...old, look: 'here' as Look }, 'cards');
  assert.equal(w.look, 'cards'); assert.equal(readNews(w).here, true);
  let c = switchNews(readNews(w), { outlet: 'se' }, 'es');
  assert.deepEqual(readNews({ source: writeNews(c), look: '' }), { sections: ['top', 'sports'], off: ['se'], here: true });
  c = switchNews(switchNews(c, { section: 'top' }, 'es'), { section: 'sports' }, 'es');
  assert.deepEqual(c.sections, ['sports']);
  for (const lang of ['es', 'en']) {
    const all = outletsOf(lang);
    let n = readNews({ source: '', look: '' });
    for (const o of all) n = switchNews(n, { outlet: o.id }, lang);
    assert.equal(n.off.length, all.length - 1);
    assert.ok(writeNews({ ...n, sections: [...sections] }).length <= 200);
    for (const o of all) for (const url of Object.values(o.feeds)) assert.match(url, /^https:\/\//);
    for (const s of sections) assert.ok(all.some((o) => o.feeds[s]), `${lang} ${s}`);
  }
});

test('several outlets mix newest first, with no story twice and none alone', () => {
  const now = 1e12, item = (title: string, hours: number) => ({ title, when: now - hours * 3.6e6, link: title }) as Item;
  const a = Array.from({ length: 30 }, (_, i) => item(`A${i}`, i / 10)), b = [item('B1', 1), item('a0', 2), item('B2', 200), item('B3', 3), item('B4', 4)];
  const got = mix([a, b], now, 12).map((x) => x.title);
  assert.equal(got.length, 15);
  assert.equal(got[0], 'A0');
  assert.ok(!got.includes('a0') && !got.includes('B2') && got.includes('B4'));
});

test('stories show with their pictures, and with the outlet when there is none', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("localStorage.tips='off'");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const story = (n: number) => `<item><title>Historia ${n}</title><link>https://ejemplo.com/${n}</link><pubDate>${new Date(Date.now() - n * 6e5).toUTCString()}</pubDate>${n % 3 ? `<enclosure url="https://ejemplo.com/${n}.jpg" type="image/jpeg"/>` : ''}</item>`;
  const read: string[] = [];
  pc.online((url, image) => { if (!image) read.push(url); return image ? undefined : { body: `<rss><channel>${Array.from({ length: 9 }, (_, i) => story(i)).join('')}</channel></rss>` }; });
  const show = (look: Look, w = 8, h = 4, source = '') => pc.show([{ id: 'o', name: 'N', fine: true, tablet: [], phone: [{ ...place('n', 'news', w, 4), h, look, source }] }] as Page[]);
  try {
    show('', 8, 4, 'top,-se'); await p.size(800, 360); await p.open(pc.url);
    await until("document.querySelectorAll('.cover .line').length===8");
    assert.ok(read.some((u) => u.includes('elespectador')) && !read.some((u) => u.includes('semana') || u.includes('news.google')));
    // The large one has a picture although the newest story has none; the ones without show the outlet, not a hole.
    assert.equal(await p.run("document.querySelector('.cover .big b').textContent"), 'Historia 1');
    assert.equal(await p.run("document.querySelectorAll('.cover .line .none').length"), 3);
    for (const [look, css] of [['cards', '.cards .card'], ['mosaic', '.mosaic .over']] as [Look, string][]) { show(look); await until(`document.querySelectorAll('${css}').length===9`); }
    // Nothing of one is over another.
    assert.ok(await p.run("(()=>{const r=[...document.querySelectorAll('.mosaic .over')].map(x=>x.getBoundingClientRect());return r.every((a,i)=>r.every((b,j)=>i>=j||a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1))})()"));
    show('', 2, 2); await until("document.querySelector('.one')?.offsetHeight>40&&!document.querySelector('.cover')?.offsetHeight");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

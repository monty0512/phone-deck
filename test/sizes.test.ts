/** Every widget at every size a phone may give it: nothing to touch may be cut, or under something else to touch. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { place, widgetTypes, type Page, type WidgetType } from '../shared/layout.ts';
import { cellsFor, type CellSize } from '../web/src/cells.ts';
import { browser, openPage } from './browser.ts';
import { built, demo, drawn } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
/** DESKPILOT_LOOK=folder keeps a picture of each screen; DESKPILOT_ONLY=files,windows looks only at those. */
/** DESKPILOT_FONT=Verdana looks with another letter: each system has its own, some much wider. */
const font = process.env.DESKPILOT_FONT;
/** DESKPILOT_CELLS=small looks with the other sizes of cell. */
const size = (process.env.DESKPILOT_CELLS ?? 'normal') as CellSize;
const keep = process.env.DESKPILOT_LOOK, only = process.env.DESKPILOT_ONLY?.split(',');
/** DESKPILOT_BUSY=1 looks at them in a call, and with the live apps stopped. */
const busy = !!process.env.DESKPILOT_BUSY;
const screens: [number, number][] = [[800, 360], [640, 360], [360, 740], [1280, 800], [800, 1280]];
const spans: [number, number][] = [[2, 2], [4, 2], [2, 4], [4, 4], [8, 4], [3, 2], [2, 3], [3, 3], [5, 2], [4, 3], [3, 4], [6, 4], [1, 1], [2, 1], [1, 2], [4, 1], [1, 4], [8, 1]];
const types = widgetTypes.filter((t) => t !== 'stack' && (!only || only.includes(t)));

/** Runs in the page. */
const look = `(() => {
  const found = [], seen = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && +s.opacity > 0.05; };
  for (const cell of document.querySelectorAll('.pager article.cell')) {
    const says = (what) => found.push(cell.dataset.type + ': ' + what), name = (e) => (e.getAttribute('aria-label') || e.innerText || e.className || e.tagName).trim().slice(0, 40).replace(/\\s+/g, ' ');
    const cr = cell.getBoundingClientRect(), touch = [];
    for (const e of cell.querySelectorAll('button, input:not([type=file]), textarea, select, a[href]')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || !seen(e)) continue;
      let clip = { l: cr.left, t: cr.top, r: cr.right, b: cr.bottom }, slides = null;
      for (let p = e.parentElement; p; p = p.parentElement) {
        const s = getComputedStyle(p), q = p.getBoundingClientRect();
        if (/auto|scroll/.test(s.overflowX + s.overflowY) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) slides ??= p;
        if (!slides && s.overflow !== 'visible') clip = { l: Math.max(clip.l, q.left), t: Math.max(clip.t, q.top), r: Math.min(clip.r, q.right), b: Math.min(clip.b, q.bottom) };
        if (p === cell) break;
      }
      // What slides can be reached; it still may not lie over its neighbour in the same list.
      if (slides) { touch.push([e, r, slides]); continue; }
      const out = Math.max(clip.l - r.left, clip.t - r.top, r.right - clip.r, r.bottom - clip.b);
      if (out > 7) says('cut ' + Math.round(out) + 'px "' + name(e) + '"');
      else touch.push([e, r, null]);
    }
    for (let i = 0; i < touch.length; i++) for (let j = i + 1; j < touch.length; j++) {
      const [a, p, sa] = touch[i], [b, q, sb] = touch[j];
      if (sa !== sb || a.contains(b) || b.contains(a)) continue;
      const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      // One wholly on top of the other is meant to be there, like a card's own menu.
      const on = (x, y) => x.left >= y.left - 1 && x.top >= y.top - 1 && x.right <= y.right + 1 && x.bottom <= y.bottom + 1;
      if (on(p, q) || on(q, p)) continue;
      if (w > 6 && h > 6 && w * h > 0.15 * Math.min(p.width * p.height, q.width * q.height)) says('"' + name(a) + '" and "' + name(b) + '" overlap');
    }
  }
  return found;
})()`;

for (const [width, height] of screens) test(`nothing to touch is cut or covered, at any size, ${width} × ${height}`, { skip, timeout: 240_000 }, async () => {
  const tablet = Math.min(width, height) >= 600, upright = width < height;
  const pc = await demo();
  pc.shows([{ id: '12', pid: 5, app: 'Mapas', exe: 'maps', title: 'Mapas', min: false, max: false, front: false, screen: '', icon: '' }], (q) => ({ body: drawn(q), about: `1600,900,${'0'.repeat(32)}` }));
  if (busy) pc.says({ call: { app: 'meet', live: true, since: Date.now() - 760_000, cam: false }, discord: true });
  const cells = cellsFor(width, height, size);
  const page = await openPage(`try{localStorage.tips='off';localStorage.screen='${JSON.stringify({ long: 0, short: 0, size, asked: true })}'}catch{}${font ? `addEventListener('DOMContentLoaded',()=>document.head.insertAdjacentHTML('beforeend','<style>*{font-family:${font}!important}</style>'))` : ''}`);
  const wrong = new Map<string, string[]>();
  try {
    await page.size(width, height);
    await page.open(pc.url);
    for (let i = 0; i < 80 && !(await page.run<boolean>("!!document.querySelector('.pager article.cell')")); i++) await page.wait(100);
    if (keep) fs.mkdirSync(keep, { recursive: true });
    let round = 0;
    for (const [w, h] of spans) {
      const [cols, rows] = upright ? [cells[2], cells[3]] : [cells[0], cells[1]], id = `t${++round}`;
      if (w > cols || h > rows) continue;
      // Each its own page of the same widget repeated to fill it, so that no widget is stretched over the room of others.
      const some = types;
      const fills = Math.max(1, Math.floor(cols / w) * Math.floor(rows / h)), pages: Page[] = [];
      for (let i = 0; i < some.length; i += fills) pages.push({ id: `${id}-${i}`, name: '', fine: true, grid: { [tablet ? 'tablet' : 'phone']: cells }, phone: [], tablet: [], [tablet ? 'tablet' : 'phone']: Array.from({ length: fills }, (_, k) => some[(i + k) % some.length]).map((type: WidgetType, k) => ({ ...place(`${id}-${i}-${k}`, type, w, w), h, source: type === 'player' ? 'on' : type === 'app' ? 'maps|Mapas' : '' })) });
      pc.show(pages);
      await page.wait(1500);
      if (busy) { await page.run("document.querySelectorAll('[data-type=app] .stop').forEach((b)=>b.click())"); await page.wait(300); }
      for (const line of await page.run<string[]>(look)) {
        const where = wrong.get(line.replace(/\d+px/, '')) ?? [];
        where.push(`${w}×${h} on ${width}×${height}`);
        wrong.set(line.replace(/\d+px/, ''), where);
      }
      if (keep) for (let i = 0; ; i++) {
        const more = await page.run<boolean>(`(() => { const p = document.querySelector('.pager'); p.scrollTo({ left: ${i} * p.clientWidth, behavior: 'instant' }); return p.scrollLeft < p.scrollWidth - p.clientWidth - 5; })()`);
        await page.wait(150);
        fs.writeFileSync(path.join(keep, `${width}x${height}_${w}x${h}_${String(i).padStart(2, '0')}.png`), await page.picture());
        if (!more) break;
      }
    }
    assert.deepEqual(page.errors, []);
  } finally { await page.stop(); pc.stop(); }
  if (process.env.DESKPILOT_LOOK) console.log('not in the demo:', [...pc.missing].join(' '));
  assert.equal([...wrong].map(([what, where]) => `${what} — ${[...new Set(where)].join(', ')}`).join('\n'), '');
});

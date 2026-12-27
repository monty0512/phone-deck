/** Pages ready to be added, and one's own kept to add them again or take them to another PC. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Store } from '../agent/config.ts';
import { readKept, readPages } from '../agent/pages.ts';
import { makeBackup, readBackup, restoreSteps } from '../shared/backup.ts';
import { builtIn, columns, defaultPages, laterPages, type Placed } from '../shared/layout.ts';
import { keptPage, needsOf, pageFile, readPageFile, readyIds, readyPages } from '../shared/readypages.ts';
import { cellsFor, fitPage } from '../web/src/cells.ts';
import { translator } from '../web/src/i18n.ts';
import { shapeOf } from '../web/src/layout.ts';
import { drawn } from '../web/src/screens.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

test('the ready pages fill one screen, have a name and are never added by themselves', () => {
  const all = readyPages();
  assert.equal(readyIds.length, 13);
  assert.equal(new Set(all.map((x) => x.page.id)).size, all.length);
  assert.deepEqual(readPages(all.map((x) => x.page)).map((p) => p.id), all.map((x) => x.page.id));
  for (const id of readyIds) {
    assert.ok(builtIn.includes(id), id);
    assert.ok(![...defaultPages().map((p) => p.id), ...Object.keys(laterPages)].includes(id));
  }
  for (const lang of ['es', 'en'] as const) for (const { page, kind } of all) for (const k of [page.id, `pgs_${page.id}`, `pgk_${kind}`]) assert.ok(translator(lang)(k as never), `${lang} ${k}`);
  for (const { page } of all.filter((x) => readyIds.includes(x.page.id))) {
    for (const form of ['phone', 'tablet'] as const) {
      const rows = form === 'phone' ? 4 : 8, taken = new Set<string>();
      const add = (w: Placed) => { for (let x = 0; x < w.w; x++) for (let y = 0; y < w.h; y++) { const k = `${w.at!.x + x},${w.at!.y + y}`; assert.ok(!taken.has(k), `${page.id} ${form} ${w.id} ${k}`); taken.add(k); } };
      page[form].forEach(add);
      assert.equal(taken.size, columns[form].wide * rows, `${page.id} ${form}`);
    }
    // On other screens it is still one lying down.
    for (const [w, h] of [[851, 393], [800, 360], [1280, 800], [960, 600]]) {
      const cells = cellsFor(w, h), form = Math.min(w, h) < 600 ? 'phone' : 'tablet', p = fitPage(page, form, cells);
      assert.equal(drawn(p[form], shapeOf(form, false, cells), cells[1]).length, 1, `${page.id} ${w}`);
    }
  }
  assert.deepEqual(all.filter((x) => needsOf(x.page).length && x.page.id.startsWith('pg_')).map((x) => [x.page.id, needsOf(x.page)[0]]), [['pg_code', 'github'], ['pg_stream', 'obs']]);
});

test('a page is kept, goes in the backup and travels in a file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-kept-')), store = new Store(dir), study = readyPages()[0].page;
  const p = keptPage(study, 'Mi estudio', 'k1');
  store.config.kept = readKept([p]); store.save();
  assert.deepEqual(new Store(dir).config.kept, [p]);
  assert.deepEqual(readKept([]), []);
  assert.throws(() => readKept([{ ...p, name: '' }]));
  assert.throws(() => readKept(Array.from({ length: 61 }, (_, i) => ({ ...p, id: `k${i}` }))));
  assert.deepEqual(readPageFile(JSON.stringify(pageFile(p))), p);
  for (const x of ['', '{}', 'null', '{"app":"phone-deck","version":1}', JSON.stringify({ ...pageFile(p), page: { ...p, phone: [], tablet: [] } })]) assert.equal(readPageFile(x), null);
  const state = { ...store.config, devices: [] } as never, saved = readBackup(JSON.stringify(makeBackup(state, [], [], '', 1)))!;
  assert.deepEqual(saved.kept, [p]);
  assert.ok(restoreSteps(saved, state).some(([m, at, body]) => m === 'PUT' && at === '/api/admin/kept' && (body as unknown[]).length === 1));
  fs.rmSync(dir, { recursive: true, force: true });
});

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`a ready page is seen large, added, and one's own is kept, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); };
  const click = async (text: string, css: string) => { await p.run(`[...document.querySelectorAll('${css}')].find(b=>b.textContent.includes(${JSON.stringify(text)})).click()`); await p.wait(250); };
  try {
    pc.show(defaultPages()); await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'pages'}))"); await until("document.querySelector('.sheet [data-page]')");
    await click('Agregar una sección', '.sheet button'); await click('', '.pop [data-way=ready]'); await until("document.querySelector('.pop [data-ready]')"); await p.wait(300); await shot('gallery');
    assert.equal(await p.run("document.querySelector('.pop .chips').scrollHeight<=document.querySelector('.pop .chips').clientHeight+1"), true);
    assert.match(await p.run("document.querySelector('[data-ready=home]').textContent"), /Ya la tienes/);
    await click('Música', '.pop .chips button'); await shot('gallery-music');
    assert.deepEqual(await p.run("[...document.querySelectorAll('.pop [data-ready]')].map(b=>b.dataset.ready)"), ['pg_sound', 'pg_concert', 'music']);
    await click('Sonido', '.pop [data-ready]'); await until("document.querySelector('.pop .screen article.cell')"); await p.wait(600); await shot('gallery-one');
    assert.equal(await p.run("document.querySelectorAll('.pop .screen article.cell').length"), 5);
    await click('Agregar a mis', '.pop button'); assert.ok(await p.run("[...document.querySelectorAll('.pop button')].some(b=>b.textContent.includes('Quitar de mis'))"));
    await p.run("document.querySelector('.pop .step').click()"); await p.wait(150); await p.run("document.querySelector('.pop .close').click()"); await p.wait(400);
    // It is in the row, chosen, and can be kept for another PC.
    assert.equal(await p.run("document.querySelector('.sheet [data-page][aria-pressed=true]').dataset.page"), 'pg_sound'); await shot('pages');
    await click('Guardar para otra PC', '.sheet button'); await until("document.body.textContent.includes('guardada en Secciones listas')");
    await p.run("document.querySelector('.sheet [data-page][aria-pressed=true]').click()"); await p.wait(150);
    await click('Agregar una sección', '.sheet button'); await click('', '.pop [data-way=ready]'); await until("document.querySelector('.pop [data-ready]')"); await click('Guardadas', '.pop .chips button'); await shot('gallery-mine');
    await click('Sonido', '.pop [data-ready]'); await shot('gallery-kept'); await click('Agregar a mis', '.pop button');
    await p.run("document.querySelector('.pop .step').click()"); await p.wait(150); await p.run("document.querySelector('.pop .close').click()"); await p.wait(300);
    await click('Guardar', '.sheet header .go'); await p.wait(300);
    const sent = JSON.parse(pc.asked.findLast((x) => x.startsWith('PUT /api/edit/pages'))!.slice('PUT /api/edit/pages '.length));
    assert.deepEqual(sent.slice(-2).map((x: { id: string; name: string }) => [x.id === 'pg_sound', x.name]), [[true, ''], [false, 'Sonido']]);
    readPages(sent);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

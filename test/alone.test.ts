/** The panel changed on the phone without any PC: sample readings, real design. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { invent } from '../web/src/sample.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const page: Page = { id: 'home', name: '', fine: true, tablet: [], phone: [place('a', 'vitals', 4, 4), place('b', 'media', 4, 4)] };

test('without a PC the panel shows sample data, and what is saved goes to the design chosen', { skip, timeout: 60_000 * patience }, async () => {
  const phone = await demo(), p = await openPage("try{localStorage.tips='off'}catch{};window.PhoneDeckApp={pcs:()=>JSON.stringify({viewing:'edit',list:[],command:'',until:0}),finder:()=>{window.left=(window.left||0)+1}}");
  const click = (text: string) => p.run<boolean>(`(()=>{const all=[...document.querySelectorAll('button')].filter((b)=>(b.innerText||b.ariaLabel||'').trim().split('\\n')[0]===${JSON.stringify(text)});all.at(-1)?.click();return !!all.length})()`);
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } assert.fail(`never: ${what}\n${await p.run('document.body.innerText')}`); };
  const title = (name: string) => until(`document.querySelector('[role=dialog]')?.ariaLabel===${JSON.stringify(name)}`);
  try {
    phone.show([page]);
    phone.alone({ design: 'pc-aaaaaaaaaaaa', pc: 'aaaaaaaaaaaa', pcs: [{ id: 'aaaaaaaaaaaa', name: 'MI-PC', system: 'windows', at: Date.now() }, { id: 'bbbbbbbbbbbb', name: 'Otra', system: 'mac', at: 0 }],
      designs: [{ id: 'pc-aaaaaaaaaaaa', name: 'MI-PC', system: 'windows', own: true }, { id: 'pc-bbbbbbbbbbbb', name: 'Otra', system: 'mac', own: true }] });
    await p.size(800, 360); await p.open(phone.url);
    await title('Editar mi panel');
    assert.equal(await p.run('document.cookie'), 'pc=edit');
    await p.run("document.querySelector('.whose button').click()"); await until("document.querySelector('.pop [data-design=pc-bbbbbbbbbbbb]')"); await p.wait(200); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/alone-designs.png`, await p.picture()); await p.run("document.querySelector('.pop [data-design=pc-bbbbbbbbbbbb]').click()");
    await until("document.querySelector('.whose').textContent.includes('Otra')&&!document.querySelector('.pop')"); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/alone-home.png`, await p.picture());
    // Changing it: the readings are invented, and only the design leaves the page.
    assert.ok(await click('Modo editor'));
    await until("document.querySelectorAll('.editor article.cell').length===2 && document.body.innerText.includes('datos de ejemplo')");
    assert.ok(await click('Guardar') );
    await title('Editar mi panel');
    // Its settings are the same page, without what needs a PC; and the design is restored like everywhere else.
    assert.ok(await click('Ajustes')); await title('Ajustes'); assert.equal(await p.run("document.querySelectorAll('.sheet [data-part]').length"), 5); assert.equal(await p.run("!!document.querySelector('.sheet .doors, .sheet [data-onpc]')"), false); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/alone-settings.png`, await p.picture());
    await p.run("document.querySelector('.sheet [aria-label=Volver]').click()"); await title('Editar mi panel');
    assert.ok(await click('Restaurar')); await until("document.querySelector('.pop [data-from=base]')&&document.querySelectorAll('.pop [data-base-page]').length>1"); await p.wait(300); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/alone-restore.png`, await p.picture());
    await p.run("document.querySelector('.pop [aria-label=Volver]').click()"); await until("!document.querySelector('.pop')"); await title('Editar mi panel');
    // The apps are those each PC told the last time.
    assert.ok(await click('Botones de apps') || await click('Botones'));
    await until("document.querySelector('.pop .keys .add')");
    await p.run("document.querySelector('.pop .keys .add').click()"); await until("document.querySelector('.offers .offer')");
    assert.ok(await click('Apps'));
    await until("document.querySelectorAll('.offers .offer').length===1");
    assert.ok(await click('Otra'));
    await until("document.body.innerText.includes('Conecta Otra una vez más')");
    // Back returns one screen at a time, and from the first one leaves.
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    await until("document.querySelector('.pop .keys .add')");
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    await title('Editar mi panel');
    assert.equal(await p.run('window.left'), undefined);
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    assert.equal(await p.run('window.left'), 1);
    assert.deepEqual(p.errors, []);
    assert.deepEqual(phone.asked.filter((x) => x.startsWith('POST')), ['POST /api/edit/design {"id":"pc-bbbbbbbbbbbb"}', 'POST /api/edit/pc {"id":"bbbbbbbbbbbb"}']);
  } finally { await p.stop(); phone.stop(); }
});

test('the sample speaks the language of the panel, and never answers for the design', () => {
  const es = invent('es'), en = invent('en');
  assert.equal(es.snapshot().media!.title === en.snapshot().media!.title, false);
  assert.equal(en.answer('PUT', '/api/edit/pages'), undefined);
  assert.equal(en.answer('GET', '/api/search/apps'), undefined);
  // The picture of a theme is kept by the phone, also without a PC.
  assert.equal(en.answer('POST', '/api/pictures'), undefined);
  assert.deepEqual(en.answer('POST', '/api/system'), { ok: true });
  assert.doesNotMatch(JSON.stringify([en.snapshot(), en.ai, en.calendar, en.profiles, en.notes, ...Object.values(en.answers).map((f) => f!(new URLSearchParams()))]), /[áéíóúñ¿¡]/);
});

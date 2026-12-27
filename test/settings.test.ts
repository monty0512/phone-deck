/** The settings page of the PC: the phone in the middle, what is touched opens below it, and everything keeps itself. On an agent of its own. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCertificate } from '../agent/certificate.ts';
import { Store } from '../agent/config.ts';
import { App } from '../agent/server.ts';
import { place, type Page } from '../shared/layout.ts';
import { find } from '../web/src/find.ts';
import { translator } from '../web/src/i18n.ts';
import { practiceFans, practiceSports } from '../web/src/practicesports.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const both = (id: string, name: string, list: Page['phone']): Page => ({ id, name, fine: true, phone: list, tablet: list } as Page);
const pages = () => [
  both('one', 'Uno', [{ ...place('cal', 'calendar', 4, 4), w: 4, h: 4 }, { ...place('clk', 'clock', 4, 4), w: 4, h: 2 }, { ...place('sp', 'sports', 4, 4), w: 4, h: 2 }]),
  both('two', 'Dos', [{ ...place('v', 'vitals', 4, 4), w: 4, h: 2 }]),
];

test('the search: by name, by other words and in both languages', () => {
  const es = translator('es'), all = (text: string, t = es) => find(text, t, () => true).map((f) => `${f.to}:${f.name}`);
  assert.ok(all('idioma').some((x) => x.startsWith('general:')));
  assert.ok(all('clim')[0].startsWith('general:'));
  assert.ok(all('fútbol').some((x) => x.startsWith('fans:')), 'without minding the accents');
  assert.ok(all('esquinas')[0].startsWith('themes:'));
  assert.ok(all('dark', translator('en')).some((x) => x.startsWith('themes:')));
  assert.deepEqual([all('zzzz'), all('  ')], [[], []]);
  assert.ok(!find('puerto', es, (p) => p !== 'connection').some((f) => f.to === 'connection'), 'nothing of what is not there');
});

for (const [w, h] of [[1280, 800], [1920, 1000], [700, 900]] as const) test(`the settings of the PC, ${w} × ${h}`, { skip, timeout: 90_000 * patience }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-settings-')), port = 18900 + (w % 97);
  const store = new Store(dir);
  store.config.connection.port = port + 100; store.config.connection.wifi = false;
  store.config.settings.lang = 'es'; store.config.settings.theme = 'midnight'; store.config.settings.ping = false; store.config.pages = pages();
  store.config.devices = [{ id: 'd1', key: 'k', name: 'Teléfono de prueba', browser: 'App', created: 1, lastSeen: 1, via: 'wifi', pages: null, theme: '' } as never];
  const app = new App({ store, cert: await loadCertificate(dir), webDir: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist'), version: 't', adminPort: port });
  await app.start();
  /** What is kept now, looked at until it is so. */
  const kept = async <T>(what: () => T, wanted: T, why?: string) => { for (let i = 0; i < 50 && what() !== wanted; i++) await p.wait(100); assert.equal(what(), wanted, why); };
  const p = await openPage('');
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/set-${name}-${w}.png`, await p.picture()); };
  const middle = (css: string) => p.run<[number, number]>(`(()=>{const e=document.querySelector(${JSON.stringify(css)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  const mouse = (type: string, x: number, y: number) => p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const tap = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); const [x, y] = await middle(css); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  const say = async (css: string, text: string) => { const q = `[...document.querySelectorAll(${JSON.stringify(css)})].find(b=>b.textContent.includes(${JSON.stringify(text)}))`; await until(q); await p.run(`${q}.click()`); };
  const inside = async () => assert.deepEqual(await p.run(`(()=>{const out=[];if(document.documentElement.scrollWidth>innerWidth+1)out.push('page '+document.documentElement.scrollWidth);for(const e of document.querySelectorAll('header button, header input, .strip > *, nav button, .frame, .pop')){if(e.closest('.gallery')||e.parentElement.closest('nav')&&innerWidth<900||e.closest('.strip')&&innerWidth<760)continue;const r=e.getBoundingClientRect();if(r.width&&(r.left<-1||r.right>innerWidth+1))out.push(e.className+' '+e.textContent.trim().slice(0,30))}return out})()`), []);
  try {
    await p.size(w, h); await p.open(`http://localhost:${port}/`);
    await until("document.querySelector('.frame [data-cell=cal]')"); await p.wait(500); await shot('start'); await inside();
    if (w > 900) assert.ok(await p.run(`document.querySelector('.strip.options').getBoundingClientRect().bottom <= innerHeight && document.querySelector('.frame').getBoundingClientRect().width > ${w} * .5`), 'the phone is large and what goes below it is in sight');

    // The arrows go round: from the first to the last, and on to the first again.
    for (const [by, id] of [[-1, 'v'], [1, 'cal'], [1, 'v'], [1, 'cal']] as const) { await tap(`.turn[data-turn="${by}"]`); await until(`document.querySelector('.frame [data-cell=${id}]')`); }
    // The window of the themes stays where it is, whatever kind is chosen.
    assert.equal(await p.run("new Set([...document.querySelectorAll('.tools button')].map(b=>Math.round(b.getBoundingClientRect().top))).size"), 1, 'one line');
    await p.run("document.querySelector('[data-tool=themes]').click()"); await until("document.querySelector('.pop .tabrow')"); await shot('themes');
    const frame = () => p.run<string>("(()=>{const r=document.querySelector('.pop').getBoundingClientRect(),c=document.querySelector('.pop .tabrow').getBoundingClientRect();return [r.left,r.top,r.width,r.height,c.left,c.width].map(Math.round).join()})()"), still = await frame();
    for (let i = 0; i < await p.run<number>("document.querySelectorAll('.pop .tabrow button').length"); i++) { await p.run(`document.querySelectorAll('.pop .tabrow button')[${i}].click()`); await p.wait(120); assert.equal(await frame(), still, `kind ${i}`); if (i === 3) await shot('themes-kind'); }
    await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')");

    // A widget: its own options and, with them, where what it shows is set up.
    await tap('[data-cell=cal]'); await until("document.querySelector('.edits')"); await p.wait(150); await shot('calendar'); await inside();
    await say('[data-about=calendar]', 'Agregar'); await until("document.querySelector('.back .pop .here')"); await shot('add-calendar'); await inside();
    await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')");
    await tap('[data-cell=sp]'); await say('[data-about=fans]', ''); await until("document.querySelector('.back .teams')"); await p.run("document.querySelector('.back [data-ready]').click()"); await until("!document.querySelector('.back')");

    // What changes keeps itself, and goes back.
    await say('.edits .act', 'Duplicar');
    await kept(() => store.config.pages[0].phone.length as unknown, 4);
    await until("document.querySelector('.state').textContent.includes('Guardado')");
    assert.equal(store.config.before.length, 1);

    // The bar of pages: changing page, and all that is done with them.
    await tap('.frame nav .row button:nth-child(2)'); await until("document.querySelector('.frame [data-cell=v]') && document.querySelector('.options [data-section]')"); await p.wait(150); await shot('pages'); await inside();
    await say('[data-section] .go', 'Personalizar'); await until("document.querySelector('.pop .acts')"); await p.wait(100); await shot('section'); await inside();
    await p.run(`(()=>{const i=document.querySelector('.pop input');i.value='Taller';i.dispatchEvent(new Event('input',{bubbles:true}))})()`); await tap('.pop .close');
    await kept(() => store.config.pages[1].name as unknown, 'Taller');
    assert.equal(store.config.before.length, 1, 'what is changed in one go counts once among the designs kept');
    await tap('.frame .plus'); await say('.pop [data-way=section]', ''); await say('.pop [data-way=ready]', ''); await until("document.querySelector('.back .pop [data-ready]')"); await p.wait(300); await shot('ready'); await inside();
    await p.run("document.querySelector('.back .close').click()");
    // Taking one away asks in a window of its own.
    await say('[data-section] .go', ''); await say('.pop [data-drop]', ''); await until("document.querySelector('.back [data-yes]')"); await p.wait(100); await shot('sure'); await say('.back .b', 'Cancelar'); await until("!document.querySelector('.back')");
    assert.equal(store.config.pages.length, 2);

    // The theme, touching the top of the phone.
    await tap('.frame .top'); await until("document.querySelector('.back .tabrow')"); await p.wait(100); await shot('theme'); await inside();
    await p.run("(()=>{const s=[...document.querySelectorAll('.back select')].find(x=>[...x.options].some(o=>o.value==='square'));s.value='square';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')"); await kept(() => store.config.settings.corners as unknown, 'square');
    // One same way back for the options and the pages.
    const undo = "document.querySelector('header .round')";
    await p.run(`${undo}.click()`); await kept(() => store.config.settings.corners as unknown, 'round');
    await p.run(`${undo}.click()`); await kept(() => store.config.pages[1].name as unknown, 'Dos');
    await p.run(`${undo}.click()`); await kept(() => store.config.pages[0].phone.length as unknown, 3); assert.ok(await p.run(`${undo}.disabled`));

    await tap('[data-tool=themes]'); await say('.back button', 'Crear'); await until("document.querySelector('.back .theme-maker .fit')"); await p.wait(300); await shot('blur'); await inside();
    // A theme from a picture: kept apart, worn by the connected panels meanwhile and seen again when the page opens.
    await say('.theme-maker [data-tab=photo]', 'Imagen'); await until("document.querySelector('.theme-maker .pick')");
    await p.run("(async()=>{const c=document.createElement('canvas');c.width=1800;c.height=900;const g=c.getContext('2d');const l=g.createLinearGradient(0,0,1800,900);l.addColorStop(0,'#103050');l.addColorStop(.5,'#c05030');l.addColorStop(1,'#f0c060');g.fillStyle=l;g.fillRect(0,0,1800,900);const b=await new Promise(r=>c.toBlob(r,'image/png'));const d=new DataTransfer();d.items.add(new File([b],'foto.png',{type:'image/png'}));const i=document.querySelector('.theme-maker input[type=file][accept^=image]');i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()");
    await until("getComputedStyle(document.querySelector('.theme-maker .fit')).backgroundImage.startsWith('url(\"data:image/jpeg')"); await p.wait(200); await shot('photo'); await inside();
    await p.run("(()=>{const i=document.querySelector('.theme-maker .slide input');i.value='60';i.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await say('.back .keep', 'Guardar'); await kept(() => store.config.settings.themes[0]?.photo?.blur as unknown, 60); await until("!document.querySelector('.theme-maker')"); await until("getComputedStyle(document.body).backgroundImage.startsWith('url(\"data')"); await p.wait(200); await shot('worn');
    assert.equal(fs.readdirSync(path.join(store.dir, 'pictures')).length, 1);
    // Its pencil opens it as it was, and closing with changes asks.
    await say('.theme.on .edit', ''); await until("document.querySelector('.theme-maker .use')"); await say('[data-use=tones]', ''); await until("!document.querySelector('.back .theme-maker .slide input[max=\"90\"]')"); await p.wait(150); await shot('tones');
    await p.run("[...document.querySelectorAll('.back .close')].at(-1).click()"); await until("document.querySelector('.back .ask')"); await say('.back .drop', ''); await until("!document.querySelector('.theme-maker')");
    // One of the app is never changed: its pencil makes a copy.
    await p.run("document.querySelector('.theme[data-sort=ocean] .edit').click()"); await until("document.querySelector('.title')?.value === 'Océano 2'"); await p.wait(200); await shot('copy'); await say('.back .keep', ''); await kept(() => store.config.settings.themes[1]?.bg as unknown, '#071a26');
    await until("!document.querySelector('.theme-maker')"); await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')");
    for (let i = 0; i < 2; i++) await p.run(`${undo}.click()`); await kept(() => store.config.settings.themes.length as unknown, 0);
    await tap('.frame .plus'); await say('.pop [data-way=widget]', ''); await until("document.querySelector('.pop .offer')"); await p.wait(300); await shot('add'); await inside();

    // A change from another place, like the phone, shows here.
    store.config.pages = [pages()[1]]; store.save(); await until("document.querySelectorAll('.frame nav .row button').length === 1");

    // The search takes to the option and points at it.
    const type = (text: string) => p.run(`(()=>{const i=document.querySelector('.finder input');i.focus();i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await type('reposo'); await until("document.querySelector('.found button')"); await shot('search');
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await until("document.querySelector('.row.here')"); await shot('general'); await inside();
    // Everything of the PC is in that one window; the profiles have their own.
    assert.deepEqual(await p.run("[...document.querySelectorAll('.pop [data-part]')].map(x=>x.dataset.part)"), ['connection', 'devices', 'general', 'notices', 'alerts', 'system']);
    await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')"); await tap('header [data-tool]'); await until("document.querySelector('.pop [data-part=alerts]')"); await p.wait(250); await shot('pc'); await inside(); await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')");
    await tap('[data-tool=profiles]'); await until("document.querySelector('.back .pop')"); await p.wait(200); await shot('profiles'); await inside();

    // And a widget of the phone sends right to its options.
    await p.open('about:blank'); await p.open(`http://localhost:${port}/#market`); await until("document.querySelector('.back .pop')"); await p.wait(200); await shot('market');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('kept on a phone: without what is only of an installed PC, and with a design for each', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage('');
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const say = async (css: string, text: string) => { const q = `[...document.querySelectorAll(${JSON.stringify(css)})].find(b=>b.textContent.includes(${JSON.stringify(text)}))`; await until(q); await p.run(`${q}.click()`); };
  try {
    pc.sets({ lang: 'es', theme: 'midnight', fans: practiceFans(true) }); pc.online((url, image) => (image ? undefined : { body: JSON.stringify(practiceSports(url, true) ?? {}) }));
    const other = [both('mine', 'Portátil', [{ ...place('k', 'clock', 4, 4), w: 4, h: 4 }])];
    const now = pc.admin({ pages: pages(), phone: 'MI-PC', screen: { long: 851, short: 393, cells: [8, 4] }, design: '', designs: [{ id: 'mac', name: '', system: 'mac', pages: other }, { id: 'pc-2', name: 'Mac de Ana', system: 'mac', pages: pages(), on: false, at: Date.now() - 864e5 }, { id: 'pc-1', name: 'MI-PC', system: 'windows', pages: other, here: true, on: true, at: Date.now() }, { id: 'pc-3', name: 'Vieja', system: '', pages: other }] }, new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-c-'))).config.control);
    await p.size(1280, 800); await p.open(pc.url.replace('/panel', '/settings'));
    // It opens on that of the PC in use, and only the PCs of the phone's list are there.
    await until("document.querySelector('.frame [data-cell=k]')");
    // The design of one PC: what is changed there goes to it alone.
    assert.deepEqual(await p.run("[...document.querySelectorAll('.designs b')].map(b=>b.textContent)"), ['MI-PC', 'Mac de Ana']); assert.match(await p.run("document.querySelector('[data-design=pc-2]').textContent"), /Última vez: ayer/); if (shots) fs.writeFileSync(`${shots}/set-designs.png`, await p.picture());
    await p.wait(150); if (shots) fs.writeFileSync(`${shots}/set-designs-pc.png`, await p.picture()); assert.ok(!await p.run("!!document.querySelector('.reach')"), 'the bar of designs says it already'); await until("document.querySelector('.frame [data-cell=k]')");
    await say('.frame nav .row button', ''); await p.run("document.querySelector('.frame .plus').click()"); await say('.pop [data-way=section]', '');
    await p.run("(()=>{const i=document.querySelector('.pop input');i.value='Otra';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await say('.pop [data-done]', ''); await until("document.querySelectorAll('.frame nav .row button').length===2"); await p.wait(1500);
    const sent = pc.asked.filter((x) => x.startsWith('PUT /api/admin/pages')); assert.ok(sent.length && sent.every((x) => x.startsWith('PUT /api/admin/pages?device=pc-1')), sent.map((x) => x.slice(0, 60)).join());
    assert.equal((now.pages as Page[]).length, 2, 'the one of everyone is as it was');
    assert.ok(await p.run("document.querySelectorAll('.frame nav .row button').length===2"), 'a page still empty stays here');
    // Renamed right there.
    await p.run("document.querySelector('[data-rename=pc-2]').click()"); await until("document.activeElement?.closest('.naming')"); if (shots) fs.writeFileSync(`${shots}/set-designs-name.png`, await p.picture());
    await p.run("(()=>{const i=document.querySelector('.naming input');i.value='MacBook';i.dispatchEvent(new Event('input',{bubbles:true}));i.form.requestSubmit()})()"); await until("document.querySelector('[data-design=pc-2] b')?.textContent==='MacBook'"); assert.ok(pc.asked.includes('POST /api/admin/name {"id":"2","name":"MacBook"}'));
    // The one of another PC, copied here; and then that other one.
    await say('[data-copy]', ''); await until("document.querySelector('.pop .one')"); assert.match(await p.run("document.querySelector('.pop .one').textContent"), /MacBook/); await p.wait(200); if (shots) fs.writeFileSync(`${shots}/set-designs-copy.png`, await p.picture()); await say('.pop .one button', ''); await until("document.querySelector('.frame [data-cell=cal]')"); await p.wait(1400);
    assert.ok(pc.asked.findLast((x) => x.startsWith('PUT /api/admin/pages'))!.startsWith('PUT /api/admin/pages?device=pc-1'));
    await say('.designs .main', 'MacBook'); await until("document.querySelector('[data-design=pc-2][aria-pressed=true]')"); await until("document.querySelector('.frame').textContent.includes('Puerto')"); await p.wait(300); if (shots) fs.writeFileSync(`${shots}/set-phone.png`, await p.picture());
    // From there to the base of a Mac, with what there was among the ones before.
    const snap = async (n: string) => { await p.wait(250); if (shots) fs.writeFileSync(`${shots}/${n}.png`, await p.picture()); };
    await say('[data-restore]', ''); await until("document.querySelector('.pop .both')"); await snap('set-base');
    assert.match(await p.run("document.querySelector('.pop [data-from=base]').textContent"), /Mac/); await p.run("document.querySelector('.pop .dots button[aria-label=Trabajo]').click()"); await until("/^Trabajo.*nueva$/.test(document.querySelector('.pop .which').textContent)"); await snap('set-base-work'); await say('.pop .end .go', ''); await until("!document.querySelector('.pop')"); await until("document.querySelectorAll('.frame nav .row button').length===6"); await p.wait(1500);
    const last = pc.asked.findLast((x) => x.startsWith('PUT /api/admin/pages'))!; assert.ok(last.startsWith('PUT /api/admin/pages?device=pc-2') && !last.includes('more'), last.slice(0, 60));
    await say('header [data-tool]', ''); await until("document.querySelector('.pop [data-part]')"); await snap('set-phone-pc'); assert.match(await p.run("document.querySelector('.pop .head').textContent"), /Ajustes de MI-PC/);
    assert.deepEqual(await p.run("[...document.querySelectorAll('.pop [data-part]')].map(b=>b.dataset.part)"), ['general', 'notices', 'alerts', 'system']);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

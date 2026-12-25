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
import { browser, openPage } from './browser.ts';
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
  assert.ok(all('esquinas')[0].startsWith('theme:'));
  assert.ok(all('dark', translator('en')).some((x) => x.startsWith('themes:')));
  assert.deepEqual([all('zzzz'), all('  ')], [[], []]);
  assert.ok(!find('puerto', es, (p) => p !== 'connection').some((f) => f.to === 'connection'), 'nothing of what is not there');
});

for (const [w, h] of [[1280, 800], [1920, 1000], [700, 900]] as const) test(`the settings of the PC, ${w} × ${h}`, { skip, timeout: 90_000 }, async () => {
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
  const until = async (what: string) => { for (let i = 0; i < 80; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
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

    // A widget: its own options and, with them, where what it shows is set up.
    await tap('[data-cell=cal]'); await until("document.querySelector('.edits')"); await p.wait(150); await shot('calendar'); await inside();
    await say('[data-about=calendar]', 'Agregar'); await until("document.querySelector('.back .pop .here')"); await shot('add-calendar'); await inside();
    await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')");
    await tap('[data-cell=sp]'); await say('[data-about=fans]', ''); await until("document.querySelector('.back .teams')"); await p.run("document.querySelector('.back .close').click()"); await until("!document.querySelector('.back')");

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
    await tap('.frame .plus'); await say('.pop [data-way=ready]', ''); await until("document.querySelector('.back .pop [data-ready]')"); await p.wait(300); await shot('ready'); await inside();
    await p.run("document.querySelector('.back .close').click()");
    // Taking one away asks in a window of its own.
    await say('[data-section] .go', ''); await say('.pop [data-drop]', ''); await until("document.querySelector('.back [data-yes]')"); await p.wait(100); await shot('sure'); await say('.back .b', 'Cancelar'); await until("!document.querySelector('.back')");
    assert.equal(store.config.pages.length, 2);

    // The theme, touching the top of the phone.
    await tap('.frame .top'); await until("document.querySelector('.set')"); await p.wait(100); await shot('theme'); await inside();
    await say('.set button', 'Rectas'); await kept(() => store.config.settings.corners as unknown, 'square');
    // One same way back for the options and the pages.
    const undo = "document.querySelector('header .round')";
    await p.run(`${undo}.click()`); await kept(() => store.config.settings.corners as unknown, 'round');
    await p.run(`${undo}.click()`); await kept(() => store.config.pages[1].name as unknown, 'Dos');
    await p.run(`${undo}.click()`); await kept(() => store.config.pages[0].phone.length as unknown, 3); assert.ok(await p.run(`${undo}.disabled`));

    await say('.options button', 'Crear'); await until("document.querySelector('.back .theme-maker .fit')"); await p.wait(300); await shot('blur'); await inside();
    // A theme from a picture: kept apart, worn by the connected panels meanwhile and seen again when the page opens.
    await say('[data-kind=photo]', 'Imagen'); await until("document.querySelector('.theme-maker .pick')");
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
    await tap('.options .x'); await tap('.frame .plus'); await say('.pop [data-way=widget]', ''); await until("document.querySelector('.pop .offer')"); await p.wait(300); await shot('add'); await inside();

    // A change from another place, like the phone, shows here.
    store.config.pages = [pages()[1]]; store.save(); await until("document.querySelectorAll('.frame nav .row button').length === 1");

    // The search takes to the option and points at it.
    const type = (text: string) => p.run(`(()=>{const i=document.querySelector('.finder input');i.focus();i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await type('reposo'); await until("document.querySelector('.found button')"); await shot('search');
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await until("document.querySelector('.row.here')"); await shot('general'); await inside();
    for (const [i, name] of ['connection', 'devices', 'notices', 'alerts', 'profiles'].entries()) { await p.run(`document.querySelectorAll('nav button')[${i}].click()`); await p.wait(250); await shot(name); await inside(); }

    // It opens where it was left.
    await p.open(`http://localhost:${port}/`); await until("document.querySelector('nav [aria-current]')?.textContent.includes('Perfiles')");
    // And a widget of the phone sends right to its options.
    await p.open('about:blank'); await p.open(`http://localhost:${port}/#market`); await until("document.querySelector('.back .pop')"); await p.wait(200); await shot('market');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('kept on a phone: without what is only of an installed PC, and with a design for each', { skip, timeout: 60_000 }, async () => {
  const pc = await demo(), p = await openPage('');
  const until = async (what: string) => { for (let i = 0; i < 80; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const say = async (css: string, text: string) => { const q = `[...document.querySelectorAll(${JSON.stringify(css)})].find(b=>b.textContent.includes(${JSON.stringify(text)}))`; await until(q); await p.run(`${q}.click()`); };
  try {
    pc.sets({ lang: 'es', theme: 'midnight', fans: practiceFans(true) }); pc.online((url, image) => (image ? undefined : { body: JSON.stringify(practiceSports(url, true) ?? {}) }));
    const other = [both('mine', 'Portátil', [{ ...place('k', 'clock', 4, 4), w: 4, h: 4 }])];
    const now = pc.admin({ pages: pages(), phone: 'MI-PC', screen: { long: 851, short: 393, cells: [8, 4] }, design: '', designs: [{ id: 'windows', name: '', system: 'windows', pages: null }, { id: 'mac', name: '', system: 'mac', pages: null }, { id: 'linux', name: '', system: 'linux', pages: null }, { id: 'pc-1', name: 'MI-PC', system: 'windows', pages: other, here: true }] }, new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-c-'))).config.control);
    await p.size(1280, 800); await p.open(pc.url.replace('/panel', '/settings'));
    await until("document.querySelector('.frame [data-cell=cal]')"); await until("document.querySelector('.frame').textContent.includes('Puerto')"); await p.wait(300); if (shots) fs.writeFileSync(`${shots}/set-phone.png`, await p.picture());
    // The design of one PC: what is changed there goes to it alone.
    await say('.who', ''); await until("document.querySelector('.back .picker')"); await p.wait(100); if (shots) fs.writeFileSync(`${shots}/set-designs.png`, await p.picture());
    await say('.back .picker button', 'Windows'); await say('.back .picker button', 'MI-PC'); await p.wait(150); if (shots) fs.writeFileSync(`${shots}/set-designs-pc.png`, await p.picture()); await say('.back .picker .primary', 'Editar este diseño'); await until("!document.querySelector('.back')"); await until("document.querySelector('.frame [data-cell=k]')");
    await say('.frame nav .row button', ''); await p.run("document.querySelector('.frame .plus').click()"); await say('.pop [data-way=blank]', ''); await until("document.querySelectorAll('.frame nav .row button').length===2");
    await p.run("(()=>{const i=document.querySelector('.pop input');i.value='Otra';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await say('.pop [data-done]', ''); await p.wait(1500);
    const sent = pc.asked.filter((x) => x.startsWith('PUT /api/admin/pages')); assert.ok(sent.length && sent.every((x) => x.startsWith('PUT /api/admin/pages?device=pc-1')), sent.map((x) => x.slice(0, 60)).join());
    assert.equal((now.pages as Page[]).length, 2, 'the one of everyone is as it was');
    assert.ok(await p.run("document.querySelectorAll('.frame nav .row button').length===2"), 'a page still empty stays here');
    // One without a design of its own offers to make it.
    await say('.who', ''); await say('.back .picker button', 'Mac'); await p.wait(150); if (shots) fs.writeFileSync(`${shots}/set-designs-mac.png`, await p.picture()); await p.run("document.querySelector('.back .close').click()"); await until("document.querySelector('.alone .primary')"); await say('.alone .primary', ''); await until("document.querySelector('.frame [data-cell=cal]')");
    await say('.two button', 'Mi PC'); await until("document.querySelector('nav button')"); await p.wait(200); if (shots) fs.writeFileSync(`${shots}/set-phone-pc.png`, await p.picture());
    assert.deepEqual(await p.run("[...document.querySelectorAll('nav button')].map(b=>b.textContent.trim())"), ['Alertas', 'Perfiles', 'General']);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

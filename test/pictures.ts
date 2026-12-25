/**
 * The pictures of the READMEs, taken from the tutorial: its real screens with an invented computer, without the guide.
 * `node test/pictures.ts` writes them in docs/; `node test/pictures.ts <folder>` leaves there every moment of the tutorial, to choose from.
 */
import fs from 'node:fs';
import path from 'node:path';
import { lessons } from '../web/src/lessons.ts';
import { defaults } from '../agent/config.ts';
import { defaultPages, place, type Page, type WidgetType } from '../shared/layout.ts';
import { practiceFans, practiceSports } from '../web/src/practicesports.ts';
import { invent } from '../web/src/sample.ts';
import { openPage } from './browser.ts';
import { demo } from './demo.ts';

/** A moment of the tutorial (lesson and step; -1, once done) → its name in Spanish and in English. */
const wanted: Record<string, [string, string]> = {
  'connect 0': ['conectar', 'connect'], 'computers 1': ['computadoras', 'computers'], 'wake 0': ['encender', 'turn-on'], 'pages 0': ['tutorial', 'tutorial'],
  'microphone 1': ['microfono', 'microphone'], 'games 0': ['juegos', 'games'], 'calendar -1': ['calendario', 'calendar'], 'live 2': ['app-en-vivo', 'live-app'],
  'size 0': ['editor', 'editor'], 'sports 0': ['deportes', 'sports'], 'clock 2': ['reloj', 'clock'], 'sections 2': ['paginas-listas', 'ready-pages'], 'carousel 2': ['secciones', 'sections'], 'gallery 1': ['botones', 'buttons'], 'settings 0': ['configuracion', 'settings'],
};
const all = process.argv[2], docs = path.resolve(import.meta.dirname, '..', 'docs'), [width, height] = [850, 390];

async function take(i: 0 | 1): Promise<void> {
  const lang = (['es', 'en'] as const)[i], pc = await demo();
  const p = await openPage(`try{localStorage.guide='1'}catch{};window.PhoneDeckApp={taught(){},begin(){}};`, 2), frame = await openPage('', 2);
  const until = async (what: string) => { for (let n = 0; n < 100; n++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  await frame.size(width + 40, height + 40); await frame.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const shot = async (id: string, n: number) => {
    const name = wanted[`${id} ${n}`]?.[i];
    if (!all && !name) return;
    // The one of the tutorial itself keeps its guide.
    if (name !== 'tutorial') await p.run("(()=>{const s=document.createElement('style');s.id='bare';s.textContent='.learn .guide,.learn .ring,.toast{display:none!important}html{--guide:0px!important}';document.head.append(s);dispatchEvent(new Event('resize'))})()");
    await p.wait(700);
    const png = await p.picture();
    await p.run("(()=>{document.getElementById('bare')?.remove();dispatchEvent(new Event('resize'))})()"); await p.wait(300);
    if (all) { fs.writeFileSync(path.join(all, `${lang}-${String(lessons.findIndex((l) => l.id === id)).padStart(2, '0')}-${id}-${n < 0 ? 'ok' : n}.png`), png); return; }
    await frame.run(`(async()=>{document.documentElement.innerHTML='<body style="margin:0"><img style="box-sizing:border-box;display:block;margin:4px;width:${width + 32}px;height:${height + 32}px;padding:16px;border:2px solid #3a3d4d;border-radius:56px;background:#05060a">';const i=document.querySelector('img');i.src='data:image/png;base64,${png.toString('base64')}';await i.decode()})()`);
    fs.writeFileSync(path.join(docs, i ? 'images' : 'imagenes', `${name}.png`), await frame.picture());
  };
  try {
    await p.size(width, height); await p.open(`${pc.url}?learn=all&first=1&lang=${lang}`);
    await until("document.querySelector('.guide .go')");
    await p.run("document.querySelector('.guide .go').click()");
    for (const l of lessons) {
      for (const [n, m] of l.moves.entries()) {
        const here = `document.querySelector('.guide .words')?.textContent.includes(${JSON.stringify(m.say[i])})`;
        await until(`${here}&&!document.querySelector('.guide .go').disabled&&(document.querySelector('.ring')||document.querySelector('.learn-card'))`);
        await shot(l.id, n);
        const next = n + 1 < l.moves.length ? `!${here}` : "document.querySelector('.guide.done')";
        await until("document.querySelector('.ring')||document.querySelector('.learn-card')");
        await p.run("document.querySelector('.guide .go').click()"); await p.wait(1300);
        if (m.at.includes('.which') && !(await p.run<boolean>(`!!(${next})`))) await p.run("document.querySelector('.guide .go').click()");
        await until(next);
      }
      await shot(l.id, -1);
      await p.run("document.querySelector('.guide.done .go').click()");
    }
  } finally { await p.stop(); await frame.stop(); pc.stop(); }
}
/** The settings on the PC's browser: the phone in the middle, with a calendar touched. */
async function settings(i: 0 | 1): Promise<void> {
  const es = !i, pc = await demo(), p = await openPage('', 1.5);
  try {
    pc.online((url, image) => (image ? undefined : { body: JSON.stringify(practiceSports(url, es) ?? {}) }));
    const at = (id: string, type: WidgetType, w: number, h: number) => ({ ...place(id, type, w, w), w, h }), list = [at('cal', 'calendar', 4, 4), at('sp', 'sports', 4, 2), at('v', 'vitals', 2, 2), at('mu', 'media', 2, 2)];
    const pages: Page[] = [{ id: 'mine', name: es ? 'Mi día' : 'My day', fine: true, phone: list, tablet: list }, ...defaultPages().slice(1, 6)];
    pc.sets({ lang: es ? 'es' : 'en', fans: practiceFans(es) }); pc.admin({ pages, devices: [{ id: 'd', name: es ? 'Mi teléfono' : 'My phone', kind: 'phone', pairedAt: 0, lastSeen: 0, via: 'wifi', pages: null, theme: '', online: true }] }, defaults().control);
    await p.size(1280, 740); await p.open(pc.url.replace('/panel', '/settings'));
    for (let n = 0; n < 100 && !(await p.run<boolean>("!!document.querySelector('.frame [data-cell=cal] .d')")); n++) await p.wait(100);
    pc.tells('calendar', invent(es ? 'es' : 'en').calendar);
    await p.wait(1500); await p.run("dispatchEvent(new Event('resize'));document.querySelector('[data-cell=cal]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:400,clientY:300}));dispatchEvent(new PointerEvent('pointerup'))"); await p.wait(700);
    fs.writeFileSync(all ? path.join(all, `${es ? 'es' : 'en'}-pc.png`) : path.join(docs, i ? 'images' : 'imagenes', es ? 'ajustes-pc.png' : 'pc-settings.png'), await p.picture());
  } finally { await p.stop(); pc.stop(); }
}
if (process.argv[3] !== 'pc') await Promise.all([take(0), take(1)]);
await settings(0); await settings(1);

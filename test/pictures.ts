/**
 * The pictures of the READMEs, taken from the tutorial: its real screens with an invented computer, without the guide.
 * `node test/pictures.ts` writes them in docs/ (with "" and `sections` or `pc`, only those); `node test/pictures.ts <folder>` leaves there every moment of the tutorial, to choose from.
 */
import fs from 'node:fs';
import path from 'node:path';
import { lessons } from '../web/src/lessons.ts';
import { defaults } from '../agent/config.ts';
import { defaultPages, place, type Page, type Placed, type WidgetType } from '../shared/layout.ts';
import { practiceFans, practiceSports } from '../web/src/practicesports.ts';
import { invent } from '../web/src/sample.ts';
import { readyPages } from '../shared/readypages.ts';
import { openPage } from './browser.ts';
import { demo } from './demo.ts';

/** A moment of the tutorial (lesson and step; -1, once done) → its name in Spanish and in English. */
const wanted: Record<string, [string, string]> = {
  'connect 0': ['conectar', 'connect'], 'computers 1': ['computadoras', 'computers'], 'wake 0': ['encender', 'turn-on'], 'pages 0': ['tutorial', 'tutorial'],
  'microphone 1': ['microfono', 'microphone'], 'games 0': ['juegos', 'games'], 'calendar -1': ['calendario', 'calendar'], 'live 2': ['app-en-vivo', 'live-app'],
  'size 0': ['editor', 'editor'], 'sports 0': ['deportes', 'sports'], 'clock 2': ['reloj', 'clock'], 'sections 2': ['paginas-listas', 'ready-pages'], 'carousel 2': ['secciones', 'sections'], 'gallery 1': ['botones', 'buttons'], 'settings 2': ['configuracion', 'settings'],
};
const all = process.argv[2], docs = path.resolve(import.meta.dirname, '..', 'docs'), [width, height] = [850, 390];

/** Sections and windows no lesson stops at. */
const sections: [string, string, string][] = [['home', 'inicio', 'home'], ['control', 'control', 'control'], ['music', 'musica', 'music'], ['system', 'graficos', 'charts'], ['ai', 'ia', 'ai'], ['desk', 'escritorio', 'desk'], ['market', 'mercado', 'market'], ['meetings', 'reuniones', 'meetings']];

const card = (id: string, type: WidgetType, w: number, h: number, look: Placed['look'] = '') => ({ ...place(id, type, w, w), h, look });
/** The ones that say more with other widgets than theirs. */
const mine: Record<string, Placed[]> = {
  ai: [card('a', 'ask', 4, 4), card('b', 'agents', 4, 2), card('c', 'claude', 2, 2), card('d', 'usage', 2, 2)],
  music: [card('a', 'media', 4, 4), { ...card('b', 'player', 4, 4), source: 'on' }],
  desk: [card('a', 'profiles', 4, 4), card('b', 'screens', 4, 4)],
  system: [card('a', 'cpu', 4, 2, 'line'), card('b', 'gpu', 2, 2, 'ring'), card('c', 'mem', 2, 2, 'bar'), card('d', 'claude', 2, 2, 'ring'), card('e', 'usage', 2, 2, 'map'), card('f', 'net', 2, 2, 'number'), card('g', 'ping', 2, 2)],
};

type Opened = Awaited<ReturnType<typeof openPage>>;
/** The page as on a phone, in the folder of its language. */
async function framed(frame: Opened, png: Buffer, i: 0 | 1, name: string): Promise<void> {
  if (all) { fs.writeFileSync(path.join(all, `${i ? 'en' : 'es'}-${name}.png`), png); return; }
  await frame.run(`(async()=>{document.documentElement.innerHTML='<head><meta name="viewport" content="width=device-width"></head><body style="margin:0"><img style="box-sizing:border-box;display:block;margin:4px;width:${width + 32}px;height:${height + 32}px;padding:16px;border:2px solid #3a3d4d;border-radius:56px;background:#05060a">';const i=document.querySelector('img');i.src='data:image/png;base64,${png.toString('base64')}';await i.decode()})()`);
  fs.writeFileSync(path.join(docs, i ? 'images' : 'imagenes', `${name}.png`), await frame.picture());
}

async function look(i: 0 | 1): Promise<void> {
  const lang = (['es', 'en'] as const)[i], pc = await demo(0, lang), frame = await openPage('', 2), ready = readyPages().map((r) => r.page);
  const until = async (p: Opened, what: string) => { for (let n = 0; n < 100; n++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  /** In a browser of its own: one keeps the news of each page it leaves open, and has few places for them. */
  const on = async (pages: Page[], name: string, act?: (p: Opened) => Promise<void>) => {
    const p = await openPage("try{localStorage.tips='off'}catch{}", 2);
    try {
      pc.show(pages); await p.size(width, height); await p.open(pc.url); await until(p, "document.querySelector('.pager article.cell')");
      await until(p, "![...document.querySelectorAll('.pager article.cell')].some(c=>{const r=c.getBoundingClientRect();return r.x>=0&&r.x<innerWidth&&/Cargando|Loading/.test(c.textContent)})"); await p.wait(1800);
      await act?.(p); await framed(frame, await p.picture(), i, name);
    } finally { await p.stop(); }
  };
  try {
    await frame.size(width + 40, height + 40); await frame.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    pc.sets({ lang, market: ['DEMO', 'NUBE', 'FONDO', 'EURUSD=X'] });
    // Words made up for this.
    const words = i ? ['The pier goes dark, the sea lights up', 'I count the lamps still on their way', 'one for every summer gone', 'one for all I waited for', 'Down comes the night and asks for nothing'] : ['Se apaga el muelle, se enciende el mar', 'cuento las luces que van a llegar', 'una por cada verano que fue', 'otra por todos los que esperaré', 'Baja la noche sin preguntar'];
    pc.online((url, image) => (image ? undefined : { body: JSON.stringify(url.includes('lrclib') ? { syncedLyrics: words.map((w, n) => `[01:${10 + n * 9}.00] ${w}`).join('\n') } : {}) }));
    const around = sections.map(([id]) => { const r = ready.find((r) => r.id === id)!, list = mine[id]; return list ? { ...r, ...(id === 'system' && { id: 'charts', name: i ? 'Charts' : 'Gráficos' }), fine: true, phone: list } : r; });
    for (const [n, [, ...names]] of sections.entries()) {
      // The one wanted opens first, among the others.
      await on([...around.slice(n), ...around.slice(0, n)], names[i]!);
    }
    await on(around, i ? 'themes' : 'temas', async (p) => { await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'themes'}))"); await until(p, "document.querySelector('.sheet')"); await p.wait(1200); });
    await on([around[1]!], i ? 'folders' : 'carpetas', async (p) => { await p.run("document.querySelector('.tab[aria-selected=true]').click()"); await p.wait(900); });
  } finally { await frame.stop(); pc.stop(); }
}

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
    await framed(frame, png, i, name!);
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
const only = process.argv[3];
if (!only) await Promise.all([take(0), take(1)]);
if (only !== 'pc') await Promise.all([look(0), look(1)]);
if (only !== 'sections') await Promise.all([settings(0), settings(1)]);

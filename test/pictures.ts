/**
 * The pictures of the READMEs, taken from the tutorial: its real screens with an invented computer, without the guide.
 * `node test/pictures.ts` writes them in docs/; `node test/pictures.ts <folder>` leaves there every moment of the tutorial, to choose from.
 */
import fs from 'node:fs';
import path from 'node:path';
import { lessons } from '../web/src/lessons.ts';
import { openPage } from './browser.ts';
import { demo } from './demo.ts';

/** A moment of the tutorial (lesson and step; -1, once done) → its name in Spanish and in English. */
const wanted: Record<string, [string, string]> = {
  'connect 0': ['conectar', 'connect'], 'computers 1': ['computadoras', 'computers'], 'wake 0': ['encender', 'turn-on'], 'pages 0': ['tutorial', 'tutorial'],
  'microphone 1': ['microfono', 'microphone'], 'games 0': ['juegos', 'games'], 'calendar -1': ['calendario', 'calendar'], 'live 2': ['app-en-vivo', 'live-app'],
  'size 0': ['editor', 'editor'], 'gallery 1': ['botones', 'buttons'], 'settings 0': ['configuracion', 'settings'],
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
await Promise.all([take(0), take(1)]);

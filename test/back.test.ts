/** Every window of the settings has an arrow, one step back, and an X, all the way to the panel. On the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`back in the settings, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off';localStorage.guide='1'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 100 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(60); } throw new Error(`never: ${what}`); };
  const top = "[...document.querySelectorAll('[aria-modal=true]')].at(-1)", title = () => p.run<string>(`${top}?.getAttribute('aria-label')??''`);
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(120); };
  const named = async (text: string) => { await until(`[...${top}.querySelectorAll('button')].some(b=>b.textContent.trim()===${JSON.stringify(text)})`); await p.run(`[...${top}.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`); await p.wait(120); };
  const escape = async () => { await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await p.wait(120); };
  const is = async (name: string) => { await until(`(${top}?.getAttribute('aria-label')??'')===${JSON.stringify(name)}`); };
  const settings = async () => { await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'home:pcs'}))"); await is('Ajustes'); };
  /** The arrow, the title, what there is to do and the X: whole and none over another. */
  const whole = async (name: string) => assert.deepEqual(await p.run(`(()=>{const h=${top}.querySelector('header,.head'),e=[...h.children].map(x=>x.getBoundingClientRect()).filter(r=>r.width);const bad=[];e.forEach((r,i)=>{if(r.left<0||r.right>innerWidth+.5||r.top<0)bad.push('out '+i);e.forEach((q,j)=>{if(j>i&&r.left<q.right-1&&q.left<r.right-1&&r.top<q.bottom-1&&q.top<r.bottom-1)bad.push(i+' over '+j)})});const t=h.querySelector('h2,b');if(t.scrollWidth>t.clientWidth+1)bad.push('title cut');return bad})()`), [], name);
  try {
    await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')"); await settings();
    for (const [door, name] of [['themes', 'Temas'], ['pages', 'Secciones'], ['buttons', 'Tus botones'], ['quiet', 'No molestar'], ['report', 'Reportar un problema']]) {
      await click(`[data-door=${door}]`); await is(name); if (shots) { await p.wait(300); fs.writeFileSync(`${shots}/back-${door}-${size[0]}.png`, await p.picture()); }
      await whole(name); await click(`[aria-modal=true] :is([aria-label=Volver],[data-cancel])`); await is('Ajustes');
      // The way back of the phone does the same.
      await click(`[data-door=${door}]`); await is(name); await escape(); await is('Ajustes');
      // What is saved has Cancel, and that goes back.
      if (door === 'pages' || door === 'buttons') continue;
      await click(`[data-door=${door}]`); await is(name); await click('[aria-modal=true] .close'); await is(''); await settings();
    }
    // Further in, one step each time.
    await click('[data-door=pages]'); await is('Secciones');
    for (const [name, inside] of [['Elegir un diseño', '¿Para qué lo vas a usar?'], ['Restaurar', 'Restaurar diseño']]) { await named(name); await is(inside); await whole(inside); await p.run("[...document.querySelectorAll('[aria-modal=true]')].at(-1).querySelector(':is([aria-label=Volver],[data-cancel])').click()"); await is('Secciones'); }
    await click('[aria-modal=true] :is([aria-label=Volver],[data-cancel])'); await is('Ajustes');
    // The editor has its own ways out, and they come back too.
    await click('[data-door=editor]'); await until("document.querySelector('.editor')"); await p.run("[...document.querySelectorAll('.editor header button')].find(b=>b.textContent.trim()==='Cancelar').click()"); await is('Ajustes');
    // And the settings still go back to where they were opened from.
    await click('[aria-modal=true] :is([aria-label=Volver],[data-cancel])'); await is('Tus PC'); await escape(); await is('');
    // With something written, both ask first; staying changes nothing.
    await settings(); await click('[data-door=report]'); await is('Reportar un problema');
    await p.run("(()=>{const e=document.querySelector('[aria-modal=true] textarea');e.value='hola';e.dispatchEvent(new Event('input',{bubbles:true}))})()"); await p.wait(80);
    await click('[aria-modal=true] :is([aria-label=Volver],[data-cancel])'); await until("document.querySelector('.ask')"); await click('.ask button'); assert.equal(await title(), 'Reportar un problema');
    await click('[aria-modal=true] :is([aria-label=Volver],[data-cancel])'); await click('.ask .drop'); await is('Ajustes');
    await click('[data-door=report]'); await is('Reportar un problema'); await p.run("(()=>{const e=document.querySelector('[aria-modal=true] textarea');e.value='hola';e.dispatchEvent(new Event('input',{bubbles:true}))})()"); await p.wait(80);
    await click('[aria-modal=true] .close'); await click('.ask .drop'); await is('');
    // Straight from the panel there is nowhere to go back to.
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'themes'}))"); await is('Temas'); assert.equal(await p.run("!!document.querySelector('[aria-modal=true] [aria-label=Volver]')"), false);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

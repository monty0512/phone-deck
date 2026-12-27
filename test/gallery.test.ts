/** The button gallery on the built panel: adding, changing and making groups with a finger, and what is sent. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { arrange } from '../agent/pages.ts';
import { table, type From } from '../shared/actions.ts';
import { place, type Page } from '../shared/layout.ts';
import type { Step } from '../shared/types.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const pages: Page[] = [{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('b', 'buttons', 8, 4), h: 4 }] }];

for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`the gallery, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 200 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) { await p.wait(350); fs.writeFileSync(`${shots}/g-${size[0]}-${name}.png`, await p.picture()); } };
  const tap = async (text: string, css = '.pop button') => { await until(`[...document.querySelectorAll(${JSON.stringify(css)})].some(b=>b.textContent.trim()===${JSON.stringify(text)})`); await p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`); await p.wait(60); };
  const list = (css: string) => p.run<string[]>(`[...document.querySelectorAll(${JSON.stringify(css)})].map(x=>x.textContent.trim())`);
  const type = (css: string, text: string) => p.run(`(()=>{const i=document.querySelector(${JSON.stringify(css)});i.focus();i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  try {
    pc.show(pages); await p.size(...size); await p.open(pc.url);
    await until("document.querySelector('.pager .keys .tile')"); await p.wait(400);
    const [x, y] = await p.run<[number, number]>("(()=>{const r=document.querySelector('.pager .keys .tile').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    await p.touch('touchStart', x, y); await p.wait(620); await p.touch('touchEnd');
    await until("document.querySelector('.pop .keys .add')"); await shot('1-arrange');
    await tap('Agregar', '.pop .keys .add');
    await until("[...document.querySelectorAll('.offer')].length>10"); await shot('2-you');
    // Nothing is wider than the screen, and the way out is as big as a finger.
    assert.ok(await p.run("document.querySelector('.pop').getBoundingClientRect().right<=innerWidth+1&&document.querySelector('.pop [data-cancel]').offsetHeight>=39"));
    await tap('Spotify', '.offer .name'); await tap('Silenciar', '.offer .name'); await tap('Bloquear', '.offer .name'); await tap('Bloquear', '.offer .name');
    assert.equal((await list('.offer.on')).length, 2);
    assert.ok((await list('.pop .go')).includes('Guardar · 2')); await shot('3-added');
    // Looked for with another word, and an address of one's own.
    await type('.find input', 'pantallazo'); await until("document.querySelectorAll('.offer').length&&document.querySelectorAll('.offer').length<8");
    assert.ok((await list('.offer .name')).includes('Captura')); await shot('4-search');
    await type('.find input', ''); await tap('Webs', '.pop .pills button');
    await type('.page input', 'no es una web'); await tap('Agregar', '.page button'); assert.equal((await list('[role=alert]')).length, 1);
    await type('.page input', 'ejemplo.com'); await tap('Agregar', '.page button'); await shot('5-webs');
    assert.ok((await list('.pop .go')).includes('Guardar · 3'));
    await tap('Grupos listos', '.pop .pills button'); await tap('VS Code', '.pop .pills button'); await shot('6-ready');
    await p.run("document.querySelector('.pop .whole').click()"); await p.wait(80);
    await p.run("document.querySelector('.pop .step').click()"); await until("document.querySelector('.pop .keys .add')");
    assert.match((await list('.pop .tab[aria-pressed=true]'))[0], /^VS Code\s*11$/);
    // A group of one's own, named there.
    await tap('Grupo', '.pop .tab.more'); await until("document.querySelector('.naming')"); await type('.naming', 'Casa'); await shot('7-naming');
    await p.run("document.querySelector('.naming').form.requestSubmit()"); await p.wait(80);
    await p.run("[...document.querySelectorAll('.pop .tab')].find(b=>b.textContent.startsWith('Trabajo')).click()"); await p.wait(80);
    // How one looks.
    await tap('GitHub', '.pop .keys [data-sort]'); await until("document.querySelector('.look')"); await shot('8-look');
    await type('.look input.name', 'Código'); await p.run("document.querySelectorAll('.swatch')[5].click()");
    await tap('Ícono', '.look [data-tab]'); await p.wait(80); await shot('9-icon'); await p.run("document.querySelector('.icons [aria-label=star]').click()");
    await p.run("document.querySelector('.pop .ask input').click()");
    await tap('Duplicar', '.pop .act'); await tap('Grupo', '.look [data-tab]'); await tap('Casa', '.look .choices button');
    await p.run("document.querySelector('.pop .step').click()"); await until("document.querySelector('.pop .keys .add')");
    await p.run("[...document.querySelectorAll('.pop .tab')].find(b=>b.textContent.startsWith('Trabajo')).click()"); await p.wait(80);
    await tap('Vídeos', '.pop .keys [data-sort]'); await tap('Quitar', '.pop .act'); await p.wait(100); await shot('10-end');
    await tap('Guardar', '.pop .go'); await until("!document.querySelector('.pop')");
    const sent = JSON.parse(pc.asked.at(-1)!.replace('POST /api/order ', ''));
    assert.deepEqual(sent.gone, { groups: [], buttons: ['b5'] });
    assert.deepEqual(sent.groups.map((g: { name?: string; ready?: string }) => [g.name, g.ready]).slice(-2), [['VS Code', 'vscode'], ['Casa', undefined]]);
    const from = Object.values(sent.set as Record<string, { name: string; from?: From }>);
    assert.deepEqual(from.filter((s) => s.from && !('action' in s.from && s.from.action.includes('.'))).map((s) => s.from).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))), [{ action: 'mute' }, { copy: 'b3' }, { target: 't-Spotify' }, { url: 'https://ejemplo.com/' }]);
    assert.deepEqual({ ...sent.set.b3 }, { name: 'Código', icon: 'star', color: sent.set.b3.color, confirm: true });
    // What it sends is what the PC takes.
    const button = (id: string) => ({ id, name: id, icon: 'bolt', confirm: false, steps: [{ type: 'pomodoro' } as Step] });
    const before = sent.groups.slice(0, 3).map((g: { id: string; buttons: string[] }) => ({ id: g.id, name: 'x', buttons: [...g.buttons.filter((b) => !sent.set[b]?.from).map(button), ...(g.id === 'g1' ? [button('b5')] : [])] }));
    const next = arrange(before, sent.groups, sent.gone, sent.set, (f) => ('action' in f ? [table('windows').steps[f.action]] : [{ type: 'pomodoro' }]), (w) => table('windows').ready[w as 'vscode'] ?? null);
    assert.equal(next?.[3].apps?.[0].app, 'Code'); assert.equal(next?.[4].buttons.length, 1);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

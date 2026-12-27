/** The settings on the phone: all of them on one page, in the blocks of the PC, and what is changed there reaches the PC. On the built panel. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { pcAlerts } from '../shared/alerts.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';
import { practiceFans, practiceSports } from '../web/src/practicesports.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
const app = "window.had={keepOn:true,dim:false,autoLock:false,notices:true,rotation:'auto',linked:false};window.PhoneDeckApp={pcs:()=>JSON.stringify({viewing:'a',list:[{id:'a',name:'MI-PC',state:'on',asks:false}],command:'',until:0}),options:()=>JSON.stringify(had),setOption(k,v){had={...had,[k]:v==='true'?true:v==='false'?false:v}}};";
for (const size of [[800, 360], [360, 740], [1280, 800]] as [number, number][]) test(`every setting on one page, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage(`try{localStorage.tips='off';localStorage.guide='1'}catch{};${app}`);
  const until = async (what: string) => { for (let i = 0; i < 100 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(60); } throw new Error(`never: ${what}`); };
  const sent = () => pc.asked.filter((x) => x.startsWith('PATCH /api/edit/settings ')).map((x) => JSON.parse(x.slice(25)) as Record<string, any>);
  const got = async (key: string) => { for (let i = 0; i < 60 && !sent().some((x) => key in x); i++) await p.wait(50); return sent().findLast((x) => key in x)?.[key]; };
  try {
    await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'home'}))"); await until("document.querySelector('.sheet [data-part=system]')"); await p.wait(300);
    assert.deepEqual(await p.run("[...document.querySelectorAll('.sheet [data-part]')].map(e=>e.dataset.part)"), ['general', 'phone', 'notices', 'alerts', 'system']);
    // The five that are used most, in one line whatever the size, each whole.
    assert.deepEqual(await p.run("(()=>{const b=[...document.querySelectorAll('.doors button')];return [b.length,new Set(b.map(x=>Math.round(x.getBoundingClientRect().top))).size,b.filter(x=>x.scrollWidth>x.clientWidth+1||x.offsetHeight<44).length]})()"), [5, 1, 0]);
    // Nothing goes past the edge nor under what is beside it, and everything can be hit with a finger.
    const bad = await p.run<string[]>("[...document.querySelectorAll('.sheet .page button,.sheet .page input,.sheet .page b')].flatMap(e=>{const r=e.getBoundingClientRect(),c=e.closest('.card')?.getBoundingClientRect();return r.left<0||r.right>innerWidth||c&&(r.left<c.left-1||r.right>c.right+1)?['out '+e.textContent]:e.tagName==='BUTTON'&&r.height<38?['small '+(e.ariaLabel??e.textContent)]:[]})"); assert.deepEqual(bad, []);
    if (shots) for (let y = 0, i = 0; ; y += size[1] - 80) { const end = await p.run<boolean>(`(()=>{const b=document.querySelector('.sheet .body');b.scrollTop=${y};return b.scrollTop+b.clientHeight>=b.scrollHeight-1})()`); await p.wait(120); fs.writeFileSync(`${shots}/phone-settings-${size[0]}-${i++}.png`, await p.picture()); if (end) break; }
    // The warnings of the PC, from here too.
    assert.equal(await p.run("document.querySelectorAll('.sheet .alert').length"), pcAlerts.length);
    const was = await p.run<string>("document.querySelector('.sheet .alert [data-way=sound]').ariaPressed"); await p.run("document.querySelector('.sheet .alert [data-way=sound]').click()"); assert.equal((await got('alerts'))[pcAlerts[0]].sound, was !== 'true');
    await p.run("(()=>{const i=document.querySelector('.sheet .alert .limit input');i.value='77';i.dispatchEvent(new Event('change',{bubbles:true}))})()"); for (let i = 0; i < 40 && sent().at(-1)?.alerts?.[pcAlerts[0]]?.limit !== 77; i++) await p.wait(50); assert.equal(sent().at(-1)!.alerts[pcAlerts[0]].limit, 77);
    // What only this phone does goes to the app, and not to the PC.
    const n = sent().length; await p.run("[...document.querySelectorAll('.sheet [data-part=phone] label')].find(l=>/Bajar el brillo/.test(l.textContent)).querySelector('input').click()"); await p.run("[...document.querySelectorAll('.sheet [data-part=phone] .seg button')].find(b=>b.textContent==='Vertical').click()"); await p.wait(200);
    assert.deepEqual(await p.run('[had.dim,had.rotation]'), [true, 'portrait']); assert.equal(sent().length, n);
    // A window opened from far down comes back to the same place.
    await p.run("(()=>{const b=document.querySelector('.sheet .body');b.scrollTop=b.scrollHeight})()"); await p.wait(100); const at = await p.run<number>("document.querySelector('.sheet .body').scrollTop"); assert.ok(at > 100);
    await p.run("document.querySelector('[data-door=report]').click()"); await until("!document.querySelector('.sheet .doors')"); await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("document.querySelector('.sheet .doors')"); await p.wait(150);
    assert.ok(Math.abs(await p.run<number>("document.querySelector('.sheet .body').scrollTop") - at) < 3);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

test('looking for sports, or for someone followed, opens it on the phone', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off';localStorage.guide='1'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 100 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(60); } throw new Error(`never: ${what}`); };
  pc.online((url, image) => (image ? undefined : { body: JSON.stringify(practiceSports(url, true) ?? {}) }));
  const look = async (text: string) => { await p.run("document.querySelector('header .lens:not(.moon)').click()"); await until("document.querySelector('.pop form input')"); await p.run(`(()=>{const i=document.querySelector('.pop form input');i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`); await until("document.querySelector('.pop [data-sports]')"); };
  try {
    pc.sets({ fans: practiceFans(true) }); await p.size(800, 360); await p.open(pc.url); await until("document.querySelector('.pager article.cell')");
    await look('depor'); if (shots) fs.writeFileSync(`${shots}/search-sports.png`, await p.picture()); await p.run("document.querySelector('.pop [data-sports]').click()"); await until("document.querySelector('.sportsapp .today')&&!document.querySelector('.pop')"); await p.run("document.querySelector('.sportsapp .close').click()");
    await look('marea'); await p.run("document.querySelector('.pop [data-sports]').click()"); await until("/Club Marea/.test(document.querySelector('.fanpage header')?.textContent)");
    assert.deepEqual(p.errors, []);
  } finally { pc.sets({ fans: [] }); await p.stop(); pc.stop(); }
});

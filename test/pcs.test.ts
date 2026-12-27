/** The computers as cards, inside the Android app: what each one offers as it is, and the settings behind them. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { defaultPages } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`', shots = process.env.SHOTS;
/** What the app gives the page: five computers, each in a different state. */
const app = `window.calls=[];window.opt={keepOn:true,dim:true,autoLock:false,notices:true,rotation:'auto',linked:true};
window.st={viewing:'a',list:[{id:'c',name:'MacBook',system:'mac',state:'off',kept:true,wakes:true},{id:'a',name:'MI-PC',system:'windows',state:'on',kept:false},{id:'b',name:'PORTATIL',system:'windows',state:'on',kept:true},{id:'d',name:'SALA',system:'linux',state:'off',kept:true,ready:true},{id:'e',name:'VIEJA',system:'windows',state:'off',kept:false,own:true,wakes:true}],command:'',shell:'',until:0};
window.PhoneDeckApp={pcs:()=>JSON.stringify(st),options:()=>JSON.stringify(opt),setOption(k,v){opt[k]=v==='true'?true:v==='false'?false:v},locked:()=>false,lock(){}};
for(const k of ['openPc','addPc','addEnd','forgetPc','keepPc','openSettings','finder','wakePc','joinPc','stopPc','dropPc','namePc','picking','quit'])PhoneDeckApp[k]=(...a)=>{calls.push([k,...a]);const x=st.list.find(p=>p.id===a[0]);if(k==='wakePc')x.waking=true;if(k==='stopPc')x.waking=false;if(k==='namePc')x.name=a[1];if(k==='addPc')return ''};`;

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`every computer as a card, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage(`try{localStorage.tips='off';localStorage.guide='1';localStorage.taught='99'}catch{};${app}`);
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(200); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/pcs-${name}-${size[0]}.png`, await p.picture()); };
  const offers = (id: string) => p.run<string[]>(`[...document.querySelectorAll('[data-pc=${id}] [data-act]')].map(b=>b.dataset.act)`);
  const called = (name: string) => p.run<string[]>(`calls.filter(c=>c[0]==='${name}').at(-1)??[]`);
  /** One at the side only comes to the middle. */
  const centre = async (id: string) => { await click(`[data-pc=${id}] .pc-card`); await until(`document.querySelector('[data-pc=${id}].mid')`); await p.wait(350); };
  /** Nothing of the card is out of it. */
  const whole = async (when: string) => assert.equal(await p.run("(()=>{const c=document.querySelector('.pcs-wheel .mid .pc-card').getBoundingClientRect(),b=document.querySelector('.pop').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&[...document.querySelectorAll('.pcs-wheel .mid .pc-card *')].filter(e=>e.offsetWidth).every(e=>{const r=e.getBoundingClientRect();return r.top>=c.top-1&&r.bottom<=c.bottom+1&&r.left>=c.left-1&&r.right<=c.right+1})})()"), true, when);
  try {
    pc.sets({ lang: 'es' }); pc.show(defaultPages()); await p.size(...size); await p.open(pc.url); await click('header .pcs'); await until("document.querySelector('[data-pc=a].mid')"); await p.wait(300); await shot('list'); await whole('list');
    assert.deepEqual([await offers('a'), await offers('b'), await offers('c'), await offers('d'), await offers('e')], [['keep', 'drop'], ['see', 'drop'], ['wake'], ['join'], ['command']]);
    // Disconnecting asks first.
    await click('.mid [data-act=drop]'); await whole('drop'); assert.deepEqual(await called('dropPc'), []); await click('.mid [data-act=yes]'); assert.deepEqual(await called('dropPc'), ['dropPc', 'a']);
    // A tap offers to rename or delete; with the keyboard open there is room for the name.
    await click('.mid [data-dots]'); assert.deepEqual(await offers('a'), ['edit', 'delete', 'on-pc']); await shot('menu'); await whole('menu'); await click('.mid .pc-card'); assert.deepEqual(await offers('a'), ['keep', 'drop']); await click('.mid .pc-card'); await click('.mid [data-act=edit]'); await until("document.activeElement?.classList.contains('called-pc')"); await whole('name');
    if (size[0] > size[1]) { await p.size(size[0], 118); await p.wait(300); await shot('keyboard'); await whole('keyboard'); await p.size(...size); await p.wait(300); }
    await p.run("(()=>{const i=document.querySelector('.called-pc');i.value='Escritorio';i.dispatchEvent(new Event('input',{bubbles:true}))})()"); await click('.mid [data-act=save]'); assert.deepEqual(await called('namePc'), ['namePc', 'a', 'Escritorio']);
    // Turning one on, and giving up.
    await centre('c'); await click('.mid [data-act=wake]'); assert.deepEqual(await called('wakePc'), ['wakePc', 'c']); await until("document.querySelector('.mid [data-act=stop]')"); await click('.mid [data-act=stop]'); assert.deepEqual(await called('stopPc'), ['stopPc', 'c']);
    await centre('b'); await centre('d'); await click('.mid [data-act=join]'); assert.deepEqual(await called('joinPc'), ['joinPc', 'd']);
    await centre('e'); await click('.mid .pc-card'); await click('.mid [data-act=delete]'); await shot('delete'); await whole('delete'); await click('.mid [data-act=yes]'); assert.equal((await called('forgetPc'))[1], 'e');
    // Leaving disconnects them, so it asks first.
    await click('[data-act=exit]'); await until("document.querySelector('.sure-exit')"); await shot('exit'); assert.equal(await p.run("calls.some(c=>c[0]==='quit')"), false);
    await click('.under-pcs .act-pc:not(.drop)'); await until("document.querySelector('[data-act=exit]')"); await click('[data-act=exit]'); await click('[data-act=exit-yes]'); assert.equal(await p.run("calls.filter(c=>c[0]==='quit').length"), 1);
    if (await p.run("!!document.querySelector('.sure-exit')")) await click('.under-pcs .act-pc:not(.drop)');
    // All of the app in one row, and nothing beside the title but the X. Looking for another one is where one is added.
    assert.deepEqual(await p.run("[[...document.querySelectorAll('.under-pcs [data-act]')].map(b=>b.dataset.act),document.querySelectorAll('.pop .head button').length,new Set([...document.querySelectorAll('.under-pcs button')].map(b=>Math.round(b.getBoundingClientRect().top))).size]"), [['config', 'quiet', 'exit'], 1, 1]);
    await click('.more-pc'); await until("document.querySelector('[data-act=finder]')"); await shot('adding'); await click('.pop .step'); await until("document.querySelector('.pcs-wheel .mid')");
    // The settings, and back.
    await click('.under-pcs [data-act=config]'); await until("document.querySelector('.sheet .doors')"); await shot('settings'); await click('.sheet .step'); await until("document.querySelector('.pcs-wheel .mid')");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

test('another PC on screen brings its own design, and what was being changed stays with the one before', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage(`try{localStorage.tips='off';localStorage.guide='1';localStorage.taught='99'}catch{};${app}`);
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const click = async (css: string) => { await until(`document.querySelector(${JSON.stringify(css)})`); await p.run(`document.querySelector(${JSON.stringify(css)}).click()`); await p.wait(200); };
  const [one, two] = [defaultPages().slice(0, 3), defaultPages().slice(3, 5)], ids = (n: number) => `new Set([...document.querySelectorAll('.pager > section[aria-label]')].map(s=>s.getAttribute('aria-label').replace(/ \\d.*/,''))).size===${n}`;
  const change = async (id: string, pages: typeof one) => { pc.show(pages); await p.run(`st.viewing='${id}';dispatchEvent(new Event('phonedeck-pc'))`); };
  const saves = () => pc.asked.filter((x) => x.startsWith('PUT /api/edit/pages'));
  try {
    pc.sets({ lang: 'es' }); pc.show(one); await p.size(800, 360); await p.open(pc.url); await until(ids(3));
    // The list of sections, being put in order.
    await click('header .where'); await click('[data-edit]'); await until("document.querySelector('.wheel [data-sort]')");
    await p.run("document.querySelector('.wheel [data-sort]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))"); await p.wait(300);
    await change('b', two); await until(ids(2)); await until("!document.querySelector('.wheel [data-sort]')");
    assert.equal(saves().length, 1); assert.match(saves()[0], /pages\?pc=a /); assert.equal(JSON.parse(saves()[0].replace(/^\S+ \S+ /, ''))[1].id, one[0].id);
    // Nothing changed, nothing kept.
    await click('header .where'); await click('[data-edit]'); await change('a', one); await until(ids(3)); assert.equal(saves().length, 1);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

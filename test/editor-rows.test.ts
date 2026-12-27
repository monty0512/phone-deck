/** The editor's own bars leave it less room than the panel has: it still counts the panel's rows. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const page: Page = { id: 'home', name: '', fine: true, tablet: [], phone: [{ ...place('a', 'vitals', 4, 4), h: 2 }, { ...place('b', 'media', 4, 4), h: 4 }] };

for (const [width, height] of [[800, 360], [780, 330], [873, 393]] as const) test(`two rows in the editor on a phone lying down, ${width}×${height}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const rows = (root: string) => p.run<string>(`[...document.querySelectorAll('${root} article.cell')].map(c=>c.style.gridRow.split('span ')[1]).join()`);
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } assert.fail(`never: ${what}`); };
  try {
    pc.show([page]);
    await p.size(width, height); await p.open(pc.url);
    await until("document.querySelectorAll('.pager article.cell').length===2");
    await p.wait(300);
    assert.equal(await rows('.pager'), '2,4');
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))");
    await until("document.querySelectorAll('.editor article.cell').length===2");
    await p.wait(300);
    assert.equal(await rows('.editor'), '2,4');
    // Chosen with a tap, then pulled down by its lower edge.
    await p.run(`(async()=>{
      const wait=()=>new Promise(r=>setTimeout(r,120)), at=(el,type,x,y)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',clientX:x,clientY:y,button:0}));
      const cell=document.querySelector('.editor [data-id=a]'), r=cell.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
      at(cell,'pointerdown',x,y); at(cell,'pointerup',x,y); await wait();
      at(cell,'pointerdown',x,r.bottom-4); at(cell,'pointermove',x,r.bottom+r.height*.9); at(cell,'pointerup',x,r.bottom+r.height*.9); await wait();
    })()`);
    assert.equal(await rows('.editor'), '4,4');
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

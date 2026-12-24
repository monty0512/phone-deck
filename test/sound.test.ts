/** Choosing the microphone in the middle of a call, and what is offered where the PC cannot do it by itself. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { invent } from '../web/src/sample.ts';
import { browser, openPage } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;

test('the microphone is changed from the call, the mixer and a Mac', { skip, timeout: 60_000 }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const call = { app: 'meet', live: true, since: Date.now() - 760_000, cam: false }, audio = invent('es').snapshot().audio!;
  let can = true;
  pc.says({ call });
  pc.hears((c) => { if (can && c.input) pc.says({ call, audio: { ...audio, mics: audio.mics!.map((m) => ({ ...m, current: m.id === c.input })) } }); return can; });
  pc.show([{ id: 'p1', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('m', 'meeting', 4, 4), h: 4 }, { ...place('x', 'mixer', 4, 4), h: 4 }] } as unknown as Page]);
  const until = async (what: string) => { for (let i = 0; i < 60; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}.png`, await p.picture()); };
  const click = (css: string, text = '') => p.run(`[...document.querySelectorAll(${JSON.stringify(css)})].find((b)=>b.getClientRects().length&&b.textContent.includes(${JSON.stringify(text)})).click()`);
  const last = () => pc.asked.filter((a) => a.includes('/api/audio')).at(-1);
  try {
    await p.size(844, 390); await p.open(pc.url);
    await until("document.querySelector('[data-type=meeting] .keys')"); await p.wait(400); await shot('call');
    await click('[data-type=meeting] .device[aria-label^="Elegir micr"]'); await until("document.querySelectorAll('.pop .one').length===3"); await p.wait(300); await shot('mics');
    // In the middle of the screen, as every window.
    const r = await p.run<number[]>("(()=>{const r=document.querySelector('.pop').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    assert.ok(Math.abs(r[0] - 422) < 3 && Math.abs(r[1] - 195) < 3, `${r}`);
    await click('.pop .one', 'USB'); await until("!document.querySelector('.pop')");
    assert.equal(last(), 'POST /api/audio {"input":"m2"}');
    await until("[...document.querySelectorAll('[data-type=meeting] .device')].some(b=>b.ariaLabel.includes('Micrófono USB'))");
    // From the mixer; the PC says no, and it is told instead of pretending.
    can = false; await p.wait(1300);
    await click('[data-type=mixer] .device.brief'); await until("document.querySelectorAll('.pop .one').length===3");
    await click('.pop .one', 'web'); await until("document.querySelector('.pop [role=status]')");
    assert.match(await p.run<string>("document.querySelector('.pop .one[aria-pressed=true]').textContent"), /USB/);
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.pop')");
    // A Mac that told no devices still has a way.
    can = true; pc.says({ call: null, audio: { ...audio, mics: [], outputs: [], settings: true } }); await p.wait(1300);
    await click('[data-type=mixer] .device.brief'); await until("document.querySelectorAll('.pop .one').length===1"); await shot('mac');
    await click('.pop .one', 'ajustes'); await until("!document.querySelector('.pop')");
    assert.equal(last(), 'POST /api/audio {"settings":true}');
    // One that cannot tell offers nothing.
    pc.says({ audio: { ...audio, mics: undefined } }); await p.wait(1300);
    assert.equal(await p.run("!!document.querySelector('[data-type=mixer] .device.brief')"), false);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

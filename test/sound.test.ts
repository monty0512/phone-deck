/** Choosing the microphone in the middle of a call, and what is offered where the PC cannot do it by itself. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { invent } from '../web/src/sample.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;

test('the microphone is changed from the call, the mixer and a Mac', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const call = { app: 'meet', live: true, since: Date.now() - 760_000, cam: false }, audio = invent('es').snapshot().audio!;
  let can = true;
  pc.says({ call });
  pc.hears((c) => { if (can && c.input) pc.says({ call, audio: { ...audio, mics: audio.mics!.map((m) => ({ ...m, current: m.id === c.input })) } }); return can; });
  pc.show([{ id: 'p1', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('m', 'meeting', 4, 4), h: 4 }, { ...place('x', 'mixer', 4, 4), h: 4 }] } as unknown as Page]);
  const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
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

test('the volume of the music is the player\'s own when the PC reaches it', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}"), base = invent('es').snapshot(), audio = base.audio!;
  const apps = [{ id: 'spotify', name: 'Spotify', volume: 64, muted: false }], media = { ...base.media!, playing: true, source: 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify' };
  const hear = (player: { id: string; volume: number } | null, source = media.source) => pc.says({ media: { ...media, source }, audio: { ...audio, apps, player } });
  const n = () => p.run<string>("document.querySelector('.pager .volume .n')?.textContent"), shows = async (x: string) => { for (let i = 0; i < 50 * patience; i++) { if (await n() === x) return; await p.wait(100); } assert.equal(await n(), x); };
  const last = () => JSON.parse(pc.asked.filter((a) => a.includes('/api/audio')).at(-1)!.split('/api/audio ')[1]);
  try {
    pc.hears(() => true); hear({ id: 'spotify', volume: 50 });
    pc.show([{ id: 'p1', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('m', 'media', 8, 8), h: 4 }] } as unknown as Page]);
    await p.size(844, 390); await p.open(pc.url); await shows('50');
    const slide = (v: number) => p.run(`(()=>{const e=document.querySelector('.pager .volume input');e.value=${v};e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await slide(35); await p.wait(300); assert.deepEqual(last(), { target: 'player', volume: 35 });
    // Moved on the PC, it moves here.
    hear({ id: 'spotify', volume: 72 }); await shows('72');
    // Silence is the system's: the player's own bar has none.
    await p.run("document.querySelector('.pager .volume .mute').click()"); await p.wait(200); assert.deepEqual(last(), { target: 'app:spotify', muted: true });
    // Out of reach, what the system gives it; and with another one playing, it is not touched.
    hear(null); await shows('64'); const sent = pc.asked.length; await slide(40); await p.wait(300);
    // It also asks to hear it, at the same time: either of the two may arrive first.
    assert.ok(pc.asked.slice(sent).some((a) => a.endsWith('{"target":"app:spotify","volume":40}')), pc.asked.slice(sent).join()); assert.ok(!pc.asked.slice(sent).some((a) => a.includes('"player"')));
    hear({ id: 'spotify', volume: 72 }, 'Otro.exe'); await shows(String(audio.master!.volume));
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

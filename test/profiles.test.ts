/** Profiles: the default one that is on when no other is, and what is said when something could not be changed. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { runAll } from '../agent/control.ts';
import { place } from '../shared/layout.ts';
import { defaultProfiles, readBefore, readProfiles } from '../shared/profiles.ts';
import { builtInThemes } from '../shared/types.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;

test('a program already closed is not a failure, and each one that fails is told', async () => {
  const desktop = { closeNamed: async () => false, setBrightness: async () => false, setVolume: async () => true } as any;
  const tools = { desktop, obs: {} as any, media: async () => true, pomodoro: () => {}, theme: () => {} };
  assert.deepEqual(await runAll([{ type: 'close', name: 'Steam' }, { type: 'audio', target: 'master', action: 'set', volume: 3 }], tools), []);
  assert.deepEqual(await runAll([{ type: 'close', name: 'Steam' }, { type: 'brightness', value: 5 }, { type: 'theme', theme: 'sky' }], tools), [1]);
});

test('a profile takes every theme there is', () => {
  const [work] = defaultProfiles(true), before = { brightness: [], volume: null, mic: null, output: null, display: null };
  for (const theme of [...builtInThemes, 'auto', 'c-mine']) { assert.ok(readProfiles([{ ...work, theme }]), theme); assert.ok(readBefore({ ...before, theme }), theme); }
});

test('Default is on when no other profile is, and tapping it puts the PC back', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  try {
    pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('p', 'profiles', 8, 4), h: 4 }] }]);
    await p.size(800, 360); await p.open(pc.url);
    const until = async (what: string) => { for (let i = 0; i < 60 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
    await until("document.querySelector('.tiles .tile')");
    const [work, game, night] = defaultProfiles(true);
    const tiles = () => p.run<string[]>("[...document.querySelectorAll('.tiles .tile:not(.add)')].map(x=>x.querySelector('b').textContent+(x.getAttribute('aria-pressed')==='true'?'*':''))");
    pc.tells('profiles', { list: [work, game, night], active: null, before: null }); await p.wait(300);
    assert.deepEqual(await tiles(), ['Default*', 'Trabajo', 'Juego', 'Noche']);
    if (shots) fs.writeFileSync(`${shots}/default.png`, await p.picture());
    pc.tells('profiles', { list: [work, game, night], active: night.id, before: { brightness: [{ id: 'A', value: 70 }], volume: 40, mic: true, output: null, display: null, theme: 'sky' } }); await p.wait(300);
    assert.deepEqual(await tiles(), ['Default', 'Trabajo', 'Juego', 'Noche*']);
    await p.run("(()=>{window.sent=[];const f=window.fetch;window.fetch=(u,o)=>{if(String(u).endsWith('/api/profiles/run')){sent.push(JSON.parse(o.body));return Promise.resolve(new Response('{\"ok\":false,\"failed\":[0]}',{headers:{'content-type':'application/json'}}))}return f(u,o)}})()");
    await p.run("document.querySelector('.tiles .tile').click()"); await until("document.querySelector('.toast')");
    assert.deepEqual(await p.run('sent'), [{ active: null, before: null, steps: [{ type: 'brightness', value: 70, screen: 'A' }, { type: 'audio', target: 'master', action: 'set', volume: 40 }, { type: 'theme', theme: 'sky' }] }]);
    assert.match(await p.run<string>("document.querySelector('.toast').textContent"), /Default: no se pudo cambiar: Brillo/);
    if (shots) fs.writeFileSync(`${shots}/default-2.png`, await p.picture());
    // Whatever the widget's size, every name is whole inside its tile.
    pc.tells('profiles', { list: [work, game, night], active: null, before: null });
    for (const [cols, h, size] of [[8, 4, [800, 360]], [4, 4, [800, 360]], [8, 2, [800, 360]], [4, 2, [800, 360]], [2, 4, [800, 360]], [8, 4, [360, 800]], [4, 4, [360, 800]]] as [number, number, [number, number]][]) {
      await p.size(...size); pc.show([{ id: 'one', name: 'Uno', fine: true, tablet: [], phone: [{ ...place('p', 'profiles', cols, 4), h }] }]); await p.wait(500);
      const cut = await p.run<string[]>("[...document.querySelectorAll('.tiles .tile')].filter(x=>{const a=x.getBoundingClientRect(),b=x.querySelector('b').getBoundingClientRect(),g=x.querySelector('.glyph').getBoundingClientRect();return b.bottom>a.bottom+1||b.top<a.top-1||g.top<a.top-1||g.bottom>a.bottom+1||b.height<8||(b.top<g.bottom-1&&b.left<g.right-1)}).map(x=>x.textContent)");
      if (shots) fs.writeFileSync(`${shots}/p${cols}x${h}-${size[0]}.png`, await p.picture());
      assert.deepEqual(cut, [], `${cols}x${h} at ${size}`);
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

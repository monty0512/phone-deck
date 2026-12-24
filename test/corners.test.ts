/** The straight corners of the settings reach everything on the panel, whatever the theme. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { defaultPages } from '../shared/layout.ts';
import { browser, openPage } from './browser.ts';
import { demo } from './demo.ts';

const keep = process.env.DESKPILOT_LOOK;
/** What is still curved: more than a hint of it, and neither a circle nor a switch or a slider. */
const curved = `(() => [...document.querySelectorAll('body *')].flatMap((el) => {
  const r = el.getBoundingClientRect(), s = getComputedStyle(el);
  if (!r.width || !r.height || el.matches('input') || s.borderRadius.startsWith('50%')) return [];
  const seen = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none' || parseFloat(s.borderTopWidth) || s.overflow !== 'visible';
  const px = Math.max(...s.borderRadius.split(' ').map((v) => v.endsWith('%') ? parseFloat(v) / 100 * Math.min(r.width, r.height) : parseFloat(v)));
  return seen && px > 7 && Math.min(r.width, r.height) > 14 ? [el.tagName + '.' + el.className + ' ' + s.borderRadius] : [];
}).filter((v, i, all) => all.indexOf(v) === i).join('\\n'))()`;

test('straight corners reach everything, with the theme of the app and with one of your own', { skip: !browser }, async () => {
  const d = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const own = { id: 'mine', name: 'Mine', bg: '#101418', card: '#1b222a', text: '#ffffff', accent: '#ffb300', radius: 22, scale: 100 };
  try {
    d.show(defaultPages());
    await p.size(800, 360);
    for (const [name, look] of [['app', { theme: 'midnight', themes: [] }], ['own', { theme: 'mine', themes: [own] }]] as const) {
      d.sets({ ...look, corners: 'square' });
      await p.open(d.url);
      await p.wait(1500);
      for (let i = 0; i < defaultPages().length; i++) {
        await p.run(`document.querySelectorAll('nav button')[${i}]?.click()`);
        await p.wait(450);
        assert.equal(await p.run(curved), '', `${name}, page ${i}`);
        if (keep) fs.writeFileSync(`${keep}/corners-${name}-${i}.png`, await p.picture());
      }
      d.sets({ corners: 'round' });
      for (let i = 0; i < 30 && (await p.run(curved)) === ''; i++) await p.wait(100);
      assert.notEqual(await p.run(curved), '', 'round again');
    }
  } finally { d.sets({ theme: 'midnight', themes: [], corners: 'round' }); await p.stop(); d.stop(); }
});

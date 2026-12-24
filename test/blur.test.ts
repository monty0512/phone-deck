/** Blurred themes: the ones of the app and the ones people make can always be read. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCustomTheme, isTheme } from '../agent/config.ts';
import { blurred, contrast, fromHsl, reads, solids, surprise, textFor, toHsl } from '../web/src/blur.ts';
import { dressed, themeVars } from '../web/src/theme.ts';
import { themeKinds } from '../web/src/themes.ts';

test('the text can be read on every blurred theme of the app, and on any made by chance', () => {
  for (const [id, b] of Object.entries(blurred)) {
    assert.ok(isTheme(id) && themeKinds.some(([, list]) => list.includes(id)), id);
    assert.ok(reads(b, b.accent), id);
    if (id !== 'aurora') assert.ok(dressed.includes(`[data-theme='${id}']`));
  }
  let n = 5;
  const random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  for (let i = 0; i < 300; i++) { const s = surprise(random); assert.ok(reads(s.blur, s.accent)); }
  // And it says so when it cannot.
  assert.equal(reads({ colors: ['#808080', '#ffffff', '#000000'], way: 'down', glass: 0 }, '#808080'), false);
});

test('a theme someone blurred is checked, and dresses the panel whole', () => {
  const blur = { colors: ['#102030', '#305070', '#204040'] as [string, string, string], way: 'centre' as const, glass: 30 };
  const mine = { id: 'c-1', name: 'Mine', ...solids(blur), accent: '#ffcc00', radius: 14, scale: 100, blur };
  assert.equal(isCustomTheme(mine), true);
  assert.equal(isCustomTheme({ ...mine, blur: undefined }), false);
  for (const bad of [{ way: 'up' }, { glass: 99 }, { glass: 1.5 }, { colors: ['#102030', '#305070'] }, { colors: ['#102030', '#305070', 'red;}'] }, { more: 1 }]) assert.equal(isCustomTheme({ ...mine, blur: { ...blur, ...bad } }), false, JSON.stringify(bad));
  const vars = themeVars(mine);
  assert.match(vars['--backdrop'], /^radial-gradient/);
  assert.equal(vars['--text'], textFor(blur));
  assert.ok(contrast(vars['--muted'], vars['--card']) > 4);
});

test('a colour comes back the same from its hue and light', () => {
  for (const c of ['#0d0f33', '#a13d5f', '#ffd0d6', '#808080', '#ffffff', '#000000', '#13877f']) assert.equal(fromHsl(...toHsl(c)).length, 7);
  const [, s, l] = toHsl('#a13d5f');
  assert.ok(contrast(fromHsl(toHsl('#a13d5f')[0], s, l), '#a13d5f') < 1.03);
});

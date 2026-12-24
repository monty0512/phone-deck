import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readControl, forPanel, defaultControl } from '../agent/control.ts';
import { parseKeys } from '../agent/keys.ts';
import { AutoGroup, wantedGroup } from '../shared/autogroups.ts';
import { linkOf } from '../shared/desk.ts';
import { lineAt, lyricsUrls, readLrc, readLyrics, tidy } from '../shared/lyrics.ts';
import { readKeys, readyFor, readyGroup } from '../shared/readygroups.ts';
import { systems } from '../shared/systems.ts';
import type { PanelGroup } from '../shared/types.ts';
import { latestOf, newer, newsOf, saidVersion } from '../shared/update.ts';

const group = (id: string, ...apps: string[]): PanelGroup => ({ id, name: id, buttons: [], ...(apps.length && { apps }) });

test('the group of the program in front comes, and leaving it goes back', () => {
  const groups = [group('a'), group('web', 'chrome'), group('code', 'Code')];
  assert.equal(wantedGroup(groups, 'CHROME'), 'web');
  assert.ok(!wantedGroup(groups, 'notepad'));
  // It takes two readings in a row, so passing over a window changes nothing.
  const twice = (auto: AutoGroup, front: string, on: string) => auto.next(groups, front, on) ?? auto.next(groups, front, on);
  const auto = new AutoGroup();
  assert.equal(auto.next(groups, 'chrome', 'a'), null);
  assert.equal(auto.next(groups, 'chrome', 'a'), 'web');
  // Another tab, chosen by hand, stays until the program changes.
  assert.equal(twice(auto, 'chrome', 'a'), null);
  assert.equal(twice(auto, 'Code', 'a'), 'code');
  assert.equal(twice(auto, 'notepad', 'code'), 'a');
});

test('ready-made groups are valid on every system', () => {
  for (const system of systems) for (const { id } of readyFor(system)) for (const lang of ['es', 'en'] as const) {
    let n = 0;
    const g = readyGroup(id, system, lang, () => `r${++n}`);
    assert.ok(g.buttons.length >= 5 && g.name);
    const control = { ...defaultControl(lang, system), groups: [g] };
    assert.deepEqual(readControl(control).groups[0], g);
    for (const b of g.buttons) for (const s of b.steps) if (s.type === 'keys') {
      assert.ok(parseKeys(s.keys), `${system} ${b.name}: ${s.keys}`);
      // On a Mac these are sent as something else (agent/unix.pl).
      if (system === 'mac') assert.ok(!/^(win\+(d|l|e|tab)|f5|f11|alt\+f4)$/.test(s.keys), `${b.name}: ${s.keys}`);
    }
  }
  assert.ok(!readyFor('linux').some((g) => g.id === 'photoshop'));
  assert.equal(readKeys('ctrl+l', 'mac'), '⌘L');
  assert.equal(readKeys('ctrl+shift+tab', 'windows'), 'Ctrl + Shift + Tab');
  assert.deepEqual(forPanel([{ id: 'a', name: 'A', buttons: [], apps: [{ app: 'Code', name: 'VS Code' }] }])[0].apps, ['Code']);
});

test('lyrics are read with their moments', () => {
  const lines = readLrc('[ar:Nobody]\n[00:10.50] second\n[00:01.2][01:00]first\n\n[00:20]\nplain');
  assert.deepEqual(lines, [{ at: 1200, text: 'first' }, { at: 10_500, text: 'second' }, { at: 20_000, text: '' }, { at: 60_000, text: 'first' }]);
  assert.equal(lineAt(lines, 0), -1);
  assert.equal(lineAt(lines, 10_500), 1);
  assert.equal(lineAt(lines, 99_000), 3);
  const video = { title: 'The Tests - Green Bar (Official Video) [4K]', artist: 'TheTestsVEVO', album: '', length: 200_000 };
  assert.deepEqual(tidy(video), { ...video, title: 'Green Bar', artist: 'The Tests' });
  const song = { title: 'Red & Green', artist: 'The Tests', album: 'Suite', length: 180_400 };
  const urls = lyricsUrls(song);
  assert.equal(urls.length, 2);
  assert.deepEqual([...new URL(urls[0]).searchParams], [['track_name', 'Red & Green'], ['artist_name', 'The Tests'], ['album_name', 'Suite'], ['duration', '180']]);
  assert.equal(readLyrics({ statusCode: 404 }, 0), null);
  const found = readLyrics([{ duration: 90, syncedLyrics: '[00:01]no' }, { duration: 181, plainLyrics: 'words' }, { duration: 182, syncedLyrics: '[00:01]yes' }], 180_400);
  assert.equal(found?.lines[0].text, 'yes');
  assert.equal(readLyrics([{ duration: 90, plainLyrics: 'no' }], 180_400), null);
});

test('a newer version is told apart', () => {
  assert.ok(newer('1.10.0', '1.9.9') && newer('v2.0', '1.9.9') && !newer('1.1.0', '1.1.0') && !newer('1.0', '1.0.1') && !newer('latest', '1.0.0') && !newer('', '1.0.0'));
  assert.equal(latestOf({ tag_name: 'v1.2.0' }), '1.2.0');
  assert.equal(latestOf({ tag_name: 'v1.2.0', prerelease: true }), '');
  assert.equal(latestOf({ message: 'rate limit' }), '');
  assert.equal(latestOf(null), '');
  assert.deepEqual(newsOf({ body: "Hola\r\n## Novedades\r\n- **Tocar:** la ventana\r\n- Encender la PC.\r\n\r\n## What's new\r\n- **Touch:** it\r\n## Install\r\n- No" }), { es: ['Tocar', 'Encender la PC'], en: ['Touch'] });
  assert.deepEqual(newsOf({ message: 'x' }), { es: [], en: [] });
  assert.deepEqual([saidVersion('0.6.0'), saidVersion('0.6.1'), saidVersion('1.10.0')], ['0.6', '0.6.1', '1.10']);
});

test('only a text that is nothing but an https address can be opened', () => {
  assert.equal(linkOf(' https://example.com/a?b=1 '), 'https://example.com/a?b=1');
  for (const no of ['http://example.com', 'see https://example.com', 'https://u:p@example.com', 'https://localhost/x', 'javascript:alert(1)', 'file:///c:/', '']) assert.equal(linkOf(no), '');
});

/**
 * What only a real Mac can show: music, windows, keys, tabs, games and the visualizer (agent/mac.js). It opens apps
 * and presses keys, so it only runs where nobody is: PHONEDECK_MAC=1, as on GitHub (see test/mac-permissions.sh).
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { after, before, test } from 'node:test';

const skip = (process.platform !== 'darwin' || !process.env.PHONEDECK_MAC) && 'only on a Mac that is free';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-mac-'));
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let child: ChildProcess, browser: ChildProcess, lines: AsyncIterator<string>;
const ask = async (o: object) => { child.stdin!.write(JSON.stringify(o) + '\n'); return JSON.parse((await lines.next()).value!); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(what: string, look: () => Promise<T | undefined | false | null>, tries = 30): Promise<T> => {
  let last: unknown;
  for (let i = 0; i < tries; i++) { const v = await look(); if (v) return v; last = v; await sleep(500); }
  throw new Error(`waited for ${what}, got ${JSON.stringify(last)}`);
};
const windows = async () => (await ask({ do: 'windows-all' })).list as any[];
const of = async (app: string) => (await windows()).filter((w) => w.app === app);

before(async () => {
  if (skip) return;
  // A minute of one note, in a page that says what it is as a music page does.
  const rate = 44100, n = rate * 60, wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(12000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  fs.writeFileSync(path.join(dir, 'tone.wav'), wav);
  fs.writeFileSync(path.join(dir, 'page.html'), `<!doctype html><meta charset="utf-8"><title>Canción ñ</title><audio id="a" src="tone.wav" autoplay loop></audio><script>
    const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 30, 64); const s = navigator.mediaSession;
    s.metadata = new MediaMetadata({ title: 'Tema de prueba ñ', artist: 'Nadie', album: 'Disco', artwork: [{ src: c.toDataURL(), sizes: '64x64', type: 'image/png' }] });
    s.setActionHandler('pause', () => a.pause()); s.setActionHandler('play', () => a.play()); s.setActionHandler('seekto', (e) => { a.currentTime = e.seekTime; });</script>`);
  browser = spawn(chrome, ['--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${path.join(dir, 'chrome')}`, `file://${dir}/page.html`, 'data:text/html,<title>Otra</title>'], { stdio: 'ignore' });
  child = spawn('perl', [path.join(import.meta.dirname, '..', 'agent', 'unix.pl'), '--serve'], { stdio: ['pipe', 'pipe', 'inherit'] });
  lines = readline.createInterface({ input: child.stdout! })[Symbol.asyncIterator]();
  await sleep(6000);
});
after(async () => { child?.kill(); browser?.kill(); await sleep(500); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });

test('music: what a browser plays, its cover and its controls', { skip, timeout: 90_000 }, async () => {
  const m = await until('the song', async () => { const x = await ask({ do: 'media-read' }); return x?.title && x.artist && x.length && x.playing && x; }); // The title comes first, the rest a moment later.
  assert.deepEqual([m.title, m.artist, m.album, m.length, m.seek, m.source], ['Tema de prueba ñ', 'Nadie', 'Disco', 60_000, true, 'Google Chrome']);
  // A browser just opened starts and stops while it loads: measured once it is on its way.
  const read = async () => { const x = await ask({ do: 'media-read' }); return { at: x?.at ?? 0, when: Date.now() }; };
  const one = await until('it moves on', async () => { const x = await read(); return x.at > 3000 && x.at < 50_000 && x; });
  await sleep(3000);
  const two = await read();
  console.log('moved', two.at - one.at, 'in', two.when - one.when);
  assert.ok(Math.abs(two.at - one.at - (two.when - one.when)) < 700, 'as fast as the clock');
  const cover = await until('the cover', async () => { const x = await ask({ do: 'media-read' }); return x?.cover != null && (await ask({ do: 'cover' })); });
  const png = Buffer.from(cover.data, 'base64');
  console.log('cover', png.length, png.subarray(0, 4).toString('hex'));
  assert.ok(png.length > 100);
  assert.equal((await ask({ do: 'media', action: 'seek', at: 40_000 })).ok, true);
  await until('the jump', async () => { const x = await ask({ do: 'media-read' }); return x && x.at >= 39_000 && x.at < 50_000; });
  assert.equal((await ask({ do: 'media', action: 'toggle' })).ok, true);
  await until('the pause', async () => (await ask({ do: 'media-read' }))?.playing === false);
  await ask({ do: 'media', action: 'toggle' });
  await until('it goes on', async () => (await ask({ do: 'media-read' }))?.playing === true);
});

test('visualizer: hears the note, in its own band', { skip, timeout: 60_000 }, async () => {
  const heard = await until('the sound', async () => {
    const l = (await ask({ do: 'play', net: false, downloads: false, levels: true })).levels;
    if (l?.problem) console.log('problem', l.problem);
    return l?.bands?.length >= 32 && l.bands.some((b: number) => b > 0.3) && l;
  });
  const last = heard.bands.slice(-16) as number[];
  console.log('bands', last.join(' '), 'frames', heard.bands.length / 16);
  // 440 Hz of 50 Hz to 16 kHz in 16 steps.
  assert.equal(last.indexOf(Math.max(...last)), Math.floor((Math.log(440 / 50) / Math.log(320)) * 16));
});

test('sound: what listens and where it sounds, read and changed', { skip, timeout: 60_000 }, async () => {
  const read = () => ask({ do: 'audio-read' });
  const a = await read();
  console.log('sound', JSON.stringify(a));
  assert.equal(a.settings, true);
  for (const [list, kind] of [[a.outputs, 'output'], [a.mics, 'input']] as const) {
    assert.ok(list.length, `some ${kind}`);
    assert.equal(list.filter((d: any) => d.current).length, 1, kind);
    assert.equal(new Set(list.map((d: any) => d.id)).size, list.length, 'each its own');
    for (const d of list) { assert.ok(d.id && d.name); assert.doesNotMatch(d.id + d.name, /\[object|undefined/); assert.equal(typeof d.current, 'boolean'); }
    const now = list.find((d: any) => d.current), other = list.find((d: any) => !d.current) ?? now;
    assert.deepEqual(await ask({ do: 'audio', [kind]: other.id }), { ok: true });
    assert.equal((await read())[kind === 'input' ? 'mics' : 'outputs'].find((d: any) => d.current).id, other.id);
    assert.deepEqual(await ask({ do: 'audio', [kind]: now.id }), { ok: true });
    assert.deepEqual(await ask({ do: 'audio', [kind]: 'no-such' }), { ok: false });
  }
});

test('windows: there, small, back, big and closed; and their pictures', { skip, timeout: 120_000 }, async () => {
  assert.equal((await ask({ do: 'launch', target: 'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Notepad.lnk' })).ok, true, 'a button made on Windows');
  await until('its app', async () => (await ask({ do: 'open-apps' })).list.some((a: any) => a.name === 'TextEdit'));
  await sleep(1500);
  // A key made for Windows: Ctrl+N is Cmd+N here.
  assert.deepEqual(await ask({ do: 'press', keys: 'ctrl+n' }), { ok: true, why: null });
  const w = await until('a window', async () => { const l = await of('TextEdit'); return l.length && l[0]; });
  console.log('window', JSON.stringify({ ...w, title: w.title.length }));
  assert.ok(w.title && w.pid && w.w > 100 && w.file.endsWith('TextEdit.app'));
  const act = (action: string, id = w.id) => ask({ do: 'window', id, action });
  const now = async () => (await windows()).find((x) => x.id === w.id);
  assert.equal((await act('min')).ok, true);
  await until('small', async () => (await now())?.min);
  assert.equal((await act('focus')).ok, true);
  await until('back in front', async () => { const x = await now(); return x && !x.min && x.front; });
  const thumb = Buffer.from((await ask({ do: 'thumb', id: w.id, width: 300 })).data ?? '', 'base64');
  assert.deepEqual([thumb[0], thumb[1]], [0xff, 0xd8], 'a picture');
  assert.equal((await act('max')).ok, true);
  await until('big', async () => (await now())?.max);
  await sleep(1500);
  assert.equal((await act('restore')).ok, true);
  await until('its size again', async () => { const x = await now(); return x && !x.max; });
  await sleep(1500);
  assert.equal((await act('close')).ok, true);
  await until('gone', async () => !(await now()));
  assert.equal((await act('close')).ok, false);
  assert.equal(await ask({ do: 'close-named', name: 'notepad' }), true, 'closed by the name it has on Windows');
});

test('a browser window tells its tabs, and changes and closes them', { skip, timeout: 90_000 }, async () => {
  const w = await until('its window', async () => (await of('Google Chrome')).find((x) => /Canci|Otra/.test(x.title)));
  const list = async () => (await ask({ do: 'tabs', id: w.id })).list as any[];
  const all = await list();
  console.log('tabs', JSON.stringify(all));
  assert.deepEqual(all.map((t) => t.name), ['Canción ñ', 'Otra']);
  const other = all.find((t) => !t.selected);
  assert.equal((await ask({ do: 'tab', id: w.id, i: other.i, name: other.name, action: 'select' })).ok, true);
  assert.equal((await list())[other.i].selected, true);
  assert.equal((await ask({ do: 'tab', id: w.id, i: 1, name: 'no es', action: 'close' })).ok, false);
  assert.equal((await ask({ do: 'tab', id: w.id, i: 1, name: 'Otra', action: 'close' })).ok, true);
  assert.equal((await list()).length, 1);
});

test('games: those of the Mac itself, with their picture', { skip, timeout: 90_000 }, async () => {
  const games = (await ask({ do: 'games' })).list as any[];
  console.log('games', games.map((g) => g.name).join(', '));
  const chess = games.find((g) => /Chess|Ajedrez/.test(g.name));
  assert.equal(chess.store, 'app');
  assert.equal(Buffer.from((await ask({ do: 'game-cover', id: chess.id })).data, 'base64').subarray(1, 4).toString(), 'PNG');
  assert.equal((await ask({ do: 'game-launch', id: chess.id })).ok, true);
  const g = await until('the game', async () => (await ask({ do: 'play', net: false, downloads: false, levels: false })).game);
  assert.equal(g.id, chess.id);
  assert.equal(await ask({ do: 'close-named', name: chess.name }), true);
});

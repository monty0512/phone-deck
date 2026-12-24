/** The helper for Mac and Linux, and its connection to a phone. DESKPILOT_SH runs it somewhere else, such as Git for Windows. */
import { appsGroup } from '../shared/systems.ts';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { after, test } from 'node:test';
import selfsigned from 'selfsigned';

const sh = process.env.DESKPILOT_SH ?? (process.platform === 'win32' ? '' : '/bin/sh');
const skip = !sh && 'only on Mac and Linux';
const agent = path.resolve(import.meta.dirname, '..', 'agent');
const read = (f: string) => fs.readFileSync(path.join(agent, f), 'utf8').replaceAll('\r\n', '\n');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-'));
const env = { ...process.env, HOME: home, CODEX_HOME: path.join(home, 'codex'), CLAUDE_CONFIG_DIR: path.join(home, 'claude'), PHONEDECK_HOME: home, XDG_DATA_HOME: '', XDG_CONFIG_HOME: '' };
const children: ChildProcess[] = [];
after(() => { for (const c of children) c.kill(); fs.rmSync(home, { recursive: true, force: true }); });

{
  const steam = process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'Steam') : path.join(home, '.local', 'share', 'Steam');
  for (const [f, t] of Object.entries({
    'steamapps/appmanifest_620.acf': '"AppState"\n{\n\t"appid"\t"620"\n\t"name"\t"Juego ñ"\n\t"installdir"\t"Juego"\n\t"LastPlayed"\t"1600000000"\n}\n',
    'steamapps/appmanifest_228980.acf': '"AppState"\n{\n\t"appid"\t"228980"\n\t"name"\t"Steamworks Common Redistributables"\n}\n',
    'userdata/1/config/localconfig.vdf': '"UserLocalConfigStore"\n{\n"Software"\n{\n"Valve"\n{\n"Steam"\n{\n"apps"\n{\n"620"\n{\n"LastPlayed"\t"1700000000"\n"Playtime"\t"90"\n}\n}\n}\n}\n}\n}\n',
    'appcache/librarycache/620/abc/library_600x900.jpg': 'cover',
  })) { fs.mkdirSync(path.dirname(path.join(steam, f)), { recursive: true }); fs.writeFileSync(path.join(steam, f), t); }
}

test('answers the installed Phone Deck line by line', { skip }, async () => {
  const child = spawn(sh, ['-c', 'exec perl "$1" --serve', 'sh', path.join(agent, 'unix.pl').replaceAll('\\', '/')], { env });
  children.push(child);
  const lines = readline.createInterface({ input: child.stdout! })[Symbol.asyncIterator]();
  const ask = async (o: object) => { child.stdin!.write(JSON.stringify(o) + '\n'); return JSON.parse((await lines.next()).value!); };
  assert.equal(await ask({ do: 'nothing-like-this' }), null);
  const apps = (await ask({ do: 'apps' })).list;
  assert.ok(Array.isArray(apps));
  // The apps a Mac's buttons start with; two of them are not where the others are.
  if (process.platform === 'darwin') {
    const ids = appsGroup('mac', apps, 'es').buttons.map((b) => b.id);
    for (const id of ['files', 'app-safari', 'app-notes', 'app-calculator', 'app-terminal', 'app-settings']) assert.ok(ids.includes(id), `${id} in ${ids}`);
    assert.equal(new Set(apps.map((a: any) => a.target)).size, apps.length);
    for (const name of ['Finder', 'Safari']) assert.equal(apps.filter((a: any) => a.name === name).length, 1, name);
  }
  assert.equal((await ask({ do: 'launch', target: '/no/such/file' })).ok, false);
  assert.equal((await ask({ do: 'press', keys: 'hello+x' })).ok, false);
  assert.equal((await ask({ do: 'open-found', path: '/etc/passwd' })).ok, false, 'only what a search gave');
  // Only a Mac has these permissions, and only these two.
  assert.equal((await ask({ do: 'allow', what: 'everything' })).ok, false);
  if (process.platform !== 'darwin') assert.equal((await ask({ do: 'allow', what: 'screen' })).ok, false);
  assert.equal((await ask({ do: 'kill', pid: 1, started: 0 })).result, 'gone');
  assert.deepEqual((await ask({ do: 'photos', folder: '' })).result, { problem: 'none' });
  // Games: what Steam keeps of them, its cover and nothing that is not in the list.
  assert.ok(Array.isArray((await ask({ do: 'games' })).list));
  const steam = process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'Steam') : path.join(home, '.local', 'share', 'Steam');
  assert.deepEqual((await ask({ do: 'games' })).list.filter((g: any) => g.store === 'steam'), [{ id: 'steam:620', store: 'steam', app: '620', name: 'Juego ñ', played: 1_700_000_000_000, minutes: 90 }]);
  assert.equal(Buffer.from((await ask({ do: 'game-cover', id: 'steam:620' })).data, 'base64').toString(), 'cover');
  assert.equal((await ask({ do: 'game-cover', id: 'steam:../620' })).data, null);
  assert.equal((await ask({ do: 'game-launch', id: 'steam:1' })).ok, false);
  assert.ok(fs.existsSync(steam));
  assert.deepEqual(Object.keys(await ask({ do: 'watch', net: false, downloads: false })).sort(), ['files', 'front', 'online']);
  child.stdin!.end();
  await new Promise((r) => child.once('exit', r));
});

/** A phone that only knows this protocol: what Link.java serves on ports 8800 and 8801. */
async function phone(wrongPin = false) {
  const made = await selfsigned.generate([{ name: 'commonName', value: 'Phone Deck' }], { keySize: 2048 });
  const pin = crypto.createHash('sha256').update(new crypto.X509Certificate(made.cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
  const syncs: any[] = [], results = new Map<number, any>(), key = crypto.randomBytes(24).toString('hex');
  let orders: string[] = [], over = false, hello: any = null, n = 0;
  const seen: any[] = [];
  const server = https.createServer({ key: made.private, cert: made.cert }, (req, res) => {
    const parts: Buffer[] = [];
    req.on('data', (d) => parts.push(d)).on('end', () => {
      const body = Buffer.concat(parts).toString();
      seen.push({ method: req.method, url: req.url, body, type: req.headers['content-type'] });
      if (over || req.headers['x-deskpilot-key'] !== key) { res.writeHead(401).end('{}'); return; }
      if (req.url === '/pc/hello') { hello = JSON.parse(body); res.end('{}'); return; }
      if (req.url === '/api/stream') { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.write('event: a\ndata: "ñ"\n\n'); setTimeout(() => res.end('event: b\ndata: 2\n\n'), 1500); return; }
      if (req.url !== '/pc/sync') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ url: req.url })); return; }
      const s = JSON.parse(body);
      syncs.push(s);
      for (const r of s.results) results.set(r.id, r.result);
      // As org.json writes it on the phone: every slash escaped.
      setTimeout(() => { res.end(`{"commands":[${orders.join(',')}],"watch":{"net":false,"downloads":true}}`.replaceAll('/', '\\/')); orders = []; }, orders.length ? 0 : 200);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const values: Record<string, string> = {
    UNIX: read('unix.pl'), CREW: read('crew.pl'), MACJS: read('mac.js'), HOST: '127.0.0.1', PORT: String((server.address() as AddressInfo).port), PUBPIN: wrongPin ? crypto.randomBytes(32).toString('base64') : pin, KEY: key, LANG: 'es',
    MSG_NEEDS: 'NEEDS', MSG_CONNECTED: 'CONNECTED', MSG_SETTINGS: 'SETTINGS', MSG_CLOSE: 'CLOSE', MSG_BYE: 'BYE', MSG_LOST: 'LOST',
  };
  let script = read('link.sh');
  for (const [k, v] of Object.entries(values)) script = script.replaceAll(`@@${k}@@`, () => v);
  assert.doesNotMatch(script, /@@[A-Z_]+@@/);
  const child = spawn(sh, [], { env });
  children.push(child);
  let out = '', err = '';
  child.stdout!.on('data', (d) => { out += d; });
  child.stderr!.on('data', (d) => { err += d; });
  child.stdin!.end(script);
  const until = async <T>(what: string, look: () => T | undefined | false | null | ''): Promise<T> => {
    for (let i = 0; i < 300; i++) { const v = look(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); }
    throw new Error(`waited for ${what}\n${out}\n${err}`);
  };
  const ask = async (order: object) => { const id = ++n; orders.push(JSON.stringify({ type: 'order', id, order })); return until(JSON.stringify(order).slice(0, 80), () => results.get(id)); };
  return { child, until, ask, syncs, hello: () => hello, seen, out: () => out, err: () => err, bye: () => orders.push('{"type":"bye"}'),
    // Told to go away, it ends by itself: nothing of a failed test stays running.
    end: async () => { over = true; for (let i = 0; i < 50 && child.exitCode === null; i++) await new Promise((r) => setTimeout(r, 100)); child.kill(); server.closeAllConnections(); server.close(); } };
}

test('connects to the phone by command, sends its readings and does what it asks', { skip, timeout: 180_000 }, async () => {
  const p = await phone();
  try {
    await p.until('hello', () => p.hello());
    assert.ok(p.hello().host && p.hello().os);
    assert.ok(Array.isArray(p.hello().wake) && p.hello().wake.every((c: string) => /^[0-9a-f]{12}$/.test(c)));
    const s = (await p.until('a reading with processes', () => p.syncs.find((x) => x.snapshot.procs.length))).snapshot;
    assert.ok(s.mem.total > 1e8 && s.mem.used > 0 && s.mem.used < s.mem.total, JSON.stringify(s.mem));
    assert.ok(s.cpu.pct >= 0 && s.cpu.pct <= 100);
    assert.ok(s.uptime > 0);
    assert.ok(s.procs[0].started > 1e12 && s.procs[0].started < Date.now() + 60_000, JSON.stringify(s.procs[0]));
    if (process.platform !== 'win32') assert.ok(s.disks.length, 'disks');

    // Remembered: it leaves its starter in this user's folder, which calls the phone with the key it was given.
    const kept = crypto.randomBytes(24).toString('hex');
    assert.equal((await p.ask({ do: 'remember', id: '../../../../x', key: kept, text: 'x' })).ok, false);
    assert.equal((await p.ask({ do: 'remember', id: '0123456789ab', key: kept, text: `open my $f, '>', '${path.join(home, 'started').replaceAll('\\', '/')}'; print $f 'yes';` })).ok, true);
    const left = fs.readdirSync(home, { recursive: true }).map(String);
    const file = (name: RegExp) => path.join(home, left.find((f) => name.test(f)) ?? 'missing');
    assert.deepEqual({ ...JSON.parse(fs.readFileSync(file(/phone\.json$/), 'utf8')), seen: 0, link: '', port: 0, pin: '' }, { host: '127.0.0.1', key: kept, seen: 0, link: '', port: 0, pin: '' });
    assert.match(fs.readFileSync(file(process.platform === 'darwin' ? /app\.phonedeck\.wait-0123456789ab\.plist$/ : /phone-deck-0123456789ab\.desktop$/), 'utf8'), /0123456789ab\/wait\.pl/);
    if (process.platform !== 'darwin') await p.until('the starter runs', () => fs.existsSync(path.join(home, 'started')));

    // Files, both ways, a piece at a time.
    const data = crypto.randomBytes(1_300_000), id = 'abcdefgh1';
    assert.equal((await p.ask({ do: 'file-put', id, name: 'foto ñ.bin', at: 0, last: false, data: data.subarray(0, 1_000_000).toString('base64') })).ok, true);
    assert.deepEqual(await p.ask({ do: 'file-put', id, name: '../foto ñ.bin', at: 1_000_000, last: true, data: data.subarray(1_000_000).toString('base64') }), { ok: true, name: 'foto ñ.bin' });
    const box = await p.ask({ do: 'files' });
    if (process.platform !== 'win32') {
      assert.match(box.folder, /Enviar al teléfono$/);
      assert.deepEqual(fs.readFileSync(path.join(path.dirname(box.folder), 'foto ñ.bin')), data);
      fs.writeFileSync(path.join(box.folder, 'nota.txt'), 'hola');
      assert.deepEqual(await p.ask({ do: 'file-get', name: 'nota.txt', at: 0, len: 100 }), { ok: true, size: 4, data: 'aG9sYQ==' });
    }
    assert.equal((await p.ask({ do: 'file-get', name: '../../x', at: 0, len: 10 })).ok, false);

    // Steps run in order and stop at the first that fails.
    const mark = path.join(home, 'mark ñ').replaceAll('\\', '/');
    assert.deepEqual(await p.ask({ do: 'steps', steps: [{ type: 'command', command: `echo si > "${mark}"` }, { type: 'command', command: 'exit 3' }, { type: 'wait', seconds: 1 }] }), { ok: false, step: 2, why: null });
    assert.equal(fs.readFileSync(path.join(home, 'mark ñ'), 'utf8').trim(), 'si');
    assert.equal((await p.ask({ do: 'open', target: 'file:///etc/passwd' })).ok, false);
    assert.equal((await p.ask({ do: 'open-app', target: '/bin/sh' })).ok, false);
    assert.equal((await p.ask({ do: 'codex' })).problem, 'missing');
    // Claude's part comes in the same download, and its news go with the readings.
    assert.deepEqual(JSON.parse((await p.ask({ do: 'crew', json: '{"act":"projects"}' })).out), { list: [] });
    assert.equal(JSON.parse((await p.until('news of Claude', () => p.syncs.find((x) => x.crew))).crew).chat.busy, false);
    assert.deepEqual(await p.ask({ do: 'steps', steps: [{ type: 'app', target: 'C:\\Apps\\No Existe.lnk', name: 'No existe' }] }), { ok: false, step: 1, why: 'no-app' });

    // The settings page: only with the secret address, and everything passes to the phone.
    const url = (await p.until('the address', () => /SETTINGS (http:\S+)/.exec(p.out())))[1];
    const base = new URL(url).origin;
    assert.equal((await fetch(`${base}/settings`)).status, 403);
    const open = await fetch(url, { redirect: 'manual' });
    assert.equal(open.status, 302);
    const headers = { Cookie: open.headers.get('set-cookie')!.split(';')[0] };
    assert.deepEqual(await (await fetch(`${base}/api/x?a=%22b%22`, { headers })).json(), { url: '/api/x?a=%22b%22' });
    const tricky = '{"a":"\\"ñ\\n\\t\\\\ @{} "}';
    await fetch(`${base}/api/admin/settings`, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: tricky });
    await p.until('the change', () => p.seen.some((r) => r.method === 'PATCH' && r.body === tricky));
    const events = await fetch(`${base}/api/stream`, { headers });
    assert.match(events.headers.get('content-type')!, /event-stream/);
    const began = Date.now(), piece = await events.body!.getReader().read();
    assert.match(new TextDecoder().decode(piece.value), /ñ/);
    assert.ok(Date.now() - began < 1200, 'events are not held back');

    p.bye();
    await p.until('the end', () => p.child.exitCode !== null);
    assert.match(p.out(), /BYE/);
    assert.equal(p.err().replace(/^\s*%.*\n?/gm, ''), '');
    await assert.rejects(fetch(url), 'nothing stays behind');
  } finally { await p.end(); }
});

test('refuses a phone with another certificate', { skip, timeout: 60_000 }, async () => {
  const p = await phone(true);
  try {
    await p.until('the end', () => p.child.exitCode !== null);
    assert.match(p.out(), /LOST/);
    assert.equal(p.hello(), null);
  } finally { await p.end(); }
});

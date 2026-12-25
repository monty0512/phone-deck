/** "Remember this PC": the small starter the phone leaves on a computer, against a pretend phone and in a folder of its own. */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import selfsigned from 'selfsigned';

const sh = process.env.DESKPILOT_SH ?? (process.platform === 'win32' ? '' : '/bin/sh');
const root = path.resolve(import.meta.dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-keep-'));
const children: ChildProcess[] = [];
after(async () => { for (const c of children) c.kill(); fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
const until = async (what: string, look: () => unknown, ms = 60_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (look()) return;
  throw new Error(`waited for ${what}`);
};

/** What Link.java serves to a starter. */
async function phone(script: string) {
  const made = await selfsigned.generate([{ name: 'commonName', value: 'Phone Deck' }], { keySize: 2048 });
  const cert = new crypto.X509Certificate(made.cert);
  const p = { key: crypto.randomBytes(24).toString('hex'), calls: 0, scripts: 0, go: false, known: true, port: 0, close: () => { server.closeAllConnections(); server.close(); },
    pin: crypto.createHash('sha256').update(cert.raw).digest('hex'),
    pubpin: crypto.createHash('sha256').update(cert.publicKey.export({ type: 'spki', format: 'der' })).digest('base64') };
  const server = https.createServer({ key: made.private, cert: made.cert }, (req, res) => {
    req.resume().on('end', async () => {
      if (!p.known || req.headers['x-deskpilot-key'] !== p.key) { res.writeHead(401).end('{}'); return; }
      if (req.url === '/pc/script') { p.scripts++; res.end(script); return; }
      assert.equal(req.url, '/pc/wait');
      p.calls++;
      for (let i = 0; i < 10 && !p.go && p.known; i++) await new Promise((r) => setTimeout(r, 100));
      if (!p.known) { res.writeHead(401).end('{}'); return; }
      res.end(p.go ? '{"do":"go"}' : '{"do":"wait"}');
      p.go = false;
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  p.port = (server.address() as AddressInfo).port;
  return p;
}
const id = '0123456789ab';

test('Windows: stays, connects when asked and takes itself away', { skip: process.platform !== 'win32' && 'only on Windows', timeout: 180_000 }, async () => {
  const base = path.join(home, 'win'), did = path.join(home, 'did.txt');
  fs.mkdirSync(base);
  const p = await phone(`$w = Add-Type -PassThru -Name W -Namespace T -MemberDefinition '[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow(); [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr w);'; [IO.File]::AppendAllText('${did}', "connected quiet=$dpQuiet seen=$($w::IsWindowVisible($w::GetConsoleWindow())) ")`);
  try {
    const agent = read('android/app/src/main/assets/agent.ps1');
    const save = /^function Save-Starter[\s\S]*?^}/m.exec(agent)![0];
    const text = path.join(home, 'wait.txt');
    fs.writeFileSync(text, read('android/app/src/main/assets/wait.ps1'));
    const run = path.join(home, 'save.ps1');
    fs.writeFileSync(run, `$ErrorActionPreference = 'Stop'\n$dpHost = '127.0.0.1'; $dpPort = ${p.port}; $dpPin = '${p.pin}'\n${save}\nSave-Starter @{ id = '../../x'; key = '${p.key}'; text = 'x' }\nSave-Starter @{ id = '${id}'; key = '${p.key}'; text = [IO.File]::ReadAllText('${text}') }`);
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', run], { env: { ...process.env, PHONEDECK_HOME: base } });
    children.push(child);
    let out = '';
    child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
    await new Promise((r) => child.once('exit', r));
    assert.deepEqual(out.trim().split(/\s+/), ['False', 'True'], out);
    const link = path.join(base, `Phone Deck ${id.slice(0, 4)}.lnk`);
    assert.ok(fs.existsSync(link));
    await until('its first call', () => p.calls > 1);
    assert.equal(p.scripts, 0, 'nothing connects by itself');
    p.go = true;
    await until('the connection', () => fs.existsSync(did));
    const before = p.calls;
    await until('it waits again', () => p.calls > before);
    assert.equal(p.scripts, 1);
    assert.equal(fs.readFileSync(did, 'utf8'), 'connected quiet=True seen=False ', 'it connects without a window');
    // The way a starter from before does it, with the file already renewed.
    const old = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(base, id, 'wait.ps1'), '-Connect'], { env: { ...process.env, PHONEDECK_HOME: base } }); children.push(old);
    await until('the old way', () => p.scripts === 2 && fs.readFileSync(did, 'utf8').split('connected').length === 3);
    assert.ok(fs.readFileSync(did, 'utf8').endsWith('quiet=True seen=False '));
    p.known = false;
    await until('it is gone', () => !fs.existsSync(link) && !fs.existsSync(path.join(base, id)));
  } finally { p.known = false; await new Promise((r) => setTimeout(r, 1500)); p.close(); }
});

test('Mac and Linux: waits, connects when asked and takes itself away', { skip: !sh && 'only on Mac and Linux', timeout: 180_000 }, async () => {
  const dir = path.join(home, 'unix', id), link = path.join(home, 'phone-deck.desktop'), did = path.join(home, 'did-unix.txt').replaceAll('\\', '/');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(link, '');
  fs.writeFileSync(path.join(dir, 'wait.pl'), read('agent/wait.pl'));
  const p = await phone(`printf connected >> '${did}'\n`);
  try {
    const keep = (o: object) => fs.writeFileSync(path.join(dir, 'phone.json'), JSON.stringify({ host: '127.0.0.1', port: p.port, pin: p.pubpin, key: p.key, link: link.replaceAll('\\', '/'), seen: 1, ...o }));
    // Another phone at that address: it is not trusted, and it is never told the key.
    keep({ pin: crypto.randomBytes(32).toString('base64'), seen: Math.floor(Date.now() / 1000) });
    const start = () => { const c = spawn(sh, ['-c', 'exec perl "$1"', 'sh', path.join(dir, 'wait.pl').replaceAll('\\', '/')], { env: { ...process.env, HOME: home, PHONEDECK_HOME: home } }); children.push(c); c.stderr.on('data', (d) => process.stderr.write(d)); return c; };
    const child = start();
    await new Promise((r) => setTimeout(r, 3000));
    assert.equal(p.calls, 0);
    keep({ seen: Math.floor(Date.now() / 1000) - 2 * 86400 });
    await until('its first call', () => p.calls > 1);
    assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'phone.json'), 'utf8')).seen > Date.now() / 1000 - 600, 'it notes when it last saw the phone');
    // A second one leaves at once.
    const other = start();
    await until('the second one ends', () => other.exitCode !== null, 10_000);
    assert.equal(p.scripts, 0, 'nothing connects by itself');
    p.go = true;
    await until('the connection', () => fs.existsSync(did));
    p.known = false;
    await until('it is gone', () => !fs.existsSync(link) && !fs.existsSync(dir) && child.exitCode !== null);
    assert.equal(p.scripts, 1);
  } finally { p.close(); }
});

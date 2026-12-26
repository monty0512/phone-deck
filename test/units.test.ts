import { defaultControl, forPanel, readControl, readSteps, thisSystem } from '../agent/control.ts';
import { appsGroup, groupsOf, systems, withGroups } from '../shared/systems.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseKeys } from '../agent/keys.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults, Store, mergeConnection, mergeSettings } from '../agent/config.ts';
import { isAllowed, originOf } from '../agent/network.ts';
import { findDevice, newDeviceKey, PairingCode } from '../agent/pairing.ts';
import { parseNvidia } from '../agent/platform.ts';
import { protectedNames, sameStart, topProcesses } from '../agent/sampler.ts';

test('a pairing code works once', () => {
  const p = new PairingCode();
  const { code } = p.create();
  assert.match(code, /^\d{6}$/);
  assert.equal(p.redeem(code), 'ok');
  assert.equal(p.redeem(code), 'expired');
});

test('a pairing code expires after five minutes and dies after five wrong guesses', () => {
  let now = 0;
  const p = new PairingCode(() => now);
  const late = p.create().code;
  now = 5 * 60_000;
  assert.equal(p.redeem(late), 'expired');

  const { code } = p.create();
  for (let i = 0; i < 4; i++) assert.equal(p.redeem('nope'), 'wrong');
  assert.equal(p.redeem(undefined), 'expired');
  assert.equal(p.redeem(code), 'expired');
});

test('a device is recognised only by its own key', () => {
  const a = newDeviceKey(), b = newDeviceKey();
  const device = { id: a.id, keyHash: a.keyHash, name: '', browser: '', pairedAt: 0, lastSeen: 0, via: 'wifi' as const, pages: null, theme: '' };
  assert.equal(findDevice([device], a.token), device);
  for (const bad of [undefined, '', a.id, `${a.id}.`, b.token, `${a.id}.${b.token.split('.')[1]}`]) assert.equal(findDevice([device], bad), null);
});

test('connections are judged by where they come from', () => {
  assert.equal(originOf('::ffff:192.168.1.5'), 'wifi');
  assert.equal(originOf('172.32.0.1'), 'public');
  assert.equal(originOf('100.100.1.1'), 'tailscale');
  assert.equal(originOf(undefined), 'public');
  const only = (wifi: boolean, remote: boolean) => ({ wifi, remote, port: 8766 });
  assert.equal(isAllowed('192.168.1.5', only(false, true)), false);
  assert.equal(isAllowed('192.168.1.5', only(true, false)), true);
  assert.equal(isAllowed('100.100.1.1', only(true, false)), false);
  assert.equal(isAllowed('8.8.8.8', only(true, true)), false);
  assert.equal(isAllowed('127.0.0.1', only(false, false)), true);
});

test('invalid settings are refused whole', () => {
  const c = defaults();
  assert.equal(mergeSettings(c.settings, { theme: 'light', accent: 'red' }), 'accent');
  assert.equal(c.settings.theme, 'midnight');
  assert.equal(mergeSettings(c.settings, { toString: 1 }), 'toString');
  assert.equal(mergeConnection(c.connection, { port: 80 }), 'port');
  assert.equal(mergeSettings(c.settings, { theme: 'light' }), null);
});

test('GPU readings tolerate unsupported values', () => {
  const g = parseNvidia('NVIDIA GeForce RTX 2060, 16, 55, 40.62, [N/A], 1633, 12288\n');
  assert.equal(g?.fan, null);
  assert.equal(g?.vramTotal, 12288 * 1048576);
  assert.equal(parseNvidia('No devices were found'), null);
});

test('a process is the same one though its start is rounded, where the system rounds it', () => {
  assert.deepEqual([sameStart(5000, 6000, 'darwin'), sameStart(6000, 5000, 'linux'), sameStart(5000, 7000, 'darwin'), sameStart(5000, 5001, 'win32'), sameStart(5000, 5000, 'win32')], [true, true, false, false, true]);
});

test('process use is a share of the whole CPU, and a reused id starts from zero', () => {
  const p = (pid: number, cpuSeconds: number, started = 1) => ({ pid, name: `p${pid}`, mem: 0, started, cpuSeconds });
  const before = new Map([p(10, 5), p(11, 100)].map((x) => [x.pid, x]));
  const top = topProcesses(before, [p(10, 11), p(11, 102, 2), p(0, 9999)], 3, 4);
  assert.deepEqual(top.map((x) => [x.pid, x.cpu]), [[10, 50], [11, 0]]);
});

test('system processes are protected', () => {
  for (const n of ['csrss', 'lsass.exe', 'Explorer']) assert.ok(protectedNames.test(n));
  assert.ok(!protectedNames.test('chrome'));
});

test('shortcuts become key codes, and unknown ones are refused', () => {
  assert.deepEqual(parseKeys('Ctrl+Shift+P')?.codes, [0x11, 0x10, 0x50]);
  assert.deepEqual(parseKeys('win+printscreen')?.codes, [0x5b, 0x2c]);
  assert.deepEqual(parseKeys('f12')?.codes, [0x7b]);
  for (const bad of ['', 'ctrl', 'ctrl+', 'p+ctrl', 'ctrl+ctrl+a', 'f25', 'constructor', 'toString+a', 5]) assert.equal(parseKeys(bad), null, String(bad));
});

test('buttons are checked field by field, and a bad one is named', () => {
  for (const lang of ['es', 'en'] as const) assert.deepEqual(readControl(defaultControl(lang)), defaultControl(lang));
  const button = (steps: unknown[], id = 'b') => ({ ...defaultControl('es'), groups: [{ id: 'g', name: 'G', buttons: [{ id, name: 'B', icon: 'bolt', confirm: false, steps }] }] });
  assert.throws(() => readControl(button([{ type: 'wait', seconds: 1 }, { type: 'webhook', method: 'POST', url: 'file:///c:/x', body: '', auth: '' }])), /groups\.0\.buttons\.0\.steps\.1\.url/);
  assert.throws(() => readControl(button([], 'g')), /ids/);
  assert.throws(() => readSteps([{ type: 'constructor' }]), /steps\.0\.type/);
  assert.throws(() => readSteps([{ type: 'url', url: 'C:/Windows' }]), /url/);
  assert.throws(() => readSteps([{ type: 'webhook', method: 'GET', url: 'http://a', body: '', auth: 'x\r\nHost: b' }]), /auth/);
  assert.deepEqual(readSteps([{ type: 'pomodoro', extra: 1 }]), [{ type: 'pomodoro' }]);
});

test('a phone never learns what a button runs', () => {
  const c = defaultControl('es');
  c.groups[0].buttons[0].steps = [{ type: 'webhook', method: 'GET', url: 'http://home', body: '', auth: 'Bearer secret' }];
  assert.ok(!JSON.stringify(forPanel(c.groups)).match(/secret|home|steps/));
});

test('every system has buttons of its own', () => {
  const apps = (...targets: string[]) => targets.map((target) => ({ name: target.replace(/^.*[\\/!]|\.\w+$/g, ''), target }));
  const mac = appsGroup('mac', apps('/Applications/Notes Plus.app', '/System/Applications/Notes.app', '/Applications/Safari.app', '/System/Library/CoreServices/Finder.app', '/Applications/Otra.app'), 'es');
  assert.deepEqual(mac.buttons.map((b) => [b.id, b.name]), [['files', 'Finder'], ['app-safari', 'Safari'], ['app-notes', 'Notas']]);
  const linux = appsGroup('linux', apps('/usr/share/applications/org.gnome.Nautilus.desktop', '/usr/share/applications/firefox_firefox.desktop', '/usr/share/applications/org.gnome.Terminal.desktop', '/usr/share/applications/decode.desktop'), 'en');
  assert.deepEqual(linux.buttons.map((b) => b.id), ['files', 'app-firefox', 'app-terminal']);
  const windows = appsGroup('windows', apps('shell:AppsFolder\\Microsoft.Windows.Explorer', 'shell:AppsFolder\\Chrome', 'shell:AppsFolder\\Microsoft.WindowsNotepad_8wekyb3d8bbwe!App'), 'es');
  assert.deepEqual(windows.buttons.map((b) => b.id), ['app-files', 'app-chrome', 'app-notes']);
  for (const system of systems) {
    const c = defaultControl('es', system), own = groupsOf(c, system)!;
    const next = withGroups(c, system, [appsGroup(system, [], 'es'), ...own]);
    assert.deepEqual(readControl(next), next);
    for (const other of systems) if (other !== system) assert.deepEqual(groupsOf(next, other), groupsOf(c, other));
  }
  assert.throws(() => readControl({ ...defaultControl('es', 'windows'), mac: [{ id: 'a', name: '', buttons: [] }] }), /mac\.0\.name/);
});

test('buttons from before stay with the PC they were made on', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-own-'));
  const old = { groups: [{ id: 'mine', name: 'Mine', buttons: [] }], obs: { enabled: false, port: 4455, password: '' } };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ control: old }));
  const { config } = new Store(dir);
  assert.deepEqual(config.control.groups, old.groups);
  assert.deepEqual(groupsOf(config.control, thisSystem), old.groups);
  assert.equal(config.added.includes('apps'), thisSystem === 'windows');
  assert.ok(!defaults().added.includes('apps'));
  fs.rmSync(dir, { recursive: true, force: true });
});

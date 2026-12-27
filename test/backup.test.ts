import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults } from '../agent/config.ts';
import { makeBackup, readBackup, restoreSteps } from '../shared/backup.ts';
import type { Device } from '../shared/types.ts';

function state() {
  const c = defaults();
  c.control.obs.password = 'obs-secret';
  c.control.groups[0].buttons[0].steps = [{ type: 'webhook', method: 'POST', url: 'https://example.com/hook', body: '', auth: 'Bearer secret' }];
  c.control.mac = [{ id: 'm', name: 'Mac', buttons: [{ id: 'mb', name: 'M', icon: 'bolt', confirm: false, steps: [{ type: 'webhook', method: 'POST', url: 'https://example.com/mac', body: '', auth: 'Bearer secret' }] }] }];
  const devices = [{ id: 'd1', name: 'Tablet', pages: c.pages, theme: 'light' }] as Device[];
  return { ...c, devices };
}

test('a backup carries the design and none of the secrets', () => {
  const s = state();
  const text = JSON.stringify(makeBackup(s, s.profiles.list, s.parcels, 'PC', 1));
  for (const secret of ['obs-secret', 'Bearer secret', s.ai.hookKey, 'feeds', 'keyHash']) assert.ok(!text.includes(secret), secret);
  const b = readBackup(text)!;
  assert.equal(b.pages.length, s.pages.length);
  assert.equal(b.designs[0].id, 'd1');
});

test('restoring keeps the secrets already here, and skips devices that are gone', () => {
  const s = state(), b = readBackup(JSON.stringify(makeBackup(s, s.profiles.list, [], '', 1)))!;
  const control = restoreSteps(b, s).find(([, path]) => path.endsWith('/control'))![2] as typeof s.control;
  assert.equal(control.obs.password, 'obs-secret');
  assert.equal((control.groups[0].buttons[0].steps[0] as any).auth, 'Bearer secret');
  assert.equal((control.mac![0].buttons[0].steps[0] as any).auth, 'Bearer secret');
  assert.ok(!restoreSteps(b, { ...s, devices: [] }).some(([, path]) => path.includes('d1')));
  // On another PC, a secret that was never there stays empty, and a setting it does not know is left out.
  const other = { ...defaults(), devices: [] };
  const there = restoreSteps({ ...b, settings: { ...b.settings, future: 1 } as any }, other);
  assert.equal(((there[1][2] as typeof s.control).groups[0].buttons[0].steps[0] as any).auth, '');
  assert.ok(!('future' in (there[0][2] as object)));
});

test('other files are not taken for a backup', () => {
  for (const text of ['', '{}', '[]', 'null', '{"app":"phone-deck","version":1,"at":1}', '{"app":"other"}']) assert.equal(readBackup(text), null);
});

test('a backup from when there was one list of buttons goes to the system of the PC', () => {
  const s = state(), b = readBackup(JSON.stringify(makeBackup(s, s.profiles.list, [], '', 1)))!;
  delete b.control.mac; delete b.control.linux;
  const sent = (now: object) => restoreSteps(b, { ...s, ...now }).find(([, path]) => path.endsWith('/control'))![2] as typeof s.control;
  assert.deepEqual(sent({ system: 'mac' }).mac!.map((g) => g.id), b.control.groups.map((g) => g.id));
  assert.equal(sent({ system: 'windows' }).mac, undefined);
  // A phone keeps the lists of every system: those buttons were for Windows.
  assert.equal(sent({ system: 'mac', phone: 'Mac' }).mac, undefined);
});

test('a phone keeps the designs of its systems and PCs in the backup', () => {
  const s = state(), page = s.pages[0], pc = 'pc-0123456789ab';
  const design = (id: string, pages: typeof s.pages | null) => ({ id, name: id.startsWith('pc-') ? 'Mi Mac' : '', system: 'mac' as const, pages });
  const phone = { ...s, devices: [], phone: 'PC', designs: [design('windows', null), design('mac', [page]), design(pc, [page])] };
  const b = readBackup(JSON.stringify(makeBackup(phone, s.profiles.list, [], '', 1)))!;
  assert.deepEqual(b.designs.map((d) => d.id), ['mac', pc]);
  const sent = restoreSteps(b, { ...phone, designs: [design('windows', [page]), design('mac', null), design('pc-aaaaaaaaaaaa', [page])] }).filter(([, path]) => path.includes('device='));
  assert.deepEqual(sent.map(([, path, body]) => [path, body === null]), [
    ['/api/admin/pages?device=mac', false], [`/api/admin/pages?device=${pc}&name=Mi%20Mac`, false], ['/api/admin/pages?device=windows', true], ['/api/admin/pages?device=pc-aaaaaaaaaaaa&name=Mi%20Mac', false]]);
  // A PC the backup does not know shows its system's, or everyone's: each one only shows its own design.
  assert.deepEqual(sent.at(-1)![2], b.designs[0].pages);
  // An installed Phone Deck has devices, not systems.
  assert.ok(!restoreSteps(b, { ...s, devices: [] }).some(([, path]) => path.includes('device=')));
});

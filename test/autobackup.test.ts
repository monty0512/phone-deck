import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { AutoBackup } from '../agent/autobackup.ts';
import { Store } from '../agent/config.ts';
import { readBackup } from '../shared/backup.ts';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('the automatic backup is off until asked for, then one file follows every change without secrets', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-')), out = path.join(dir, 'Downloads');
  const store = new Store(path.join(dir, 'home')), b = new AutoBackup(store, out, 30);
  store.save();
  await wait(80);
  assert.equal(fs.existsSync(out), false);

  store.config.control.obs.password = 'not-for-files';
  b.set(true);
  const [name] = fs.readdirSync(out), read = () => readBackup(fs.readFileSync(path.join(out, name), 'utf8'))!;
  assert.equal(read().control.obs.password, '');
  assert.ok(!fs.readFileSync(path.join(out, name), 'utf8').includes('not-for-files'));
  assert.ok(b.state.on && b.state.at > 0 && !b.state.failed);

  store.config.settings.accent = '#123456';
  store.save();
  await wait(100);
  assert.equal(read().settings.accent, '#123456');
  assert.deepEqual(fs.readdirSync(out), [name]);

  // Nothing new: the file is left alone. A change still waiting is written on the way out.
  const { at } = read();
  store.save();
  await wait(80);
  assert.equal(read().at, at);
  store.config.settings.accent = '';
  store.save();
  b.stop();
  assert.equal(read().settings.accent, '');
  assert.equal(new Store(path.join(dir, 'home')).config.autoBackup, true);

  b.set(false);
  store.config.settings.accent = '#654321';
  store.save();
  await wait(80);
  assert.equal(read().settings.accent, '');
  fs.rmSync(dir, { recursive: true });
});

test('a folder that cannot be written is told, not thrown', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-')), file = path.join(dir, 'x');
  fs.writeFileSync(file, '');
  const b = new AutoBackup(new Store(path.join(dir, 'home')), path.join(file, 'in'), 30);
  b.set(true);
  assert.equal(b.state.failed, true);
  fs.rmSync(dir, { recursive: true });
});

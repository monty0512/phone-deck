import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readAutostart, setAutostart, startCommand, startText } from '../agent/background.ts';
import { nodeCommand } from '../agent/claude.ts';

const windows = { skip: process.platform !== 'win32' };

test('the hook command works in bash and in PowerShell when it can', windows, () => {
  assert.equal(nodeCommand('C:\\Users\\ana\\DeskPilot\\node\\node.exe', ''), 'C:/Users/ana/DeskPilot/node/node.exe');
  assert.equal(nodeCommand('C:\\Program Files\\nodejs\\node.exe', `C:\\x${path.delimiter}C:\\Program Files\\nodejs\\`), 'node');
  assert.equal(nodeCommand('C:\\Users\\Ana P\\node.exe', 'C:\\x'), '"C:/Users/Ana P/node.exe"');
});

test('starting with Windows can be turned on and off', windows, async () => {
  const key = 'HKCU\\Software\\DeskPilotUnitTest';
  assert.equal(await readAutostart(key), false);
  assert.match(startCommand('C:\\a b\\node.exe', 'C:\\a b\\main.ts'), /conhost\.exe" --headless "C:\\a b\\node\.exe" "C:\\a b\\main\.ts" --tray$/);
  await setAutostart(true, key);
  assert.equal(await readAutostart(key), true);
  await setAutostart(false, key);
  await setAutostart(false, key);
  assert.equal(await readAutostart(key), false);
  const { execFileSync } = await import('node:child_process');
  execFileSync('reg.exe', ['delete', key, '/f']);
});

test('starting with a Mac or Linux can be turned on and off', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-')), file = path.join(dir, 'a', 'start');
  assert.equal(await readAutostart(file), false);
  await setAutostart(true, file);
  assert.equal(await readAutostart(file), true);
  await setAutostart(false, file);
  await setAutostart(false, file);
  assert.equal(await readAutostart(file), false);
  fs.rmSync(dir, { recursive: true });
});

test('the file that starts it keeps odd paths whole', () => {
  assert.match(startText(true, '/a & b/node', '/x/main.ts'), /<string>\/a &#38; b\/node<\/string><string>\/x\/main\.ts<\/string><string>--tray<\/string>/);
  assert.match(startText(false, '/a b/100%/node', '/x/main.ts'), /^Exec="\/a b\/100%%\/node" "\/x\/main\.ts" --tray$/m);
});

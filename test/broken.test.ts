/** What the PC says badly may cost one widget, never the whole screen. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page, type WidgetType } from '../shared/layout.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const page = (id: string, types: WidgetType[]): Page => ({ id, name: '', fine: true, tablet: [], phone: types.map((type, i) => place(`${id}-${i}`, type, 4, 4)) });

async function drawn(says: Record<string, unknown>, types: WidgetType[]) {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  try {
    pc.says(says); pc.show([page('t', types)]);
    await p.size(800, 360); await p.open(pc.url);
    for (let i = 0; i < 50 && !(await p.run<boolean>("!!document.querySelector('.pager article.cell')")); i++) await p.wait(100);
    await p.wait(1500);
    return { cells: await p.run<number>("document.querySelectorAll('.pager article.cell').length"), broken: await p.run<number>("document.querySelectorAll('.broken').length"), modes: await p.run<number>("document.querySelectorAll('.transport .mode:not([aria-disabled=true])').length"), errors: p.errors };
  } finally { await p.stop(); pc.stop(); }
}

test('a player without shuffle or repeat, as PowerShell once wrote it', { skip, timeout: 60_000 * patience }, async () => {
  const media = { title: 'Luces de la costa', artist: 'Los Faroles', album: '', playing: true, length: 214_000, at: 79_000, seek: true, shuffle: {}, repeat: {}, cover: null, source: 'chrome.exe' };
  assert.deepEqual(await drawn({ media }, ['media', 'vitals']), { cells: 2, broken: 0, modes: 0, errors: [] });
});

test('a widget that fails leaves the others alone', { skip, timeout: 60_000 * patience }, async () => {
  assert.deepEqual(await drawn({ procs: [null] }, ['procs', 'vitals']), { cells: 2, broken: 1, modes: 0, errors: [] });
});

test('PowerShell writes a missing shuffle or repeat as null', { skip: process.platform !== 'win32' && 'needs Windows' }, () => {
  for (const file of ['../android/app/src/main/assets/agent.ps1', '../agent/platform-windows.ts']) {
    const lines = fs.readFileSync(new URL(file, import.meta.url), 'utf8').split(/\r?\n/).map((l) => l.trim().replace(/( }) }$/, '$1')).filter((l) => /^(shuffle|repeat) = \$\(/.test(l)).map((l) => l.replace(/\) }$/, ')'));
    assert.equal(lines.length, 2, file);
    for (const [on, wants] of [['$false', { shuffle: null, repeat: null }], ['$true', { shuffle: true, repeat: 'all' }]] as const) {
      const script = `$info = @{ Controls = @{ IsShuffleEnabled = ${on}; IsRepeatEnabled = ${on} }; IsShuffleActive = $true; AutoRepeatMode = 'List' }\nConvertTo-Json -Compress @{\n${lines.join('\n')}\n}`;
      const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      assert.deepEqual(JSON.parse(out), wants, file);
    }
  }
});

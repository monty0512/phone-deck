/** What the chat apps on the PC announce: which chat an answer goes to, a call that comes in and not being disturbed. Everything here is invented. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { defaultQuiet, isQuiet, quietNow, tomorrow } from '../shared/quiet.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';

test('when nothing should disturb: by hand, playing, in a meeting and at night', () => {
  const q = defaultQuiet(), at = (h: number, m = 0) => new Date(2026, 0, 5, h, m), none = {};
  assert.ok(isQuiet(q)); assert.ok(!isQuiet({ ...q, from: '25:00' })); assert.ok(!isQuiet({ ...q, more: 1 })); assert.ok(!isQuiet({ ...q, until: '3' }));
  assert.equal(quietNow(q, at(23), { game: {}, call: {} }), '');
  assert.equal(quietNow({ ...q, until: -1 }, at(12), none), 'hand'); assert.equal(quietNow({ ...q, until: at(13).getTime() }, at(12), none), 'hand'); assert.equal(quietNow({ ...q, until: at(11).getTime() }, at(12), none), '');
  assert.equal(quietNow({ ...q, game: true }, at(12), { game: {} }), 'game'); assert.equal(quietNow({ ...q, meeting: true }, at(12), { call: {} }), 'meeting');
  const n = { ...q, night: true };
  assert.deepEqual([21, 22, 23, 3, 6, 7, 12].map((h) => quietNow(n, at(h), none)), ['', 'night', 'night', 'night', 'night', '', '']);
  assert.deepEqual([12, 13, 14].map((h) => quietNow({ ...n, from: '13:00', to: '14:00' }, at(h), none)), ['', 'night', '']);
  assert.equal(new Date(tomorrow(at(23), '07:00')).toString(), new Date(2026, 0, 6, 7).toString());
});

test('Windows: an answer goes only to the chat in sight, and the buttons of a call are found and pressed', { skip: process.platform !== 'win32' && 'Windows only', timeout: 90_000 * patience }, () => {
  const file = path.resolve(import.meta.dirname, '..', 'agent', 'native-windows.cs').replaceAll("'", "''");
  const refs = 'System.Drawing, System.Windows.Forms, System.Management, UIAutomationClient, UIAutomationTypes, WindowsBase, PresentationCore, System.Xaml, System.Data';
  const window = `Add-Type -AssemblyName System.Windows.Forms; $f = New-Object Windows.Forms.Form; $f.ShowInTaskbar = $false; $f.StartPosition = 'Manual'; $f.Left = -4000; $i = 0
    foreach ($n in 'Persona Inventada', 'Videollamada entrante') { $l = New-Object Windows.Forms.Label; $l.Text = $n; $l.Width = 200; $l.Top = 30 * $i++; $f.Controls.Add($l) }
    foreach ($n in $env:BUTTONS.Split(',')) { $b = New-Object Windows.Forms.Button; $b.Text = $n; $b.Width = 200; $b.Top = 30 * $i++; $b.Add_Click({ [Console]::Out.WriteLine($this.Text); [Console]::Out.Flush(); $f.Close() }); $f.Controls.Add($b) }
    $f.Add_Shown({ [Console]::Out.WriteLine($f.Handle); [Console]::Out.Flush() }); $t = New-Object Windows.Forms.Timer; $t.Interval = 20000; $t.Add_Tick({ $f.Close() }); $t.Start(); [void]$f.ShowDialog()`;
  const run = `Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, PresentationCore; Add-Type -TypeDefinition ([IO.File]::ReadAllText('${file}')) -ReferencedAssemblies ${refs}
    $c = [DeskPilot.Chat]
    $c::ChatOf('discord', 'Ana (#general, Amigos)'); $c::ChatOf('discord', 'Ana'); $c::ChatOf('slack', 'Luis in #equipo'); $c::ChatOf('teams', 'Luis Rey (Externo)'); "[$($c::AppOf('NVIDIA App'))]"; $c::AppOf('Microsoft Teams (work)')
    $c::Confirms('Chat | Jose Perez | Microsoft Teams', $env:WHO); $c::Confirms('#general | Amigos - Discord', '#general'); $c::Confirms('Chat | Jose Gomez | Microsoft Teams', $env:WHO); $c::Confirms('WhatsApp', 'Ana'); $c::Reply('Correo', '', 'Ana', 'x').result
    function Open-Window($buttons) { $env:BUTTONS = $buttons; $i = New-Object Diagnostics.ProcessStartInfo powershell.exe, ('-NoProfile -STA -EncodedCommand ' + $env:WINDOW); $i.UseShellExecute = $false; $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true; $i.CreateNoWindow = $true; [Diagnostics.Process]::Start($i) }
    $all = [Reflection.BindingFlags]'NonPublic,Static'; $ring = [DeskPilot.Ring]
    foreach ($do in 'answer', 'decline') {
      $p = Open-Window 'Aceptar con video,Aceptar con audio,Rechazar'; $h = [IntPtr][int64]$p.StandardOutput.ReadLine()
      $r = $ring::Read($h, 'WhatsApp'); "$($r.app)|$($r.who)|$($r.video)|$($r.can)"
      $ring.GetField('now', $all).SetValue($null, $r); $ring.GetField('ringing', $all).SetValue($null, $h)
      "$($ring::Act('another', $do))|$($ring::Act($r.id, $do))|$($p.StandardOutput.ReadLine())"; if (-not $p.WaitForExit(3000)) { $p.Kill() }
    }
    # Only one of the two buttons is no call.
    $p = Open-Window 'Aceptar,Mas tarde'; $h = [IntPtr][int64]$p.StandardOutput.ReadLine(); "[$($ring::Read($h, 'WhatsApp'))]"; $p.Kill()`;
  const code = (s: string) => Buffer.from(s, 'utf16le').toString('base64');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', code(run)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, WINDOW: code(window), WHO: 'José Pérez' } }).trim().split(/\r?\n/);
  assert.deepEqual(out, ['#general', 'Ana', '#equipo', 'Luis Rey', '[]', 'teams', 'True', 'True', 'False', 'False', 'gone',
    'WhatsApp|Persona Inventada|True|True', 'gone|ok|Aceptar con audio', 'WhatsApp|Persona Inventada|True|True', 'gone|ok|Rechazar', '[]']);
});

for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`a call that comes in and not being disturbed, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 100 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (process.env.SHOTS) { await p.wait(300); fs.writeFileSync(`${process.env.SHOTS}/${name}-${size[0]}.png`, await p.picture()); } };
  const press = (css: string) => p.run(`document.querySelector(${JSON.stringify(css)}).click()`), rings = () => pc.asked.filter((x) => x.startsWith('POST /api/ring')).map((x) => JSON.parse(x.slice(15)));
  const note = (id: string, text: string) => ({ id, app: 'WhatsApp', who: 'Ana Ruiz', text, time: Date.now(), reply: true });
  const fits = () => p.run<number>("[...document.querySelectorAll('.calling button, .calling b, .pop button, .pop label')].filter(b=>{const r=b.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1||(b.closest('.calling')&&r.bottom>innerHeight+1)}).length");
  try {
    await p.size(...size); await p.open(pc.url); await until("document.querySelector('.panel')");
    const call = (id: string) => pc.says({ ring: { id, app: 'Microsoft Teams', who: 'Ana Ruiz', video: false, can: true } });
    call('r1'); await until("/Ana Ruiz/.test(document.querySelector('.calling b')?.textContent)"); await shot('call'); assert.equal(await fits(), 0);
    await press('[data-act=silence]'); await until("document.querySelector('[data-act=silence]').disabled"); await press('[data-act=answer]'); await until("!document.querySelector('.calling')"); await p.wait(1500);
    assert.deepEqual(rings(), [{ id: 'r1', action: 'silence' }, { id: 'r1', action: 'answer' }]); assert.equal(await p.run("!!document.querySelector('.calling')"), false, 'one already answered does not come back');
    call('r2'); await until("document.querySelector('.calling')"); pc.says({ ring: null }); await until("!document.querySelector('.calling')");
    // Known only by its notice: it is opened on the PC.
    pc.tells('notice', note('n1', 'Llamada de voz entrante')); await until("document.querySelector('.calling [data-act=open]')"); await shot('call-open'); assert.equal(await fits(), 0); assert.equal(await p.run("document.querySelectorAll('.notice').length"), 0);
    await press('[data-act=open]'); await until("!document.querySelector('.calling')"); assert.deepEqual(rings().at(-1), { id: 'n1', action: 'open' });
    // Two quick touches on the X: the second finds the call already closed.
    pc.tells('notice', note('n9', 'Llamada de voz entrante')); await until("document.querySelector('.calling [data-act=close]')"); await p.run("(()=>{const b=document.querySelector('.calling [data-act=close]');b.click();b.click()})()"); await until("!document.querySelector('.calling')"); await p.wait(200); assert.deepEqual(p.errors, []);
    // Not to be disturbed.
    pc.tells('notice', note('n2', 'Hola')); await until("document.querySelector('.notice')");
    await p.run("dispatchEvent(new Event('quiet-open'))"); await until("document.querySelector('[data-span=always]')"); await press('[data-span=always]'); await until("document.querySelector('[data-span=always]').ariaPressed==='true'"); await p.wait(200); await shot('quiet'); assert.equal(await fits(), 0);
    const saved = JSON.parse(pc.asked.filter((x) => x.includes('/api/edit/settings')).at(-1)!.replace(/^\S+ \S+ /, '')).quiet; assert.ok(isQuiet(saved)); assert.equal(saved.until, -1);
    pc.sets({ quiet: saved }); await until("!document.querySelector('.notice')&&document.querySelector('header .moon')"); assert.equal(await p.run("(()=>{const l=[...document.querySelectorAll('header .last > *')].map(e=>e.getBoundingClientRect()).filter(r=>r.width);return l.some((r,i)=>i&&r.left<l[i-1].right-13)||l[0].left<document.querySelector('header .where').getBoundingClientRect().right-13})()"), false, 'the header has room for the moon'); await p.run("document.querySelector('.pop .x, .pop [aria-label=Cerrar]').click()");
    pc.tells('notice', note('n3', 'Otro')); await p.wait(600); assert.equal(await p.run("document.querySelectorAll('.notice').length"), 0);
    call('r3'); await until("document.querySelector('.calling')"); pc.sets({ quiet: { ...saved, calls: false } }); await until("!document.querySelector('.calling')");
    pc.sets({ quiet: { ...defaultQuiet(), night: true } }); pc.says({ ring: null });
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

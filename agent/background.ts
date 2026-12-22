import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { promisify } from 'node:util';
import type { Lang } from '../shared/types.ts';

const run = promisify(execFile);
const system = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
const main = path.join(import.meta.dirname, 'main.ts');

export const runKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const valueName = 'DeskPilot';

/** conhost runs a console program without a window, so nothing flashes on the screen. */
export const startCommand = (node = process.execPath, script = main) => `"${path.join(system, 'conhost.exe')}" --headless "${node}" "${script}" --tray`;

/** On Mac and Linux, the file that the system reads when someone signs in. */
export const startFile = (home = os.homedir()) => (process.platform === 'darwin' ? path.join(home, 'Library', 'LaunchAgents', 'app.deskpilot.plist')
  : path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, '.config'), 'autostart', 'phone-deck.desktop'));
const xml = (s: string) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
/** In a .desktop file these mean something inside quotes, and % always does. */
const quoted = (s: string) => `"${s.replace(/[\\"`$]/g, '\\$&').replaceAll('\\', '\\\\').replaceAll('%', '%%')}"`;
export const startText = (mac: boolean, node = process.execPath, script = main) => (mac
  ? `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>app.deskpilot</string>
<key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(script)}</string><string>--tray</string></array>
<key>RunAtLoad</key><true/>
<key>ProcessType</key><string>Interactive</string>
</dict></plist>
` : `[Desktop Entry]\nType=Application\nName=Phone Deck\nExec=${quoted(node)} ${quoted(script)} --tray\nTerminal=false\nX-GNOME-Autostart-enabled=true\n`);

/** `key` is the registry's on Windows and the file on the others. */
export async function readAutostart(key = process.platform === 'win32' ? runKey : startFile()): Promise<boolean | null> {
  if (process.platform !== 'win32') return fs.existsSync(key);
  try { return (await run(path.join(system, 'reg.exe'), ['query', key, '/v', valueName], { windowsHide: true })).stdout.includes(valueName); } catch { return false; }
}

export async function setAutostart(on: boolean, key = process.platform === 'win32' ? runKey : startFile()): Promise<void> {
  if (process.platform !== 'win32') {
    if (!on) return fs.rmSync(key, { force: true });
    fs.mkdirSync(path.dirname(key), { recursive: true });
    return fs.writeFileSync(key, startText(process.platform === 'darwin'));
  }
  const command = startCommand();
  // Windows ignores longer ones without saying so.
  if (on && command.length > 260) throw new Error('the path is too long');
  if (on) await run(path.join(system, 'reg.exe'), ['add', key, '/v', valueName, '/t', 'REG_SZ', '/d', command, '/f'], { windowsHide: true });
  else if (await readAutostart(key)) await run(path.join(system, 'reg.exe'), ['delete', key, '/v', valueName, '/f'], { windowsHide: true });
}

const texts = {
  es: { open: 'Abrir ajustes', autostart: 'Iniciar con Windows', quit: 'Salir', busy: 'Otro programa ya usa el puerto {port}. Ciérralo y vuelve a abrir Phone Deck.' },
  en: { open: 'Open settings', autostart: 'Start with Windows', quit: 'Quit', busy: 'Another program is already using port {port}. Close it and open Phone Deck again.' },
};
const powershell = (args: string[], env: Record<string, string> = {}) =>
  spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', ...args], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, ...env } });

export interface TrayState { lang: Lang; autostart: boolean }
export type TrayAction = 'open' | 'autostart' | 'quit';

/** The icon by the clock. It closes by itself when Phone Deck does. */
export class Tray {
  private readonly child: ChildProcess;

  constructor(state: TrayState, act: (action: TrayAction) => void) {
    this.child = powershell(['-File', path.join(import.meta.dirname, 'tray.ps1')]);
    this.child.on('error', (e) => console.error(`tray: ${e.message}`));
    this.child.stdin!.on('error', () => {});
    readline.createInterface({ input: this.child.stdout! }).on('line', (line) => {
      if (line === 'open' || line === 'autostart' || line === 'quit') act(line);
    });
    this.update(state);
  }

  update({ lang, autostart }: TrayState): void {
    const { open, autostart: start, quit } = texts[lang];
    this.child.stdin!.write(JSON.stringify({ open, start, quit, autostart }) + '\n');
  }

  close(): void { this.child.stdin!.end(); }
}

/** Without a window there is no other way to say why it could not start. */
export function warnBusy(port: number, lang: Lang): Promise<void> {
  const child = powershell(['-Command', 'Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show($env:DESKPILOT_TEXT, "Phone Deck", "OK", "Warning")'],
    { DESKPILOT_TEXT: texts[lang].busy.replace('{port}', String(port)) });
  return new Promise((resolve) => { child.on('exit', () => resolve()).on('error', () => resolve()); });
}

/** In the background nobody sees the console, so it goes to a file. */
export function logTo(file: string): void {
  try { if (fs.statSync(file).size > 1_000_000) fs.renameSync(file, `${file}.old`); } catch { /* first run */ }
  const write = (...parts: unknown[]) => {
    const text = parts.map((p) => (p instanceof Error ? p.stack : String(p))).join(' ');
    try { fs.appendFileSync(file, `${new Date().toISOString()} ${text}\n`); } catch { /* disk full */ }
  };
  console.log = console.error = write;
  process.on('uncaughtExceptionMonitor', (e) => write(e));
}

/** Speaks to the Phone Deck that is already running. The key is in a file only this user can read. */
export async function tell(dir: string, action: 'alive' | 'quit'): Promise<boolean> {
  try {
    const { port, key } = JSON.parse(fs.readFileSync(path.join(dir, 'hook.json'), 'utf8'));
    const r = await fetch(`http://127.0.0.1:${port}/api/agent/${action}`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(4000) });
    return r.ok;
  } catch { return false; }
}

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { logTo, readAutostart, setAutostart, tell, Tray, warnBusy } from './background.ts';
import { loadCertificate } from './certificate.ts';
import { hooksInstalled, setHooks } from './claude.ts';
import { dataDir, Store } from './config.ts';
import { App } from './server.ts';

const root = path.resolve(import.meta.dirname, '..');
const webDir = path.join(root, 'web', 'dist');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const adminPort = Number(process.env.DESKPILOT_ADMIN_PORT ?? 8765);
const address = `http://127.0.0.1:${adminPort}`;
const has = (flag: string) => process.argv.includes(flag);
const dir = dataDir();
// Started with the system, the PATH is short: where people's own programs (claude, codex, gh) usually are.
const nvm = path.join(os.homedir(), '.nvm/versions/node');
const nodes = process.platform !== 'win32' && fs.existsSync(nvm) ? fs.readdirSync(nvm).map((v) => path.join(nvm, v, 'bin')).reverse() : [];
if (process.platform !== 'win32') process.env.PATH = [process.env.PATH, ...['.local/bin', '.claude/local', '.npm-global/bin', '.volta/bin', '.bun/bin'].map((d) => path.join(os.homedir(), d)), '/opt/homebrew/bin', '/usr/local/bin', ...nodes].filter(Boolean).join(':');

function openSettings() {
  const [cmd, args] = process.platform === 'win32' ? ['explorer.exe', [address]] : process.platform === 'darwin' ? ['open', [address]] : ['xdg-open', [address]];
  spawn(cmd as string, args as string[], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

// Used by the installer: --quit closes the one that is running, --remove also undoes what it changed outside its folder.
if (has('--quit') || has('--remove')) {
  if (await tell(dir, 'quit')) for (let i = 0; i < 50 && (await tell(dir, 'alive')); i++) await new Promise((r) => setTimeout(r, 100));
  if (has('--remove')) {
    await setAutostart(false);
    if (hooksInstalled()) setHooks(false, '');
  }
  process.exit(0);
}

if (!fs.existsSync(path.join(webDir, 'index.html'))) {
  console.error('The interface is not built yet. Run: npm run build');
  process.exit(1);
}

// Opening it twice shows the one that is already running.
if (await tell(dir, 'alive')) {
  console.log(`Phone Deck is already running: ${address}`);
  if (has('--open')) openSettings();
  process.exit(0);
}

const store = new Store(dir);
if (has('--tray')) logTo(path.join(dir, 'deskpilot.log'));

const app = new App({ store, cert: await loadCertificate(dir), webDir, version, adminPort, autostart: await readAutostart(), quit: () => void quit() });
try {
  await app.start();
} catch (e: any) {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`Port ${e.port} is already used by another program.`);
  if (has('--tray') && process.platform === 'win32') await warnBusy(e.port, store.config.settings.lang);
  process.exit(1);
}
void app.addApps().catch((e) => console.error('apps:', e));
console.log(`Phone Deck ${version}\nSettings: ${address}\nPreview:  ${address}/panel`);
if (has('--open')) openSettings();

let tray: Tray | null = null;
if (has('--tray') && process.platform === 'win32') {
  const state = () => ({ lang: store.config.settings.lang, autostart: app.autostart === true });
  tray = new Tray(state(), (action) => {
    if (action === 'open') openSettings();
    else if (action === 'quit') void quit();
    else app.changeAutostart(!app.autostart).catch((e) => { console.error(e); tray?.update(state()); });
  });
  app.onchange = () => tray?.update(state());
}

async function quit() {
  tray?.close();
  await app.stop();
  process.exit(0);
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void quit());

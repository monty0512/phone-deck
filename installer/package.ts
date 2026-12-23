/** Builds release/PhoneDeck-<version>-<system>-<processor>: a .zip on Windows, a .tar.gz on Mac and Linux. Each is made on its own system: npm run package.
 * PHONEDECK_NODE and PHONEDECK_ARCH put in the Node.js of another processor: an Intel Mac makes the one for Apple's. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const at = (...p: string[]) => path.join(root, ...p);
const { version } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));
const arch = process.env.PHONEDECK_ARCH || process.arch, node = process.env.PHONEDECK_NODE || process.execPath;
const win = process.platform === 'win32', mac = process.platform === 'darwin';
if (win && arch !== 'x64') throw new Error('The Windows package is made on 64-bit Intel or AMD');
if (!fs.existsSync(at('web/dist/index.html'))) throw new Error('Run npm run build first');

const name = `PhoneDeck-${version}`, full = `${name}-${win ? 'windows' : mac ? 'mac' : 'linux'}-${arch}`, out = at('release', name), files = path.join(out, 'files'), app = path.join(files, 'app');
fs.rmSync(out, { recursive: true, force: true });
const copy = (from: string, to: string) => fs.cpSync(from, to, { recursive: true });

for (const part of ['agent', 'shared', 'web/dist']) copy(at(part), path.join(app, part));
// The phone app, served by the panel so the phone can download it. Built with: npm run android
const apk = at('android/app/build/outputs/apk/release/app-release.apk');
if (fs.existsSync(apk)) copy(apk, path.join(app, 'web/dist/PhoneDeck.apk'));
else console.warn('No Android app: run npm run android first to include it.');
const { name: id, type } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: id, version, private: true, type }, null, 2));

// Only what the program uses while running; the interface is already built.
const modules = execFileSync(`${win ? 'npm.cmd' : 'npm'} ls --omit=dev --all --parseable`, { cwd: root, shell: true, encoding: 'utf8' }).split(/\r?\n/).filter((p) => p.includes('node_modules'));
for (const m of modules) copy(m, path.join(app, path.relative(root, m)));

// The official Node.js, signed by its makers. Windows would block a program of our own without a signature.
copy(node, path.join(files, 'node', win ? 'node.exe' : 'node'));

const licence = (dir: string) => {
  const file = fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  return file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : `Licence: ${JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).license}`;
};
const inside = ['svelte', '@tabler/icons-svelte'].map((m) => at('node_modules', m));
fs.writeFileSync(path.join(app, 'THIRD-PARTY.txt'), [
  `Node.js ${process.version}\nCopyright Node.js contributors. MIT licence. Full text, with the parts it includes: https://github.com/nodejs/node/blob/${process.version}/LICENSE`,
  ...[...inside, ...modules].map((m) => `${path.relative(at('node_modules'), m).replaceAll('\\', '/')}\n${licence(m)}`),
].join(`\n\n${'-'.repeat(80)}\n\n`));

if (win) {
  // Windows PowerShell reads accents correctly only with a byte order mark.
  for (const script of ['install.ps1', 'uninstall.ps1']) fs.writeFileSync(path.join(files, script), '\uFEFF' + fs.readFileSync(at('installer', script), 'utf8'));
  for (const f of ['Instalar.cmd', 'LEEME.txt']) copy(at('installer', f), path.join(out, f));
  fs.writeFileSync(path.join(out, 'LEEME.txt'), '\uFEFF' + fs.readFileSync(at('installer/LEEME.txt'), 'utf8'));
} else {
  for (const f of ['install.sh', 'uninstall.sh']) { copy(at('installer', f), path.join(out, f)); fs.chmodSync(path.join(out, f), 0o755); }
  copy(at('installer/README-unix.txt'), path.join(out, 'README.txt'));
  // The Mac's own tool makes the app's picture; without it the app keeps a plain one.
  if (mac) try { execFileSync('sips', ['-s', 'format', 'icns', at('agent/deskpilot.ico'), '--out', path.join(files, 'phone-deck.icns')], { stdio: 'ignore' }); } catch { console.warn('No icon for the Mac app.'); }
}

const zip = at('release', `${full}.${win ? 'zip' : 'tar.gz'}`);
fs.rmSync(zip, { force: true });
execFileSync(win ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar', [win ? '-a' : '-z', '-cf', zip, '-C', at('release'), name], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
fs.rmSync(out, { recursive: true, force: true });
console.log(`${zip}\n${(fs.statSync(zip).size / 1048576).toFixed(1)} MB\nSHA-256 ${createHash('sha256').update(fs.readFileSync(zip)).digest('hex')}`);

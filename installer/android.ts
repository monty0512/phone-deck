/** Builds the Android app (android/app/build/outputs/apk/release/app-release.apk) with the Android SDK and a Java 17–21. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defaults } from '../agent/config.ts';
import { workGroup } from '../agent/control.ts';
import { morePages, oldPages, sevenPages } from '../shared/layout.ts';
import { table } from '../shared/actions.ts';
import { basePages } from '../shared/designs.ts';
import { starters, systems } from '../shared/systems.ts';

const dir = path.resolve(import.meta.dirname, '..', 'android');
const sdk = process.env.ANDROID_HOME ?? path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'Android', 'Sdk');
if (!fs.existsSync(path.join(dir, 'local.properties'))) fs.writeFileSync(path.join(dir, 'local.properties'), `sdk.dir=${sdk.replaceAll('\\', '\\\\').replace(':', '\\:')}\n`);
// Gradle 8.13 runs on Java 17 to 21; the newest Java breaks it.
// The app carries the panel itself, for PCs connected by command, and the default design.
const assets = path.join(dir, 'app', 'src', 'main', 'assets');
const dist = path.resolve(import.meta.dirname, '..', 'web', 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Run `npm run build` first: web/dist is missing.');
fs.rmSync(path.join(assets, 'web'), { recursive: true, force: true });
fs.cpSync(dist, path.join(assets, 'web'), { recursive: true, filter: (f) => !f.endsWith('.apk') });
const { settings, pages, control, ai, calendar, profiles } = defaults();
// What the settings page needs to know of the parts a phone does not keep (yet).
const aiForm = { claude: ai.claude, codex: ai.codex, answers: ai.answers, chat: ai.chat, tasks: ai.tasks, github: ai.github, copilotCredits: ai.copilotCredits, hasToken: false, hooks: false };
fs.writeFileSync(path.join(assets, 'defaults.json'), JSON.stringify({ settings, pages, more: morePages(), old: oldPages(), seven: sevenPages(), bases: Object.fromEntries(systems.map((s) => [s, basePages(s)])), control, ai: aiForm, calendar, profiles: profiles.list,
  // The buttons a Mac or a Linux PC starts with; Link.java adds the apps it has.
  starters, actions: Object.fromEntries(systems.map((s) => [s, table(s)])), work: Object.fromEntries((['es', 'en'] as const).map((lang) => [lang, { windows: workGroup(lang, 'windows'), mac: workGroup(lang, 'mac'), linux: workGroup(lang, 'linux') }])) }));
// The PC's PowerShell window uses the same helper for volume, keys and icons as the installed Phone Deck.
fs.copyFileSync(path.resolve(import.meta.dirname, '..', 'agent', 'native-windows.cs'), path.join(assets, 'native.cs'));
fs.copyFileSync(path.resolve(import.meta.dirname, '..', 'agent', 'crew.cs'), path.join(assets, 'crew.cs'));
// Mac and Linux: their Terminal's shell takes these only with plain line ends.
for (const f of ['unix.pl', 'crew.pl', 'mac.js', 'link.sh', 'wait.pl']) fs.writeFileSync(path.join(assets, f), fs.readFileSync(path.resolve(import.meta.dirname, '..', 'agent', f), 'utf8').replaceAll('\r\n', '\n'));
const java = process.env.DESKPILOT_JAVA ?? [path.join(os.homedir(), '.jdks')].flatMap((d) => fs.existsSync(d) ? fs.readdirSync(d).filter((j) => /-(17|21)\./.test(j) && fs.existsSync(path.join(d, j, 'bin'))).map((j) => path.join(d, j)) : [])[0];
const env = java ? { ...process.env, JAVA_HOME: java } : process.env;
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
execFileSync(process.platform === 'win32' ? `"${path.join(dir, gradlew)}"` : gradlew, ['assembleRelease', '--offline', '-q'], { cwd: dir, env, stdio: 'inherit', shell: process.platform === 'win32' });
console.log(path.join(dir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'));

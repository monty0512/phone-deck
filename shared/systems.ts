import type { Button, Control, Group, Lang } from './types.ts';

/** Every system has buttons of its own: the apps and the shortcuts of one do not work on another. */
export type System = 'windows' | 'mac' | 'linux';
export const systems: System[] = ['windows', 'mac', 'linux'];

/** Windows keeps the name the buttons had when there was one list for every PC. */
export const listOf = { windows: 'groups', mac: 'mac', linux: 'linux' } as const;
/** Undefined until the first computer with that system connects. */
export const groupsOf = (c: Control, s: System): Group[] | undefined => c[listOf[s]];
export const withGroups = (c: Control, s: System, groups: Group[]): Control => ({ ...c, [listOf[s]]: groups });
/** The same change in every list there is. */
export const mapGroups = (c: Control, change: (groups: Group[]) => Group[]): Control => {
  const next = { ...c };
  for (const s of systems) { const g = groupsOf(c, s); if (g) next[listOf[s]] = change(g); }
  return next;
};

/** What the first group of a system offers, if it is installed. `match` is tried on the app's target, without minding capitals; `es`, `en`: its name where the system gives only the file's. */
export interface Starter { id: string; match: string; es?: string; en?: string }
const mac = (id: string, file: string, es?: string, en?: string): Starter => ({ id, match: `/${file}\\.app$`, ...(es && { es, en: en ?? file }) });
const linux = (id: string, files: string): Starter => ({ id, match: `/([\\w.-]*[._-])?(${files})\\.desktop$` });
export const starters: Record<System, Starter[]> = {
  windows: [
    { id: 'app-files', match: 'Microsoft\\.Windows\\.Explorer$' }, { id: 'app-chrome', match: '\\\\Chrome$' }, { id: 'app-edge', match: '\\\\MSEdge$' },
    { id: 'app-notes', match: 'WindowsNotepad_|\\\\notepad\\.exe$' }, { id: 'app-spotify', match: 'Spotify' }, { id: 'app-calculator', match: 'WindowsCalculator_' },
    { id: 'app-terminal', match: 'WindowsPowerShell\\\\v1\\.0\\\\powershell\\.exe$' }, { id: 'app-vscode', match: 'VisualStudioCode$' }, { id: 'app-steam', match: '\\\\Steam\\.exe$|Valve\\.Steam' },
    { id: 'app-settings', match: 'windows\\.immersivecontrolpanel_' },
  ],
  // "files" and "capture" are also the ids of those buttons on Windows, so a widget with one of them works on every computer.
  mac: [
    mac('files', 'Finder'), mac('app-safari', 'Safari'), mac('app-chrome', 'Google Chrome'), mac('app-notes', 'Notes', 'Notas'), mac('app-music', 'Music', 'Música'), mac('app-spotify', 'Spotify'),
    mac('app-calculator', 'Calculator', 'Calculadora'), mac('app-terminal', 'Terminal'), mac('app-vscode', 'Visual Studio Code'), mac('app-messages', 'Messages', 'Mensajes'), mac('app-photos', 'Photos', 'Fotos'),
    mac('app-settings', 'System (Settings|Preferences)', 'Ajustes', 'Settings'),
  ],
  linux: [
    linux('files', 'nautilus|dolphin|thunar|nemo|pcmanfm|pcmanfm-qt|caja'), linux('app-firefox', 'firefox|firefox-esr'), linux('app-chrome', 'google-chrome|chrome|chromium|chromium-browser'),
    linux('app-notes', 'gedit|texteditor|kate|kwrite|mousepad|xed|pluma'), linux('app-spotify', 'spotify|client'), linux('app-calculator', 'calculator|kcalc|galculator'),
    linux('app-terminal', 'terminal|console|konsole|ptyxis|xterm'), linux('app-vscode', 'code'), linux('app-steam', 'steam'), linux('app-settings', 'settings|systemsettings|gnome-control-center'),
  ],
};

const appsName = { es: 'Aplicaciones', en: 'Apps' };
/** The first group of a system: the usual apps that this computer has. Link.java does the same on the phone. */
export function appsGroup(system: System, apps: { name: string; target: string }[], lang: Lang): Group {
  const buttons = starters[system].flatMap((s) => {
    const app = apps.find((a) => new RegExp(s.match, 'i').test(a.target));
    return app ? [{ id: s.id, name: (s[lang] ?? app.name).slice(0, 40), icon: 'app', confirm: false, steps: [{ type: 'app' as const, target: app.target, name: app.name.slice(0, 200) }] }] : [];
  });
  return { id: 'apps', name: appsName[lang], buttons };
}

/** A button that opens an app of the PC. */
export const appButton = (id: string, app: { name: string; target: string }): Button => ({ id, name: app.name.trim().slice(0, 40), icon: 'app', confirm: false, steps: [{ type: 'app', target: app.target, name: app.name.slice(0, 200) }] });

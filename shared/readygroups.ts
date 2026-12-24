import type { System } from './systems.ts';
import type { Button, Group, GroupApp, Lang, Step } from './types.ts';

/** Groups that come made: the usual shortcuts of a program, with the programs that bring them to the panel. */
type Keys = string | Step;
/** `keys`: Windows (and Linux, unless it has its own), then the Mac's, where "win" is Command. Left out: that system has no such shortcut. */
interface Ready { es: string; en: string; icon: string; color?: string; keys: { windows?: Keys; mac?: Keys; linux?: Keys } }
interface ReadyGroup { id: ReadyId; es: string; en: string; icon: string; apps: Record<System, [app: string, name: string][]>; buttons: Ready[] }
export type ReadyId = 'browser' | 'vscode' | 'photoshop' | 'calls' | 'documents';

/** The same keys on Windows and Linux; Command on a Mac takes the place of Ctrl. */
const all = (es: string, en: string, icon: string, windows: Keys, mac: Keys | null = windows, linux: Keys | null = windows, color?: string): Ready =>
  ({ es, en, icon, ...(color && { color }), keys: { windows, ...(mac && { mac }), ...(linux && { linux }) } });
const mute: Step = { type: 'audio', target: 'mic', action: 'toggle', volume: 0 };

const list: ReadyGroup[] = [
  {
    id: 'browser', es: 'Navegador', en: 'Browser', icon: 'world',
    apps: {
      windows: [['chrome', 'Google Chrome'], ['msedge', 'Microsoft Edge'], ['firefox', 'Firefox'], ['brave', 'Brave'], ['opera', 'Opera']],
      mac: [['Safari', 'Safari'], ['Google Chrome', 'Google Chrome'], ['Firefox', 'Firefox'], ['Microsoft Edge', 'Microsoft Edge'], ['Brave Browser', 'Brave']],
      linux: [['chrome', 'Google Chrome'], ['chromium', 'Chromium'], ['firefox', 'Firefox'], ['firefox-bin', 'Firefox'], ['brave', 'Brave']],
    },
    buttons: [
      all('Atrás', 'Back', 'arrow-left', 'alt+left', 'win+left', 'alt+left', 'gray'), all('Adelante', 'Forward', 'arrow-right', 'alt+right', 'win+right', 'alt+right', 'gray'),
      all('Recargar', 'Reload', 'refresh', 'ctrl+r', 'win+r'), all('Pestaña nueva', 'New tab', 'plus', 'ctrl+t', 'win+t', 'ctrl+t', 'green'),
      all('Cerrar pestaña', 'Close tab', 'x', 'ctrl+w', 'win+w', 'ctrl+w', 'red'), all('Reabrir', 'Reopen', 'arrow-back-up', 'ctrl+shift+t', 'win+shift+t'),
      all('Siguiente', 'Next tab', 'chevron-right', 'ctrl+tab'), all('Anterior', 'Previous tab', 'chevron-left', 'ctrl+shift+tab'),
      all('Buscar', 'Find', 'search', 'ctrl+f', 'win+f'), all('Dirección', 'Address', 'link', 'ctrl+l'),
      all('Acercar', 'Zoom in', 'zoom-in', 'ctrl+plus', 'win+plus'), all('Alejar', 'Zoom out', 'zoom-out', 'ctrl+-', 'win+-'),
    ],
  },
  {
    id: 'vscode', es: 'VS Code', en: 'VS Code', icon: 'brand-vscode',
    apps: { windows: [['Code', 'Visual Studio Code']], mac: [['Code', 'Visual Studio Code'], ['Visual Studio Code', 'Visual Studio Code']], linux: [['code', 'Visual Studio Code']] },
    buttons: [
      all('Comandos', 'Commands', 'command', 'ctrl+shift+p', 'win+shift+p', 'ctrl+shift+p', 'blue'), all('Abrir archivo', 'Open file', 'file', 'ctrl+p', 'win+p'),
      all('Guardar', 'Save', 'device-floppy', 'ctrl+s', 'win+s', 'ctrl+s', 'green'), all('Buscar en todo', 'Search all', 'search', 'ctrl+shift+f', 'win+shift+f'),
      all('Panel y terminal', 'Panel', 'terminal-2', 'ctrl+j', 'win+j', 'ctrl+j', 'black'), all('Barra lateral', 'Side bar', 'layout-sidebar', 'ctrl+b', 'win+b'),
      all('Dar formato', 'Format', 'code', 'shift+alt+f', 'shift+alt+f', 'ctrl+shift+i'), all('Renombrar', 'Rename', 'cursor-text', 'f2'),
      all('Ir a definición', 'Definition', 'target-arrow', 'f12'), all('Ejecutar', 'Run', 'player-play', 'f5', null, 'f5', 'orange'),
      all('Deshacer', 'Undo', 'arrow-back-up', 'ctrl+z', 'win+z', 'ctrl+z', 'gray'),
    ],
  },
  {
    id: 'photoshop', es: 'Photoshop', en: 'Photoshop', icon: 'brush',
    apps: { windows: [['Photoshop', 'Photoshop']], mac: [['Adobe Photoshop 2026', 'Photoshop 2026'], ['Adobe Photoshop 2025', 'Photoshop 2025'], ['Adobe Photoshop 2024', 'Photoshop 2024']], linux: [] },
    buttons: [
      all('Mover', 'Move', 'arrows-move', 'v', 'v', null), all('Pincel', 'Brush', 'brush', 'b', 'b', null), all('Borrador', 'Eraser', 'eraser', 'e', 'e', null),
      all('Deshacer', 'Undo', 'arrow-back-up', 'ctrl+z', 'win+z', null, 'gray'), all('Rehacer', 'Redo', 'arrow-forward-up', 'ctrl+shift+z', 'win+shift+z', null, 'gray'),
      all('Capa nueva', 'New layer', 'plus', 'ctrl+shift+n', 'win+shift+n', null, 'green'), all('Duplicar capa', 'Duplicate', 'copy', 'ctrl+j', 'win+j', null),
      all('Transformar', 'Transform', 'crop', 'ctrl+t', 'win+t', null), all('Deseleccionar', 'Deselect', 'x', 'ctrl+d', 'ctrl+d', null),
      all('Ajustar vista', 'Fit view', 'zoom-in', 'ctrl+0', 'win+0', null), all('Guardar', 'Save', 'device-floppy', 'ctrl+s', 'win+s', null, 'blue'),
    ],
  },
  {
    id: 'calls', es: 'Videollamadas', en: 'Video calls', icon: 'video',
    apps: {
      windows: [['Zoom', 'Zoom'], ['ms-teams', 'Microsoft Teams']], mac: [['zoom.us', 'Zoom'], ['Microsoft Teams', 'Microsoft Teams'], ['MSTeams', 'Microsoft Teams']],
      linux: [['zoom', 'Zoom'], ['teams-for-linux', 'Microsoft Teams']],
    },
    buttons: [
      { es: 'Micrófono de la PC', en: 'PC microphone', icon: 'microphone', color: 'red', keys: { windows: mute, mac: mute, linux: mute } },
      all('Meet: micrófono', 'Meet: mic', 'microphone', 'ctrl+d', 'ctrl+d', 'ctrl+d', 'green'), all('Meet: cámara', 'Meet: camera', 'camera', 'ctrl+e', 'ctrl+e', 'ctrl+e', 'green'),
      all('Meet: mano', 'Meet: hand', 'hand-stop', 'ctrl+alt+h', 'ctrl+win+h', 'ctrl+alt+h', 'green'),
      all('Zoom: micrófono', 'Zoom: mic', 'microphone', 'alt+a', 'win+shift+a', 'alt+a', 'blue'), all('Zoom: cámara', 'Zoom: camera', 'camera', 'alt+v', 'win+shift+v', 'alt+v', 'blue'),
      all('Zoom: mano', 'Zoom: hand', 'hand-stop', 'alt+y', 'alt+y', 'alt+y', 'blue'),
      all('Teams: micrófono', 'Teams: mic', 'microphone', 'ctrl+shift+m', 'win+shift+m', 'ctrl+shift+m', 'indigo'), all('Teams: cámara', 'Teams: camera', 'camera', 'ctrl+shift+o', 'win+shift+o', 'ctrl+shift+o', 'indigo'),
      all('Teams: mano', 'Teams: hand', 'hand-stop', 'ctrl+shift+k', 'win+shift+k', 'ctrl+shift+k', 'indigo'),
    ],
  },
  {
    // Word's letters change with its language (Ctrl+S underlines in the Spanish one), so these are the keys that are the same in all of them.
    id: 'documents', es: 'Documentos', en: 'Documents', icon: 'notes',
    apps: {
      windows: [['WINWORD', 'Word'], ['EXCEL', 'Excel'], ['POWERPNT', 'PowerPoint'], ['soffice.bin', 'LibreOffice']],
      mac: [['Microsoft Word', 'Word'], ['Microsoft Excel', 'Excel'], ['Microsoft PowerPoint', 'PowerPoint'], ['Pages', 'Pages'], ['Numbers', 'Numbers']],
      linux: [['soffice.bin', 'LibreOffice']],
    },
    buttons: [
      all('Guardar', 'Save', 'device-floppy', 'shift+f12', 'win+s', 'ctrl+s', 'green'), all('Copiar', 'Copy', 'copy', 'ctrl+c', 'win+c'), all('Cortar', 'Cut', 'cut', 'ctrl+x', 'win+x'),
      all('Pegar', 'Paste', 'clipboard', 'ctrl+v', 'win+v'), all('Deshacer', 'Undo', 'arrow-back-up', 'ctrl+z', 'win+z', 'ctrl+z', 'gray'),
      all('Rehacer', 'Redo', 'arrow-forward-up', 'ctrl+y', 'shift+win+z', 'ctrl+y', 'gray'), all('Ortografía', 'Spelling', 'checks', 'f7'),
      all('Salto de página', 'Page break', 'page-break', 'ctrl+enter', 'win+enter'), all('Imprimir', 'Print', 'printer', 'ctrl+p', 'win+p', 'ctrl+p', 'blue'),
    ],
  },
];

/** The ready groups that system has something for. */
export const readyFor = (system: System): { id: ReadyId; es: string; en: string; icon: string }[] => list.filter((g) => g.buttons.some((b) => b.keys[system])).map(({ id, es, en, icon }) => ({ id, es, en, icon }));

/** The buttons of one of them, by their place in it (`n`), which stays the same on every system. */
export const readyParts = (which: ReadyId, system: System): { n: number; es: string; en: string; icon: string; color?: string; step: Step }[] =>
  list.find((x) => x.id === which)!.buttons.flatMap(({ es, en, icon, color, keys }, n) => { const k = keys[system]; return k ? [{ n, es, en, icon, ...(color && { color }), step: typeof k === 'string' ? { type: 'keys' as const, keys: k } : k }] : []; });

/** One of them as a group of that system; `newId` gives each button an id of its own, so it can be added twice. */
export function readyGroup(which: ReadyId, system: System, lang: Lang, newId: () => string): Group {
  const g = list.find((x) => x.id === which)!;
  const apps: GroupApp[] = g.apps[system].map(([app, name]) => ({ app, name }));
  return {
    id: newId(), name: g[lang], ...(apps.length && { apps }),
    buttons: g.buttons.flatMap((b): Button[] => {
      const k = b.keys[system];
      return k ? [{ id: newId(), name: b[lang], icon: b.icon, ...(b.color && { color: b.color }), confirm: false, steps: [typeof k === 'string' ? { type: 'keys', keys: k } : k] }] : [];
    }),
  };
}

const names: Record<System, Record<string, string>> = {
  windows: { ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', win: 'Win' }, linux: { ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', win: 'Super' }, mac: { ctrl: '⌃', shift: '⇧', alt: '⌥', win: '⌘' },
};
const signs: Record<string, string> = { left: '←', right: '→', up: '↑', down: '↓', plus: '+', '-': '−', enter: 'Enter', tab: 'Tab' };
/** A shortcut as that system's own menus write it. */
export function readKeys(keys: string, system: System): string {
  const parts = keys.split('+'), key = parts.pop()!;
  // On a Mac, Ctrl with a letter is sent as Command (agent/unix.pl).
  const mods = system === 'mac' && /^[a-z0-9]$/.test(key) && !parts.includes('win') ? parts.map((p) => (p === 'ctrl' ? 'win' : p)) : parts;
  return [...mods.map((p) => names[system][p]), signs[key] ?? key.toUpperCase()].join(system === 'mac' ? '' : ' + ');
}

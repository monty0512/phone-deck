import { readyFor, readyGroup, readyParts, type ReadyId } from './readygroups.ts';
import { systems, type System } from './systems.ts';
import type { GroupApp, Lang, Step } from './types.ts';

/**
 * What the button gallery offers besides the PC's own apps. A phone sends only the id of one of these: what it does is
 * written here, so a phone cannot make a button run anything of its own. Only the PC's settings page can.
 */
export type ActionSection = 'sound' | 'pc' | 'keys' | 'webs';
export interface Action { id: string; section: ActionSection | ReadyId; es: string; en: string; icon: string; color?: string; /** Other words people look for it with. */ words: string; confirm?: boolean; steps: Partial<Record<System, Step>> }

type Act = [id: string, es: string, en: string, icon: string, color: string, words: string];
const every = (section: ActionSection, [id, es, en, icon, color, words]: Act, step: Step, confirm = false): Action =>
  ({ id, section, es, en, icon, color, words, ...(confirm && { confirm }), steps: Object.fromEntries(systems.map((s) => [s, step])) });
/** null: that system has no such shortcut. */
const press = (section: ActionSection, [id, es, en, icon, color, words]: Act, windows: string | null, mac: string | null, linux: string | null = windows): Action =>
  ({ id, section, es, en, icon, color, words, steps: Object.fromEntries(Object.entries({ windows, mac, linux }).filter(([, k]) => k).map(([s, keys]) => [s, { type: 'keys', keys }])) as Action['steps'] });
const on = (section: ActionSection, [id, es, en, icon, color, words]: Act, step: Step, ...only: System[]): Action =>
  ({ id, section, es, en, icon, color, words, steps: Object.fromEntries(only.map((s) => [s, step])) });
const level = (n: number): Action => every('sound', [`volume-${n}`, `Volumen ${n} %`, `Volume ${n}%`, 'volume', 'blue', 'sonido audio subir bajar sound'], { type: 'audio', target: 'master', action: 'set', volume: n });
const light = (n: number): Action => on('pc', [`light-${n}`, `Brillo ${n} %`, `Brightness ${n}%`, 'sun', 'yellow', 'pantalla luz monitor screen light'], { type: 'brightness', value: n }, 'windows', 'linux');
const web = (id: string, name: string, icon: string, color: string, url: string, words = '', en = name): Action => every('webs', [id, name, en, icon, color, `pagina sitio internet site ${words}`], { type: 'url', url });

export const actions: Action[] = [
  every('sound', ['mic', 'Micrófono', 'Microphone', 'microphone', 'red', 'silenciar mutear mute mudo callar mic'], { type: 'audio', target: 'mic', action: 'toggle', volume: 0 }),
  every('sound', ['mute', 'Silenciar', 'Mute', 'volume-off', 'orange', 'silencio mudo mutear sonido audio volumen sound'], { type: 'audio', target: 'master', action: 'toggle', volume: 0 }),
  every('sound', ['play', 'Reproducir o pausar', 'Play or pause', 'player-play', 'green', 'musica cancion video pausa music song'], { type: 'media', action: 'toggle' }),
  every('sound', ['next', 'Siguiente canción', 'Next song', 'player-skip-forward', 'green', 'musica saltar adelante music skip'], { type: 'media', action: 'next' }),
  every('sound', ['previous', 'Canción anterior', 'Previous song', 'player-skip-back', 'green', 'musica atras volver music back'], { type: 'media', action: 'previous' }),
  level(20), level(50), level(80),

  press('pc', ['shot', 'Captura', 'Screenshot', 'screenshot', 'purple', 'pantallazo foto pantalla screen capture print'], 'win+printscreen', 'shift+win+3', 'printscreen'),
  press('pc', ['cutout', 'Capturar un recorte', 'Capture an area', 'crop', 'purple', 'captura pantallazo recorte seleccion snip screenshot'], 'win+shift+s', 'shift+win+4', 'shift+printscreen'),
  every('pc', ['lock', 'Bloquear', 'Lock', 'lock', 'red', 'cerrar sesion seguridad candado security'], { type: 'system', action: 'lock' }),
  every('pc', ['suspend', 'Suspender', 'Sleep', 'moon', 'indigo', 'dormir reposo descansar suspend'], { type: 'system', action: 'suspend' }, true),
  every('pc', ['shutdown', 'Apagar la PC', 'Shut down', 'power', 'red', 'cerrar apagado turn off power'], { type: 'system', action: 'shutdown' }, true),
  press('pc', ['desktop', 'Ver el escritorio', 'Show desktop', 'device-desktop', 'blue', 'minimizar todo ventanas minimize windows'], 'win+d', 'f11', 'win+d'),
  press('pc', ['files', 'Archivos', 'Files', 'folder', 'yellow', 'explorador carpetas documentos explorer folders'], 'win+e', null, null),
  press('pc', ['tasks', 'Administrador de tareas', 'Task manager', 'activity', 'teal', 'procesos cerrar forzar rendimiento processes force quit'], 'ctrl+shift+esc', 'alt+win+esc', null),
  press('pc', ['settings', 'Configuración', 'Settings', 'settings', 'gray', 'ajustes panel de control opciones options'], 'win+i', 'win+,', null),
  light(20), light(60), light(100),
  on('pc', ['screens-both', 'Usar las dos pantallas', 'Use both screens', 'screen-share', 'teal', 'extender monitor segunda extend display'], { type: 'display', mode: 'extend' }, 'windows'),
  on('pc', ['screens-one', 'Solo la principal', 'Main screen only', 'device-desktop', 'teal', 'pantalla monitor una display'], { type: 'display', mode: 'internal' }, 'windows'),
  on('pc', ['screens-same', 'Duplicar pantalla', 'Mirror screens', 'copy', 'teal', 'monitor espejo clonar clone display'], { type: 'display', mode: 'clone' }, 'windows'),
  every('pc', ['pomodoro', 'Pomodoro', 'Pomodoro', 'hourglass', 'red', 'concentracion temporizador reloj estudiar focus timer'], { type: 'pomodoro' }),
  every('pc', ['record', 'Grabar con OBS', 'Record with OBS', 'player-record', 'red', 'video pantalla grabacion recording screen'], { type: 'obs', action: 'record', scene: '' }),

  press('keys', ['copy', 'Copiar', 'Copy', 'copy', 'blue', 'portapapeles clipboard'], 'ctrl+c', 'win+c'),
  press('keys', ['paste', 'Pegar', 'Paste', 'clipboard', 'blue', 'portapapeles clipboard'], 'ctrl+v', 'win+v'),
  press('keys', ['cut', 'Cortar', 'Cut', 'cut', 'blue', 'mover portapapeles'], 'ctrl+x', 'win+x'),
  press('keys', ['undo', 'Deshacer', 'Undo', 'arrow-back-up', 'gray', 'atras volver error back'], 'ctrl+z', 'win+z'),
  press('keys', ['redo', 'Rehacer', 'Redo', 'arrow-forward-up', 'gray', 'adelante repetir'], 'ctrl+y', 'shift+win+z', 'ctrl+shift+z'),
  press('keys', ['save', 'Guardar', 'Save', 'device-floppy', 'green', 'grabar archivo file'], 'ctrl+s', 'win+s'),
  press('keys', ['all', 'Seleccionar todo', 'Select all', 'select-all', 'blue', 'marcar'], 'ctrl+a', 'win+a'),
  press('keys', ['find', 'Buscar en la página', 'Find on page', 'search', 'orange', 'encontrar texto search text'], 'ctrl+f', 'win+f'),
  press('keys', ['clips', 'Historial de copiado', 'Clipboard history', 'history', 'blue', 'portapapeles pegar copiar paste'], 'win+v', null, null),
  press('keys', ['emoji', 'Emojis', 'Emoji', 'mood-smile', 'yellow', 'caritas simbolos smileys symbols'], 'win+.', 'ctrl+win+space', null),
  press('keys', ['dictate', 'Dictar', 'Dictate', 'microphone', 'pink', 'voz hablar escribir voice typing'], 'win+h', null, null),
  press('keys', ['switch', 'Cambiar de ventana', 'Switch window', 'switch-horizontal', 'indigo', 'alternar apps programa alt tab'], 'alt+tab', 'win+tab'),
  press('keys', ['close', 'Cerrar ventana', 'Close window', 'x', 'red', 'salir programa quit'], 'alt+f4', 'win+q'),
  press('keys', ['minimize', 'Minimizar', 'Minimize', 'window-minimize', 'gray', 'ventana esconder hide window'], 'win+down', 'win+m', null),
  press('keys', ['maximize', 'Agrandar ventana', 'Maximize', 'arrows-maximize', 'gray', 'ventana completa window'], 'win+up', null, 'win+up'),
  press('keys', ['left', 'Ventana a la izquierda', 'Window to the left', 'layout-sidebar', 'indigo', 'dividir mitad lado snap half'], 'win+left', null, 'win+left'),
  press('keys', ['right', 'Ventana a la derecha', 'Window to the right', 'layout-sidebar-right', 'indigo', 'dividir mitad lado snap half'], 'win+right', null, 'win+right'),
  press('keys', ['full', 'Pantalla completa', 'Full screen', 'arrows-maximize', 'purple', 'video navegador fullscreen'], 'f11', 'ctrl+win+f'),
  press('keys', ['print', 'Imprimir', 'Print', 'printer', 'teal', 'papel impresora pdf'], 'ctrl+p', 'win+p'),

  web('youtube', 'YouTube', 'brand-youtube', 'red', 'https://www.youtube.com', 'videos musica'), web('gmail', 'Gmail', 'brand-gmail', 'red', 'https://mail.google.com', 'correo email mail'),
  web('whatsapp', 'WhatsApp', 'brand-whatsapp', 'green', 'https://web.whatsapp.com', 'mensajes chat messages'), web('google', 'Google', 'brand-google', 'blue', 'https://www.google.com', 'buscar search'),
  web('claude', 'Claude', 'robot', 'orange', 'https://claude.ai', 'ia ai inteligencia asistente'), web('chatgpt', 'ChatGPT', 'brand-openai', 'teal', 'https://chatgpt.com', 'ia ai inteligencia asistente'),
  web('netflix', 'Netflix', 'brand-netflix', 'black', 'https://www.netflix.com', 'peliculas series movies'), web('calendar', 'Google Calendar', 'calendar', 'blue', 'https://calendar.google.com', 'agenda calendario reuniones'),
  web('drive', 'Google Drive', 'brand-google-drive', 'green', 'https://drive.google.com', 'archivos nube files cloud'), web('maps', 'Google Maps', 'brand-google-maps', 'green', 'https://maps.google.com', 'mapas mapa ruta'),
  web('translate', 'Traductor', 'language', 'indigo', 'https://translate.google.com', 'traducir idiomas translate', 'Translator'), web('spotifyweb', 'Spotify Web', 'brand-spotify', 'green', 'https://open.spotify.com', 'musica music'),
  web('twitch', 'Twitch', 'brand-twitch', 'purple', 'https://www.twitch.tv', 'streams directos juegos games'), web('x', 'X', 'brand-x', 'black', 'https://x.com', 'twitter'),
  web('instagram', 'Instagram', 'brand-instagram', 'pink', 'https://www.instagram.com', 'fotos photos'), web('facebook', 'Facebook', 'brand-facebook', 'blue', 'https://www.facebook.com', 'amigos social'),
  web('reddit', 'Reddit', 'brand-reddit', 'orange', 'https://www.reddit.com', 'foros'), web('linkedin', 'LinkedIn', 'brand-linkedin', 'blue', 'https://www.linkedin.com', 'trabajo empleo jobs'),
  web('github', 'GitHub', 'brand-github', 'black', 'https://github.com', 'codigo code'), web('notion', 'Notion', 'brand-notion', 'black', 'https://www.notion.so', 'notas notes'),
  web('figma', 'Figma', 'brand-figma', 'purple', 'https://www.figma.com', 'diseño design'), web('amazon', 'Amazon', 'brand-amazon', 'orange', 'https://www.amazon.com', 'compras tienda shopping'),
];

/** What a new button is made from. `target`: one of the PC's installed apps. */
export type From = { action: string } | { target: string } | { url: string } | { copy: string };
/** Something the gallery shows. `key` says what it is, so the same thing is not added twice. */
export interface Offer { key: string; name: string; icon: string; color?: string; words: string; confirm: boolean; from: From }

const offer = (id: string, name: string, icon: string, color: string | undefined, words: string, confirm = false): Offer => ({ key: `a:${id}`, name, icon, ...(color && { color }), words, confirm, from: { action: id } });
export const offers = (section: ActionSection, system: System, lang: Lang): Offer[] =>
  actions.filter((a) => a.section === section && a.steps[system]).map((a) => offer(a.id, a[lang], a.icon, a.color, `${a.es} ${a.en} ${a.words}`, a.confirm));
/** The buttons of a group that comes made, each on its own. */
export const readyOffers = (which: ReadyId, system: System, lang: Lang): Offer[] =>
  readyParts(which, system).map((p) => offer(`${which}.${p.n}`, p[lang], p.icon, p.color, `${p.es} ${p.en}`));
/** The site a button opens, when that is all it does. */
export const siteOf = (steps: Step[]): string => { const s = steps.length === 1 ? steps[0] : null; return s?.type === 'url' && /^https?:\/\//i.test(s.url) && URL.canParse(s.url) ? new URL(s.url).host : ''; };
export const stepOf = (id: string, system: System): Step | null => table(system).steps[id] ?? null;

/** Everything a phone may ask for by its id on that system. The Android app gets it as part of its defaults.json. */
export interface ActionTable { steps: Record<string, Step>; /** The programs that bring each ready group to the panel. */ ready: Partial<Record<ReadyId, GroupApp[]>> }
const kept: Partial<Record<System, ActionTable>> = {};
export function table(system: System): ActionTable {
  return kept[system] ??= {
    steps: Object.fromEntries([...actions.flatMap((a) => (a.steps[system] ? [[a.id, a.steps[system]]] : [])), ...readyFor(system).flatMap((g) => readyParts(g.id, system).map((p) => [`${g.id}.${p.n}`, p.step]))]),
    ready: Object.fromEntries(readyFor(system).map((g) => [g.id, readyGroup(g.id, system, 'en', () => 'x').apps ?? []])),
  };
}

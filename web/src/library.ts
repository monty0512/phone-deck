import AppWindow from '@tabler/icons-svelte/icons/app-window';
import Ball from '@tabler/icons-svelte/icons/ball-football';
import Bars from '@tabler/icons-svelte/icons/chart-bar';
import Bolt from '@tabler/icons-svelte/icons/bolt';
import Bubble from '@tabler/icons-svelte/icons/message-circle';
import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
import Camera from '@tabler/icons-svelte/icons/camera';
import Cards from '@tabler/icons-svelte/icons/cards';
import Chart from '@tabler/icons-svelte/icons/chart-line';
import ChartLine from '@tabler/icons-svelte/icons/chart-line';
import Checklist from '@tabler/icons-svelte/icons/checklist';
import Claude from '@tabler/icons-svelte/icons/sparkles';
import ClipboardIcon from '@tabler/icons-svelte/icons/clipboard';
import Clock from '@tabler/icons-svelte/icons/clock';
import ClockPower from '@tabler/icons-svelte/icons/clock-stop';
import Cloud from '@tabler/icons-svelte/icons/cloud';
import Codex from '@tabler/icons-svelte/icons/brand-openai';
import Copilot from '@tabler/icons-svelte/icons/brand-github-copilot';
import Cpu from '@tabler/icons-svelte/icons/cpu';
import Desktop from '@tabler/icons-svelte/icons/device-desktop';
import Devices from '@tabler/icons-svelte/icons/devices';
import DiscordIcon from '@tabler/icons-svelte/icons/brand-discord';
import FileUpload from '@tabler/icons-svelte/icons/file-upload';
import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
import Gauge from '@tabler/icons-svelte/icons/gauge';
import Gear from '@tabler/icons-svelte/icons/settings';
import Github from '@tabler/icons-svelte/icons/brand-github';
import Grid from '@tabler/icons-svelte/icons/layout-grid';
import Heartbeat from '@tabler/icons-svelte/icons/heartbeat';
import HomeIcon from '@tabler/icons-svelte/icons/home';
import Language from '@tabler/icons-svelte/icons/language';
import List from '@tabler/icons-svelte/icons/list';
import LyricsIcon from '@tabler/icons-svelte/icons/microphone-2';
import MeetingIcon from '@tabler/icons-svelte/icons/video';
import Memory from '@tabler/icons-svelte/icons/database';
import Music from '@tabler/icons-svelte/icons/music';
import Network from '@tabler/icons-svelte/icons/network';
import NewsIcon from '@tabler/icons-svelte/icons/news';
import Note from '@tabler/icons-svelte/icons/note';
import Package from '@tabler/icons-svelte/icons/package';
import PhotoIcon from '@tabler/icons-svelte/icons/photo';
import Ping from '@tabler/icons-svelte/icons/activity';
import Server from '@tabler/icons-svelte/icons/server';
import Sliders from '@tabler/icons-svelte/icons/adjustments-horizontal';
import Square from '@tabler/icons-svelte/icons/square-rounded';
import StackIcon from '@tabler/icons-svelte/icons/stack-2';
import Sun from '@tabler/icons-svelte/icons/brightness-half';
import Terminal from '@tabler/icons-svelte/icons/terminal-2';
import Timer from '@tabler/icons-svelte/icons/clock-play';
import Twitch from '@tabler/icons-svelte/icons/brand-twitch';
import Video from '@tabler/icons-svelte/icons/video';
import Wave from '@tabler/icons-svelte/icons/wave-sine';
import Star from '@tabler/icons-svelte/icons/sparkles-2';
import Next from '@tabler/icons-svelte/icons/calendar-time';
import Player from '@tabler/icons-svelte/icons/playlist';
import Vitals from '@tabler/icons-svelte/icons/activity-heartbeat';
import KnobIcon from '@tabler/icons-svelte/icons/rotate-dot';
import Volume from '@tabler/icons-svelte/icons/volume';
import Headphones from '@tabler/icons-svelte/icons/headphones';
import Temperature from '@tabler/icons-svelte/icons/temperature';
import Mic from '@tabler/icons-svelte/icons/microphone';
import Lock from '@tabler/icons-svelte/icons/lock';
import { houseReady } from '../../shared/house.ts';
import HouseIcon from '@tabler/icons-svelte/icons/smart-home';
import Tune from '@tabler/icons-svelte/icons/settings-2';
import { allPages, columns, place, type Form, type Placed, type WidgetType } from '../../shared/layout.ts';
import type { Key, T } from './i18n.ts';
import { minis, onlyMini } from './minis.ts';

/** Every widget there is, once, by what it is for. Both editors offer them. */
export type Section = 'music' | 'pc' | 'day' | 'games' | 'ai' | 'work' | 'control';
export const library: [Section, [WidgetType, Key, typeof Clock][]][] = [
  ['music', [['media', 'w_media', Music], ['player', 'w_player', Player], ['lyrics', 'w_lyrics', LyricsIcon], ['visualizer', 'w_visualizer', Wave], ['volume', 'volume', Volume], ['knob', 'w_knob', KnobIcon], ['output', 'output', Headphones], ['mixer', 'mixer', Sliders]]],
  ['pc', [['vitals', 'w_vitals', Vitals], ['cpu', 'cpu', Cpu], ['gpu', 'gpu', Desktop], ['mem', 'memory', Memory], ['temp', 'miniTemp', Temperature], ['net', 'network', Network], ['ping', 'ping', Ping], ['disk', 'disk', Server], ['speed', 'w_speed', Gauge], ['screens', 'screens', Sun],
    ['cpuChart', 'w_cpuChart', Chart], ['gpuChart', 'w_gpuChart', Chart], ['memDetail', 'w_memDetail', Memory], ['netChart', 'w_netChart', Chart], ['disks', 'disks', Server], ['procs', 'w_procs', List], ['tasks', 'w_tasks', AppWindow], ['machine', 'machine', Desktop], ['computers', 'w_computers', Devices], ['timer', 'shutdownTimer', ClockPower], ['status', 'w_status', Heartbeat]]],
  ['day', [['now', 'w_now', Star], ['clock', 'w_clock', Clock], ['weather', 'weather', Cloud], ['calendar', 'w_calendar', CalendarIcon], ['glance', 'w_glance', Next], ['news', 'w_news', NewsIcon], ['sports', 'w_sports', Ball], ['parcels', 'w_parcels', Package], ['market', 'w_market', ChartLine], ['pomodoro', 'pomodoro', Timer], ['frame', 'w_frame', PhotoIcon], ...(houseReady ? [['house', 'w_house', HouseIcon] as [WidgetType, Key, typeof Clock]] : []), ['home', 'w_home', HomeIcon]]],
  ['games', [['game', 'w_game', Gamepad], ['games', 'w_games', Cards], ['chat', 'w_chat', Twitch]]],
  ['ai', [['claude', 'ai', Claude], ['agents', 'agents', Terminal], ['ask', 'ask', Bubble], ['usage', 'claudeUsage', Bars], ['copilot', 'ai', Copilot], ['codex', 'ai', Codex], ['github', 'ai', Github]]],
  ['work', [['meeting', 'w_meeting', MeetingIcon], ['mic', 'mic', Mic], ['discord', 'w_call', DiscordIcon], ['obs', 'recording', Video], ['windows', 'windows', AppWindow], ['notes', 'notes', Checklist], ['note', 'note', Note], ['clipboard', 'clipboard', ClipboardIcon], ['files', 'sendFiles', FileUpload], ['translator', 'w_translator', Language]]],
  ['control', [['button', 'w_button', Square], ['buttons', 'w_buttons', Grid], ['capture', 'w_capture', Camera], ['lock', 'lock', Lock], ['profiles', 'profiles', Bolt], ['system', 'systemMedia', Gear], ['stack', 'w_stack', StackIcon], ['config', 'w_config', Tune]]],
];
/** What people may type for each, besides its name, in both languages. */
const words: Partial<Record<WidgetType, string>> = {
  media: 'musica song cancion spotify player reproductor pausa', player: 'musica music letra lyrics caratula cover', lyrics: 'musica letra words cancion', visualizer: 'musica ecualizador equalizer ondas sonido espectro', volume: 'sonido audio silenciar mute sound', output: 'sonido auriculares altavoces headphones speakers audio', mixer: 'sonido volumen volume audio apps',
  knob: 'rueda girar volumen brillo microfono sonido dial volume brightness mic turn wheel',
  vitals: 'cpu gpu memoria ram temperatura rendimiento performance', cpu: 'procesador processor rendimiento uso', gpu: 'grafica tarjeta video graphics', mem: 'ram memory', temp: 'temperatura temperature calor heat grados cpu gpu', net: 'internet red wifi bajada descarga download velocidad', ping: 'latencia latency lag internet red', disk: 'almacenamiento storage espacio ssd', disks: 'almacenamiento storage espacio ssd', speed: 'internet test velocidad speedtest red', screens: 'brillo brightness monitor pantalla luz',
  cpuChart: 'procesador grafica chart', gpuChart: 'tarjeta grafica temperatura chart', memDetail: 'ram', netChart: 'internet red bajada subida', procs: 'programas apps tareas', tasks: 'administrador apps cerrar programas', machine: 'equipo pc encendido uptime', computers: 'pcs equipos mac cambiar switch', timer: 'apagar suspender shutdown sleep off', status: 'servicios caidas down discord steam',
  now: 'inicio resumen home', clock: 'hora time fecha date', weather: 'temperatura lluvia rain forecast pronostico', calendar: 'fecha date mes month agenda eventos', glance: 'reunion meeting agenda evento proximo next', news: 'titulares periodico headlines rss', sports: 'partido futbol match soccer nba marcador score', house: 'home assistant luces lights clima persianas blinds cerradura lock camara domotica smart', parcels: 'envio pedido package tracking seguimiento', market: 'acciones stocks bolsa crypto dinero', pomodoro: 'concentracion focus enfoque temporizador timer', frame: 'fotos photos album imagen', home: 'luces lights casa smart tv',
  game: 'fps juego jugando frames', games: 'biblioteca library steam epic riot xbox battle.net ea ubisoft gog tienda store abrir', chat: 'twitch stream directo', claude: 'ia ai limites limits uso usage anthropic', agents: 'permisos permissions claude code terminal', ask: 'claude pregunta chat ia ai', usage: 'tokens claude ia', copilot: 'ia ai github', codex: 'openai ia ai', github: 'pull request codigo code ci',
  meeting: 'reunion videollamada zoom meet teams camara', mic: 'microfono microphone silenciar mute', discord: 'llamada call voz voice', obs: 'grabar record stream escena directo', windows: 'ventanas apps abiertas cambiar', notes: 'lista pendientes todo tareas', note: 'texto recordatorio reminder', clipboard: 'copiar pegar copy paste portapapeles', files: 'enviar archivos send transfer', translator: 'traducir translate idioma',
  button: 'app abrir atajo shortcut launch', buttons: 'apps grupo carpeta atajos folder', app: 'ventana programa vivo espejo segunda pantalla auxiliar monitor window mirror second screen', capture: 'pantallazo screenshot foto pantalla', lock: 'bloqueo seguridad candado security', profiles: 'modo escena mode scene', system: 'multimedia suspender apagar', stack: 'pila varios carrusel', config: 'ajustes settings editar',
};
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** The widgets that answer to all the words typed, those with it in their name first. */
export function seekWidgets(query: string, t: T): WidgetType[] {
  const asked = plain(query).split(/\s+/).filter(Boolean);
  if (!asked.length) return [];
  const hits = library.flatMap(([section, list]) => list.map(([type]) => {
    const name = plain(`${widgetName(type, t)} ${minis[type] ? t(minis[type].name) : ''}`), all = `${name} ${words[type] ?? ''} ${plain(t(`sec_${section}`))}`.split(/[^\p{L}\p{N}]+/u);
    const at = (list: string[], q: string) => list.some((x) => x.startsWith(q));
    return { type, rank: asked.every((q) => at(name.split(/\s+/), q)) ? 0 : asked.every((q) => at(all, q)) ? 1 : 2 };
  }));
  return hits.filter((h) => h.rank < 2).sort((a, b) => a.rank - b.rank).map((h) => h.type);
}
/** What most people want first; what this PC does not have goes out. */
const usual: WidgetType[] = ['media', 'vitals', 'now', 'volume', 'clock', 'weather', 'cpu', 'temp', 'glance', 'mic', 'buttons', 'claude', 'game', 'games', 'calendar', 'windows', 'capture', 'notes', 'screens', 'obs', 'lock'];
export const forYou = (has: (type: WidgetType) => boolean): WidgetType[] => usual.filter(has).slice(0, 14);

/** The size a widget is offered at, in cells: the one it usually has. */
export type Size = [number, number];
export function firstSize(type: WidgetType, form: Form, small: boolean): Size {
  if (small) return type === 'media' ? [2, 1] : [1, 1];
  const usual = freshWidget(type, form, 'x');
  return [Math.min(usual.w, 4), Math.min(usual.h, 4)];
}
/** The same widget apart: with ids of its own, and wherever there is room. */
export const doubled = (w: Placed): Placed => ({ ...w, id: crypto.randomUUID(), at: undefined, up: undefined, ...(w.stack && { stack: w.stack.map((x) => ({ ...x, id: crypto.randomUUID() })) }) });

const brands: Partial<Record<WidgetType, string>> = { obs: 'OBS', claude: 'Claude', copilot: 'Copilot', codex: 'Codex', github: 'GitHub' };
const keys = new Map(library.flatMap(([, list]) => list.map(([type, key]) => [type, key])));
export const widgetName = (type: WidgetType, t: T) => brands[type] ?? t(keys.get(type)!);

/** On some pages a widget fills all there is, or shares it in a way of their own; added to another one, it leaves room for the rest. */
const usualPages = allPages().filter((p) => !['liveApp', 'catchup', 'games', 'music'].includes(p.id));
const twoWide: WidgetType[] = ['note', 'calendar', 'game', 'games', 'visualizer', 'chat', 'speed', 'status', 'news', 'parcels', 'sports', 'home', 'house', 'translator', 'frame', 'capture', 'app', 'windows', 'ask', 'computers', 'lyrics', 'stack'];
/** A month, covers or a list need height: they start two rows tall. */
const twoTall: WidgetType[] = ['calendar', 'games', 'chat', 'status', 'news', 'parcels', 'sports', 'house', 'translator', 'frame', 'app', 'computers', 'lyrics', 'stack', 'now', 'player', 'config'];
/** A widget just added, as wide as where it usually is. */
export function freshWidget(type: WidgetType, form: Form, id: string = crypto.randomUUID()): Placed {
  const find = (f: Form) => usualPages.flatMap((p) => p[f]).find((w) => w.type === type);
  const usual = find(form) ?? find(form === 'phone' ? 'tablet' : 'phone');
  if (onlyMini.includes(type)) return { ...place(id, type, 1), h: 1 };
  const w = Math.min(usual?.w ?? (twoWide.includes(type) || type === 'media' || type === 'player' || (type === 'vitals' && form === 'tablet') ? 4 : 2), columns[form].wide);
  return { ...place(id, type, w, Math.min(usual?.narrow ?? 0, columns[form].upright)), h: twoTall.includes(type) ? 4 : 2, ...(type === 'stack' && { stack: [], turn: 0 }) };
}

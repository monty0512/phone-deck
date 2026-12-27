import type { Look, WidgetType } from '../../shared/layout.ts';
import type { Key } from './i18n.ts';

/** What a widget shows when it is made small, in the order they are offered. `full` is what opens from it; without it, the widget itself. */
export interface Mini { name: Key; full?: WidgetType; look?: Look; }
const first: Partial<Record<WidgetType, Mini>> = {
  button: { name: 'miniApp' }, knob: { name: 'w_knob' }, media: { name: 'w_media' }, volume: { name: 'volume', full: 'mixer' }, mic: { name: 'mic', full: 'mixer' }, output: { name: 'miniOutput', full: 'mixer' }, screens: { name: 'brightness' }, capture: { name: 'w_capture' }, lock: { name: 'lock' },
  cpu: { name: 'cpu', full: 'cpuChart' }, gpu: { name: 'gpu', full: 'gpuChart' }, mem: { name: 'memory', full: 'memDetail' }, temp: { name: 'miniTemp', full: 'vitals' }, game: { name: 'miniFps' }, net: { name: 'network', full: 'netChart' }, ping: { name: 'ping', full: 'netChart' }, disk: { name: 'disk', full: 'disks' },
  clock: { name: 'miniTime', look: 'full' }, calendar: { name: 'miniDate', look: 'full' }, weather: { name: 'weather' }, glance: { name: 'miniMeeting', full: 'meeting' }, pomodoro: { name: 'pomodoro' }, timer: { name: 'miniOff' }, parcels: { name: 'miniParcel' }, sports: { name: 'miniMatch' },
  claude: { name: 'miniClaude' }, agents: { name: 'miniAsks' }, github: { name: 'miniGithub' }, obs: { name: 'record' }, discord: { name: 'w_call' }, profiles: { name: 'miniProfile' }, status: { name: 'miniServices' }, speed: { name: 'miniSpeed' },
};
/** The rest, that are meant to be larger, also have a face for when they are not: a picture and what matters most. */
const rest: Partial<Record<WidgetType, Mini>> = {
  mixer: { name: 'mixer' }, note: { name: 'note' }, machine: { name: 'machine' }, cpuChart: { name: 'cpu' }, gpuChart: { name: 'gpu' }, memDetail: { name: 'memory' }, netChart: { name: 'network' }, disks: { name: 'disk' }, procs: { name: 'w_procs' }, tasks: { name: 'miniApps' }, market: { name: 'w_market' },
  buttons: { name: 'miniGroup' }, system: { name: 'miniSystem' }, windows: { name: 'windows' }, clipboard: { name: 'clipboard' }, files: { name: 'sendFiles' }, notes: { name: 'notes' }, copilot: { name: 'ai' }, codex: { name: 'ai' }, ask: { name: 'miniAsk' }, usage: { name: 'miniTokens' },
  games: { name: 'w_games' }, micMeter: { name: 'mic' }, visualizer: { name: 'w_visualizer' }, chat: { name: 'miniChat' }, news: { name: 'w_news' }, home: { name: 'miniHouse' }, house: { name: 'miniHome' }, translator: { name: 'w_translator' }, frame: { name: 'miniPhotos' }, app: { name: 'w_app' }, meeting: { name: 'miniMeeting' }, computers: { name: 'miniPcs' },
  lyrics: { name: 'miniLyrics' }, now: { name: 'miniTime' }, vitals: { name: 'pcState' }, player: { name: 'w_media' }, config: { name: 'w_config' },
};
export const minis: Partial<Record<WidgetType, Mini>> = { ...first, ...rest };
/** Those worth offering small. */
export const miniTypes = Object.keys(first) as WidgetType[];
/** These have no larger version: made larger, they are the same, larger. */
export const onlyMini: WidgetType[] = ['volume', 'mic', 'output', 'lock', 'temp'];

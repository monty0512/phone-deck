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
import Tune from '@tabler/icons-svelte/icons/settings-2';
import { allPages, columns, place, type Form, type Placed, type WidgetType } from '../../shared/layout.ts';
import type { Key, T } from './i18n.ts';

/** Every widget there is, by what it is for. Both editors offer them. */
export const library: [Key, [WidgetType, Key, typeof Clock][]][] = [
  ['cat_daily', [['now', 'w_now', Star], ['glance', 'w_glance', Next], ['clock', 'w_clock', Clock], ['weather', 'weather', Cloud], ['media', 'w_media', Music], ['player', 'w_player', Player], ['pomodoro', 'pomodoro', Timer], ['calendar', 'w_calendar', CalendarIcon], ['note', 'note', Note], ['machine', 'machine', Desktop], ['lyrics', 'w_lyrics', LyricsIcon], ['stack', 'w_stack', StackIcon], ['config', 'w_config', Tune]]],
  ['cat_system', [['vitals', 'w_vitals', Vitals], ['computers', 'w_computers', Devices], ['cpu', 'cpu', Cpu], ['gpu', 'gpu', Desktop], ['mem', 'memory', Memory], ['net', 'network', Network], ['ping', 'ping', Ping], ['disk', 'disk', Server],
    ['cpuChart', 'w_cpuChart', Chart], ['gpuChart', 'w_gpuChart', Chart], ['memDetail', 'w_memDetail', Memory], ['netChart', 'w_netChart', Chart], ['disks', 'disks', Server], ['procs', 'w_procs', List], ['tasks', 'w_tasks', AppWindow], ['market', 'w_market', ChartLine]]],
  ['cat_control', [['button', 'w_button', Square], ['buttons', 'w_buttons', Grid], ['mixer', 'mixer', Sliders], ['obs', 'recording', Video], ['system', 'systemMedia', Gear]]],
  ['cat_desk', [['capture', 'w_capture', Camera], ['profiles', 'profiles', Bolt], ['screens', 'screens', Sun], ['windows', 'windows', AppWindow], ['timer', 'shutdownTimer', ClockPower], ['clipboard', 'clipboard', ClipboardIcon], ['files', 'sendFiles', FileUpload], ['notes', 'notes', Checklist], ['meeting', 'w_meeting', MeetingIcon]]],
  ['cat_play', [['game', 'w_game', Gamepad], ['games', 'w_games', Cards], ['discord', 'w_call', DiscordIcon], ['visualizer', 'w_visualizer', Wave], ['chat', 'w_chat', Twitch]]],
  ['cat_info', [['speed', 'w_speed', Gauge], ['status', 'w_status', Heartbeat], ['news', 'w_news', NewsIcon], ['parcels', 'w_parcels', Package], ['sports', 'w_sports', Ball],
    ['home', 'w_home', HomeIcon], ['translator', 'w_translator', Language], ['frame', 'w_frame', PhotoIcon]]],
  ['cat_ai', [['claude', 'ai', Claude], ['copilot', 'ai', Copilot], ['codex', 'ai', Codex], ['github', 'ai', Github], ['agents', 'agents', Terminal], ['ask', 'ask', Bubble], ['usage', 'claudeUsage', Bars]]],
];
const brands: Partial<Record<WidgetType, string>> = { obs: 'OBS', claude: 'Claude', copilot: 'Copilot', codex: 'Codex', github: 'GitHub' };
const keys = new Map(library.flatMap(([, list]) => list.map(([type, key]) => [type, key])));
export const widgetName = (type: WidgetType, t: T) => brands[type] ?? t(keys.get(type)!);

const usualPages = allPages();
const twoWide: WidgetType[] = ['note', 'calendar', 'game', 'games', 'visualizer', 'chat', 'speed', 'status', 'news', 'parcels', 'sports', 'home', 'translator', 'frame', 'capture', 'ask', 'computers', 'lyrics', 'stack'];
/** A month, covers or a list need height: they start two rows tall. */
const twoTall: WidgetType[] = ['calendar', 'games', 'chat', 'status', 'news', 'parcels', 'sports', 'translator', 'frame', 'computers', 'lyrics', 'stack', 'now', 'player', 'config'];
/** A widget just added, as wide as where it usually is. */
export function freshWidget(type: WidgetType, form: Form, id: string = crypto.randomUUID()): Placed {
  const find = (f: Form) => usualPages.flatMap((p) => p[f]).find((w) => w.type === type);
  const usual = find(form) ?? find(form === 'phone' ? 'tablet' : 'phone');
  const w = Math.min(usual?.w ?? (twoWide.includes(type) ? 2 : 1), columns[form].wide);
  return { ...place(id, type, w, Math.min(usual?.narrow ?? 0, columns[form].upright)), h: twoTall.includes(type) ? 2 : 1, ...(type === 'stack' && { stack: [], turn: 0 }) };
}

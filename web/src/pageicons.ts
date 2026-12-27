import Terminal from '@tabler/icons-svelte/icons/terminal-2';
import Home from '@tabler/icons-svelte/icons/home';
import Cpu from '@tabler/icons-svelte/icons/cpu';
import Sliders from '@tabler/icons-svelte/icons/adjustments-horizontal';
import Bubble from '@tabler/icons-svelte/icons/message-circle';
import Chart from '@tabler/icons-svelte/icons/chart-bar';
import Robot from '@tabler/icons-svelte/icons/robot';
import Tasks from '@tabler/icons-svelte/icons/list-check';
import Market from '@tabler/icons-svelte/icons/chart-line';
import Desktop from '@tabler/icons-svelte/icons/device-desktop';
import Clock from '@tabler/icons-svelte/icons/clock';
import Cloud from '@tabler/icons-svelte/icons/cloud';
import Music from '@tabler/icons-svelte/icons/music';
import Calendar from '@tabler/icons-svelte/icons/calendar';
import Note from '@tabler/icons-svelte/icons/note';
import Network from '@tabler/icons-svelte/icons/network';
import Server from '@tabler/icons-svelte/icons/server';
import Grid from '@tabler/icons-svelte/icons/layout-grid';
import Video from '@tabler/icons-svelte/icons/video';
import Bolt from '@tabler/icons-svelte/icons/bolt';
import Windows from '@tabler/icons-svelte/icons/app-window';
import Clipboard from '@tabler/icons-svelte/icons/clipboard';
import Files from '@tabler/icons-svelte/icons/file-upload';
import Github from '@tabler/icons-svelte/icons/brand-github';
import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
import Mic from '@tabler/icons-svelte/icons/microphone';
import Gauge from '@tabler/icons-svelte/icons/gauge';
import Heartbeat from '@tabler/icons-svelte/icons/heartbeat';
import News from '@tabler/icons-svelte/icons/news';
import Package from '@tabler/icons-svelte/icons/package';
import Ball from '@tabler/icons-svelte/icons/ball-football';
import Language from '@tabler/icons-svelte/icons/language';
import Photo from '@tabler/icons-svelte/icons/photo';
import Camera from '@tabler/icons-svelte/icons/camera';
import Stack from '@tabler/icons-svelte/icons/stack-2';
import Lyrics from '@tabler/icons-svelte/icons/microphone-2';
import Gear from '@tabler/icons-svelte/icons/settings';
import Star from '@tabler/icons-svelte/icons/sparkles-2';
import Book from '@tabler/icons-svelte/icons/book';
import House from '@tabler/icons-svelte/icons/smart-home';
import Knob from '@tabler/icons-svelte/icons/volume';
import Sunrise from '@tabler/icons-svelte/icons/sunrise';
import Checks from '@tabler/icons-svelte/icons/checklist';
import Plane from '@tabler/icons-svelte/icons/plane';
import Case from '@tabler/icons-svelte/icons/briefcase';
import Moon from '@tabler/icons-svelte/icons/moon';
import Computers from '@tabler/icons-svelte/icons/devices';
import type { Form, Page, PageIcon, WidgetType } from '../../shared/layout.ts';

type Icon = typeof Home;
const ofPage: Record<string, Icon> = { home: Home, system: Cpu, perf: Cpu, control: Sliders, ai: Robot, tasks: Tasks, market: Market, desk: Desktop, meetings: Video, music: Music, games: Gamepad, calendar: Calendar, news: News, myday: Calendar, catchup: News, mypc: Desktop, liveApp: Windows, config: Gear,
  pg_work: Case, pg_study: Book, pg_code: Terminal, pg_share: Files, pg_playing: Gamepad, pg_stream: Video, pg_sound: Knob, pg_concert: Lyrics, pg_morning: Sunrise, pg_team: Ball, pg_pending: Checks, pg_travel: Plane, pg_night: Moon };
export const ofWidget: Record<WidgetType, Icon> = {
  clock: Clock, weather: Cloud, media: Music, pomodoro: Clock, note: Note, machine: Desktop, calendar: Calendar,
  cpu: Cpu, gpu: Cpu, mem: Cpu, net: Network, ping: Network, disk: Server, cpuChart: Cpu, gpuChart: Cpu, memDetail: Cpu, netChart: Network, disks: Server, procs: Tasks, tasks: Tasks, market: Market,
  button: Grid, buttons: Grid, mixer: Sliders, obs: Video, system: Sliders, profiles: Bolt, screens: Desktop, windows: Windows, timer: Clock, clipboard: Clipboard, files: Files, notes: Tasks,
  claude: Robot, copilot: Robot, codex: Robot, github: Github, agents: Terminal, ask: Bubble, usage: Chart,
  game: Gamepad, games: Gamepad, meeting: Video, discord: Mic, micMeter: Mic, visualizer: Music, chat: Gamepad,
  speed: Gauge, status: Heartbeat, news: News, parcels: Package, sports: Ball, home: Home, house: House, translator: Language, frame: Photo, capture: Camera,
  computers: Computers, lyrics: Lyrics, stack: Stack,
  now: Star, glance: Calendar, vitals: Heartbeat, player: Lyrics, config: Gear,
  volume: Music, mic: Mic, output: Music, lock: Gear, temp: Cpu, app: Windows, knob: Sliders,
};

/** Those someone can choose. */
export const chosenIcon: Record<PageIcon, Icon> = { home: Home, sliders: Sliders, music: Music, gamepad: Gamepad, calendar: Calendar, news: News, robot: Robot, desktop: Desktop, windows: Windows, video: Video, mic: Mic, chart: Chart, book: Book, terminal: Terminal, ball: Ball,
  cloud: Cloud, photo: Photo, tasks: Tasks, clock: Clock, bolt: Bolt, heartbeat: Heartbeat, plane: Plane, moon: Moon, star: Star, grid: Grid, gear: Gear };

/** A page's icon: the one chosen for it, its own for the pages that come with the app, otherwise that of its largest widget. */
export function pageIcon(p: Page, form: Form): Icon {
  if (p.icon && chosenIcon[p.icon]) return chosenIcon[p.icon];
  if (ofPage[p.id]) return ofPage[p.id];
  const main = p[form].reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), p[form][0]);
  return main ? ofWidget[main.stack?.[0]?.type ?? main.type] : Grid;
}

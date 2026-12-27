import type { Quiet } from './quiet.ts';
import type { Fan } from './fans.ts';
import type { Alerts } from './alerts.ts';
import type { AutoPages } from './autopages.ts';
import type { Cells, Page } from './layout.ts';
import type { System } from './systems.ts';

export type Lang = 'es' | 'en';
export const builtInThemes = ['midnight', 'oled', 'graphite', 'ocean', 'neon', 'arcade', 'amber', 'light', 'cream', 'pastel', 'aurora', 'cover', 'sunset', 'lagoon', 'forest', 'galaxy', 'ember', 'cherry', 'dawn', 'sky'] as const;
/** One of the built-in themes, or the id of a custom one ('c-…'). */
export type Theme = string;
/** A theme someone made. Colours are #rrggbb; `radius` is in pixels and `scale` in percent of the usual text size. */
export interface CustomTheme { id: string; name: string; bg: string; card: string; accent: string; text: string; radius: number; scale: number; /** With a blurred background; the plain colours then follow from it. */ blur?: Blur; /** A picture over it: `blur` then holds its tones, for the text and the cards. */ photo?: ThemePhoto }
/** `id` is the name of the picture (shared/pictures.ts); how blurred and how darkened it is, in percent. */
export interface ThemePhoto { id: string; blur: number; dark: number }
/** `glass`: how much the cards lighten (below zero) or darken what is behind them, in percent. */
export interface Blur { colors: [string, string, string]; way: 'diagonal' | 'across' | 'down' | 'centre'; glass: number }

/** Preferences every panel receives. */
export interface Settings {
  lang: Lang;
  theme: Theme;
  themes: CustomTheme[];
  /** Hex colour that replaces the theme's own accent; '' keeps it. */
  accent: string;
  corners: 'round' | 'square';
  textSize: 'normal' | 'large';
  /** `dayTheme` by day, `nightTheme` by night. */
  autoTheme: boolean;
  dayTheme: Theme;
  nightTheme: Theme;
  /** Themes that come with Phone Deck and were deleted; they can be brought back. */
  hiddenThemes: string[];
  /** Minutes without a touch until the panel rests on a large clock; 0 never. */
  rest: number;
  units: 'C' | 'F';
  city: { name: string; lat: number; lon: number } | null;
  ping: boolean;
  allowKill: boolean;
  /** The symbols on the Market page, in order (shared/market.ts). */
  market: string[];
  /** Apps whose notifications show on the panels, by the name Windows gives them. Empty turns them off. */
  notify: string[];
  /** Warnings about the PC (shared/alerts.ts) and pages that open by themselves (shared/autopages.ts). */
  alerts: Alerts;
  autoPages: AutoPages;
  /** A short vibration under the finger when a button is pressed. */
  vibrate: boolean;
  /** The score of whoever is followed, at the top while they play. */
  score: boolean;
  /** Asks GitHub every few hours whether there is a newer Phone Deck. */
  updates: boolean;
  /** What the House widget shows, by Home Assistant's own names (shared/house.ts). */
  house: string[];
  /** Not to be disturbed (shared/quiet.ts). */
  quiet: Quiet;
  /** The teams and people the sports widget follows. */
  fans: Fan[];
  /** The pictures somebody chose for their games, by the name each is kept under (shared/pictures.ts). */
  gameArt: Record<string, string>;
}

/** One thing a button does. Only the PC's own settings page can write these. */
export type Step =
  | { type: 'app'; target: string; name: string }
  | { type: 'url'; url: string }
  | { type: 'keys'; keys: string }
  | { type: 'command'; command: string }
  | { type: 'webhook'; method: 'GET' | 'POST'; url: string; body: string; auth: string }
  | { type: 'audio'; target: string; action: 'mute' | 'unmute' | 'toggle' | 'set'; volume: number }
  | { type: 'media'; action: MediaAction }
  | { type: 'obs'; action: 'scene' | 'record'; scene: string }
  | { type: 'system'; action: SystemAction }
  | { type: 'pomodoro' }
  | { type: 'wait'; seconds: number }
  /** Asks every window of a program to close, by its program name (as the task manager shows it). */
  | { type: 'close'; name: string }
  /** The sound output, by the id the mixer gives it; `name` is only for showing. */
  | { type: 'output'; id: string; name: string }
  /** `screen`: one screen by the id the Screens list gives; without it, every screen. */
  | { type: 'brightness'; value: number; screen?: string }
  | { type: 'display'; mode: 'extend' | 'clone' | 'internal' | 'external' }
  /** These two change the panels, not the PC. */
  | { type: 'theme'; theme: string }
  | { type: 'page'; page: string };
export type MediaAction = 'toggle' | 'next' | 'previous';
export const repeats = ['off', 'all', 'one'] as const;
export type Repeat = (typeof repeats)[number];
export const restMinutes = [0, 1, 2, 5, 10, 30];
export type SystemAction = 'lock' | 'suspend' | 'shutdown';

/** color: the tile's colour on the panel, by name (web/src/tiles.ts); without it an app icon picks its own. */
export interface Button { id: string; name: string; icon: string; color?: string; confirm: boolean; steps: Step[] }
export interface Group {
  id: string; name: string; buttons: Button[];
  /** The programs this group is for: with one of them in front, the panel shows it by itself. `app` as `Watched.front` gives it. */
  apps?: GroupApp[];
}
export interface GroupApp { app: string; name: string }
export const maxGroupApps = 10;
export interface Control {
  /** The buttons of Windows PCs. */
  groups: Group[];
  /** Those of the other systems, once a computer with that system has connected (see systems.ts). */
  mac?: Group[];
  linux?: Group[];
  obs: { enabled: boolean; port: number; password: string };
}

/** What a phone learns about the buttons: how they look, never what they run. */
/** `image` is set when the button shows its app's own icon: the name of that picture. `site`: the web page it opens, only its host, for its logo. */
export type PanelButton = Omit<Button, 'steps'> & { image: string; site?: string };
export interface PanelGroup { id: string; name: string; buttons: PanelButton[]; apps?: string[] }

export interface Volume { volume: number; muted: boolean }
/** Volumes go from 0 to 100. An app's id is its program name. */
export interface Audio {
  master: Volume | null;
  mic: Volume | null;
  apps: (Volume & { id: string; name: string })[];
  /** The volume a player has in its own window, apart from the one the system gives it, and which of `apps` it is. */
  player?: { id: string; volume: number } | null;
  outputs: SoundDevice[];
  /** Missing from a PC that does not tell them. */
  mics?: SoundDevice[];
  /** Its own sound settings can be opened from here: where choosing may not work (macOS). */
  settings?: boolean;
}
export interface SoundDevice { id: string; name: string; current: boolean }
export interface ObsState {
  connected: boolean;
  problem: 'closed' | 'password' | null;
  scenes: string[];
  scene: string;
  recording: boolean;
  recordMs: number;
  streaming: boolean;
}
/** `step` counts from 1 and says which one failed. */
/** `page`: a profile asked the panel to go to this page. */
/** `why`: on Mac and Linux, that a permission is missing (`access`) or there is no such app (`no-app`). */
export interface RunResult { ok: boolean; step: number; page?: string; why?: string | null }

/** `percent` can pass 100. `fullAt` is set only if, at this pace, it runs out before the reset. */
export interface Quota { label: string; percent: number; resetsAt: number | null; perHour: number | null; fullAt: number | null; used?: number; total?: number }
export type AiProblem = 'missing' | 'old' | 'login' | 'empty' | 'failed';
export interface AiTool { plan: string; quotas: Quota[]; problem: AiProblem | null }
export interface AiSession { id: string; tool: 'claude' | 'codex'; project: string; state: 'working' | 'waiting' | 'done'; since: number; /** Started from the panel. */ own?: boolean }
/** Something Claude Code wants to do. `always` is the rule that "always" would add, or ''. */
/** Something Claude asks the person to choose, or to say in their own words. */
export interface AiQuestion { question: string; header: string; options: { label: string; description: string }[]; multi: boolean }
export interface Permission { id: string; project: string; tool: string; text: string; cut: boolean; always: string; since: number; session?: string; /** A change to a file: what goes and what comes. */ file?: string; old?: string; new?: string; /** Not a permission but questions, or a plan to approve. */ questions?: AiQuestion[]; plan?: string }
export type CrewProblem = '' | 'missing' | 'old' | 'login' | 'limit' | 'failed' | 'stopped';
/** The conversation with Claude, one for every panel. */
export interface AiChat { busy: boolean; problem: CrewProblem; messages: { me: boolean; text: string }[] }
export interface AiStep { id: string; tool: string; what: string; state: 'working' | 'ok' | 'failed' }
/** One session of Claude Code: a task started from the panel (`own`) or one of the PC's. Times in ms. */
export interface AiDetail { id: string; own: boolean; project: string; state?: AiSession['state']; text: string; problem: CrewProblem; prompt: string; worked: number; tokens: number; files: string[]; steps: AiStep[]; /** It can go on in a new task. */ more?: boolean; busy?: boolean }
export interface AiProject { path: string; name: string; time: number }
export interface AiUsageRow { day: string; project: string; tokens: number }
export interface PullRequest { kind: 'mine' | 'review'; title: string; url: string; repo: string; ci: 'ok' | 'failed' | 'running' | null }
export interface GitHubState { login: string; problem: 'login' | 'failed' | null; open: number; review: number; failing: number; pulls: PullRequest[] }
/** A tool that is on but still null is being read for the first time. */
export interface AiState {
  on: { claude: boolean; codex: boolean; copilot: boolean; github: boolean; chat: boolean; tasks: boolean };
  /** Null until something is said; undefined where Claude cannot be used from the panel (not Windows). */
  chat?: AiChat | null;
  claude: AiTool | null;
  codex: AiTool | null;
  copilot: AiTool | null;
  github: GitHubState | null;
  sessions: AiSession[];
  permissions: Permission[];
  /** Claude Code tells its sessions and permissions to Phone Deck. */
  hooks?: boolean;
}
export interface AiSettings {
  claude: boolean;
  codex: boolean;
  /** Permissions can be answered from the panel. */
  answers: boolean;
  /** Talking with Claude from the panel. It uses the account's limits. */
  chat: boolean;
  /** Sending Claude Code to work in a project from the panel. */
  tasks: boolean;
  github: boolean;
  githubToken: string;
  /** The plan's monthly credits; 0 hides Copilot. */
  copilotCredits: number;
  /** Proves that an event comes from Claude Code on this computer. */
  hookKey: string;
}
/** What the settings page sees: whether there is a token, never the token. */
export type AiForm = Omit<AiSettings, 'githubToken' | 'hookKey'> & { hasToken: boolean; hooks: boolean };

export interface Connection {
  wifi: boolean;
  remote: boolean;
  port: number;
}

export interface Device {
  id: string;
  name: string;
  browser: string;
  pairedAt: number;
  lastSeen: number;
  via: 'wifi' | 'tailscale' | 'local';
  online: boolean;
  screen?: DeviceScreen;
  /** Its own pages, or null when it uses everyone's. */
  pages: Page[] | null;
  /** '' uses everyone's theme. */
  theme: Theme;
}

export interface Proc { pid: number; name: string; cpu: number; mem: number; started: number }
/** An app with a window. `icon` names its picture for /api/task-icon, or ''. `hung`: Windows says it is not responding. */
export interface OpenApp { pid: number; started: number; name: string; title: string; windows: number; hung: boolean; icon: string }
/** What the Tasks widget shows. `canClose` is the "Allow closing processes" setting. */
export interface Tasks { apps: OpenApp[]; procs: Proc[]; canClose: boolean }
export interface Disk { name: string; used: number; total: number }
/**
 * `at` and `length` are milliseconds; `at` was true when the reading was taken (Snapshot.t).
 * `cover` is null without a picture, otherwise a name that changes with the picture ('' while it loads).
 */
/** source: the id Windows gives the app that is playing, such as "Spotify.exe" or "Chrome". */
export interface Media { title: string; artist: string; album: string; playing: boolean; length: number; at: number; seek: boolean; cover: string | null; source?: string;
  /** Missing or null: what plays cannot do it, or does not say. */
  shuffle?: boolean | null; repeat?: Repeat | null }
export interface Gpu {
  name: string;
  pct: number | null; temp: number | null; power: number | null; fan: number | null;
  vramUsed: number | null; vramTotal: number | null;
}
/** `day`: the sun is up now. `hours`: the next few hours, from this one, in the city's own time. */
export interface Weather {
  city: string; temp: number; code: number; day?: boolean;
  days: { date: string; code: number; max: number; min: number; /** Chance of rain, 0 to 100. */ rain?: number; /** In the city's own time. */ sunrise?: string; sunset?: string }[];
  hours?: { time: string; temp: number; code: number; day: boolean; rain?: number }[];
  /** Humidity in %, wind in km/h (mph with °F), the strongest sun of today, and the seconds from UTC to the city's time. */
  feels?: number; humidity?: number; wind?: number; uv?: number; offset?: number;
}

/** `live` is false while it opens. `cam`: its app is using a camera. */
/** A call coming in, as a chat app's window or notification shows it. `can` says its buttons can be pressed from here. */
export interface Ring { id: string; app: string; who: string; video: boolean; can: boolean }
export const ringActions = ['answer', 'decline', 'silence', 'open'] as const;

export interface Call { app: 'meet' | 'teams' | 'zoom'; live: boolean; since: number; cam: boolean }
export const callActions = ['mic', 'camera', 'hand', 'leave'] as const;
export type CallAction = (typeof callActions)[number];

/** One reading of the computer. Anything this system cannot report is null. */
export interface Snapshot {
  t: number;
  /** Command mode: why the PC's helper for volume, screens and windows could not be used. */
  helperProblem?: string | null;
  /** The game being played (of any store) and when this session began. Windows only. */
  game?: RunningGame | null;
  /** Whether Discord is in a call now; null when it cannot be told. */
  discord?: boolean | null;
  /** The Meet, Teams or Zoom call that is on. Windows only. */
  call?: Call | null;
  /** The call coming in, before it is answered. Windows only. */
  ring?: Ring | null;
  /** Sound levels (0..1) since the last reading, about ten a second, for the visualizer and the microphone meter. */
  levels?: Levels | null;
  fps?: FrameRate | null;
  watch?: Watched | null;
  host: string;
  os: string;
  uptime: number;
  cpu: { name: string; pct: number; cores: number[]; temp: number | null };
  mem: { used: number; total: number };
  /** null or missing: it has none, or cannot tell. */
  battery?: { pct: number; charging: boolean } | null;
  gpu: Gpu | null;
  disks: Disk[];
  net: { down: number; up: number } | null;
  ping: number | null;
  procs: Proc[];
  media: Media | null;
  weather: Weather | null;
  audio: Audio | null;
  /** null when OBS is turned off in settings. */
  obs: ObsState | null;
}

/** An iCal address, read every 15 minutes. The address stays on the PC: panels get only the name and colour. */
export interface CalendarFeed { id: string; name: string; color: string; url: string }
export interface CalendarSettings {
  feeds: CalendarFeed[];
  /** 1 starts the week on Monday, 0 on Sunday. */
  weekStart: 0 | 1;
  /** Shows "Join" on events with a Meet, Teams or Zoom link. */
  join: boolean;
}
/** How the last reading of a feed went: when it worked, and the problem if the last try failed. */
export interface FeedStatus { at: number; error: string; events: number }
export interface CalendarEvent {
  id: string;
  /** The feed's id. */
  cal: string;
  title: string;
  /** Milliseconds. An all-day event starts at midnight and ends at midnight of the day after its last day. */
  start: number;
  end: number;
  allDay: boolean;
  /** It has a video call link the PC can open; the link itself never reaches the panel. */
  join: boolean;
}
export interface CalendarView {
  calendars: { id: string; name: string; color: string }[];
  events: CalendarEvent[];
  weekStart: 0 | 1;
}

/**
 * The pages of a system (its `id` is the system's) or of one PC ("pc-…"), kept on a phone; null while it uses the next that applies:
 * a PC its system's, and a system everyone's. `system` is '' for a PC last seen before that was kept.
 */
export interface Design {
  id: string; name: string; system: System | ''; pages: Page[] | null;
  /** The PC this settings page came from. */
  here?: boolean;
  /** Connected: the design it shows. */
  shows?: string;
  /** Of a PC in the phone's list: whether it is connected, and when it last did. */
  on?: boolean; at?: number;
}

/** What a device says of its own screen: its size in CSS pixels and the cells it is divided in. */
export interface DeviceScreen { long: number; short: number; cells: Cells }

export interface AdminState {
  version: string;
  /** null where Phone Deck cannot start with the system. */
  autostart: boolean | null;
  settings: Settings;
  connection: Connection;
  control: Control;
  pages: Page[];
  ai: AiForm;
  /** Pages someone kept to add them again. */
  kept?: Page[];
  devices: Device[];
  addresses: { url: string; via: 'wifi' | 'tailscale' }[];
  fingerprint: string;
  /** The Android app is included, at /PhoneDeck.apk on the panel's address. */
  androidApp: boolean;
  calendar: CalendarSettings;
  feeds: Record<string, FeedStatus>;
  /** On a phone: its own screen. A device of an agent has it with the rest of what is known of it. */
  screen?: DeviceScreen;
  /** Set when the settings are kept on a phone and this page reached it from a PC connected by command: that PC's name. */
  phone?: string;
  /** What this PC runs, and what it is called. */
  system: System; host?: string;
  /** On a phone: the design of each PC, any left of a system, and the one this PC shows ('' is everyone's, for when there is no PC). */
  designs?: Design[];
  design?: string;
}

export interface PairInfo { code: string; expiresAt: number; url: string; qr: string }

/**
 * What the alerts and the automatic pages look at. `online`: whether the PC reaches the internet, null when it is not being checked.
 * `front`: the program in front. `files`: downloads finished in the last minute or so.
 */
export interface Watched { online: boolean | null; front: string; files: { name: string; size: number; at: number }[] }
/** A picture of one screen: JPEG in base64. `id` names it for copying it on the PC. */
export interface Capture { id: string; data: string; width: number; height: number }
/** The stores whose games are found, in the order they are shown. `app`: a Mac's own app that is a game; its `app` is a number made from where it is. */
export const stores = ['steam', 'riot', 'epic', 'xbox', 'battlenet', 'ea', 'ubisoft', 'gog', 'app'] as const;
export type Store = (typeof stores)[number];
export const gameId = /^((steam|ubisoft|gog|app):\d{1,20}|(epic|riot|xbox|battlenet|ea):[\w.!-]{1,150})$/;
export interface RunningGame { id: string; store: Store; app: string; name: string; minutes: number; since: number }
/** `art`: where its store has the cover, when it says so. */
export interface Game { id: string; store: Store; app: string; name: string; played: number; minutes: number; art?: string }
/** Sound levels since the last snapshot, ten a second. `bands`: the same moments by pitch, `bandCount` values each, low to high. */
export interface Levels { out: number[]; mic: number[]; micMuted: boolean | null; bands?: number[]; bandCount?: number;
  /** On a Mac: the sound cannot be heard, for want of permission or because its macOS is too old. */ problem?: 'access' | 'old' | null }
/** Frames a second of the window in front; `denied` when Windows hasn't given the permission to count them, `waiting` when it is given but needs a new sign-in. */
export interface FrameRate { value: number | null; denied: boolean; waiting?: boolean }
/** One internet speed test of the PC: Mbps down and up, ping in ms, `at` when (ms since 1970). */
export interface SpeedTest { at: number; down: number; up: number; ping: number }
export interface SpeedState { running: boolean; problem: string | null; history: SpeedTest[] }
/** Photos of a PC folder for the frame widget; `problem` "none" (no folder chosen) or "missing". */
export interface PhotoList { list?: { path: string; time: number }[]; problem?: 'none' | 'missing' }
/** One photo, made small: JPEG in base64, when it was taken and where (when the photo says). */
export interface Photo { data: string; taken: number | null; lat: number | null; lon: number | null }
export const discordActions = ['mute', 'deafen', 'leave'] as const;
export type DiscordAction = (typeof discordActions)[number];
/** The keys the Discord buttons press: the same ones go in Discord → Settings → Keybinds. */
export const discordKeys: Record<DiscordAction, string> = { mute: 'ctrl+shift+f7', deafen: 'ctrl+shift+f8', leave: 'ctrl+shift+f9' };

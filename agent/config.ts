import { readParcels, type Parcel } from '../shared/packages.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { builtInThemes, restMinutes } from '../shared/types.ts';
import type { AiSettings, Blur, CalendarSettings, Connection, Control, CustomTheme, DeviceScreen, Lang, Settings, ThemePhoto } from '../shared/types.ts';
import { isGameArt, pictureId } from '../shared/pictures.ts';
import { growAi, laterPages, withLater, type Page } from '../shared/layout.ts';
import { defaultMarket, isSymbol } from '../shared/market.ts';
import { areFans } from '../shared/fans.ts';
import { defaultAlerts, fullAlerts, isAlerts } from '../shared/alerts.ts';
import { defaultAutoPages, isAutoPages } from '../shared/autopages.ts';
import { defaultNotify } from '../shared/notices.ts';
import { areThings } from '../shared/house.ts';
import { readHouse, type HouseKey } from './house.ts';
import { defaultQuiet, isQuiet } from '../shared/quiet.ts';
import type { Note } from '../shared/desk.ts';
import { readNotes } from './desk.ts';
import { defaultAi } from './ai.ts';
import { defaultCalendar, readCalendar } from './calendar.ts';
import { groupsOf, withGroups } from '../shared/systems.ts';
import { basePages } from '../shared/designs.ts';
import { defaultControl, readControl, thisSystem } from './control.ts';
import { defaultProfiles, readBefore, readProfiles, type Profiles } from '../shared/profiles.ts';
import type { Before } from '../shared/designs.ts';
import { readKept, readPages } from './pages.ts';

export interface StoredDevice {
  id: string;
  /** SHA-256 of the device key. The key itself is never stored here. */
  keyHash: string;
  name: string;
  browser: string;
  pairedAt: number;
  lastSeen: number;
  via: 'wifi' | 'tailscale' | 'local';
  /** What it said of its screen, for the editor. */
  screen?: DeviceScreen;
  /** Its own design; null follows everyone's. */
  pages: Page[] | null;
  theme: string;
}

export interface Config {
  settings: Settings;
  connection: Connection;
  control: Control;
  pages: Page[];
  ai: AiSettings;
  calendar: CalendarSettings;
  devices: StoredDevice[];
  /** Built-in pages already offered once to an older design, so removing them sticks. */
  added: string[];
  notes: Note[];
  profiles: Profiles;
  /** Packages being waited for (the Packages widget). */
  parcels: Parcel[];
  /** The way into Home Assistant. It never leaves this PC, nor goes in a backup. */
  houseKey: HouseKey;
  /** Keeps a backup in Downloads by itself (autobackup.ts). */
  autoBackup: boolean;
  /** The designs there were before the last changes, newest first (shared/designs.ts). `whose` is a device's id, or '' for everyone's. */
  before: Before[];
  /** Pages kept to add them again or on another PC. */
  kept: Page[];
}

export function dataDir(): string {
  if (process.env.DESKPILOT_HOME) return process.env.DESKPILOT_HOME;
  const home = os.homedir();
  if (process.platform === 'win32') return path.join(process.env.APPDATA ?? path.join(home, 'AppData', 'Roaming'), 'DeskPilot');
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'DeskPilot');
  return path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, '.config'), 'deskpilot');
}

export function defaults(): Config {
  const lang: Lang = Intl.DateTimeFormat().resolvedOptions().locale.startsWith('es') ? 'es' : 'en';
  return {
    settings: {
      lang, theme: 'midnight', themes: [], accent: '', corners: 'round', textSize: 'normal', autoTheme: false, dayTheme: 'light', nightTheme: 'midnight', hiddenThemes: [], rest: 5,
      units: 'C', city: null, ping: false, allowKill: true, market: [...defaultMarket], notify: [...defaultNotify],
      alerts: defaultAlerts(), autoPages: defaultAutoPages(), vibrate: true, score: true, updates: true, fans: [], quiet: defaultQuiet(), house: [], gameArt: {},
    },
    connection: { wifi: false, remote: false, port: 8766 },
    control: defaultControl(lang),
    pages: basePages(thisSystem),
    ai: defaultAi(),
    calendar: defaultCalendar(),
    devices: [],
    added: [...Object.keys(laterPages), 'profiles-v2', 'ai-v2'],
    notes: [],
    parcels: [], houseKey: { url: '', token: '' },
    autoBackup: false,
    before: [],
    kept: [],
    profiles: { list: defaultProfiles(lang === 'es'), active: null, before: null },
  };
}

const oneOf = (...values: unknown[]) => (v: unknown) => values.includes(v);
const isBool = (v: unknown) => typeof v === 'boolean';

type Rules<T> = { [K in keyof T]: (v: unknown) => boolean };

const settingRules: Rules<Settings> = {
  lang: oneOf('es', 'en'),
  theme: (v) => isTheme(v),
  themes: (v) => Array.isArray(v) && v.length <= 20 && v.every(isCustomTheme) && new Set(v.map((x) => x.id)).size === v.length,
  accent: (v) => v === '' || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)),
  corners: oneOf('round', 'square'),
  textSize: oneOf('normal', 'large'),
  autoTheme: isBool,
  dayTheme: (v) => isTheme(v),
  nightTheme: (v) => isTheme(v),
  hiddenThemes: (v) => Array.isArray(v) && v.every((x) => (builtInThemes as readonly string[]).includes(x)) && new Set(v).size === v.length,
  rest: oneOf(...restMinutes),
  units: oneOf('C', 'F'),
  city: (v) => {
    if (v === null) return true;
    const c = v as NonNullable<Settings['city']>;
    return typeof c === 'object' && typeof c.name === 'string' && c.name.length < 120
      && Number.isFinite(c.lat) && Math.abs(c.lat) <= 90 && Number.isFinite(c.lon) && Math.abs(c.lon) <= 180;
  },
  ping: isBool,
  allowKill: isBool,
  market: (v) => Array.isArray(v) && v.length <= 30 && v.every(isSymbol) && new Set(v).size === v.length,
  quiet: isQuiet,
  house: areThings,
  notify: (v) => Array.isArray(v) && v.length <= 40 && v.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 60),
  alerts: isAlerts,
  autoPages: isAutoPages,
  vibrate: isBool,
  score: isBool,
  updates: isBool,
  fans: areFans,
  gameArt: isGameArt,
};

const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const whole = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
/** A built-in theme or a custom one's id; a custom id that no longer exists falls back to Midnight on screen. */
export const isTheme = (v: unknown) => typeof v === 'string' && ((builtInThemes as readonly string[]).includes(v) || /^c-[\w-]{1,40}$/.test(v));
function isBlur(v: unknown): v is Blur {
  const b = v as Blur;
  return typeof b === 'object' && b !== null && Object.keys(b).length === 3 && Array.isArray(b.colors) && b.colors.length === 3 && b.colors.every(hex)
    && ['diagonal', 'across', 'down', 'centre'].includes(b.way) && whole(b.glass, -80, 80);
}
const isPhoto = (v: ThemePhoto) => typeof v === 'object' && v !== null && Object.keys(v).length === 3 && typeof v.id === 'string' && pictureId.test(v.id) && whole(v.blur, 0, 100) && whole(v.dark, 0, 90);
export function isCustomTheme(v: unknown): v is CustomTheme {
  const t = v as CustomTheme;
  return typeof t === 'object' && t !== null && Object.keys(t).length === 8 + (t.blur === undefined ? 0 : 1) + (t.photo === undefined ? 0 : 1) && (t.blur === undefined || isBlur(t.blur)) && (t.photo === undefined || (t.blur !== undefined && isPhoto(t.photo))) && /^c-[\w-]{1,40}$/.test(t.id)
    && typeof t.name === 'string' && t.name.trim().length > 0 && t.name.length <= 30
    && hex(t.bg) && hex(t.card) && hex(t.accent) && hex(t.text) && whole(t.radius, 0, 28) && whole(t.scale, 80, 140);
}

const connectionRules: Rules<Connection> = {
  wifi: isBool,
  remote: isBool,
  port: (v) => Number.isInteger(v) && (v as number) >= 1024 && (v as number) <= 65535,
};

const aiRules: Rules<AiSettings> = {
  claude: isBool, codex: isBool, answers: isBool, chat: isBool, tasks: isBool, github: isBool,
  githubToken: (v) => typeof v === 'string' && /^[\w-]{0,300}$/.test(v),
  copilotCredits: (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1_000_000,
  hookKey: (v) => typeof v === 'string' && /^[\w-]{20,100}$/.test(v),
};

/** Applies `patch` if every field is known and valid; otherwise changes nothing and returns the bad key. */
function merge<T extends object>(target: T, patch: unknown, rules: Rules<T>): string | null {
  if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) return '(body)';
  for (const [k, v] of Object.entries(patch)) if (!Object.hasOwn(rules, k) || !rules[k as keyof T](v)) return k;
  Object.assign(target, patch);
  return null;
}
export const mergeSettings = (s: Settings, patch: unknown) => merge(s, patch, settingRules);
export const mergeConnection = (c: Connection, patch: unknown) => merge(c, patch, connectionRules);

export const mergeAi = (a: AiSettings, patch: unknown) => merge(a, patch, aiRules);

export class Store {
  readonly config: Config;
  readonly dir: string;
  private readonly file: string;
  onsave: () => void = () => {};

  constructor(dir = dataDir()) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.dir = path.resolve(dir);
    this.file = path.join(dir, 'config.json');
    this.config = defaults();
    let raw: string;
    try { raw = fs.readFileSync(this.file, 'utf8'); } catch { return; }
    try {
      const saved = JSON.parse(raw);
      // One field at a time, so a single bad value never discards the rest.
      for (const [k, v] of Object.entries(saved.settings ?? {})) mergeSettings(this.config.settings, { [k]: k === 'alerts' ? fullAlerts(v) : v });
      for (const [k, v] of Object.entries(saved.connection ?? {})) mergeConnection(this.config.connection, { [k]: v });
      for (const [k, v] of Object.entries(saved.ai ?? {})) mergeAi(this.config.ai, { [k]: v });
      if (Array.isArray(saved.devices)) this.config.devices = saved.devices.map((d: StoredDevice) => ({ ...d, pages: d.pages ? readPages(d.pages) : null, theme: isTheme(d.theme) ? d.theme : '' }));
      if (saved.control !== undefined) this.config.control = readControl(saved.control);
      // Before every system had buttons of its own, the only ones there were belonged to this PC.
      if (saved.control !== undefined && !groupsOf(this.config.control, thisSystem)) this.config.control = withGroups(this.config.control, thisSystem, this.config.control.groups);
      if (saved.pages !== undefined) this.config.pages = readPages(saved.pages);
      const added: string[] = Array.isArray(saved.added) ? saved.added.filter((x: unknown) => typeof x === 'string') : [];
      // Pages that came later: a design saved before them gets each once, and keeps it removed if removed.
      for (const [id, page] of Object.entries(laterPages)) {
        if (saved.pages === undefined || added.includes(id)) continue;
        this.config.pages = withLater(this.config.pages, page());
        // A device with a design of its own gets this one too.
        if (id === 'liveApp') for (const d of this.config.devices) if (d.pages) d.pages = withLater(d.pages, page());
        added.push(id);
      }
      // Profiles were first a group of example buttons; they have their own place now.
      if (!added.includes('profiles-v2')) {
        this.config.control.groups = this.config.control.groups.filter((g) => g.id !== 'profiles' || g.buttons.some((b) => !b.id.startsWith('profile-')));
        added.push('profiles-v2');
      }
      if (!added.includes('ai-v2')) {
        this.config.pages = growAi(this.config.pages);
        added.push('ai-v2');
      }
      // The group with the usual apps: someone who already has buttons on Windows keeps them as they are.
      if (thisSystem === 'windows' && !added.includes('apps')) added.push('apps');
      const list = readProfiles(saved.profiles?.list);
      if (list) {
        const active = list.some((p) => p.id === saved.profiles.active) ? saved.profiles.active : null;
        this.config.profiles = { list, active, before: active ? readBefore(saved.profiles.before) : null };
      }
      this.config.added = added.length ? added : this.config.added;
      this.config.notes = readNotes(saved.notes);
      this.config.parcels = readParcels(saved.parcels) ?? [];
      this.config.houseKey = readHouse(saved.houseKey);
      this.config.autoBackup = saved.autoBackup === true;
      if (Array.isArray(saved.before)) this.config.before = saved.before.flatMap((b: Before) => { try { return [{ at: Number(b.at) || 0, whose: String(b.whose ?? ''), pages: readPages(b.pages) }]; } catch { return []; } });
      try { this.config.kept = readKept(saved.kept ?? []); } catch { /* none */ }
      if (saved.calendar !== undefined) this.config.calendar = readCalendar(saved.calendar) ?? defaultCalendar();
    } catch {
      fs.copyFileSync(this.file, this.file + '.bad');
      console.error(`config.json is damaged; kept a copy as ${this.file}.bad and used defaults for what could not be read`);
    }
  }

  save(): void {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.config, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
    this.onsave();
  }
}

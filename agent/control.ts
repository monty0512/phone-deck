import { spawn } from 'node:child_process';
import os from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { builtInThemes, maxGroupApps, type Button, type Control, type Group, type GroupApp, type Lang, type MediaAction, type PanelGroup, type RunResult, type Step } from '../shared/types.ts';
import { withGroups, type System } from '../shared/systems.ts';
import { siteOf } from '../shared/actions.ts';
import type { Desktop } from './desktop.ts';
import { parseKeys } from './keys.ts';
import type { Obs } from './obs.ts';

type Check = (v: any) => boolean;
export const text = (max: number, min = 1): Check => (v) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const oneOf = (...values: unknown[]): Check => (v) => values.includes(v);
const between = (min: number, max: number): Check => (v) => typeof v === 'number' && v >= min && v <= max;
export const isBool: Check = (v) => typeof v === 'boolean';
const webUrl: Check = (v) => text(2000)(v) && /^https?:\/\//i.test(v) && URL.canParse(v);

export const isTarget: Check = (v) => typeof v === 'string' && (v === 'master' || v === 'mic' || /^app:.{1,200}$/.test(v));
export const isVolume: Check = (v) => Number.isInteger(v) && v >= 0 && v <= 100;
export const isMediaAction: Check = oneOf('toggle', 'next', 'previous');
export const isSystemAction: Check = oneOf('lock', 'suspend', 'shutdown');

const stepRules: { [T in Step['type']]: { [K in Exclude<keyof Extract<Step, { type: T }>, 'type'>]: Check } } = {
  app: { target: text(1000), name: text(200, 0) },
  // Apps have their own addresses, like spotify: or ms-settings:. One letter would be a disk.
  url: { url: (v) => text(2000)(v) && /^[a-z][a-z0-9+.-]+:/i.test(v) },
  keys: { keys: (v) => parseKeys(v) !== null },
  command: { command: text(2000) },
  webhook: { method: oneOf('GET', 'POST'), url: webUrl, body: text(5000, 0), auth: (v) => text(2000, 0)(v) && !/[^\x20-\x7e]/.test(v) },
  audio: { target: isTarget, action: oneOf('mute', 'unmute', 'toggle', 'set'), volume: isVolume },
  media: { action: isMediaAction },
  obs: { action: oneOf('scene', 'record'), scene: text(200, 0) },
  system: { action: isSystemAction },
  pomodoro: {},
  wait: { seconds: between(0.1, 60) },
  close: { name: (v) => text(100)(v) && /^[^\\/:*?"<>|]+$/.test(v as string) },
  output: { id: text(500), name: text(200, 0) },
  brightness: { value: isVolume, screen: (v) => v === undefined || text(100, 0)(v) },
  display: { mode: oneOf('extend', 'clone', 'internal', 'external') },
  theme: { theme: (v) => typeof v === 'string' && (v === 'auto' || (builtInThemes as readonly string[]).includes(v) || /^c-[\w-]{1,40}$/.test(v)) },
  page: { page: text(40) },
};

/** Keeps only the known fields, and throws the path of the first one that is wrong. */
export function shape<T>(v: any, rules: Record<string, Check>, at: string): T {
  if (typeof v !== 'object' || v === null) throw new Error(at);
  return Object.fromEntries(Object.entries(rules).map(([k, check]) => {
    if (!check(v[k])) throw new Error(`${at}.${k}`);
    return [k, v[k]];
  }).filter(([, x]) => x !== undefined)) as T;
}
export function items<T>(v: any, max: number, at: string, read: (v: any, at: string) => T): T[] {
  if (!Array.isArray(v) || v.length > max) throw new Error(at);
  return v.map((x, i) => read(x, `${at}.${i}`));
}
export const id: Check = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);

export const readSteps = (v: unknown, at = 'steps'): Step[] => items(v, 20, at, (s, where) => {
  if (typeof s?.type !== 'string' || !Object.hasOwn(stepRules, s.type)) throw new Error(`${where}.type`);
  return { type: s.type, ...shape<object>(s, stepRules[s.type as Step['type']] as Record<string, Check>, where) } as Step;
});

/** How a button looks, without what it does. */
export const buttonLook = (b: any, at = 'button') => ({
  ...shape<Pick<Button, 'name' | 'icon' | 'confirm'>>(b, { name: text(40), icon: (i) => typeof i === 'string' && /^[a-z0-9-]{1,40}$/.test(i), confirm: isBool }, at),
  ...(b.color === undefined ? {} : shape<Pick<Button, 'color'>>(b, { color: (c) => typeof c === 'string' && /^[a-z]{1,12}$/.test(c) }, at)),
});
/** An address a phone may give a button: a page of the web, nothing that opens a program. */
export const isWeb = webUrl;

function readGroups(v: any, name: string): Group[] {
  const groups = items<Group>(v, 20, name, (g, at) => ({
    ...shape<Pick<Group, 'id' | 'name'>>(g, { id, name: text(40) }, at),
    buttons: items<Button>(g.buttons, 60, `${at}.buttons`, (b, where) => ({
      ...shape<Pick<Button, 'id'>>(b, { id }, where), ...buttonLook(b, where),
      steps: readSteps(b.steps, `${where}.steps`),
    })),
    ...(g.apps === undefined ? {} : { apps: items<GroupApp>(g.apps, maxGroupApps, `${at}.apps`, (a, where) => shape<GroupApp>(a, { app: text(300), name: text(200, 0) }, where)) }),
  }));
  const ids = groups.flatMap((g) => [g.id, ...g.buttons.map((b) => b.id)]);
  if (new Set(ids).size !== ids.length) throw new Error('ids');
  return groups;
}
/** A clean copy of what settings sent. Throws an Error naming the first bad field. */
export function readControl(v: any): Control {
  return {
    groups: readGroups(v?.groups, 'groups'), ...(v.mac !== undefined && { mac: readGroups(v.mac, 'mac') }), ...(v.linux !== undefined && { linux: readGroups(v.linux, 'linux') }),
    obs: shape(v.obs, { enabled: isBool, port: (p) => Number.isInteger(p) && p >= 1 && p <= 65535, password: text(200, 0) }, 'obs'),
  };
}

/** `image` names the picture a button shows instead of its icon, or ''. */
export const forPanel = (groups: Group[], image: (b: Button) => string = () => ''): PanelGroup[] =>
  groups.map((g) => ({ id: g.id, name: g.name, buttons: g.buttons.map((b) => ({ id: b.id, name: b.name, icon: b.icon, ...(b.color ? { color: b.color } : {}), confirm: b.confirm, image: image(b), ...(siteOf(b.steps) && { site: siteOf(b.steps) }) })), ...(g.apps?.length ? { apps: g.apps.map((a) => a.app) } : {}) }));

/** What this PC runs, as the lists of buttons call it. */
export const thisSystem: System = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';

/** A few shortcuts of that system, to show what is possible. */
export function workGroup(lang: Lang, system: System): Group {
  const es = lang === 'es', win = system === 'windows', mac = system === 'mac';
  const mod = mac ? 'win' : 'ctrl';
  const button = (key: string, name: string, icon: string, ...steps: Step[]): Button => ({ id: key, name, icon, confirm: false, steps });
  const keys = (k: string): Step => ({ type: 'keys', keys: k });
  return {
    id: 'start', name: es ? 'Trabajo' : 'Work',
    buttons: [
      button('browser', 'GitHub', 'brand-github', { type: 'url', url: 'https://github.com' }),
      ...(win ? [
        button('files', es ? 'Archivos' : 'Files', 'folder', keys('win+e')),
        button('desktop', es ? 'Escritorio' : 'Desktop', 'app-window', keys('win+d')),
      ] : []),
      button('capture', es ? 'Captura' : 'Screenshot', 'screenshot', keys(win ? 'win+printscreen' : mac ? 'shift+win+3' : 'printscreen')),
      button('copy', es ? 'Copiar' : 'Copy', 'copy', keys(`${mod}+c`)),
      button('paste', es ? 'Pegar' : 'Paste', 'clipboard', keys(`${mod}+v`)),
      button('focus', es ? 'Enfoque' : 'Focus', 'target-arrow', { type: 'audio', target: 'mic', action: 'mute', volume: 0 }, { type: 'pomodoro' }),
    ],
  };
}

export function defaultControl(lang: Lang, system = thisSystem): Control {
  const c: Control = { groups: [workGroup(lang, 'windows')], obs: { enabled: false, port: 4455, password: '' } };
  return system === 'windows' ? c : withGroups(c, system, [workGroup(lang, system)]);
}

/** Runs through the system's shell. Programs that stay open count as started after 10 seconds. */
function runCommand(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, detached: process.platform !== 'win32', stdio: 'ignore', windowsHide: true, cwd: os.homedir() });
    const timer = setTimeout(() => { child.unref(); resolve(true); }, 10_000);
    child.once('error', () => { clearTimeout(timer); resolve(false); }).once('exit', (code) => { clearTimeout(timer); resolve(code === 0); });
  });
}

export interface Tools {
  desktop: Desktop; obs: Obs; media: (a: MediaAction) => Promise<boolean>; pomodoro: () => void;
  /** Changes the theme of every panel. */
  theme: (theme: string) => void;
}

async function runStep(s: Step, { desktop, obs, media, pomodoro, theme }: Tools, result: RunResult): Promise<boolean> {
  switch (s.type) {
    case 'app': return desktop.open(s.target);
    case 'url': return desktop.open(s.url);
    case 'keys': return desktop.press(parseKeys(s.keys)!);
    case 'command': return runCommand(s.command);
    case 'webhook': {
      const body = s.method === 'POST' && s.body ? s.body : undefined;
      const json = body && /^\s*[[{]/.test(body);
      const r = await fetch(s.url, {
        method: s.method, body, signal: AbortSignal.timeout(10_000),
        headers: { ...(body && { 'Content-Type': json ? 'application/json' : 'text/plain' }), ...(s.auth && { Authorization: s.auth }) },
      });
      await r.body?.cancel();
      return r.ok;
    }
    case 'audio': return desktop.setVolume(s.target, s.action === 'set' ? { volume: s.volume } : { muted: s.action === 'toggle' ? 'toggle' : s.action === 'mute' });
    case 'media': return media(s.action);
    case 'obs': return s.action === 'record' ? obs.toggleRecord() : obs.setScene(s.scene);
    case 'system': return desktop.system(s.action);
    case 'pomodoro': pomodoro(); return true;
    case 'wait': await sleep(s.seconds * 1000); return true;
    case 'close': return (await desktop.closeNamed?.(s.name.replace(/\.exe$/i, ''))) ?? false;
    case 'output': return desktop.setOutput(s.id);
    case 'brightness': return (await desktop.setBrightness?.(s.screen ?? '', s.value)) ?? false;
    case 'display': return (await desktop.displayMode?.(s.mode)) ?? false;
    case 'theme': theme(s.theme); return true;
    case 'page': result.page = s.page; return true;
  }
}

/** Every step, even after one fails: for profiles, where each change stands on its own. Returns which failed; a program that was not open is as good as closed. */
export async function runAll(steps: Step[], tools: Tools): Promise<number[]> {
  const failed: number[] = [];
  for (const [i, s] of steps.entries()) if (!(await runStep(s, tools, { ok: true, step: 0 }).catch(() => false)) && s.type !== 'close') failed.push(i);
  return failed;
}

/** One step after another; stops at the first that fails. */
export async function runSteps(steps: Step[], tools: Tools): Promise<RunResult> {
  const result: RunResult = { ok: true, step: steps.length };
  for (const [i, s] of steps.entries()) {
    const ok = await runStep(s, tools, result).catch(() => false);
    if (!ok) return { ok: false, step: i + 1, ...(['app', 'url', 'keys'].includes(s.type) && tools.desktop.why && { why: tools.desktop.why }) };
  }
  return result;
}

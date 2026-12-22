import type { DisplayMode } from './desk.ts';
import type { Step } from './types.ts';

/**
 * A profile: a few things set on the PC (and the panel) with one tap, and put back with another.
 * Each `null` means "leave it as it is".
 */
export interface Profile {
  id: string;
  name: string;
  icon: string;
  color: string;
  brightness: number | null;
  volume: number | null;
  /** true: microphone on; false: muted. */
  mic: boolean | null;
  output: { id: string; name: string } | null;
  display: DisplayMode | null;
  theme: string | null;
  /** No longer used: profiles leave the panel on the page it is on. Kept so saved profiles still read. */
  page: string | null;
  /** Apps to open, from the PC's own list of installed apps. */
  open: { target: string; name: string }[];
  /** Program names to close, as the task manager shows them. */
  close: string[];
  /** Turning it off also closes what it opened. */
  closeOnOff: boolean;
}

/** How things were before the first profile went on; turning profiles off puts these back. */
export interface Before {
  brightness: { id: string; value: number }[];
  volume: number | null;
  mic: boolean | null;
  output: { id: string; name: string } | null;
  display: DisplayMode | null;
  theme: string;
}

export interface Profiles { list: Profile[]; active: string | null; before: Before | null }

export const maxProfiles = 12;
const modes = ['extend', 'clone', 'internal', 'external'];
const str = (v: unknown, max: number, min = 1): v is string => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const pct = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100;
const isTheme = (v: unknown): v is string => typeof v === 'string' && /^(auto|midnight|light|amber|oled|graphite|ocean|neon|arcade|cream|pastel|aurora|cover|c-[\w-]{1,40})$/.test(v);
const isProc = (v: unknown): v is string => str(v, 100) && /^[^\\/:*?"<>|]+$/.test(v);
const output = (v: any) => (v && str(v.id, 500) && str(v.name, 200, 0) ? { id: v.id, name: v.name } : null);

/** A profile as sent by a panel, or null when anything in it is wrong. */
export function readProfile(v: any): Profile | null {
  if (!v || typeof v !== 'object' || !/^[\w-]{1,40}$/.test(v.id ?? '') || !str(v.name, 40) || !str(v.icon, 60) || !str(v.color, 20, 0)) return null;
  const or = <T>(x: unknown, ok: (x: unknown) => boolean): T | null | undefined => (x === null || x === undefined ? null : ok(x) ? (x as T) : undefined);
  const brightness = or<number>(v.brightness, pct), volume = or<number>(v.volume, pct), mic = or<boolean>(v.mic, (x) => typeof x === 'boolean');
  const display = or<DisplayMode>(v.display, (x) => modes.includes(x as string)), theme = or<string>(v.theme, isTheme), page = or<string>(v.page, (x) => str(x, 40));
  const out = v.output === null || v.output === undefined ? null : output(v.output);
  if ([brightness, volume, mic, display, theme, page, out].includes(undefined) || (v.output && !out)) return null;
  if (!Array.isArray(v.open) || v.open.length > 8 || !v.open.every((a: any) => a && str(a.target, 1000) && str(a.name, 200, 0))) return null;
  if (!Array.isArray(v.close) || v.close.length > 8 || !v.close.every(isProc)) return null;
  return {
    id: v.id, name: v.name.trim(), icon: v.icon, color: v.color, brightness: brightness!, volume: volume!, mic: mic!, output: out,
    display: display!, theme: theme!, page: null, open: v.open.map((a: any) => ({ target: a.target, name: a.name })), close: [...v.close],
    closeOnOff: v.closeOnOff === true,
  };
}

export function readProfiles(v: unknown): Profile[] | null {
  if (!Array.isArray(v) || v.length > maxProfiles) return null;
  const list = v.map(readProfile);
  if (list.some((p) => !p) || new Set(list.map((p) => p!.id)).size !== list.length) return null;
  return list as Profile[];
}

export function readBefore(v: any): Before | null {
  if (!v || typeof v !== 'object' || !Array.isArray(v.brightness) || v.brightness.length > 8) return null;
  if (!v.brightness.every((b: any) => b && str(b.id, 100, 0) && pct(b.value))) return null;
  if (!(v.volume === null || pct(v.volume)) || !(v.mic === null || typeof v.mic === 'boolean') || !isTheme(v.theme)) return null;
  if (!(v.display === null || modes.includes(v.display)) || !(v.output === null || output(v.output))) return null;
  return { brightness: v.brightness.map((b: any) => ({ id: b.id, value: b.value })), volume: v.volume, mic: v.mic, output: v.output && output(v.output), display: v.display, theme: v.theme };
}

/** What turning `p` on does. Page changes are the panel's own business, so they are not steps. */
export function onSteps(p: Profile): Step[] {
  return [
    ...(p.display ? [{ type: 'display', mode: p.display } as const] : []),
    ...(p.brightness !== null ? [{ type: 'brightness', value: p.brightness } as const] : []),
    ...(p.output ? [{ type: 'output', id: p.output.id, name: p.output.name } as const] : []),
    ...(p.volume !== null ? [{ type: 'audio', target: 'master', action: 'set', volume: p.volume } as const] : []),
    ...(p.mic !== null ? [{ type: 'audio', target: 'mic', action: p.mic ? 'unmute' : 'mute', volume: 0 } as const] : []),
    ...(p.theme ? [{ type: 'theme', theme: p.theme } as const] : []),
    ...p.close.map((name) => ({ type: 'close', name }) as const),
    ...p.open.map((a) => ({ type: 'app', target: a.target, name: a.name }) as const),
  ];
}

/** What turning `p` off does: puts back what it changed, except what `next` (turned on right after) sets anyway. */
export function offSteps(p: Profile, before: Before, next: Profile | null = null): Step[] {
  const keep = (k: 'brightness' | 'volume' | 'mic' | 'output' | 'display' | 'theme') => p[k] !== null && (!next || next[k] === null);
  const opened = new Set((next?.open ?? []).map((a) => a.target));
  return [
    ...(keep('display') && before.display ? [{ type: 'display', mode: before.display } as const] : []),
    ...(keep('brightness') ? before.brightness.map((b) => ({ type: 'brightness', value: b.value, screen: b.id }) as const) : []),
    ...(keep('output') && before.output ? [{ type: 'output', id: before.output.id, name: before.output.name } as const] : []),
    ...(keep('volume') && before.volume !== null ? [{ type: 'audio', target: 'master', action: 'set', volume: before.volume } as const] : []),
    ...(keep('mic') && before.mic !== null ? [{ type: 'audio', target: 'mic', action: before.mic ? 'unmute' : 'mute', volume: 0 } as const] : []),
    ...(keep('theme') ? [{ type: 'theme', theme: before.theme } as const] : []),
    ...(p.closeOnOff ? p.open.filter((a) => !opened.has(a.target)).map((a) => ({ type: 'close', name: programOf(a.target) || plainName(a.name) }) as const).filter((s) => s.name) : []),
  ];
}

/** An app's shown name as a program name, when it can be one: "Spotify" yes, "Visual Studio Code" is tried as is. */
const plainName = (name: string) => (/^[^\\/:*?"<>|]{1,100}$/.test(name.trim()) ? name.trim() : '');

/** The program name an app's target starts, when it can be told from the target: "C:\…\Steam.exe" → "Steam". */
export function programOf(target: string): string {
  const m = /([^\\/:]+)\.exe(?:"|\s|$)/i.exec(target) ?? /([^\\/:]+)\.lnk$/i.exec(target);
  return m ? m[1] : '';
}

export const profileSteps = new Set(['display', 'brightness', 'output', 'audio', 'theme', 'close', 'app']);

export function defaultProfiles(es: boolean): Profile[] {
  const p = (id: string, name: string, icon: string, color: string, set: Partial<Profile>): Profile => ({
    id, name, icon, color, brightness: null, volume: null, mic: null, output: null, display: null, theme: null, page: null, open: [], close: [], closeOnOff: false, ...set,
  });
  return [
    p('profile-work', es ? 'Trabajo' : 'Work', 'briefcase', 'blue', { brightness: 80, mic: true, theme: 'midnight' }),
    p('profile-game', es ? 'Juego' : 'Game', 'device-gamepad-2', 'purple', { brightness: 100 }),
    p('profile-night', es ? 'Noche' : 'Night', 'moon', 'indigo', { brightness: 30, volume: 25, theme: 'amber' }),
  ];
}

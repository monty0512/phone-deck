import type { System } from './systems.ts';

/** Batch 2: the PC's screens and windows, the shutdown timer, the clipboard, files and notes. */

export interface ScreenInfo { id: string; primary: boolean; width: number; height: number; brightness: number }
export const displayModes = ['extend', 'clone', 'internal', 'external'] as const;
export type DisplayMode = (typeof displayModes)[number];

export interface WindowInfo { id: string; pid: number; title: string; app: string; min: boolean; max: boolean; front: boolean; screen: string; icon: string;
  /** The program, as the automatic pages know it. */ exe?: string }
/** How a window that is followed looks now. `same`: like the last time; `min`: minimized, so nobody draws it. */
export interface LivePicture { state: 'ok' | 'same' | 'min' | 'gone' | 'failed'; data?: string; mark?: string; width?: number; height?: number }
/** What part of it is wanted, from 0 to 1, how many pixels wide, and the mark of the last picture. */
export interface LivePart { x: number; y: number; w: number; h: number; px: number; seen: string }
/**
 * A finger on a window that is followed: where (0 to 1), how far the wheel turns (120 is one step; up and left are positive and negative as Windows has them),
 * or what to write. A text has no line breaks: Enter is asked for on its own.
 */
export interface Touch { id: string; kind: 'click' | 'scroll' | 'text' | 'enter'; x: number; y: number; dx: number; dy: number; text: string }
export type Touched = 'ok' | 'gone' | 'min' | 'admin' | 'covered' | 'blocked' | 'failed';
export const maxTouchText = 2000;
export function readTouch(v: any): Touch | null {
  const { id, kind, x = 0, y = 0, dx = 0, dy = 0, text = '' } = v ?? {};
  if (typeof id !== 'string' || !/^\d{1,20}$/.test(id) || !['click', 'scroll', 'text', 'enter'].includes(kind)) return null;
  if (![x, y].every((n) => typeof n === 'number' && n >= 0 && n <= 1) || ![dx, dy].every((n) => Number.isInteger(n) && Math.abs(n) <= 2400)) return null;
  if (typeof text !== 'string' || text.length > maxTouchText || (kind === 'text' && !text)) return null;
  return { id, kind, x, y, dx, dy, text: text.replace(/[\u0000-\u001f\u007f]+/g, ' ') };
}
export const windowActions = ['focus', 'min', 'max', 'restore', 'next', 'close'] as const;
export type WindowAction = (typeof windowActions)[number];

export const timerActions = ['suspend', 'shutdown', 'lock'] as const;
export type TimerAction = (typeof timerActions)[number];
/** `at` is when it fires; with `afterMedia` it fires once the music has been stopped for a while, or at `at` if that comes first. */
export interface Timer { action: TimerAction; at: number | null; afterMedia: boolean; started: number }

/** A computer connected to the phone, as the widgets name it. */
export interface PcName { id: string; name: string; system: System }
/** `pc`: whose clipboard it is in, when the phone has several computers. */
export interface ClipItem { id: number | string; text: string; time: number; from: 'pc' | 'phone'; pc?: PcName }
/** `pcs`: the computers a text can go to. */
export interface Clipboard { items: ClipItem[]; hidden: boolean; pcs?: PcName[] }
/** One of the computers connected to the phone, for the widget that shows them side by side. */
export interface PcView extends PcName { viewing: boolean; cpu: number | null; mem: number | null; temp: number | null; battery: { pct: number; charging: boolean } | null }

/** The https address a text is, if it is one and nothing else. */
export function linkOf(text: string): string {
  const s = text.trim();
  if (!/^https:\/\/\S{3,1990}$/i.test(s)) return '';
  try { const u = new URL(s); return u.username || u.password || !u.hostname.includes('.') ? '' : s; } catch { return ''; }
}

export interface SharedFile { name: string; size: number; time: number }
/** What macOS asks its user before a program may do it. */
export type MacPermission = 'access' | 'screen';
export interface Files { outbox: SharedFile[]; folder: string }

/** `from`: the meeting it was written in. */
export interface Note { id: string; text: string; done: boolean; at: number; from?: string }

/** A file name that is safe on Windows, Linux and macOS, from whatever the phone calls it. */
export function safeName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const clean = base.replace(/[<>:"|?*\u0000-\u001f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 150);
  if (!clean || /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(clean)) return `archivo-${Date.now()}`;
  return clean;
}

/** One tab of a browser window, by its place in the tab strip. */
export interface BrowserTab { i: number; name: string; selected: boolean }

/** Batch 2: the PC's screens and windows, the shutdown timer, the clipboard, files and notes. */

export interface ScreenInfo { id: string; primary: boolean; width: number; height: number; brightness: number }
export const displayModes = ['extend', 'clone', 'internal', 'external'] as const;
export type DisplayMode = (typeof displayModes)[number];

export interface WindowInfo { id: string; pid: number; title: string; app: string; min: boolean; max: boolean; front: boolean; screen: string; icon: string;
  /** The program, as the automatic pages know it. */ exe?: string }
export const windowActions = ['focus', 'min', 'max', 'restore', 'next', 'close'] as const;
export type WindowAction = (typeof windowActions)[number];

export const timerActions = ['suspend', 'shutdown', 'lock'] as const;
export type TimerAction = (typeof timerActions)[number];
/** `at` is when it fires; with `afterMedia` it fires once the music has been stopped for a while, or at `at` if that comes first. */
export interface Timer { action: TimerAction; at: number | null; afterMedia: boolean; started: number }

export interface ClipItem { id: number; text: string; time: number; from: 'pc' | 'phone' }
export interface Clipboard { items: ClipItem[]; hidden: boolean }

export interface SharedFile { name: string; size: number; time: number }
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

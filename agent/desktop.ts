import type { BrowserTab, DisplayMode, MacPermission, ScreenInfo, WindowAction, WindowInfo, LivePart, LivePicture, Touch, Touched } from '../shared/desk.ts';
import { spawn } from 'node:child_process';
import path from 'node:path';
import type { Audio, Call, CallAction, Capture, Game, FrameRate, Levels, Photo, PhotoList, RunningGame, SpeedState, SystemAction, Watched } from '../shared/types.ts';
import type { FoundFile } from '../shared/search.ts';
import { UnixDesktop } from './desktop-unix.ts';
import { WindowsDesktop } from './desktop-windows.ts';
import type { Shortcut } from './keys.ts';

export interface VolumeChange { volume?: number; muted?: boolean | 'toggle' }
export interface InstalledApp { name: string; target: string }
/** An app with a window, as the system lists it. `file` is its program, '' when it cannot be read. */
export interface WindowedApp { pid: number; started: number; name: string; title: string; file: string; windows: number; hung: boolean }

/** Acting on the computer. Every answer says whether it worked. */
export interface Desktop {
  audio(): Promise<Audio | null>;
  /** `target` is 'master', 'mic', or 'app:' and the program's name. */
  setVolume(target: string, change: VolumeChange): Promise<boolean>;
  setOutput(id: string): Promise<boolean>;
  setInput(id: string): Promise<boolean>;
  /** Opens the system's own sound settings. */
  soundSettings?(): Promise<boolean>;
  press(keys: Shortcut): Promise<boolean>;
  /** An app, a file, a folder or an address, with whatever program the system uses for it. */
  open(target: string): Promise<boolean>;
  apps(): Promise<InstalledApp[]>;
  /** The app's own icon as a PNG, where the system can give it. */
  icon(target: string): Promise<Buffer | null>;
  system(action: SystemAction): Promise<boolean>;
  /** The apps with a window, in the order the system keeps them. */
  openApps(): Promise<WindowedApp[]>;
  /** Asks an app's windows to close, as their own X does. True if it had any. */
  closeApp(pid: number): Promise<boolean>;
  /** Brings the chat app forward and looks for a chat with its own search. Windows only. */
  openChat?(how: ChatRecipe, launch: string, query: string): Promise<{ result: string; title?: string; window?: number } | null>;
  /** Pastes text into the app opened by openChat, and sends it with Enter when told. */
  typeChat?(window: number, text: string, send: boolean): Promise<string | null>;
  /** The game being played, whether Discord is in a call, the sound levels since last asked and what the alerts watch. */
  play?(needs: { net: boolean; downloads: boolean; levels: boolean }): Promise<{ watch?: Watched | null; game: RunningGame | null; discord: boolean | null; call?: Call | null; levels: Levels | null; fps?: FrameRate | null } | null>;
  /** Before a video call opens: lowers the other programs until it ends. False for a call this app has no buttons for. */
  beginCall?(link: string): Promise<boolean>;
  endCall?(): Promise<void>;
  /** One of the call's own buttons: what native-windows.cs Calls.Act answers. */
  callAct?(action: CallAction): Promise<string | null>;
  /** Asks Windows (an administrator prompt on the PC) for the permission to count frames. */
  allowFrames?(): Promise<boolean>;
  /** The PC's internet speed tests of today, and whether one is running. */
  speed?(): Promise<SpeedState | null>;
  startSpeed?(): Promise<boolean>;
  /** Photos in a folder of the PC, newest first, and one of them made small. */
  photos?(folder: string): Promise<PhotoList | null>;
  photo?(file: string, max: number): Promise<Photo | null>;
  /** The installed games of every store, most recently played first. */
  games?(): Promise<Game[] | null>;
  /** The picture of a game from that list: its cover, or its icon. */
  gameCover?(id: string): Promise<Buffer | null>;
  /** Opens a game from that list through its store. */
  launchGame?(id: string): Promise<boolean>;
  /** The screens and their brightness (-1 when it cannot be read). Windows only, like the rest below. */
  screens?(): Promise<ScreenInfo[]>;
  /** `id` '' sets every screen. */
  setBrightness?(id: string, value: number): Promise<boolean>;
  displayMode?(mode: DisplayMode): Promise<boolean>;
  screensOff?(): Promise<boolean>;
  /** A small JPEG of the window as it looks now; null when minimized. */
  thumb?(id: string, width: number): Promise<Buffer | null>;
  /** A piece of a window as it looks now, several times a second if asked. Windows only. */
  live?(id: string, part: LivePart): Promise<LivePicture | null>;
  /** Clicks, scrolls or writes in a window that is followed. Windows only. */
  touch?(t: Touch): Promise<Touched | null>;
  /** The mode Windows+P last set, when Windows says. */
  currentMode?(): Promise<DisplayMode | null>;
  /** A browser window's tabs; null when it is not a browser or cannot be read. */
  tabs?(id: string): Promise<BrowserTab[] | null>;
  tabAct?(id: string, i: number, name: string, action: 'select' | 'close'): Promise<boolean>;
  /** Why the last of its windows, keys or programs did not work, when the system says it: see RunResult. */
  readonly why?: string | null;
  /** A Mac that does not let its windows be pictured yet. */
  readonly noPictures?: boolean;
  /** Opens the page of System Settings where that permission is given. */
  allow?(what: MacPermission): Promise<boolean>;
  windows?(): Promise<(Omit<WindowInfo, 'icon'> & { file: string })[]>;
  windowAct?(id: string, action: WindowAction): Promise<boolean>;
  /** Asks the windows of every program with this name to close. */
  closeNamed?(name: string): Promise<boolean>;
  /** The clipboard's text; `hidden` when a password manager marked it private. */
  clipRead?(): Promise<{ seq: number; text?: string | null; hidden?: boolean } | null>;
  clipWrite?(text: string): Promise<boolean>;
  /** Files by name, from Windows' own index; null when it cannot be asked. */
  findFiles?(query: string): Promise<FoundFile[] | null>;
  /** Opens a file the last searches found, or shows it in its folder. Anything that could run is only shown. */
  openFound?(file: string, folder: boolean): Promise<boolean>;
  /** One screen as it looks now, by the id screens() gives. */
  capture?(id: string): Promise<Capture | null>;
  /** Puts the last capture on the clipboard, if it is still that one. */
  copyCapture?(id: string): Promise<boolean>;
  stop(): void;
}

/** How to reach a chat in one app: its program names, the keys of its search, the keys that open the first result, and how long results take. */
export interface ChatRecipe { procs: string[]; search: number[]; pick: number[]; wait: number }

export const createDesktop = (): Desktop => (process.platform === 'win32' ? new WindowsDesktop() : new UnixDesktop());

/** The program's name as the buttons, profiles and automatic pages know it. */
export const programName = (a: WindowedApp) => (/\.(app|desktop)$/.test(a.file) ? a.name : path.basename(a.file || a.name).replace(/\.exe$/i, ''));

/** Starts a program without waiting for it. True once the system has accepted it. */
export function launch(command: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.once('error', () => resolve(false)).once('spawn', () => { child.unref(); resolve(true); });
  });
}

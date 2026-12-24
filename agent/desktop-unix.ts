import path from 'node:path';
import type { BrowserTab, MacPermission, ScreenInfo, WindowAction, WindowInfo } from '../shared/desk.ts';
import type { FoundFile } from '../shared/search.ts';
import type { Audio, Capture, Game, Levels, Media, RunningGame, Photo, PhotoList, SpeedState, SystemAction, Watched } from '../shared/types.ts';
import type { Desktop, InstalledApp, VolumeChange, WindowedApp } from './desktop.ts';
import type { Shortcut } from './keys.ts';
import { Helper } from './powershell.ts';

/** unix.pl does the work, the same that a computer connected by command runs. */
export const unixHelper = () => new Helper('perl', [path.join(import.meta.dirname, 'unix.pl'), '--serve']);

/** What each part needs on Linux (pactl, xdotool, wmctrl…) is in the README; what is missing answers null or false. */
export class UnixDesktop implements Desktop {
  // Separate from the readings: a slow one must not hold back a button.
  private readonly helper = unixHelper();
  // Searching files or making photos small takes a moment; a button does not wait for it.
  private readonly slow = unixHelper();
  /** The readings of every second. */
  private readonly listen = unixHelper();
  /** A browser waits for its user the first time it is asked for its tabs. */
  private readonly browser = unixHelper();
  private ask(request: object): Promise<any> { return this.helper.ask(JSON.stringify(request)); }
  private later(request: object): Promise<any> { return this.slow.ask(JSON.stringify(request)); }
  stop(): void { for (const h of [this.helper, this.slow, this.listen, this.browser]) h.stop(); }

  audio() { return this.ask({ do: 'audio-read' }) as Promise<Audio | null>; }
  async setVolume(target: string, { volume, muted }: VolumeChange) { return (await this.ask({ do: 'audio', target, volume, muted }))?.ok === true; }
  async setOutput(id: string) { return (await this.ask({ do: 'audio', output: id }))?.ok === true; }
  async setInput(id: string) { return (await this.ask({ do: 'audio', input: id }))?.ok === true; }
  async soundSettings() { return (await this.ask({ do: 'audio', settings: true }))?.ok === true; }
  why: string | null = null;
  noPictures = false;
  private async told(request: object) { const r = await this.ask(request); this.why = r?.why ?? null; return r?.ok === true; }
  async press(keys: Shortcut) { return this.told({ do: 'press', keys: [...keys.modifiers, keys.key].join('+') }); }
  async open(target: string) { return this.told({ do: 'launch', target }); }
  async icon(target: string): Promise<Buffer | null> { const r = await this.later({ do: 'icon', target }); return r?.data ? Buffer.from(r.data, 'base64') : null; }
  async apps(): Promise<InstalledApp[]> { return (await this.ask({ do: 'apps' }))?.list ?? []; }
  async openApps(): Promise<WindowedApp[]> { return (await this.ask({ do: 'open-apps' }))?.list ?? []; }
  async closeApp(pid: number) { return (await this.ask({ do: 'close-app', pid })) === true; }
  async closeNamed(name: string) { return (await this.ask({ do: 'close-named', name })) === true; }
  async play(needs: { net: boolean; downloads: boolean; levels: boolean }) {
    const r = await this.listen.ask(JSON.stringify({ do: 'play', ...needs })) as { watch: Watched; game: RunningGame | null; levels: Levels | null } | null;
    return { watch: r?.watch ?? null, game: r?.game ?? null, discord: null, levels: r?.levels ?? null };
  }
  async games(): Promise<Game[] | null> { return (await this.later({ do: 'games' }))?.list ?? null; }
  async gameCover(id: string): Promise<Buffer | null> { const r = await this.later({ do: 'game-cover', id }); return r?.data ? Buffer.from(r.data, 'base64') : null; }
  async launchGame(id: string) { return (await this.later({ do: 'game-launch', id }))?.ok === true; }
  async findFiles(query: string): Promise<FoundFile[] | null> { return (await this.later({ do: 'find', query }))?.list ?? null; }
  async openFound(file: string, folder: boolean) { return (await this.later({ do: 'open-found', path: file, folder }))?.ok === true; }
  async capture(id: string): Promise<Capture | null> { return (await this.ask({ do: 'capture', id }))?.result ?? null; }
  async copyCapture(id: string) { return (await this.ask({ do: 'capture-copy', id }))?.ok === true; }
  async speed(): Promise<SpeedState | null> { return (await this.ask({ do: 'speed' }))?.state ?? null; }
  async startSpeed() { return (await this.ask({ do: 'speed-start' }))?.ok === true; }
  async photos(folder: string): Promise<PhotoList | null> { return (await this.later({ do: 'photos', folder }))?.result ?? null; }
  async photo(file: string, max: number): Promise<Photo | null> { return (await this.later({ do: 'photo', path: file, max }))?.result ?? null; }
  async screens(): Promise<ScreenInfo[]> { return (await this.ask({ do: 'screens' }))?.list ?? []; }
  async setBrightness(id: string, value: number) { return (await this.ask({ do: 'brightness', id, value }))?.ok === true; }
  async screensOff() { return (await this.ask({ do: 'screens-off' }))?.ok === true; }
  async windows(): Promise<(Omit<WindowInfo, 'icon'> & { file: string })[]> { const r = await this.ask({ do: 'windows-all' }); this.why = r?.problem ?? null; this.noPictures = r?.noPictures === true; return r?.list ?? []; }
  async allow(what: MacPermission) { return (await this.ask({ do: 'allow', what }))?.ok === true; }
  async windowAct(id: string, action: WindowAction) { return (await this.ask({ do: 'window', id, action }))?.ok === true; }
  async thumb(id: string, width: number): Promise<Buffer | null> { const r = await this.later({ do: 'thumb', id, width }); return r?.data ? Buffer.from(r.data, 'base64') : null; }
  async tabs(id: string): Promise<BrowserTab[] | null> { return (await this.browser.ask(JSON.stringify({ do: 'tabs', id })))?.list ?? null; }
  async tabAct(id: string, i: number, name: string, action: 'select' | 'close') { return (await this.browser.ask(JSON.stringify({ do: 'tab', id, i, name, action })))?.ok === true; }
  async clipRead() { return this.ask({ do: 'clip-read' }); }
  async clipWrite(text: string) { return (await this.ask({ do: 'clip-write', text }))?.ok === true; }
  async system(action: SystemAction) { return (await this.ask({ do: 'system', action }))?.ok === true; }
}

/** Music and its picture, for the readings: on a process of their own. */
export class UnixMedia {
  private readonly helper = unixHelper();
  private ask(request: object): Promise<any> { return this.helper.ask(JSON.stringify(request)); }
  stop(): void { this.helper.stop(); }
  read() { return this.ask({ do: 'media-read' }) as Promise<Media | null>; }
  async act(action: string, at = 0, mode = '') { return (await this.ask({ do: 'media', action, at, mode }))?.ok === true; }
  async cover(): Promise<{ type: string; data: Buffer } | null> {
    const r = await this.ask({ do: 'cover' });
    if (!r?.data) return null;
    const data = Buffer.from(r.data, 'base64');
    return { type: data[0] === 0x89 ? 'image/png' : 'image/jpeg', data };
  }
}

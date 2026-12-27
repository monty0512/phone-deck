import type { BrowserTab, DisplayMode, LivePart, LivePicture, Touch, Touched, ScreenInfo, WindowAction } from '../shared/desk.ts';
import fs from 'node:fs';
import path from 'node:path';
import type { FoundFile } from '../shared/search.ts';
import type { Audio, CallAction, Capture, SystemAction, Photo, PhotoList, SpeedState } from '../shared/types.ts';
import { launch, type Desktop, type InstalledApp, type VolumeChange, type WindowedApp } from './desktop.ts';
import type { Shortcut } from './keys.ts';
import { PowerShell } from './powershell.ts';

const source = path.join(import.meta.dirname, 'native-windows.cs').replaceAll("'", "''");
const script = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try { Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, PresentationCore; Add-Type -TypeDefinition ([IO.File]::ReadAllText('${source}')) -ReferencedAssemblies System.Drawing, System.Windows.Forms, System.Management, UIAutomationClient, UIAutomationTypes, WindowsBase, PresentationCore, System.Xaml, System.Data } catch {}
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $answer = $null
  try {
    $r = ConvertFrom-Json $line
    $answer = switch ($r.do) {
      'audio' { [DeskPilot.Native]::Read() }
      'set' { [DeskPilot.Native]::Set($r.kind, $r.app, $r.volume, $r.mute) }
      'output' { [DeskPilot.Native]::SetOutput($r.id) }
      'input' { [DeskPilot.Native]::SetInput($r.id) }
      'press' { [DeskPilot.Native]::Press([int[]]$r.codes) }
      'open' {
        $info = New-Object Diagnostics.ProcessStartInfo $r.target
        $info.UseShellExecute = $true
        $info.WorkingDirectory = $env:USERPROFILE
        [void][Diagnostics.Process]::Start($info)
        $true
      }
      'icon' { $png = [DeskPilot.Native]::Icon($r.target, 256); if ($png) { @{ data = $png } } }
      'open-apps' { @{ list = @([DeskPilot.Apps]::List()) } }
      'close-app' { [DeskPilot.Apps]::Close([int]$r.pid) -gt 0 }
      'chat-reply' { [DeskPilot.Chat]::Reply([string]$r.app, [string]$r.aumid, [string]$r.who, [string]$r.text) }
      'chat-show' { [DeskPilot.Chat]::Show([string]$r.app, [string]$r.aumid) }
      'ring' { @{ result = [DeskPilot.Ring]::Act([string]$r.id, [string]$r.action) } }
      'screens' { @{ list = @([DeskPilot.Screens]::List()) } }
      'brightness' { [DeskPilot.Screens]::SetBrightness([string]$r.id, [int]$r.value) }
      'display' { [DeskPilot.Screens]::Mode([string]$r.mode) }
      'screens-off' { [DeskPilot.Screens]::Off() }
      'mode' { @{ mode = [DeskPilot.Screens]::CurrentMode() } }
      'tabs' { $t = [DeskPilot.Tabs]::List([string]$r.id); @{ list = $(if ($t -ne $null) { ,@($t) } else { $null }) } }
      'thumb' { @{ data = [DeskPilot.Wins]::Thumb([string]$r.id, [int]$r.width) } }
      'tab' { [DeskPilot.Tabs]::Act([string]$r.id, [int]$r.i, [string]$r.name, [string]$r.action) }
      'windows' { @{ list = @([DeskPilot.Wins]::List()) } }
      'play' { @{ game = [DeskPilot.Play]::Running(); discord = [DeskPilot.Play]::DiscordInCall(); call = [DeskPilot.Calls]::Now(); ring = [DeskPilot.Ring]::Now(); levels = [DeskPilot.Play]::Levels(); fps = [DeskPilot.Frames]::Now(); watch = [DeskPilot.Watch]::Now([bool]$r.net, [bool]$r.downloads) } }
      'call-begin' { [DeskPilot.Calls]::Begin([string]$r.link) }
      'call-end' { [DeskPilot.Calls]::End(); $true }
      'call' { @{ result = [DeskPilot.Calls]::Act([string]$r.action) } }
      'fps-allow' { [DeskPilot.Frames]::Allow() }
      'speed' { [DeskPilot.Speed]::State() }
      'speed-start' { [DeskPilot.Speed]::Start() }
      'photos' { [DeskPilot.Photos]::List([string]$r.folder) }
      'photo' { [DeskPilot.Photos]::Get([string]$r.path, [int]$r.max) }
      'games' { @{ list = @([DeskPilot.Play]::Games()) } }
      'launch' { [DeskPilot.Play]::Launch([string]$r.id) }
      'game-cover' { @{ data = [DeskPilot.Play]::Cover([string]$r.id) } }
      'window' { [DeskPilot.Wins]::Act([string]$r.id, [string]$r.action) }
      'touch' { [DeskPilot.Wins]::Touch([string]$r.id, [string]$r.kind, [double]$r.x, [double]$r.y, [int]$r.dx, [int]$r.dy, [string]$r.text) }
      'close-named' { [DeskPilot.Wins]::CloseApp([string]$r.name) -gt 0 }
      'find' { @{ list = [DeskPilot.Finder]::Files([string]$r.query) } }
      'open-found' { [DeskPilot.Finder]::Open([string]$r.path, [bool]$r.folder) }
      'capture' { [DeskPilot.Capture]::Take([string]$r.id) }
      'capture-copy' { [DeskPilot.Capture]::Copy([string]$r.id) }
      'clip-read' { [DeskPilot.Clip]::Read() }
      'clip-write' { [DeskPilot.Clip]::Write([string]$r.text) }
      'apps' { @{ list = @(Get-StartApps | ForEach-Object { @{ name = $_.Name.Trim(); target = 'shell:AppsFolder\\' + $_.AppID } }) } }
    }
  } catch { $answer = $null }
  if ($null -eq $answer) { [Console]::Out.WriteLine('null') } else { [Console]::Out.WriteLine((ConvertTo-Json $answer -Compress -Depth 4)) }
}
`;

/** Follows the windows someone looks at on a panel. Several pictures a second, so neither a button nor a reading waits behind them. */
const viewer = `${script.slice(0, script.indexOf('while ('))}
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $a = $null
  try { $r = ConvertFrom-Json $line; $a = [DeskPilot.Wins]::Live([string]$r.id, [double]$r.x, [double]$r.y, [double]$r.w, [double]$r.h, [int]$r.px, [string]$r.seen) } catch { }
  if ($null -eq $a) { [Console]::Out.WriteLine('null') } else { [Console]::Out.WriteLine((ConvertTo-Json $a -Compress)) }
}
`;

/** PowerShell reads its input in the system's old code page, so anything beyond ASCII goes escaped. */
const ascii = (v: unknown) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

export class WindowsDesktop implements Desktop {
  // Separate from the readings: a slow one must not hold back a button.
  private readonly shell = new PowerShell(script);
  private ask(request: object): Promise<any> { return this.shell.ask(ascii(request)); }
  /** Three, so that while one picture is on its way the next is being taken; those that are not needed do not start. */
  private readonly viewers = [0, 1, 2].map(() => ({ shell: new PowerShell(viewer), busy: 0 }));
  private idle: ReturnType<typeof setTimeout> | undefined;
  stop(): void { clearTimeout(this.idle); for (const v of this.viewers) v.shell.stop(); this.shell.stop(); }
  live(id: string, part: LivePart): Promise<LivePicture | null> {
    // Nobody looking for a while: it goes, and comes back when it is needed.
    clearTimeout(this.idle);
    this.idle = setTimeout(() => { for (const v of this.viewers) v.shell.stop(); }, 60_000);
    this.idle.unref?.();
    const v = this.viewers.reduce((a, b) => (b.busy < a.busy ? b : a));
    v.busy++;
    return (v.shell.ask(ascii({ id, ...part })) as Promise<LivePicture | null>).finally(() => v.busy--);
  }

  audio() { return this.ask({ do: 'audio' }) as Promise<Audio | null>; }
  async setVolume(target: string, { volume, muted }: VolumeChange) {
    const app = target.startsWith('app:');
    return (await this.ask({
      do: 'set', kind: app ? 'app' : target, app: app ? target.slice(4) : '',
      volume: volume ?? -1, mute: muted === undefined ? -1 : muted === 'toggle' ? 2 : Number(muted),
    })) === true;
  }
  async setOutput(id: string) { return (await this.ask({ do: 'output', id })) === true; }
  async setInput(id: string) { return (await this.ask({ do: 'input', id })) === true; }
  async press(keys: Shortcut) { return (await this.ask({ do: 'press', codes: keys.codes })) === true; }
  async open(target: string) {
    if (/^[a-z]:\\/i.test(target) && !fs.existsSync(target)) return false;
    return (await this.ask({ do: 'open', target })) === true;
  }
  async icon(target: string): Promise<Buffer | null> {
    const r = await this.ask({ do: 'icon', target });
    return r?.data ? Buffer.from(r.data, 'base64') : null;
  }
  async apps(): Promise<InstalledApp[]> { return (await this.ask({ do: 'apps' }))?.list ?? []; }
  async openApps(): Promise<WindowedApp[]> { return (await this.ask({ do: 'open-apps' }))?.list ?? []; }
  async closeApp(pid: number) { return (await this.ask({ do: 'close-app', pid })) === true; }
  replyChat(app: string, aumid: string, who: string, text: string): Promise<{ result: string; chat?: string } | null> { return this.ask({ do: 'chat-reply', app, aumid, who, text }); }
  async showChat(app: string, aumid: string) { return (await this.ask({ do: 'chat-show', app, aumid })) === true; }
  async ringAct(id: string, action: string): Promise<string | null> { return (await this.ask({ do: 'ring', id, action }))?.result ?? null; }
  play(needs: { net: boolean; downloads: boolean }) { return this.ask({ do: 'play', ...needs }); }
  async findFiles(query: string): Promise<FoundFile[] | null> { return (await this.ask({ do: 'find', query }))?.list ?? null; }
  async openFound(file: string, folder: boolean) { return (await this.ask({ do: 'open-found', path: file, folder })) === true; }
  capture(id: string) { return this.ask({ do: 'capture', id }) as Promise<Capture | null>; }
  async copyCapture(id: string) { return (await this.ask({ do: 'capture-copy', id })) === true; }
  async beginCall(link: string) { return (await this.ask({ do: 'call-begin', link })) === true; }
  async endCall() { await this.ask({ do: 'call-end' }); }
  async callAct(action: CallAction): Promise<string | null> { return (await this.ask({ do: 'call', action }))?.result ?? null; }
  async allowFrames() { return (await this.ask({ do: 'fps-allow' })) === true; }
  speed() { return this.ask({ do: 'speed' }) as Promise<SpeedState | null>; }
  async startSpeed() { return (await this.ask({ do: 'speed-start' })) === true; }
  photos(folder: string) { return this.ask({ do: 'photos', folder }) as Promise<PhotoList | null>; }
  photo(file: string, max: number) { return this.ask({ do: 'photo', path: file, max }) as Promise<Photo | null>; }
  async games() { return (await this.ask({ do: 'games' }))?.list ?? null; }
  async launchGame(id: string) { return (await this.ask({ do: 'launch', id })) === true; }
  async gameCover(id: string) { const r = await this.ask({ do: 'game-cover', id }); return r?.data ? Buffer.from(r.data, 'base64') : null; }
  async screens(): Promise<ScreenInfo[]> { return (await this.ask({ do: 'screens' }))?.list ?? []; }
  async setBrightness(id: string, value: number) { return (await this.ask({ do: 'brightness', id, value })) === true; }
  async displayMode(mode: DisplayMode) { return (await this.ask({ do: 'display', mode })) === true; }
  async screensOff() { return (await this.ask({ do: 'screens-off' })) === true; }
  async thumb(id: string, width: number): Promise<Buffer | null> {
    const r = await this.ask({ do: 'thumb', id, width });
    return r?.data ? Buffer.from(r.data, 'base64') : null;
  }
  async currentMode(): Promise<DisplayMode | null> { return (await this.ask({ do: 'mode' }))?.mode ?? null; }
  async tabs(id: string): Promise<BrowserTab[] | null> { return (await this.ask({ do: 'tabs', id }))?.list ?? null; }
  async tabAct(id: string, i: number, name: string, action: 'select' | 'close') { return (await this.ask({ do: 'tab', id, i, name, action })) === true; }
  async windows() { return (await this.ask({ do: 'windows' }))?.list ?? []; }
  async windowAct(id: string, action: WindowAction) { return (await this.ask({ do: 'window', id, action })) === true; }
  touch(t: Touch): Promise<Touched | null> { return this.ask({ do: 'touch', ...t }); }
  async closeNamed(name: string) { return (await this.ask({ do: 'close-named', name })) === true; }
  async clipRead() { return this.ask({ do: 'clip-read' }); }
  async clipWrite(text: string) { return (await this.ask({ do: 'clip-write', text })) === true; }
  system(action: SystemAction) {
    if (action === 'lock') return launch('rundll32.exe', ['user32.dll,LockWorkStation']);
    if (action === 'shutdown') return launch('shutdown.exe', ['/s', '/t', '0']);
    // Waits a moment, so the panel hears back before the computer sleeps.
    return launch('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Start-Sleep -Milliseconds 500; Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"]);
  }
}

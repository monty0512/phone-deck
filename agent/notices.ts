import { chatApp, chatOf, confirms, type ChatApp, type Notice, type ReplyResult } from '../shared/notices.ts';
import type { ChatRecipe, Desktop } from './desktop.ts';
import { PowerShell } from './powershell.ts';

/** Windows lets any program of the signed-in person read the notifications, once they allow it in Privacy → Notifications. */
const script = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$listener = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
  [void][Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime]
  [void][Windows.UI.Notifications.UserNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
  $listener = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
} catch {}
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $answer = $null
  try {
    if (-not $listener) { $answer = @{ access = 'none' } }
    else {
      $access = [string]$listener.GetAccessStatus()
      if ($access -ne 'Allowed') { $answer = @{ access = $access } }
      else {
        $type = [System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
        $task = $asTask.MakeGenericMethod($type).Invoke($null, @($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)))
        $list = @()
        if ($task.Wait(3000)) {
          foreach ($n in $task.Result) {
            $app = ''; $aumid = ''
            try { $app = $n.AppInfo.DisplayInfo.DisplayName } catch {}
            try { $aumid = $n.AppInfo.AppUserModelId } catch {}
            $texts = @()
            try { $texts = @($n.Notification.Visual.GetBinding('ToastGeneric').GetTextElements() | ForEach-Object { $_.Text }) } catch {}
            $list += ,@{ id = [string]$n.Id; app = [string]$app; aumid = [string]$aumid; time = $n.CreationTime.ToUnixTimeMilliseconds(); texts = $texts }
          }
        }
        $answer = @{ access = $access; list = $list }
      }
    }
  } catch { $answer = $null }
  if ($null -eq $answer) { [Console]::Out.WriteLine('null') } else { [Console]::Out.WriteLine((ConvertTo-Json $answer -Compress -Depth 5)) }
}
`;

// Virtual key codes.
const CTRL = 0x11, ENTER = 0x0d, DOWN = 0x28, E = 0x45, F = 0x46, K = 0x4b;
const recipes: Record<ChatApp, ChatRecipe> = {
  teams: { procs: ['ms-teams', 'Teams'], search: [CTRL, E], pick: [DOWN, ENTER], wait: 1800 },
  slack: { procs: ['slack'], search: [CTRL, K], pick: [ENTER], wait: 1200 },
  discord: { procs: ['Discord'], search: [CTRL, K], pick: [ENTER], wait: 900 },
  whatsapp: { procs: ['WhatsApp', 'WhatsApp.Root'], search: [CTRL, F], pick: [DOWN, ENTER], wait: 1200 },
};

interface Raw { id: string; app: string; aumid: string; time: number; texts: string[] }
interface Kept extends Notice { aumid: string }

/**
 * Watches the PC's notifications while a panel is open, and hands new ones from the chosen apps to the panels.
 * Their text stays in memory only, for the last few, so a panel can answer them.
 */
export class Notices {
  private readonly shell = new PowerShell(script);
  private readonly seen = new Set<string>();
  private readonly kept: Kept[] = [];
  private timer: NodeJS.Timeout | null = null;
  private first = true;
  private busy = false;
  access = '';
  /** Apps that had notifications lately, so the settings can offer them. */
  readonly apps = new Set<string>();

  private readonly allowed: () => string[];
  private readonly watching: () => boolean;
  private readonly show: (n: Notice) => void;
  private readonly desktop: Desktop;
  constructor(desktop: Desktop, allowed: () => string[], watching: () => boolean, show: (n: Notice) => void) {
    this.desktop = desktop; this.allowed = allowed; this.watching = watching; this.show = show;
  }

  start(): void {
    if (process.platform !== 'win32' || this.timer) return;
    this.timer = setInterval(() => void this.check(), 3000);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.shell.stop();
  }

  async check(): Promise<void> {
    if (this.busy) return;
    if (!this.watching() || !this.allowed().length) { this.first = true; return; }
    this.busy = true;
    try {
      const r: { access: string; list?: Raw[] } | null = await this.shell.ask('list');
      if (!r) return;
      this.access = r.access;
      const allowed = new Set(this.allowed().map((a) => a.toLowerCase()));
      for (const n of r.list ?? []) {
        if (!n.app) continue;
        this.apps.add(n.app);
        if (this.seen.has(n.id)) continue;
        this.seen.add(n.id);
        // What was already there when the panel opened is not news.
        if (this.first || !allowed.has(n.app.toLowerCase())) continue;
        const [who = '', ...rest] = (n.texts ?? []).map((t) => String(t ?? '').trim()).filter(Boolean);
        const notice: Kept = {
          id: n.id, app: n.app.slice(0, 60), aumid: n.aumid, who: who.slice(0, 120), text: rest.join('\n').slice(0, 600), time: n.time || Date.now(),
          reply: !!this.desktop.openChat && chatApp(n.app) !== null && who !== '',
        };
        this.kept.unshift(notice);
        this.kept.length = Math.min(this.kept.length, 20);
        const { aumid: _, ...shown } = notice;
        this.show(shown);
      }
      if (this.seen.size > 2000) this.seen.clear();
      this.first = false;
    } finally { this.busy = false; }
  }

  /** Whether Windows lets Phone Deck read them, and which apps have some now; for the settings, without showing anything. */
  async peek(): Promise<void> {
    if (process.platform !== 'win32') return;
    const r: { access: string; list?: Raw[] } | null = await this.shell.ask('list');
    if (!r) return;
    this.access = r.access;
    for (const n of r.list ?? []) if (n.app) this.apps.add(n.app);
  }

  /** Opens the chat the notice came from and types the answer; sends it only when the window shows that chat. */
  async reply(id: string, text: string): Promise<{ result: ReplyResult; chat?: string }> {
    const n = this.kept.find((k) => k.id === id);
    const app = n && chatApp(n.app);
    if (!n || !app || !this.desktop.openChat || !this.desktop.typeChat) return { result: 'gone' };
    const chat = chatOf(app, n.who);
    const launch = /^[\w.!{}\\-]+$/.test(n.aumid) ? `shell:AppsFolder\\${n.aumid}` : '';
    const opened = await this.desktop.openChat(recipes[app], launch, chat);
    if (!opened || opened.result !== 'ok' || !opened.window) return { result: (opened?.result as ReplyResult) || 'failed', chat };
    const sure = confirms(opened.title ?? '', chat);
    const done = await this.desktop.typeChat(opened.window, text, sure);
    return { result: done === 'sent' || done === 'typed' || done === 'no-focus' ? done : 'failed', chat };
  }
}

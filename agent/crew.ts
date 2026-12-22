import path from 'node:path';
import type { AiChat, AiSession, Permission } from '../shared/types.ts';
import { Helper, PowerShell } from './powershell.ts';

const source = path.join(import.meta.dirname, 'crew.cs').replaceAll("'", "''");
const script = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try { Add-Type -TypeDefinition ([IO.File]::ReadAllText('${source}')) -ReferencedAssemblies System.Web.Extensions } catch {}
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $answer = $null
  try { $answer = if ($line -eq 'state') { [DeskPilotCrew.Crew]::State() } else { [DeskPilotCrew.Crew]::Do($line) } } catch { }
  if ($null -eq $answer) { [Console]::Out.WriteLine('null') } else { [Console]::Out.WriteLine($answer) }
}
`;
/** PowerShell reads its input in the system's old code page, so anything beyond ASCII goes escaped. */
const ascii = (v: unknown) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

interface CrewState { chat: AiChat | null; sessions: AiSession[]; permissions: Permission[] }

/**
 * Claude Code used from the panel (crew.cs does the work; on Mac and Linux, crew.pl). It has a PowerShell of its own, started the first
 * time it is needed: closing that one ends whatever Claude was doing, so no other slow reading may restart it.
 */
export class Crew {
  private readonly shell = process.platform === 'win32' ? new PowerShell(script) : new Helper('perl', [path.join(import.meta.dirname, 'unix.pl'), '--crew']);
  private readonly changed: () => void;
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  state: CrewState = { chat: null, sessions: [], permissions: [] };

  constructor(changed: () => void) { this.changed = changed; }

  async ask(order: { act: string; [key: string]: unknown }): Promise<any> {
    const r = await this.shell.ask(ascii(order));
    // Only these leave something that goes on changing by itself.
    if (!['history', 'detail', 'projects'].includes(order.act)) await this.look();
    return r;
  }

  private async look(): Promise<void> {
    clearTimeout(this.timer);
    if (this.stopped) return;
    this.state = (await this.shell.ask('state')) ?? { chat: null, sessions: [], permissions: [] };
    this.changed();
    clearTimeout(this.timer);
    // Finished tasks change no more until someone asks for something.
    if (!this.stopped && (this.state.chat?.busy || this.state.sessions.some((s) => s.state !== 'done'))) this.timer = setTimeout(() => void this.look(), 500);
  }

  stop(): void { this.stopped = true; clearTimeout(this.timer); this.shell.stop(); }
}

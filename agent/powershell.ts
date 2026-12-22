import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import readline from 'node:readline';

/**
 * A process that stays open and answers one JSON line per request, because
 * starting one for every reading would cost more CPU than it measures.
 */
export class Helper {
  private readonly command: string;
  private readonly args: string[];
  private child: ChildProcessWithoutNullStreams | null = null;
  private waiting: { resolve: (v: any) => void; timer: NodeJS.Timeout }[] = [];

  constructor(command: string, args: string[]) { this.command = command; this.args = args; }

  private start(): ChildProcessWithoutNullStreams {
    const child = spawn(this.command, this.args, { windowsHide: true });
    child.stderr.resume();
    child.stdin.on('error', () => {});
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      if (this.child !== child) return;
      const next = this.waiting.shift();
      if (!next) return;
      clearTimeout(next.timer);
      try { next.resolve(JSON.parse(line)); } catch { next.resolve(null); }
    });
    const gone = () => { if (this.child === child) this.stop(); };
    child.on('error', gone).on('exit', gone);
    return child;
  }

  ask(request: string): Promise<any> {
    this.child ??= this.start();
    return new Promise((resolve) => {
      // Answers come back in order, so one that never arrives means starting over.
      const timer = setTimeout(() => this.stop(), 15_000);
      this.waiting.push({ resolve, timer });
      this.child!.stdin.write(request + '\n');
    });
  }

  stop(): void {
    const { child, waiting } = this;
    this.child = null;
    this.waiting = [];
    for (const w of waiting) { clearTimeout(w.timer); w.resolve(null); }
    child?.kill();
  }
}

export class PowerShell extends Helper {
  constructor(script: string) { super('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]); }
}

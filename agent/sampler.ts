import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import net from 'node:net';
import os from 'node:os';
import type { Control, Proc, Settings, Snapshot } from '../shared/types.ts';
import { watchNeeds } from '../shared/alerts.ts';
import { createDesktop } from './desktop.ts';
import { Obs } from './obs.ts';
import { createPlatform, readBattery, readGpu, type RawProc } from './platform.ts';
import { fetchWeather } from './weather.ts';

/** Share of time each core was busy between two readings, 0 to 100. */
export function cpuUsage(prev: os.CpuInfo[], next: os.CpuInfo[]): number[] {
  const total = (t: os.CpuInfo['times']) => t.user + t.nice + t.sys + t.idle + t.irq;
  return next.map((c, i) => {
    const before = prev[i]?.times;
    const span = before ? total(c.times) - total(before) : 0;
    return span > 0 ? Math.min(100, Math.max(0, 100 * (1 - (c.times.idle - before.idle) / span))) : 0;
  });
}

/** Top processes as a share of the whole CPU, from two readings `seconds` apart. */
export function topProcesses(prev: Map<number, RawProc>, next: RawProc[], seconds: number, cores: number, limit = 6): Proc[] {
  return next
    .filter((p) => p.pid > 4)
    .map((p) => {
      const before = prev.get(p.pid);
      const same = before?.started === p.started && seconds > 0;
      const cpu = p.cpu ?? (same ? (100 * ((p.cpuSeconds ?? 0) - (before?.cpuSeconds ?? 0))) / seconds / cores : 0);
      return { pid: p.pid, name: p.name, mem: p.mem, started: p.started, cpu: Math.max(0, cpu) };
    })
    .sort((a, b) => b.cpu - a.cpu || b.mem - a.mem)
    .slice(0, limit);
}

export const protectedNames = /^(system|registry|smss|csrss|wininit|winlogon|services|lsass|svchost|dwm|fontdrvhost|explorer|systemd|init|launchd|kernel_task|windowserver|loginwindow|gnome-shell|plasmashell|xorg|xwayland|finder|dock|systemuiserver)(\.exe)?$/i;

function tcpPing(): Promise<number | null> {
  return new Promise((resolve) => {
    const start = performance.now();
    const s = net.connect({ host: '1.1.1.1', port: 443, timeout: 3000 });
    const done = (v: number | null) => { s.destroy(); resolve(v); };
    s.once('connect', () => done(performance.now() - start)).once('error', () => done(null)).once('timeout', () => done(null));
  });
}

function osName(): string {
  if (process.platform === 'win32') return os.version();
  try {
    if (process.platform === 'darwin') return `macOS ${execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim()}`;
    return /^PRETTY_NAME="?([^"\n]+)/m.exec(fs.readFileSync('/etc/os-release', 'utf8'))![1];
  } catch { return process.platform === 'darwin' ? 'macOS' : `Linux ${os.release()}`; }
}

/** Reads the computer only while at least one panel is watching. */
/** Whether both say the same start: ps on a Mac or Linux gives whole seconds, and may round the same one either way. */
export const sameStart = (a: number, b: number, system: string = process.platform): boolean => Math.abs(a - b) <= (system === 'win32' ? 0 : 1000);

export class Sampler {
  readonly platform = createPlatform();
  readonly desktop = createDesktop();
  readonly obs: Obs;
  private readonly settings: () => Settings;
  private readonly emit: (s: Snapshot) => void;
  /** Number of the active run; 0 when stopped. Old timers notice it changed and end. */
  private active = 0;
  private runs = 0;
  private cpus = os.cpus();
  private lastNet: { down: number; up: number; at: number } | null = null;
  private lastProcs = { at: 0, map: new Map<number, RawProc>() };
  /** Every process by CPU, for the Tasks widget. */
  allProcs: Proc[] = [];
  private weatherAt = 0;
  private readonly data: Snapshot;
  /** The picture of what is playing. Panels fetch it by its name. */
  cover: { name: string; type: string; data: Buffer } | null = null;
  private coverKey = '';
  private coverTries = 0;

  /** Whether some page shows the sound: a Mac listens to it only then. */
  private readonly hears: () => boolean;

  constructor(settings: () => Settings, obs: () => Control['obs'], emit: (s: Snapshot) => void, hears: () => boolean = () => true) {
    this.settings = settings;
    this.hears = hears;
    this.obs = new Obs(obs);
    this.emit = emit;
    this.data = {
      t: 0, host: os.hostname(), os: osName(), uptime: 0,
      cpu: { name: (this.cpus[0]?.model ?? 'CPU').replace(/\(R\)|\(TM\)|\d+-Core Processor|CPU @.*$/g, '').trim(), pct: 0, cores: [], temp: null },
      mem: { used: 0, total: os.totalmem() },
      gpu: null, disks: [], net: null, ping: null, procs: [], media: null, weather: null, audio: null, obs: null,
    };
  }

  start(): void {
    if (this.active) return;
    const run = this.active = ++this.runs;
    this.cpus = os.cpus();
    this.lastNet = null;
    this.lastProcs = { at: 0, map: new Map() };
    // Each reading repeats on its own clock and never overlaps itself.
    const repeat = (ms: number, read: () => Promise<unknown>) => {
      const step = async () => {
        if (this.active !== run) return;
        const began = Date.now();
        try { await read(); } catch (e) { console.error('reading failed:', (e as Error).message); }
        if (this.active === run) setTimeout(step, Math.max(50, ms - (Date.now() - began)));
      };
      void step();
    };
    // CPU use is the difference between two readings, so the first one needs a moment.
    setTimeout(() => repeat(1000, () => this.basics()), 300);
    repeat(1000, () => this.network());
    repeat(2000, async () => { this.data.gpu = await readGpu(); });
    repeat(2000, () => this.media());
    repeat(1000, () => this.audio());
    repeat(1000, () => this.play());
    repeat(3000, () => this.processes());
    this.obs.start();
    repeat(5000, async () => { this.data.cpu.temp = await this.platform.cpuTemp(); });
    repeat(30_000, async () => { this.data.disks = (await this.platform.disks()) ?? this.data.disks; });
    repeat(60_000, async () => { this.data.battery = await readBattery(); });
    repeat(5000, async () => { this.data.ping = this.settings().ping ? await tcpPing() : null; });
    repeat(1000, () => this.weather());
  }

  stop(): void {
    this.active = 0;
    this.platform.stop();
    this.desktop.stop();
    this.obs.stop();
  }

  /** Forget the forecast, because the city or the units changed. */
  resetWeather(): void { this.weatherAt = 0; this.data.weather = null; }

  private async basics() {
    const now = os.cpus();
    const cores = cpuUsage(this.cpus, now);
    this.cpus = now;
    this.data.cpu.cores = cores.map(Math.round);
    this.data.cpu.pct = cores.reduce((a, b) => a + b, 0) / (cores.length || 1);
    this.data.mem = (await this.platform.mem()) ?? { used: os.totalmem() - os.freemem(), total: os.totalmem() };
    this.data.uptime = os.uptime();
    this.data.obs = this.obs.state();
    this.data.t = Date.now();
    this.emit(this.data);
  }

  private async audio() { this.data.audio = await this.desktop.audio(); }
  private async play() {
    const p = this.desktop.play ? await this.desktop.play({ ...watchNeeds(this.settings()), levels: this.hears() }) : null;
    this.data.game = p?.game ?? null; this.data.discord = p?.discord ?? null; this.data.call = p?.call ?? null; this.data.ring = p?.ring ?? null; this.data.levels = p?.levels ?? null; this.data.fps = p?.fps ?? null; this.data.watch = p?.watch ?? null;
  }

  private async network() {
    const n = await this.platform.net();
    const at = performance.now();
    if (n && this.lastNet) {
      const s = (at - this.lastNet.at) / 1000;
      this.data.net = { down: Math.max(0, (n.down - this.lastNet.down) / s), up: Math.max(0, (n.up - this.lastNet.up) / s) };
    } else if (!n) this.data.net = null;
    this.lastNet = n && { ...n, at };
  }

  private async processes() {
    const list = await this.platform.procs();
    if (!list) return;
    const at = performance.now();
    const last = this.lastProcs;
    // The first reading has nothing to compare with, so it would rank everything at 0 %.
    if (last.at || list[0]?.cpu !== undefined) {
      this.allProcs = topProcesses(last.map, list, (at - last.at) / 1000, this.cpus.length, 400);
      this.data.procs = this.allProcs.slice(0, 6);
    }
    this.lastProcs = { at, map: new Map(list.map((p) => [p.pid, p])) };
  }

  private async media() {
    const m = await this.platform.media();
    if (m && m.cover !== null) {
      const key = `${m.title}\n${m.artist}\n${m.album}`;
      // Apps often send the new song's picture a moment after its name.
      if (key !== this.coverKey) { this.coverKey = key; this.coverTries = 3; this.cover = null; }
      if (this.coverTries > 0) {
        this.coverTries--;
        const c = await this.platform.cover();
        const name = c && createHash('sha1').update(c.data).digest('hex').slice(0, 16);
        if (c && name !== this.cover?.name) this.cover = { name: name!, type: /^image\/(jpeg|png|gif|webp|bmp)$/.test(c.type) ? c.type : 'image/jpeg', data: c.data };
      }
      m.cover = this.cover?.name ?? '';
    } else this.coverKey = '';
    this.data.media = m;
  }

  private async weather() {
    if (Date.now() < this.weatherAt) return;
    const s = { ...this.settings() };
    this.weatherAt = Date.now() + (s.city ? 15 * 60_000 : 5000);
    try {
      const w = await fetchWeather(s);
      const now = this.settings();
      if (now.city === s.city && now.units === s.units) this.data.weather = w;
    } catch (e) {
      this.weatherAt = Date.now() + 60_000;
      throw e;
    }
  }

  /** Ends a process only if that id still belongs to the one the panel showed. */
  async kill(pid: number, started: number): Promise<'ok' | 'gone' | 'protected' | 'failed'> {
    const p = ((await this.platform.procs()) ?? []).find((x) => x.pid === pid);
    if (!p || !sameStart(p.started, started)) return 'gone';
    if (pid <= 4 || pid === process.pid || pid === process.ppid || protectedNames.test(p.name)) return 'protected';
    try { process.kill(pid); return 'ok'; } catch { return 'failed'; }
  }
}

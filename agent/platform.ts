import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import si from 'systeminformation';
import type { Disk, Gpu, Media } from '../shared/types.ts';
import { UnixMedia } from './desktop-unix.ts';
import { WindowsPlatform } from './platform-windows.ts';

const run = promisify(execFile);

export interface RawProc { pid: number; name: string; mem: number; started: number; cpuSeconds?: number; cpu?: number }

/** What each operating system has to answer. null means "cannot tell". */
export interface Platform {
  net(): Promise<{ down: number; up: number } | null>;
  disks(): Promise<Disk[] | null>;
  procs(): Promise<RawProc[] | null>;
  media(): Promise<Media | null>;
  mediaAction(action: 'toggle' | 'next' | 'previous'): Promise<boolean>;
  /** Shuffle: 'on' or 'off'. Repeat: 'off', 'all' or 'one'. */
  mediaMode(what: 'shuffle' | 'repeat', mode: string): Promise<boolean>;
  /** The picture of what is playing, when `media()` said there is one. */
  cover(): Promise<{ type: string; data: Buffer } | null>;
  seek(ms: number): Promise<boolean>;
  cpuTemp(): Promise<number | null>;
  mem(): Promise<{ used: number; total: number } | null>;
  stop(): void;
}

class UnixPlatform implements Platform {
  async net() {
    const stats = await si.networkStats();
    return stats.length ? { down: stats[0].rx_bytes, up: stats[0].tx_bytes } : null;
  }
  async disks(): Promise<Disk[]> {
    const seen = new Set<string>();
    return (await si.fsSize())
      .filter((d) => d.size > 1e9 && !/^\/(snap|boot|dev|run|System)/.test(d.mount) && !/squashfs|overlay|tmpfs/.test(d.type))
      .filter((d) => !seen.has(d.fs) && seen.add(d.fs))
      .map((d) => ({ name: d.mount, used: d.used, total: d.size }));
  }
  async procs(): Promise<RawProc[]> {
    return (await si.processes()).list.map((p) => ({
      pid: p.pid, name: p.name, cpu: p.cpu, mem: p.memRss * 1024, started: Date.parse(p.started) || 0,
    }));
  }
  private readonly player = new UnixMedia();
  media() { return this.player.read(); }
  mediaAction(action: 'toggle' | 'next' | 'previous') { return this.player.act(action); }
  mediaMode(what: 'shuffle' | 'repeat', mode: string) { return this.player.act(what, 0, mode); }
  cover() { return this.player.cover(); }
  seek(ms: number) { return this.player.act('seek', ms); }
  async cpuTemp() { return (await si.cpuTemperature()).main || null; }
  async mem() { const m = await si.mem(); return { used: m.total - m.available, total: m.total }; }
  stop() { this.player.stop(); }
}

export const createPlatform = (): Platform => (process.platform === 'win32' ? new WindowsPlatform() : new UnixPlatform());

export function parseNvidia(csv: string): Gpu | null {
  const f = csv.split('\n')[0].split(',').map((s) => s.trim());
  if (f.length < 7) return null;
  // Unsupported readings arrive as "[N/A]".
  const num = (s: string) => (s !== '' && Number.isFinite(Number(s)) ? Number(s) : null);
  const bytes = (s: string) => { const n = num(s); return n === null ? null : n * 1048576; };
  return { name: f[0], pct: num(f[1]), temp: num(f[2]), power: num(f[3]), fan: num(f[4]), vramUsed: bytes(f[5]), vramTotal: bytes(f[6]) };
}

/** How full the battery is; null on a computer without one. */
export async function readBattery(): Promise<{ pct: number; charging: boolean } | null> {
  const b = [await si.battery().catch(() => null)].flat()[0];
  return b && b.percent !== null && b.percent >= 0 && b.percent <= 100 ? { pct: b.percent, charging: !!b.acConnected } : null;
}

let noNvidia = false;
export async function readGpu(): Promise<Gpu | null> {
  if (noNvidia) return null;
  try {
    const { stdout } = await run('nvidia-smi', [
      '--query-gpu=name,utilization.gpu,temperature.gpu,power.draw,fan.speed,memory.used,memory.total',
      '--format=csv,noheader,nounits',
    ], { timeout: 5000, windowsHide: true });
    return parseNvidia(stdout);
  } catch (e: any) {
    if (e.code === 'ENOENT') noNvidia = true;
    return null;
  }
}

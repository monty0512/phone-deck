/**
 * Sound levels arrive once a second, about ten at a time (snapshot.levels); this plays them back one every
 * 100 ms, a second late, so meters and the visualizer move smoothly. `history` holds the last `size` values.
 */
export class Playback {
  history = $state<number[]>([]);
  private queue: number[] = [];
  private last = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(size: number) { this.history = Array(size).fill(0); }

  /** New readings: `t` tells one snapshot from the next, so the same batch is never played twice. */
  feed(t: number, values: number[] | undefined): void {
    if (!values || t === this.last) return;
    this.last = t;
    this.queue.push(...values);
    // Behind by more than two seconds (a hidden page, a slow connection): skip ahead.
    if (this.queue.length > 25) this.queue = this.queue.slice(-12);
  }

  start(): () => void {
    this.timer = setInterval(() => {
      const before = this.history.at(-1) ?? 0;
      const next = this.queue.length ? this.queue.shift()! : before * 0.7;
      this.history = [...this.history.slice(1), next];
    }, 100);
    return () => { if (this.timer) clearInterval(this.timer); this.timer = null; };
  }

  resize(size: number): void {
    if (size === this.history.length || size < 1) return;
    this.history = size > this.history.length ? [...Array(size - this.history.length).fill(0), ...this.history] : this.history.slice(-size);
  }
}

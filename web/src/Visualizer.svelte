<script lang="ts">
  import Wave from '@tabler/icons-svelte/icons/wave-sine';
  import type { Look } from '../../shared/layout.ts';
  import { drawSound } from './spectrum.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';

  /**
   * A vintage equalizer: one column of LED blocks per pitch band of what the PC plays (lows left, highs right),
   * green, then yellow, then red, with a peak block that holds a moment and falls.
   */
  interface Props { look?: Look; title: string; s: Snapshot; t: T; /** Only the columns, for where the song is already named. */ bare?: boolean; /** A few plain grey bars, for the rest screen. */ soft?: boolean }
  let { title, s, t, bare = false, soft = false, look }: Props = $props();

  const song = $derived(s.media?.title ? `${s.media.title}${s.media.artist ? ' · ' + s.media.artist : ''}` : '');
  /** The song's picture, for the style that goes around it. */
  let picture: HTMLImageElement | null = null;
  $effect(() => { const c = look === 'cover' ? s.media?.cover : undefined; picture = null; if (c) { picture = new Image(); picture.src = `/api/cover?v=${c}`; } });
  let canvas = $state<HTMLCanvasElement>();

  // Band frames arrive about ten at a time once a second; they are played back one every 100 ms.
  let queue: number[][] = [];
  let lastT = 0;
  let count = 16;
  $effect(() => {
    const l = s.levels;
    if (!l || s.t === lastT) return;
    lastT = s.t;
    const n = l.bandCount ?? 0;
    if (n > 0 && l.bands?.length) {
      count = n;
      for (let i = 0; i + n <= l.bands.length; i += n) queue.push(l.bands.slice(i, i + n));
    } else {
      // An older PC helper without bands: the loudness, shaped like music (more in the lows).
      for (const v of l.out) queue.push(Array.from({ length: count }, (_, i) => Math.min(1, Math.sqrt(v) * (1.1 - i / count / 1.6))));
    }
    if (queue.length > 25) queue = queue.slice(-12);
  });

  $effect(() => {
    const c = canvas;
    if (!c) return;
    const g = c.getContext('2d')!;
    let target: number[] = [], shown: number[] = [], peak: number[] = [], held: number[] = [];
    let loud: number[] = [];               // the loudest of the last few seconds, for the automatic gain
    let tick = 0, last = performance.now(), frame = 0, w = 0, h = 0;
    const size = () => {
      const r = c.getBoundingClientRect(), d = devicePixelRatio || 1;
      w = Math.max(1, Math.round(r.width * d)); h = Math.max(1, Math.round(r.height * d));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    };
    const watch = new ResizeObserver(size); watch.observe(c); size();
    const css = getComputedStyle(c), ink = () => css.getPropertyValue('--text').trim() || '#fff';

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      tick += dt;
      if (tick >= 0.1) {
        tick = 0;
        const next = queue.shift();
        if (next) {
          loud = [...loud.slice(-49), Math.max(...next)];
          const gain = 1 / Math.max(0.35, ...loud);
          target = next.map((v) => Math.min(1, v * gain));
        } else target = target.map((v) => v * 0.6);
      }
      const n = count, d = devicePixelRatio || 1;
      for (let i = 0; i < n; i++) {
        const goal = target[i] ?? 0, cur = shown[i] ?? 0;
        // Up at once, down smoothly, like a real meter.
        shown[i] = goal > cur ? cur + (goal - cur) * Math.min(1, dt * 30) : Math.max(goal, cur - dt * 1.6);
        if (shown[i] >= (peak[i] ?? 0)) { peak[i] = shown[i]; held[i] = 0.6; }
        else if ((held[i] -= dt) <= 0) peak[i] = Math.max(0, peak[i] - dt * 0.9);
      }
      g.clearRect(0, 0, w, h);
      if (soft) {
        const few = Math.ceil(n / 2), wide = w / few, bar = Math.max(1, Math.round(wide * .55));
        g.fillStyle = '#a0a0ab';
        for (let i = 0; i < few; i++) { const tall = Math.max(bar / 2, Math.max(shown[i * 2], shown[i * 2 + 1] ?? 0) * h); g.fillRect(Math.round(i * wide), h - tall, bar, tall); }
        return;
      }
      if (drawSound(g, look, { w, h, d, bands: shown.slice(0, n), peaks: peak, accent: css.getPropertyValue('--accent').trim() || '#5b8cff', ink: ink(), cover: picture })) return;
      const gap = Math.max(2, Math.round(3 * d)), segH = Math.max(3, Math.round(6 * d));
      const rows = Math.max(6, Math.min(28, Math.floor((h + gap) / (segH + gap))));
      const rowH = (h + gap) / rows - gap, colW = (w + gap) / n - gap;
      const dim = ink();
      for (let i = 0; i < n; i++) {
        const x = i * (colW + gap), lit = Math.round(shown[i] * rows), top = Math.min(rows - 1, Math.round(peak[i] * rows));
        for (let r = 0; r < rows; r++) {
          const y = h - (r + 1) * (rowH + gap) + gap, part = r / rows;
          const color = part >= 0.85 ? '#ff4d4d' : part >= 0.6 ? '#ffd60a' : '#3ddc84';
          if (r < lit) { g.globalAlpha = 1; g.fillStyle = color; }
          else if (r === top && peak[i] > 0.04) { g.globalAlpha = 0.9; g.fillStyle = dim; }
          else { g.globalAlpha = 0.07; g.fillStyle = dim; }
          g.fillRect(x, y, colW, rowH);
        }
      }
      g.globalAlpha = 1;
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  });
</script>

<div class="viz">
  {#if !bare}<span class="label"><Wave size="1.1em" />{title || t('w_visualizer')}{#if song}<span class="song">{song}</span>{/if}</span>{/if}
  {#if s.levels === undefined || s.levels === null}<span class="note">{t('windowsOnly')}</span>
  {:else if s.levels.problem}<span class="note">{t(s.levels.problem === 'old' ? 'macOld' : 'macSound')}</span>
  {:else}<canvas bind:this={canvas} aria-hidden="true"></canvas>{/if}
</div>

<style>
  .viz { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 6px; container: viz / size; }
  .song { margin-left: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .85em; }
  canvas { flex: 1; min-height: 0; width: 100%; display: block; }
  @container viz (max-width: 15rem) { .song { display: none; } }
  @container viz (max-height: 6rem) { .label { display: none; } }
</style>

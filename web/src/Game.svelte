<script lang="ts">
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import type { Snapshot } from '../../shared/types.ts';
  import { cover, covers } from './games.ts';
  import type { T } from './i18n.ts';

  /**
   * The game being played: FPS, GPU temperature, CPU and GPU use, and in bigger sizes its cover and time.
   * Like the weather, the layout changes with the size; the numbers are always there.
   */
  interface Props { title: string; s: Snapshot; now: number; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, s, now, t, act, say }: Props = $props();
  const g = $derived(s.game ?? null);
  const span = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  const n = (v: number | null | undefined, unit = '') => (v == null ? '—' : `${Math.round(v)}${unit}`);
  let broken = $state(0);
  $effect(() => { void g?.id; broken = 0; });
  const fps = $derived(s.fps?.value ?? null);
  const denied = $derived(s.fps?.denied === true);
  // Smooth enough to read, green when it's good.
  const tone = $derived(fps == null ? '' : fps >= 55 ? 'good' : fps >= 30 ? 'fair' : 'poor');

  async function allow() {
    const r = await act('/api/fps/allow', {});
    say(r?.ok ? t('fpsAsked') : t('fpsFailed'));
  }
</script>

<div class="box">
  <div class="game" class:idle={!g}>
    {#if g}
      <div class="top">
        <div class="art">
          {#if g.store !== 'epic' && broken < (g.store === 'app' ? 1 : covers)}
            <img src={cover(g.app, broken)} alt="" onerror={() => broken++} />
          {:else}<span class="letter">{g.name.slice(0, 1)}</span>{/if}
        </div>
        <div class="info">
          <span class="now">{title || t('playingNow')}</span>
          <b class="name">{g.name}</b>
          <span class="time">{span(now - g.since)}{#if g.minutes} · {t('totalHours', { n: String(Math.round(g.minutes / 60)) })}{/if}</span>
        </div>
      </div>
    {:else}
      <span class="label"><Gamepad size="1.1em" />{title || t('w_game')}</span>
      <span class="none">{s.game === undefined ? t('windowsOnly') : t('noGame')}</span>
    {/if}
    <div class="stats">
      {#if g}<span class="fps {tone}"><b>{n(fps)}</b><small>FPS</small></span>{/if}
      <span><b>{n(s.gpu?.temp, '°')}</b><small>GPU °C</small></span>
      <span><b>{n(s.cpu.pct, '%')}</b><small>CPU</small></span>
      <span><b>{n(s.gpu?.pct, '%')}</b><small>GPU</small></span>
    </div>
    {#if g && denied}<button class="allow" onclick={allow}>{t('fpsAllow')}</button>{/if}
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: game / size; }
  .game { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: clamp(4px, 3cqmin, 12px); }
  .top { display: flex; gap: clamp(8px, 4cqmin, 16px); align-items: center; min-height: 0; flex: none; }
  .art { height: clamp(3rem, 30cqh, 9rem); aspect-ratio: 2 / 3; flex: none; border-radius: 8px; overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent);
    display: grid; place-items: center; box-shadow: 0 4px 14px rgb(0 0 0 / .35); }
  .art img { width: 100%; height: 100%; object-fit: cover; }
  .letter { font-size: 1.6rem; font-weight: 700; color: var(--muted); }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .now { color: var(--accent); font-weight: 650; letter-spacing: .06em; text-transform: uppercase; font-size: clamp(.62rem, 3.6cqmin, .85rem); }
  .name { font-size: clamp(.95rem, 7cqmin, 1.6rem); font-weight: 650; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .time { color: var(--muted); font-size: clamp(.72rem, 4cqmin, .95rem); }
  .none { color: var(--muted); font-size: clamp(.8rem, 5cqmin, 1.05rem); }
  .idle { justify-content: space-between; }

  /* The numbers: a row of four in wide sizes, two by two when tall. */
  .stats { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); grid-auto-flow: column; gap: 6px; align-content: end; }
  .stats span { display: flex; flex-direction: column; justify-content: flex-end; min-width: 0; }
  .stats b { font-size: clamp(1rem, 10cqmin, 2.2rem); font-weight: 650; line-height: 1.05; font-variant-numeric: tabular-nums; }
  .stats small { color: var(--muted); font-size: clamp(.62rem, 3.6cqmin, .85rem); letter-spacing: .04em; }
  .fps.good b { color: var(--ok); } .fps.fair b { color: var(--warn, #ffd60a); } .fps.poor b { color: var(--danger); }
  .allow.allow { flex: none; min-height: 0; align-self: flex-start; border: 0; border-radius: 999px; padding: 4px 12px; font: inherit; font-size: .78rem;
    background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }

  /* Wide: cover beside everything, the numbers in one row at the bottom. */
  @container game (min-aspect-ratio: 7 / 5) {
    .game:not(.idle) { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto 1fr auto; column-gap: clamp(10px, 4cqmin, 18px); }
    .game:not(.idle) .top { display: contents; }
    .game:not(.idle) .art { grid-row: 1 / -1; height: 100%; max-height: none; }
    .game:not(.idle) .stats { grid-column: 2; }
    .game:not(.idle) .allow { grid-column: 2; }
  }
  /* Tall and narrow: small cover beside the name, the numbers two by two below. */
  @container game (max-aspect-ratio: 4 / 5) {
    .stats { grid-auto-flow: row; grid-template-columns: 1fr 1fr; align-content: space-evenly; }
    .art { height: clamp(2.8rem, 22cqw, 5rem); }
    .stats b { font-size: clamp(1.2rem, 15cqw, 2.6rem); }
    .stats small { font-size: clamp(.68rem, 6cqw, .95rem); }
  }
  /* Small (about 1×1): the name, FPS big, then the GPU in one line. */
  @container game (max-height: 9.5rem) and (min-aspect-ratio: 4 / 5) and (max-aspect-ratio: 7 / 5) {
    .art, .now, .time, .allow { display: none; }
    .game:not(.idle) .stats { grid-auto-flow: row; grid-template-columns: 1fr 1fr; align-content: end; row-gap: 2px; }
    .game:not(.idle) .stats .fps { grid-column: 1 / -1; }
    .game:not(.idle) .stats .fps b { font-size: clamp(1.4rem, 20cqmin, 2.6rem); }
    .stats b { font-size: clamp(.9rem, 9cqmin, 1.3rem); }
    .game:not(.idle) .stats span:nth-child(3) { display: none; }
    .name { -webkit-line-clamp: 1; line-clamp: 1; font-size: clamp(.85rem, 8cqmin, 1.1rem); }
  }
  @container game (max-height: 6rem) { .stats small, .time { display: none; } }
</style>

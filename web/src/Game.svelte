<script lang="ts">
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import type { Look } from '../../shared/layout.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import GameBig from './GameBig.svelte';
  import GameCover from './GameCover.svelte';
  import type { T } from './i18n.ts';

  /**
   * The game being played: FPS, GPU temperature, CPU and GPU use, and in bigger sizes its cover and time.
   * Like the weather, the layout changes with the size; the numbers are always there.
   */
  interface Props { title: string; look?: Look; /** Its FPS so far. */ past?: number[]; s: Snapshot; now: number; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, look = '', past = [], s, now, t, act, say }: Props = $props();
  const g = $derived(s.game ?? null);
  const span = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  const n = (v: number | null | undefined, unit = '') => (v == null ? '—' : `${Math.round(v)}${unit}`);
  const fps = $derived(s.fps?.value ?? null);
  const denied = $derived(s.fps?.denied === true);
  // Smooth enough to read, green when it's good.
  const tone = $derived(fps == null ? '' : fps >= 55 ? 'good' : fps >= 30 ? 'fair' : 'poor');

  const total = $derived(g?.minutes ? t('gmTotal', { n: `${Math.round(g.minutes / 60)} h` }) : '');
  // A style that would not be read at this size leaves its place to the usual one.
  let boxW = $state(0), boxH = $state(0);
  const as = $derived<Look>(!g || (boxW && ((look === 'board' && (boxW < 210 || boxH < 95)) || (look === 'poster' && (boxW < 150 || boxH < 95 || (boxW < 250 && boxH < 250))))) ? '' : look);

  async function allow() {
    const r = await act('/api/fps/allow', {});
    say(r?.ok ? t('fpsAsked') : t('fpsFailed'));
  }
</script>

{#snippet turnOn()}{#if s.fps?.waiting}<span class="allow">{t('fpsWaiting')}</span>{:else}<button class="allow" onclick={allow}>{t('fpsAllow')}</button>{/if}{/snippet}

<div class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}>
  {#if as && g}<GameBig look={as} {g} {s} {title} span={span(now - g.since)} {total} {tone} {denied} {past} allow={turnOn} {t} />{:else}
  <div class="game" class:idle={!g} class:off={denied}>
    {#if g}
      <div class="art"><GameCover game={g} bare wide /></div>
      <div class="top">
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
    {#if g && denied}{@render turnOn()}{/if}
  </div>
  {/if}
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: game / size; }
  .game { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: clamp(4px, 3cqmin, 12px); }
  /* Its picture fills the whole card, and what is said of it goes over its darker foot. */
  .art { position: absolute; z-index: 0; inset: 0; border-radius: inherit; overflow: hidden; }
  .art::after { content: ''; position: absolute; inset: 0; background: linear-gradient(transparent 20%, rgb(8 6 14 / .72) 58%, rgb(8 6 14 / .93)); }
  .game:not(.idle) { justify-content: flex-end; color: #fff; --text: #fff; --muted: rgb(255 255 255 / .8); }
  .top, .stats, .allow { position: relative; z-index: 1; }
  .top { flex: none; min-width: 0; text-shadow: 0 1px 3px rgb(0 0 0 / .6); }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .now { color: var(--accent); font-weight: 650; letter-spacing: .06em; text-transform: uppercase; font-size: clamp(.62rem, 3.6cqmin, .85rem); }
  .name { font-size: clamp(.95rem, 7cqmin, 1.6rem); font-weight: 650; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .time { color: var(--muted); font-size: clamp(.72rem, 4cqmin, .95rem); }
  .none { color: var(--muted); font-size: clamp(.8rem, 5cqmin, 1.05rem); }
  .idle { justify-content: space-between; }

  /* The numbers: a row of four in wide sizes, two by two when tall. */
  .stats { flex: none; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); grid-auto-flow: column; gap: 6px; align-content: end; }
  .stats span { display: flex; flex-direction: column; justify-content: flex-end; min-width: 0; }
  .stats b { font-size: clamp(1rem, min(10cqmin, 5.2cqw), 2.2rem); font-weight: 650; line-height: 1.05; font-variant-numeric: tabular-nums; }
  .stats small { white-space: nowrap; color: var(--muted); font-size: clamp(.62rem, 3.6cqmin, .85rem); letter-spacing: .04em; }
  .fps.good b { color: var(--ok); } .fps.fair b { color: var(--warn, #ffd60a); } .fps.poor b { color: var(--danger); }
  .allow.allow { flex: none; min-height: 0; align-self: flex-start; border: 0; border-radius: var(--pill); padding: 4px 12px; font: inherit; font-size: .78rem;
    background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  /* Not allowed yet: how to turn it on takes the place of a number that will not come. */
  .off .fps { display: none !important; }

  /* Low and wide: the picture at the left, the rest beside it on the card itself. */
  @container game (max-height: 13rem) and (min-width: 17rem) {
    .art { right: 58%; border-radius: 0; -webkit-mask-image: linear-gradient(90deg, #000 55%, transparent); mask-image: linear-gradient(90deg, #000 55%, transparent); }
    .art::after { content: none; }
    .game:not(.idle) { margin-left: 44%; justify-content: space-between; color: var(--text); --text: inherit; --muted: inherit; }
    .top { text-shadow: none; }
  }
  /* Tall and narrow: the numbers two by two. */
  @container game (max-aspect-ratio: 4 / 5) {
    .stats { grid-auto-flow: row; grid-template-columns: 1fr 1fr; }
    .stats b { font-size: clamp(1.2rem, 15cqw, 2.6rem); }
    .stats small { font-size: clamp(.68rem, 6cqw, .95rem); }
  }
  /* Small (about 1×1): the name, FPS big, then the GPU in one line. */
  @container game (max-height: 9.5rem) and (min-aspect-ratio: 4 / 5) and (max-aspect-ratio: 17 / 10) {
    .now, .time { display: none; }
    .game:not(.idle) .stats { grid-auto-flow: row; grid-template-columns: 1fr 1fr; align-content: end; row-gap: 2px; }
    .game:not(.idle) .stats .fps { grid-column: 1 / -1; }
    .game:not(.idle) .stats .fps b { font-size: clamp(1.4rem, 20cqmin, 2.6rem); }
    .stats b { font-size: clamp(.9rem, 9cqmin, 1.3rem); }
    .game:not(.idle) .stats span:nth-child(3) { display: none; }
    .name { -webkit-line-clamp: 1; line-clamp: 1; font-size: clamp(.85rem, 8cqmin, 1.1rem); }
  }
  @container game (max-height: 6rem) { .time { display: none; } }
  @container game (max-height: 5rem) { .stats small { display: none; } }
</style>

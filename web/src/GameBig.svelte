<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Look } from '../../shared/layout.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import GameCover from './GameCover.svelte';
  import type { T } from './i18n.ts';
  import Spark from './Spark.svelte';

  /** The other styles of the game being played: a board with its FPS over time, a poster with how long it has been, or the FPS as large as they fit. */
  interface Props { look: Look; g: NonNullable<Snapshot['game']>; s: Snapshot; title: string; span: string; total: string; tone: string; denied: boolean; /** FPS of the last minutes, one a second. */ past: number[]; allow: Snippet; t: T }
  let { look, g, s, title, span, total, tone, denied, past, allow, t }: Props = $props();
  const whole = (v: number | null | undefined, unit = '') => (v == null ? '—' : `${Math.round(v)}${unit}`);
  const temp = $derived(s.gpu?.temp ?? null);
  const heat = $derived(temp == null ? '' : temp >= 85 ? 'poor' : temp >= 75 ? 'fair' : 'good');
  /** What is large: the FPS or, when they may not be counted, the temperature. */
  const main = $derived(denied ? { v: whole(temp, '°'), unit: 'GPU', tone: heat } : { v: whole(s.fps?.value), unit: 'FPS', tone });
  const rings = $derived([...(denied ? [] : [{ p: temp, v: whole(temp, '°'), name: 'GPU °C', tone: heat }]), { p: s.cpu.pct, v: whole(s.cpu.pct, '%'), name: 'CPU', tone: '' }, { p: s.gpu?.pct ?? null, v: whole(s.gpu?.pct, '%'), name: 'GPU', tone: '' }]);
  const ink = { good: 'var(--ok)', fair: 'var(--warn, #ffd60a)', poor: 'var(--danger)' } as Record<string, string>;
  /** The line fills its place from the first minute on. */
  const across = $derived(Math.max(60, past.length) - 1), length = 2 * Math.PI * 42;
</script>

{#if look === 'board'}
  <div class="big board">
    <div class="head"><span class="pic"><GameCover game={g} bare /></span><span class="who"><b>{g.name}</b><small>{span}{total && ` · ${total}`}</small></span>
      <span class="main {main.tone}"><b>{main.v}</b><small>{main.unit}</small></span></div>
    <div class="mid">
      {#if denied}{@render allow()}{:else}<div class="line">{#if past.length > 1}<Spark series={[{ values: past, color: ink[tone] ?? 'var(--accent)' }]} max={Math.max(60, ...past) * 1.1} fill xs={past.map((_, i) => 1 - (past.length - 1 - i) / across)} />{/if}</div>{/if}
      <div class="dials">{#each rings as r (r.name)}<span class="dial"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="track" /><circle cx="50" cy="50" r="42" class="done" style:stroke={ink[r.tone] ?? 'var(--accent)'} stroke-dasharray="{(Math.max(0, Math.min(100, r.p ?? 0)) / 100) * length} {length}" /><text x="50" y="59" text-anchor="middle">{r.v}</text></svg><small>{r.name}</small></span>{/each}</div>
    </div>
  </div>
{:else if look === 'poster'}
  <div class="art"><GameCover game={g} bare /></div>
  <div class="big poster" class:denied>
    <div class="who"><small>{title || t('playingNow')}</small><b>{g.name}</b></div>
    <div class="long"><b>{span}</b><small>{t('gmThis')}{total && ` · ${total}`}</small></div>
    <div class="few">{#if !denied}<span class={tone}><b>{whole(s.fps?.value)}</b> FPS</span>{/if}<span><b>{whole(temp, '°')}</b> GPU</span><span><b>{whole(s.cpu.pct, '%')}</b> CPU</span></div>
    {#if denied}{@render allow()}{/if}
  </div>
{:else}
  <div class="big giant">
    <div class="line1"><b>{g.name}</b><small>{span}</small></div>
    <div class="huge {main.tone}"><b>{main.v}</b><small>{main.unit}</small></div>
    <div class="few">{#if !denied}<span>GPU <b>{whole(temp, '°')}</b></span>{/if}<span>CPU <b>{whole(s.cpu.pct, '%')}</b></span><span>GPU <b>{whole(s.gpu?.pct, '%')}</b></span></div>
    {#if denied}{@render allow()}{/if}
  </div>
{/if}

<style>
  .big { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: space-between; gap: clamp(4px, 3cqmin, 12px); font-variant-numeric: tabular-nums; }
  b { font-weight: 650; } small { color: var(--muted); }
  .good > b { color: var(--ok); } .fair > b { color: var(--warn, #ffd60a); } .poor > b { color: var(--danger); }
  .who { min-width: 0; display: flex; flex-direction: column; }

  .head { flex: none; display: flex; align-items: center; gap: 10px; }
  .pic { flex: none; width: clamp(2.2rem, 16cqmin, 3.6rem); aspect-ratio: 1; border-radius: calc(8px * var(--round)); overflow: hidden; }
  .head .who { flex: 1; } .head .who b { font-size: clamp(.95rem, 6cqmin, 1.4rem); line-height: 1.2; } .head .who small { font-size: clamp(.72rem, 4cqmin, .95rem); }
  .head .who b, .head .who small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .main { flex: none; display: flex; align-items: baseline; gap: 5px; } .main b { font-size: clamp(1.7rem, 15cqmin, 3.6rem); line-height: 1; } .main small { font-size: clamp(.7rem, 4cqmin, .95rem); }
  .mid { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-between; gap: clamp(4px, 3cqmin, 12px); }
  .line { flex: 1 1 0; min-width: 0; min-height: 0; display: flex; overflow: hidden; } .line > :global(svg) { min-height: 0; }
  .dials { flex: 0 1 44%; min-height: 0; display: flex; justify-content: space-around; gap: 8px; }
  .dial { flex: 0 1 8rem; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; } .dial svg { flex: 0 1 auto; min-height: 0; width: 100%; } .dial small { flex: none; font-size: clamp(.65rem, 3.6cqmin, .9rem); white-space: nowrap; }
  circle { fill: none; stroke-width: 9; } .track { stroke: var(--line); } .done { stroke-linecap: round; transform: rotate(-90deg); transform-origin: 50px 50px; transition: stroke-dasharray .6s; }
  .dial text { fill: currentColor; font-size: 26px; font-weight: 650; }
  /* Low: the line beside the rings. */
  @container game (max-height: 12rem) { .mid { flex-direction: row; } .dials { flex: 0 0 52%; } }

  /* The whole cover at one side; above when it is tall. */
  .art { position: absolute; z-index: 0; inset: 0 auto 0 0; width: 36%; border-radius: inherit; border-top-right-radius: 0; border-bottom-right-radius: 0; overflow: hidden; }
  .poster { margin-left: 37%; } .poster .who b { font-size: clamp(1rem, 8cqmin, 1.9rem); line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .poster small { font-size: clamp(.72rem, 4cqmin, .95rem); } .long { display: flex; flex-direction: column; } .long b { font-size: clamp(1.4rem, min(15cqmin, 9cqw), 3.4rem); line-height: 1.1; white-space: nowrap; }
  .few { flex: none; display: flex; flex-wrap: wrap; gap: 2px clamp(10px, 4cqw, 26px); font-size: clamp(.78rem, 4.6cqmin, 1.1rem); color: var(--muted); } .few b { color: var(--text); } .few .good b { color: var(--ok); } .few .fair b { color: var(--warn, #ffd60a); } .few .poor b { color: var(--danger); }
  @container game (max-aspect-ratio: 1) {
    .art { inset: 0 0 auto 0; width: auto; height: 42%; border-radius: inherit; border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
    .poster { margin: calc(42cqh + 6px) 0 0; } .poster small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  }

  @container game (max-height: 9rem) { .denied .few { display: none; } }

  .line1 { flex: none; display: flex; justify-content: space-between; align-items: baseline; gap: 10px; font-size: clamp(.8rem, 5cqmin, 1.2rem); } .line1 b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .line1 small { flex: none; font-size: .9em; }
  .huge { flex: 1; min-height: 0; display: flex; align-items: baseline; align-content: center; flex-wrap: wrap; justify-content: center; gap: .6rem; overflow: hidden; } .huge b { font-size: min(62cqh, 36cqw); line-height: .9; letter-spacing: -.03em; } .huge small { align-self: baseline; font-size: clamp(.8rem, 7cqmin, 1.8rem); }
  .giant .few { justify-content: center; }
  @container game (max-aspect-ratio: 1) { .huge { flex-direction: column; flex-wrap: nowrap; align-items: center; } .huge b { font-size: min(50cqh, 46cqw); } .huge small { align-self: center; } }
  @container game (max-height: 7rem) { .giant .few { display: none; } }
  @container game (max-width: 13rem) { .line1 small { display: none; } }
</style>

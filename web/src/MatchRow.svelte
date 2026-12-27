<script lang="ts">
  import Badge from './Badge.svelte';
  import type { T } from './i18n.ts';
  import { scored, type Match, type Side } from './sports.ts';
  import { whenOf } from './when.ts';

  /** One match in a list. */
  interface Props { m: Match; lang: string; now: number; t: T; mine?: boolean; /** The competition, where there are several. */ part?: string; open: () => void }
  let { m, lang, now, t, mine = false, part = '', open }: Props = $props();
</script>

{#snippet side(s: Side | null)}<span class="side" class:won={s?.winner}><Badge name={s?.name ?? ''} logo={s?.logo} color={s?.color} /><span>{s?.short}</span></span>{/snippet}
<button class="match {m.state}" class:mine onclick={open}>
  {#if m.title}<span class="title">{m.title}</span>
  {:else}{@render side(m.home)}<b>{m.state !== 'pre' && scored(m) && m.home?.score ? `${m.home.score} – ${m.away?.score}` : t('sportsVs')}</b>{@render side(m.away)}{/if}
  <span class="when">{whenOf(m, now, lang, t)}{#if part}<em>{part}</em>{/if}</span>
</button>

<style>
  .match.match { width: 100%; min-height: 42px; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) 5.6em; align-items: center; gap: 8px; padding: 3px 0; border: 0; border-radius: 0; border-bottom: 1px solid var(--line); background: none; color: var(--text); font: inherit; font-size: .9rem; text-align: left; touch-action: manipulation; }
  .side { display: flex; align-items: center; gap: 6px; min-width: 0; } .side span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .side:first-child { flex-direction: row-reverse; text-align: right; }
  .title { grid-column: 1 / 4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  b { font-variant-numeric: tabular-nums; font-weight: 600; white-space: nowrap; min-width: 2.6em; text-align: center; } .pre b { color: var(--muted); font-weight: 400; }
  .when { color: var(--muted); font-size: .8rem; text-align: right; } .in .when { color: var(--danger); font-weight: 600; } .won { font-weight: 600; } .mine .side { color: var(--accent); }
  em { display: block; font-style: normal; font-size: .72rem; font-weight: 400; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @container sports (max-width: 21rem) { .match.match { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); } .when { grid-column: 1 / -1; text-align: center; } }
</style>

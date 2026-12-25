<script lang="ts">
  import Swap from '@tabler/icons-svelte/icons/arrows-exchange';
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import Trophy from '@tabler/icons-svelte/icons/trophy';
  import Badge from './Badge.svelte';
  import Close from './Close.svelte';
  import { credit, isEsport } from './esports.ts';
  import type { Key, T } from './i18n.ts';
  import { matches, summaryOf, tells } from './matches.svelte.ts';
  import { every } from './net.ts';
  import { scored, type Match, type Side, type Summary } from './sports.ts';
  import Timeline from './Timeline.svelte';
  import { leftTo, whenOf } from './when.ts';

  /** A match on the whole screen, to leave the phone on the table: its score as large as it fits, and what happened, the numbers and the line-ups. */
  interface Props { match: Match; lang: string; now: number; t: T; onclose: () => void }
  let { match, lang, now, t, onclose }: Props = $props();
  const m = $derived(matches.now(match));
  // Its scoreboard keeps being read while it is looked at.
  $effect(() => matches.show([match.league.id]));

  type Pane = 'score' | 'plays' | 'stats' | 'lineups';
  let pane = $state<Pane>('score'), summary = $state.raw<Summary | null | 'failed'>(null);
  const more = $derived(tells(match));
  $effect(() => {
    if (!more) return;
    const of = match;
    return every(async () => { try { summary = await summaryOf(of, lang, t); } catch { summary ??= 'failed'; } }, () => (matches.now(of).state === 'in' ? 30_000 : 10 * 60_000));
  });
  const panes = $derived<Pane[]>(more ? ['score', 'plays', 'stats', 'lineups'] : ['score']);
</script>

{#snippet side(s: Side | null)}<span class="side" class:lost={m.state === 'post' && !s?.winner && (m.home?.winner || m.away?.winner)}><Badge name={s?.name ?? ''} logo={s?.logo} color={s?.color} size="min(24vh, 15vw)" /><b>{s?.name}</b></span>{/snippet}

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<div class="matchfull {m.state}" {@attach (node) => { document.body.append(node); return () => node.remove(); }} role="dialog" aria-modal="true" aria-label={m.title || `${m.home?.name} – ${m.away?.name}`}>
  <div class="out"><Close label={t('close')} onclick={onclose} /></div>
  <span class="part">{[m.league.name, m.part].filter((x, i, l) => x && l.indexOf(x) === i).join(' · ')}</span>
  <div class="view {pane}">
    {#if pane === 'score'}
      {#if m.title}
        <b class="race">{m.title}</b>
        {#if m.state === 'pre'}<span class="big">{leftTo(m.when, now)}</span><span class="sub">{whenOf(m, now, lang, t)}</span>
        {:else}<ol>{#each (m.order ?? []).slice(0, 20) as x (x.id)}<li>{x.name}</li>{/each}</ol>{/if}
      {:else}
        <div class="duel">
          {@render side(m.home)}
          <span class="mid">
            {#if m.state === 'pre'}<span class="big soon">{leftTo(m.when, now)}</span>
            {:else if scored(m) && m.home?.score}<span class="big">{m.home.score}<i>–</i>{m.away?.score}</span>
            {:else}<span class="big soon">{m.home?.winner || m.away?.winner ? t('spWon', { name: (m.home?.winner ? m.home : m.away)!.short }) : t('sportsVs')}</span>{/if}
            <span class="sub">{#if m.state === 'in'}<i class="dot"></i>{/if}{whenOf(m, now, lang, t)}{#if m.state === 'post' && m.detail && !isEsport(m.league)}{' · '}{m.detail}{/if}</span>
          </span>
          {@render side(m.away)}
        </div>
        {#if m.state !== 'pre' && m.plays.length}<Timeline {m} big />{:else if m.tv && m.state !== 'post'}<span class="tv">{m.tv}</span>{/if}
        {#if isEsport(m.league)}<small>{m.state === 'in' && !m.home?.score ? `${t('spNoLive')} · ` : ''}{credit(m.league)}</small>{/if}
      {/if}
    {:else if summary === null}<span class="note">{t('loading')}</span>
    {:else if summary === 'failed'}<span class="note">{t('newsFailed')}</span>
    {:else if pane === 'plays'}
      {#each summary.plays as p, i (i)}
        <div class="play {p.side} {p.kind}"><span class="min">{p.minute}</span><span class="kind {p.kind}">{#if p.kind === 'goal'}<Ball size="1.2em" />{:else if p.kind === 'sub'}<Swap size="1.2em" />{:else if p.kind === 'game'}<Trophy size="1.2em" />{:else}<i></i>{/if}</span>{#if p.kind === 'game'}<b>{(p.side === 'home' ? m.home : m.away)?.short}</b><span>{p.text}</span>{:else}<span>{p.who || p.text}</span><small>{p.side === 'home' ? m.home?.short : p.side === 'away' ? m.away?.short : ''}</small>{/if}</div>
      {:else}<span class="note">{m.state === 'pre' ? t('sportsNotStarted') : t('sportsNoPlays')}</span>{/each}
    {:else if pane === 'stats'}
      {#each summary.stats as s (s.label)}
        {@const a = parseFloat(s.home) || 0}{@const b = parseFloat(s.away) || 0}
        <div class="stat"><b>{s.home}</b><span>{s.label}</span><b>{s.away}</b></div>
        {#if s.share !== undefined || a + b > 0}<div class="bar"><i style:width="{(s.share ?? a / (a + b)) * 100}%"></i><i></i></div>{/if}
      {:else}<span class="note">{t('sportsNoStats')}</span>{/each}
    {:else if summary.lineups.home.length || summary.lineups.away.length}
      <div class="squads">{#each [[m.home, summary.lineups.home], [m.away, summary.lineups.away]] as [Side | null, string[]][] as [s, names], i (i)}<div><b>{s?.name}</b>{#each names as n (n)}<span>{n}</span>{/each}</div>{/each}</div>
    {:else}<span class="note">{t('sportsNoLineups')}</span>{/if}
  </div>
  {#if panes.length > 1}<nav>{#each panes as p (p)}<button aria-pressed={pane === p} onclick={() => (pane = p)}>{t((p === 'score' ? 'spScore' : `sportsPane_${p === 'plays' && isEsport(m.league) ? 'games' : p}`) as Key)}</button>{/each}</nav>{/if}
</div>

<style>
  .matchfull { position: fixed; inset: 0; z-index: 41; box-sizing: border-box; background: #000; color: #fff; --text: #fff; --muted: #98989f; --accent: #30d158; --line: #2c2c2e; display: flex; flex-direction: column; align-items: center; gap: 8px; font-variant-numeric: tabular-nums;
    padding: calc(env(safe-area-inset-top) + 14px) calc(env(safe-area-inset-right) + 20px) calc(env(safe-area-inset-bottom) + 10px) calc(env(safe-area-inset-left) + 20px); }
  .out { position: absolute; z-index: 2; top: calc(env(safe-area-inset-top) + 8px); right: calc(env(safe-area-inset-right) + 10px); }
  .part { flex: none; color: var(--muted); max-width: calc(100% - 110px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .view { flex: 1; width: 100%; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; align-items: center; gap: clamp(8px, 3vh, 24px); }
  .score { justify-content: safe center; }
  .duel { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 2vw; }
  .side { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; } .side b { font-weight: 500; font-size: clamp(1rem, 2.4vw, 1.7rem); text-align: center; overflow-wrap: anywhere; } .lost { opacity: .55; }
  .mid { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .big { font-size: min(38vh, 17vw); font-weight: 300; line-height: 1; white-space: nowrap; } .big i { font-style: normal; color: var(--muted); font-size: .5em; vertical-align: .28em; margin: 0 .18em; }
  .soon { font-size: min(20vh, 7.4vw); }
  .sub { color: var(--muted); font-size: 1.1rem; display: flex; align-items: center; gap: 7px; } .in .sub { color: #ff453a; } .dot { width: 9px; height: 9px; border-radius: 50%; background: #ff453a; }
  .race { font-size: clamp(1.4rem, 5vw, 3rem); font-weight: 400; text-align: center; } small, .tv, .note { color: var(--muted); }
  ol { margin: 0; padding-left: 1.6em; columns: 2; column-gap: 60px; font-size: 1.1rem; line-height: 1.7; }
  .play { width: min(100%, 42rem); display: grid; grid-template-columns: 3.4em 1.6em minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--line); }
  .play.game { grid-template-columns: 6em 1.6em minmax(0, 1fr) auto; } .kind.game { color: #ffd60a; }
  .plays, .stats { gap: 0; } .min { color: var(--muted); } .kind { display: grid; place-items: center; } .kind i { width: 10px; height: 14px; border-radius: 2px; background: #ff453a; } .kind.yellow i { background: #ffd60a; } .kind.goal { color: var(--accent); }
  .stat { width: min(100%, 40rem); display: grid; grid-template-columns: 5em minmax(0, 1fr) 5em; text-align: center; padding-top: 9px; } .stat span { color: var(--muted); }
  .bar { width: min(100%, 40rem); display: flex; gap: 3px; height: 6px; margin-top: 4px; } .bar i { border-radius: 3px; background: #fff; } .bar i:last-child { flex: 1; background: #48484a; }
  .squads { width: min(100%, 44rem); display: grid; grid-template-columns: 1fr 1fr; gap: 24px; } .squads div { display: flex; flex-direction: column; gap: 5px; } .squads span { color: #d1d1d6; }
  nav { flex: none; display: flex; gap: 2px; padding: 4px; border-radius: 40px; background: #1c1c1e; max-width: 100%; box-sizing: border-box; overflow-x: auto; scrollbar-width: none; }
  nav button { flex: none; min-height: 42px; padding: 4px 18px; border: 0; border-radius: 30px; background: none; color: #d1d1d6; font: inherit; font-size: .92rem; } nav [aria-pressed='true'] { background: #38383a; color: #fff; }
  @media (orientation: portrait) { .big { font-size: min(22vh, 24vw); } .soon { font-size: 9vw; } ol { columns: 1; } nav { max-width: calc(100% + 28px); } nav button { padding: 4px 6px; font-size: min(.8rem, 2.9vw); } }
</style>

<script lang="ts">
  import { untrack } from 'svelte';
  import Stadium from '@tabler/icons-svelte/icons/building-stadium';
  import Star from '@tabler/icons-svelte/icons/star';
  import Swap from '@tabler/icons-svelte/icons/arrows-exchange';
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import Trophy from '@tabler/icons-svelte/icons/trophy';
  import Badge from './Badge.svelte';
  import Close from './Close.svelte';
  import { credit, isEsport } from './esports.ts';
  import Face from './Face.svelte';
  import Pitch from './Pitch.svelte';
  import Squads from './Squads.svelte';
  import type { Key, T } from './i18n.ts';
  import { avatarOf, commentsOf, fightsBefore, matches, read, summaryOf, tells } from './matches.svelte.ts';
  import { every } from './net.ts';
  import { cupName, isFriendly, linesOf, readTable, scored, tableUrl, wordOf, type Match, type Player, type Side, type Summary, type Table } from './sports.ts';
  import Timeline from './Timeline.svelte';
  import { leftTo, whenOf } from './when.ts';

  /** A match on the whole screen: all that matters at a glance, and by parts what was told, the numbers, who played, the table and where each comes from. Its score alone, as large as it fits, is for leaving the phone on the table. */
  interface Props { match: Match; lang: string; now: number; t: T; onclose: () => void }
  let { match, lang, now, t, onclose }: Props = $props();
  const m = $derived(matches.now(match));
  // Its scoreboard keeps being read while it is looked at.
  $effect(() => matches.show([match.league.id]));

  type Pane = 'summary' | 'comments' | 'stats' | 'lineups' | 'table' | 'last' | 'score' | 'series' | `game${number}`;
  let picked = $state<Pane | ''>(''), summary = $state.raw<Summary | null | 'failed'>(null);
  const more = $derived(tells(match));
  $effect(() => {
    if (!more) return;
    const of = match;
    return every(async () => { try { summary = await summaryOf(of, lang, t); } catch { summary ??= 'failed'; } }, () => (matches.now(of).state === 'in' ? 30_000 : 10 * 60_000));
  });
  const whole = $derived(summary !== null && summary !== 'failed' ? summary : null), games = $derived(whole?.games ?? []);
  const esport = $derived(isEsport(match.league));
  const tabled = $derived(!esport && !!match.home && !isFriendly(match.league) && !['mma', 'tennis', 'racing'].includes(match.league.sport));
  /** Only what this match has: some competitions tell little more than the score. */
  const panes = $derived<Pane[]>(!more ? (match.league.sport === 'mma' && !match.off ? ['score', 'last'] : ['score']) : esport ? ['series', ...games.map((_, i): Pane => `game${i}`), 'score']
    // Before it starts the numbers are those of the season, not of this match: they are not said to be of it.
    : m.state === 'pre' ? ['score', ...(whole?.lineups.home.players.length || whole?.lineups.away.players.length ? ['lineups'] as Pane[] : []), ...(tabled ? ['table'] as Pane[] : []), ...(whole?.last?.home.length || whole?.last?.away.length ? ['last'] as Pane[] : [])]
    : ['summary', 'comments', ...(whole && !whole.stats.length ? [] : ['stats'] as Pane[]), 'lineups', ...(tabled ? ['table'] as Pane[] : []), 'last', 'score']);
  const pane = $derived<Pane>(picked && panes.includes(picked) ? picked : more && m.state !== 'pre' ? panes[0] : 'score');
  const nameOf = (p: Pane) => (p.startsWith('game') ? `${t('es_game')} ${Number(p.slice(4)) + 1}` : t((p === 'score' || p === 'last' ? wordOf(match.league, p === 'score' ? 'spScore' : 'spPane_last') : p === 'stats' || p === 'lineups' ? `sportsPane_${p}` : `spPane_${p}`) as Key));

  /** The parts are side by side: the finger goes from one to the next, and a name on top goes straight to its own. */
  let track = $state<HTMLElement>(), names = $state<HTMLElement>(), aim = -1, late: ReturnType<typeof setTimeout> | undefined;
  const at = $derived(panes.indexOf(pane)), order = $derived(panes.join());
  const leftOf = (i: number) => (track?.children[i] as HTMLElement | undefined)?.offsetLeft ?? 0;
  function put(i: number, smooth = false) { aim = Math.abs((track?.scrollLeft ?? 0) - leftOf(i)) < 2 ? -1 : i; track?.scrollTo({ left: leftOf(i), behavior: smooth ? 'smooth' : 'instant' });
    // Stopped halfway by something else, what is in front is what counts.
    clearTimeout(late); if (aim >= 0) late = setTimeout(() => { aim = -1; moved(); }, 700);
  }
  function go(p: Pane) { const far = Math.abs(panes.indexOf(p) - at) > 1; picked = p; put(panes.indexOf(p), !far && !matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function moved() {
    if (!track) return;
    const x = track.scrollLeft, i = [...track.children].reduce((best, _, k) => (Math.abs(leftOf(k) - x) < Math.abs(leftOf(best) - x) ? k : best), 0);
    if (aim >= 0) { if (Math.abs(leftOf(aim) - x) < 2) aim = -1; return; }
    if (panes[i] !== pane) { who = null; picked = panes[i]; }
  }
  // Another part can appear before this one, and the screen can turn: the one being read stays.
  $effect(() => { void order; if (!track) return; const stay = () => put(untrack(() => at)); untrack(stay); const seen = new ResizeObserver(stay); seen.observe(track); return () => seen.disconnect(); });
  $effect(() => { const b = names?.children[at] as HTMLElement | undefined; if (b && names) names.scrollTo({ left: b.offsetLeft - (names.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); });

  let fights = $state.raw<Summary['last'] | null>(null);
  $effect(() => { if (!more && pane === 'last' && !fights) fightsBefore(match).then((x) => (fights = x)).catch(() => (fights = { home: [], away: [] })); });

  // The table and the telling are asked for only when someone goes to them.
  let table = $state.raw<Table | 'failed' | null>(null), told = $state.raw<Awaited<ReturnType<typeof commentsOf>> | 'failed' | null>(null);
  $effect(() => { if (pane === 'table' && !table) read(tableUrl(match.league), 10 * 60_000).then((d) => (table = readTable(match.league, d, lang))).catch(() => (table = 'failed')); });
  $effect(() => { if (pane !== 'comments') return; const of = match; return every(async () => { try { told = await commentsOf(of, lang); } catch { told ??= 'failed'; } }, () => (matches.now(of).state === 'in' ? 30_000 : 10 * 60_000)); });
  let who = $state.raw<{ p: Player; side: 'home' | 'away' } | null>(null);
  const meet = (p: Player, side: 'home' | 'away') => { go('lineups'); who = { p, side }; };
  const onPitch = $derived(!!whole && !!linesOf(whole.lineups.home) && !!linesOf(whole.lineups.away));
  /** The most telling numbers; the rest are in their own part. */
  const main = $derived((whole?.stats ?? []).slice(0, 4));
  const about = $derived([cupName(m.league, lang), whole?.info?.venue, whole?.info?.crowd ? whole.info.crowd.toLocaleString(lang) : '', whole?.info?.referee ? t('spReferee', { name: whole.info.referee }) : ''].filter(Boolean).join(' · '));
  const mine = $derived([m.home?.id, m.away?.id]);
</script>

{#snippet side(s: Side | null)}<span class="side" class:lost={m.state === 'post' && !s?.winner && (m.home?.winner || m.away?.winner)}><Badge name={s?.name ?? ''} logo={s?.logo} color={s?.color} size="min(24vh, 15vw)" /><b>{s?.name}</b></span>{/snippet}

{#snippet play(p: Summary['plays'][number])}
  <div class="play {p.side} {p.kind}"><span class="min">{p.minute}</span><span class="kind {p.kind}">{#if p.kind === 'goal'}<Ball size="1.2em" />{:else if p.kind === 'sub'}<Swap size="1.2em" />{:else if p.kind === 'game'}<Trophy size="1.2em" />{:else}<i></i>{/if}</span>{#if p.kind === 'game'}<span><b>{(p.side === 'home' ? m.home : m.away)?.short}</b> {p.text}</span>{:else}<span>{p.who || p.text}</span>{/if}{#if p.kind !== 'game' && p.side}<Badge name={m[p.side]?.name ?? ''} logo={m[p.side]?.logo} color={m[p.side]?.color} />{/if}</div>
{/snippet}
{#snippet stat(s: Summary['stats'][number])}
  {@const a = parseFloat(s.home) || 0}{@const b = parseFloat(s.away) || 0}
  <div class="stat"><b>{s.home}</b><span>{s.label}</span><b>{s.away}</b></div>
  {#if s.share !== undefined || a + b > 0}<div class="bar"><i style:width="{(s.share ?? a / (a + b)) * 100}%" style:background={m.home?.color || undefined}></i><i style:background={m.away?.color || undefined}></i></div>{/if}
{/snippet}

{#snippet part(pane: Pane)}
  {#if pane !== 'score'}
    <div class="brief">{#each ['home', 'away'] as const as s (s)}<span class={s}><b>{m[s]?.name}</b><Badge name={m[s]?.name ?? ''} logo={m[s]?.logo} color={m[s]?.color} size="1.9rem" /></span>{/each}<span class="res">{m.state === 'pre' ? whenOf(m, now, lang, t) : `${m.home?.score || 0} – ${m.away?.score || 0}`}{#if m.state === 'in'}<small><i class="dot"></i>{whenOf(m, now, lang, t)}</small>{/if}</span></div>
  {/if}
  <div class="view {pane}">
    {#if pane === 'score'}
      <span class="part">{[cupName(m.league, lang), m.part].filter((x, i, l) => x && l.indexOf(x) === i).join(' · ')}</span>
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
    {:else if pane === 'last'}
      {@const past = more ? whole?.last : fights}
      {#if !past && (more ? summary === null : fights === null)}<span class="note">{t('loading')}</span>
      {:else}<div class="cols two">{#each ['home', 'away'] as const as s (s)}<div class="box"><b>{m[s]?.short}</b>
        {#each past?.[s] ?? [] as x (x.id)}<div class="past"><i class={x.result}></i><Badge name={x.rival} logo={x.logo} /><span>{x.rival}</span><b>{x.score}</b><small>{new Date(x.when).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</small></div>{:else}<span class="note">{t(wordOf(m.league, 'spNoLast'))}</span>{/each}</div>{/each}</div>{/if}
    {:else if summary === null}<span class="note">{t('loading')}</span>
    {:else if summary === 'failed'}<span class="note">{t('newsFailed')}</span>
    {:else if pane === 'summary'}
      <div class="cols">
        <div class="box what">{#each summary.plays as p, i (i)}{@render play(p)}{:else}<span class="note">{t(m.state === 'pre' ? 'sportsNotStarted' : 'sportsNoPlays')}</span>{/each}</div>
        {#if onPitch}<Pitch {m} home={summary.lineups.home} away={summary.lineups.away} {t} pick={meet} />
        {:else if summary.parts?.home.length}<div class="box parts"><table><tbody>{#each ['home', 'away'] as const as s (s)}<tr><th>{m[s]?.short}</th>{#each summary.parts[s] as x, i (i)}<td>{x}</td>{/each}<td class="sum">{m[s]?.score}</td></tr>{/each}</tbody></table></div>{/if}
        {#if main.length || summary.best?.length}<div class="box">
          {#each main as s (s.label)}{@render stat(s)}{/each}
          {#each summary.best ?? [] as b (b.side + b.name)}<div class="best"><Face p={{ name: b.name, photo: b.photo, number: '' }} color={(b.side === 'away' ? m.away : m.home)?.color} size="2.3rem" /><span><b>{b.name}</b><small><Star size="1em" />{b.what}</small></span></div>{/each}
        </div>{/if}
      </div>
      {#if about}<span class="about"><Stadium size="1.15em" />{about}</span>{/if}
    {:else if pane === 'comments'}
      {#if told === null}<span class="note">{t('loading')}</span>
      {:else if told === 'failed' || !told.length}{#each summary.plays as p, i (i)}{@render play(p)}{:else}<span class="note">{t('spNoComments')}</span>{/each}
      {:else}{#each told as c, i (i)}<div class="said" class:goal={c.big}><span class="min">{c.minute}</span><span>{c.text}</span></div>{/each}{/if}
    {:else if pane === 'stats'}
      {#each summary.stats as s (s.label)}{@render stat(s)}{:else}<span class="note">{t('sportsNoStats')}</span>{/each}
    {:else if pane === 'table'}
      {#if table === null}<span class="note">{t('loading')}</span>
      {:else if table === 'failed' || !table.groups.length}<span class="note">{t('sportsNoTable')}</span>
      {:else}{@const near = table.groups.filter((g) => g.rows.some((r) => mine.includes(r.id)))}
        {#each near.length ? near : table.groups as g (g.name)}
          {#if g.name}<b class="group">{g.name}</b>{/if}
          <div class="line head"><span>#</span><span></span>{#each table.columns as c (c)}<span>{c}</span>{/each}</div>
          {#each g.rows as r (r.id)}<div class="line" class:mine={mine.includes(r.id)}><span>{r.pos}</span><span class="club"><Badge name={r.name} logo={r.logo} />{r.name}</span>{#each r.cols as c, i (i)}<span>{c}</span>{/each}</div>{/each}
        {/each}{/if}
    {:else if pane === 'series'}
      <div class="cols two"><div class="box what">{#each summary.plays as p, i (i)}{@render play(p)}{:else}<span class="note">{t('sportsNoPlays')}</span>{/each}</div><div class="box">{#each summary.stats as s (s.label)}{@render stat(s)}{:else}<span class="note">{t('sportsNoStats')}</span>{/each}</div></div>
      <small>{credit(m.league)}</small>
    {:else if pane.startsWith('game')}
      {@const g = games[Number(pane.slice(4))]}
      {#if g}
        {#if g.home.length || g.away.length}{#key pane}<Squads {m} home={{ formation: g.won === 'home' ? t('spWinner') : '', players: g.home }} away={{ formation: g.won === 'away' ? t('spWinner') : '', players: g.away }} {t} rows photoOf={m.league.id === 'dota' ? (p) => avatarOf(p.id) : undefined} />{/key}{/if}
        {#if g.lead.length > 2}
          {@const top = Math.max(1000, ...g.lead.map(Math.abs))}
          <svg class="lead" viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label={t('spAhead')}><path d="M0 12{g.lead.map((v, i) => `L${(i / (g.lead.length - 1) * 100).toFixed(2)} ${(12 - v / top * 11).toFixed(2)}`).join('')}L100 12Z" /><line x1="0" x2="100" y1="12" y2="12" /></svg>
        {/if}
        <div class="sums"><span>{g.long}</span>{#each g.stats as s (s.label)}<span>{s.label} <b>{s.home} – {s.away}</b></span>{/each}</div>
      {/if}
    {:else if summary.lineups.home.players.length || summary.lineups.away.players.length}
      <Squads {m} home={summary.lineups.home} away={summary.lineups.away} {t} start={who} />
    {:else}<span class="note">{t('sportsNoLineups')}</span>{/if}
  </div>
{/snippet}

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); else if (e.key === 'ArrowRight' && panes[at + 1]) go(panes[at + 1]); else if (e.key === 'ArrowLeft' && panes[at - 1]) go(panes[at - 1]); }} />
<div class="matchfull {m.state}" {@attach (node) => { document.body.append(node); return () => node.remove(); }} role="dialog" aria-modal="true" aria-label={m.title || `${m.home?.name} – ${m.away?.name}`}>
  <div class="out"><Close label={t('close')} onclick={onclose} /></div>
  {#if panes.length > 1}<nav bind:this={names}>{#each panes as p (p)}<button aria-pressed={pane === p} onclick={() => { who = null; go(p); }}>{nameOf(p)}</button>{/each}</nav>{/if}
  <div class="pages" role="presentation" bind:this={track} onscroll={moved} onpointerdown={() => (aim = -1)}>{#each panes as p, i (p)}<section class="page" inert={p !== pane}>{#if Math.abs(i - at) < 2}{@render part(p)}{/if}</section>{/each}</div>
</div>

<style>
  .matchfull { position: fixed; inset: 0; z-index: 41; box-sizing: border-box; --shelf: var(--glass, var(--card)); background: var(--backdrop, var(--bg)); color: var(--text); display: flex; flex-direction: column; align-items: center; gap: 8px; font-variant-numeric: tabular-nums;
    padding: calc(env(safe-area-inset-top) + 14px) calc(env(safe-area-inset-right) + 20px) calc(env(safe-area-inset-bottom) + 10px) calc(env(safe-area-inset-left) + 20px); }
  .out { position: absolute; z-index: 2; top: calc(env(safe-area-inset-top) + 8px); right: calc(env(safe-area-inset-right) + 10px); }
  .pages { position: relative; flex: 1; align-self: stretch; min-height: 0; display: flex; gap: 20px; overflow: auto hidden; overscroll-behavior: contain; scroll-snap-type: x mandatory; scrollbar-width: none; }
  .page { flex: 0 0 100%; min-width: 0; min-height: 0; scroll-snap-align: start; scroll-snap-stop: always; display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .part { flex: none; color: var(--muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .view { flex: 1; width: 100%; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; align-items: center; gap: clamp(8px, 3vh, 24px); }
  .score { justify-content: safe center; }
  .duel { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 2vw; }
  .side { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; } .side b { font-weight: 500; font-size: clamp(1rem, 2.4vw, 1.7rem); text-align: center; overflow-wrap: anywhere; } .lost { opacity: .55; }
  .mid { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .big { font-size: min(38vh, 17vw); font-weight: 300; line-height: 1; white-space: nowrap; } .big i { font-style: normal; color: var(--muted); font-size: .5em; vertical-align: .28em; margin: 0 .18em; }
  .soon { font-size: min(20vh, 7.4vw); }
  .sub { color: var(--muted); font-size: 1.1rem; display: flex; align-items: center; gap: 7px; } .in .mid .sub { color: var(--danger); } .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--danger); }
  .race { font-size: clamp(1.4rem, 5vw, 3rem); font-weight: 400; text-align: center; } small, .tv, .note { color: var(--muted); }
  ol { margin: 0; padding-left: 1.6em; columns: 2; column-gap: 60px; font-size: 1.1rem; line-height: 1.7; }
  .play { width: min(100%, 42rem); display: grid; grid-template-columns: 3.4em 1.6em minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--line); }
  .play.game { grid-template-columns: 5em 1.6em minmax(0, 1fr); } .kind.game { color: var(--warn); }
  .comments, .stats, .table { gap: 0; } .stat, .bar, .play, .said, .line, .group { flex: none; } .min { color: var(--muted); } .kind { display: grid; place-items: center; } .kind i { width: 10px; height: 14px; border-radius: 2px; background: var(--danger); } .kind.yellow i { background: #f2c230; } .kind.goal { color: var(--accent); }
  .stat { width: min(100%, 40rem); display: grid; grid-template-columns: 5em minmax(0, 1fr) 5em; text-align: center; padding-top: 9px; } .stat span { color: var(--muted); }
  .bar { width: min(100%, 40rem); display: flex; gap: 3px; height: 6px; margin-top: 4px; } .bar i { border-radius: 3px; background: var(--accent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 22%, transparent); } .bar i:last-child { flex: 1; background: color-mix(in srgb, var(--text) 30%, transparent); }
  .brief { flex: none; width: 100%; box-sizing: border-box; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 16px; } .brief .home { justify-content: flex-end; } .brief .away { order: 2; flex-direction: row-reverse; justify-content: flex-end; }
  .brief > span:not(.res) { display: flex; align-items: center; gap: 9px; min-width: 0; } .brief b { font-weight: 500; font-size: 1.05rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .res { font-size: 1.75rem; font-weight: 500; line-height: 1; white-space: nowrap; text-align: center; } .pre .res { font-size: 1.1rem; } .res small { display: flex; align-items: center; justify-content: center; gap: 5px; margin-top: 3px; font-size: .8rem; font-weight: 400; color: var(--danger); }
  .cols { width: 100%; flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; } .cols > :global(*) { min-height: 0; }
  .box { overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; border-radius: calc(14px * var(--round)); background: var(--shelf); padding: 9px 12px; } .box .stat { padding-top: 5px; font-size: .92rem; } .what .play { padding: 6px 0; font-size: .92rem; } .what .play:not(.game) { grid-template-columns: 2.6em 1.4em minmax(0, 1fr) auto; }
  .parts { display: grid; align-items: center; } .parts table { width: 100%; border-collapse: collapse; text-align: center; } .parts th { text-align: left; font-weight: 500; } .parts td { padding: 8px 4px; } .sum { font-weight: 600; }
  .best { display: flex; align-items: center; gap: 9px; margin-top: 9px; } .best span { min-width: 0; } .best b { font-weight: 500; } .best small { display: flex; align-items: center; gap: 4px; }
  .about { flex: none; display: flex; align-items: center; gap: 6px; max-width: 100%; color: var(--muted); font-size: .82rem; }
  .said { width: min(100%, 46rem); display: grid; grid-template-columns: 5.4em minmax(0, 1fr); gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--line); line-height: 1.35; } .said.goal { color: var(--accent); font-weight: 500; }
  .group { width: min(100%, 40rem); margin-top: 6px; font-weight: 500; color: var(--muted); }
  .line { width: min(100%, 40rem); box-sizing: border-box; display: grid; grid-template-columns: 2em minmax(0, 1fr) 2.8em 2.8em 3.2em; align-items: center; gap: 6px; min-height: 36px; padding: 0 6px; border-top: 1px solid var(--line); } .line > span:nth-child(n + 3) { text-align: right; } .line > span:first-child, .line.head { color: var(--muted); } .line.head { min-height: 24px; border: 0; font-size: .8rem; }
  .line.mine { background: color-mix(in srgb, var(--accent) 18%, transparent); border-radius: 8px; font-weight: 500; } .club { display: flex; align-items: center; gap: 8px; overflow: hidden; white-space: nowrap; }
  .past { display: grid; grid-template-columns: 10px 1.3em minmax(0, 1fr) auto 4em; align-items: center; gap: 8px; min-height: 36px; border-top: 1px solid var(--line); } .past span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .past small { text-align: right; } .past b { font-weight: 500; }
  .past i { width: 9px; height: 9px; border-radius: 50%; } .w { background: var(--ok); } .l { background: var(--danger); } .d { background: var(--muted); }
  .sums { flex: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 18px; font-size: .86rem; color: var(--muted); } .sums b { font-weight: 500; color: var(--text); }
  .lead { flex: none; width: 100%; height: clamp(26px, 8vh, 60px); } .lead path { fill: color-mix(in srgb, var(--accent) 40%, transparent); stroke: var(--accent); stroke-width: .3; } .lead line { stroke: var(--muted); stroke-width: .3; }
  nav { flex: none; position: relative; display: flex; gap: 2px; max-width: calc(100% - 96px); min-height: 40px; box-sizing: border-box; overflow-x: auto; scrollbar-width: none; }
  nav button { flex: none; min-height: 40px; padding: 4px 13px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; color: var(--muted); font: inherit; font-size: .92rem; white-space: nowrap; } nav [aria-pressed='true'] { border-color: var(--accent); color: var(--text); font-weight: 600; }
  /* Lying down on a phone the name of the league goes up beside the close button, and what is around the match gives way. */
  @media (orientation: landscape) and (max-width: 900px) { nav button { padding: 4px 9px; font-size: .86rem; } }
  @media (max-height: 420px) { .matchfull { padding-top: calc(env(safe-area-inset-top) + 9px); gap: 6px; } .view { gap: 6px; } }
  @media (orientation: portrait) { .cols { display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: none; } .cols > :global(*) { flex: none; } .box { overflow: visible; } .brief { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 8px; } .brief b { font-size: .9rem; white-space: normal; } .about { text-align: center; }
    .big { font-size: min(22vh, 24vw); } .soon { font-size: 9vw; } ol { columns: 1; } nav { align-self: flex-start; max-width: calc(100% - 44px); } nav button { padding: 4px 12px; font-size: .86rem; } }
</style>

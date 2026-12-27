<script lang="ts">
  import Bell from '@tabler/icons-svelte/icons/bell';
  import BellOn from '@tabler/icons-svelte/icons/bell-ringing';
  import type { Fan } from '../../shared/fans.ts';
  import { teamOf } from '../../shared/fans.ts';
  import Badge from './Badge.svelte';
  import type { T } from './i18n.ts';
  import { lastFive, matches } from './matches.svelte.ts';
  import { scored, wordOf, type Match, type Side } from './sports.ts';
  import Timeline from './Timeline.svelte';
  import { leftTo, whenOf } from './when.ts';

  /** One match large. It changes with the moment: how much is left, how it goes, or how it ended and what comes next. */
  interface Props { m: Match; /** Who is followed in it, with all their matches. */ fan?: Fan; list?: Match[]; /** What comes next and the last one are told beside it, where they fit. */ told?: boolean; lang: string; now: number; t: T; open: () => void }
  let { m, fan, list = [], told = false, lang, now, t, open }: Props = $props();
  const next = $derived(m.state === 'post' ? list.find((x) => x.state === 'pre' && x.when > now) : undefined);
  const last = $derived(told && fan && m.state === 'pre' ? list.filter((x) => x.state === 'post' && !x.off).at(-1) : undefined), mark = $derived(last && !last.title ? lastFive([last], teamOf(fan!))[0] : undefined);
  const place = $derived(m.order && fan ? m.order.findIndex((x) => x.id === teamOf(fan)) + 1 : 0);
  const asked = $derived(m.state === 'pre' && m.when - now > 12 * 60_000 ? matches.reminded(m) : null);
  const five = (s: Side | null) => { const own = fan && s?.id === teamOf(fan) ? lastFive(list, s.id) : []; return own.length ? own : (s?.form ?? '').split('').filter(Boolean).map((c) => (c === 'W' ? 'w' : c === 'L' ? 'l' : 'd')); };
  const rival = (x: Match) => (x.title ? x.title : `${t('sportsVs')} ${x.home?.id === (fan && teamOf(fan)) ? x.away?.short : x.home?.short}`);
</script>

{#snippet side(s: Side | null)}
  <span class="side" class:lost={m.state === 'post' && !s?.winner && (m.home?.winner || m.away?.winner)}>
    <Badge name={s?.name ?? ''} logo={s?.logo} color={s?.color} size="clamp(1.9rem, 17cqmin, 4rem)" /><b>{s?.short}</b>{#if s?.record}<small>{s.record}</small>{/if}
    {#if m.state === 'pre' && five(s).length}<span class="five" aria-label={t('sportsForm')}>{#each five(s) as r, i (i)}<i class={r}></i>{/each}</span>{/if}
  </span>
{/snippet}

<div class="match {m.state}" class:told>
  <button class="whole" aria-label={m.title || `${m.home?.name} – ${m.away?.name}`} onclick={open}></button>
  <span class="top"><span class="part">{m.part || m.league.name}</span>{#if m.state === 'in'}<span class="live">{t('liveNow')}</span>{/if}</span>
  {#if m.title}
    <b class="race">{m.title}</b>
    {#if m.state === 'pre'}<span class="count">{leftTo(m.when, now)}</span><span class="sub">{whenOf(m, now, lang, t)}</span>
    {:else}
      {#if place}<span class="count">P{place}</span>{/if}
      <span class="podium">{#each (m.order ?? []).slice(0, 3) as x, i (x.id)}<span>{i + 1}. {x.name}</span>{/each}</span>
    {/if}
  {:else}
    <div class="duel">
      {@render side(m.home)}
      <span class="mid">
        {#if m.state === 'pre'}<span class="count">{leftTo(m.when, now)}</span><span class="sub">{whenOf(m, now, lang, t)}</span>
        {:else}<span class="count">{#if scored(m) && m.home?.score}{m.home.score} – {m.away?.score}{:else if m.home?.winner || m.away?.winner}{t('spWon', { name: (m.home?.winner ? m.home : m.away)!.short })}{:else}{t('sportsVs')}{/if}</span><span class="sub">{whenOf(m, now, lang, t)}</span>{/if}
      </span>
      {@render side(m.away)}
    </div>
    {#if m.state !== 'pre' && m.plays.length}<span class="line"><Timeline {m} /></span>{/if}
  {/if}
  {#if asked !== null}
    <button class="tell" aria-pressed={!!asked} disabled={asked === 'team'} onclick={() => matches.remindOf(m)}>{#if asked}<BellOn size="1.15em" />{t('spWillTell')}{:else}<Bell size="1.15em" />{t('spTellMe')}{/if}</button>
  {/if}
  {#if last}<span class="prev">{#if mark}<i class={mark}></i>{/if}{t(wordOf(m.league, 'spLastOne'))}: {[scored(last) && last.home?.score ? `${last.home.score} – ${last.away?.score}` : '', rival(last)].filter(Boolean).join(' ')}</span>{/if}
  {#if next && asked === null}<span class="next">{t('sportsNext')}: {rival(next)} · {whenOf(next, now, lang, t)}</span>{/if}
</div>

<style>
  .match { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: clamp(3px, 2.4cqmin, 12px); text-align: center; overflow: hidden; }
  .whole { position: absolute; inset: 0; padding: 0; border: 0; background: none; touch-action: manipulation; }
  .match > :not(.whole):not(.tell) { pointer-events: none; }
  .top { display: flex; align-items: center; gap: 8px; max-width: 100%; color: var(--muted); font-size: .78rem; }
  .part { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .live { flex: none; padding: 1px 8px; border-radius: var(--pill); background: var(--danger); color: #fff; font-weight: 600; font-size: .7rem; }
  .duel { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px; }
  .side { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
  .side b { max-width: 100%; font-weight: 600; font-size: clamp(.8rem, 5cqmin, 1.15rem); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lost { opacity: .6; } .line { width: 100%; }
  .mid { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .count { font-size: clamp(1.15rem, 13cqmin, 3.4rem); font-weight: 700; line-height: 1.1; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pre .count { font-size: clamp(1rem, 8cqmin, 1.9rem); }
  .in .count { color: var(--text); } .sub { color: var(--muted); font-size: .82rem; white-space: nowrap; } .in .sub { color: var(--danger); font-weight: 600; }
  .race { font-size: clamp(1rem, 7cqmin, 1.5rem); font-weight: 600; }
  .podium { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 12px; font-size: .88rem; }
  .five { display: flex; gap: 3px; } .five i { width: 8px; height: 8px; border-radius: 50%; }
  .w { background: var(--ok); } .l { background: var(--danger); } .d { background: var(--muted); }
  .side small { color: var(--muted); font-size: .78rem; }
  .next, .prev { color: var(--muted); font-size: .82rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tell.tell { position: relative; min-height: 36px; display: flex; align-items: center; gap: 6px; padding: 4px 14px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-size: .84rem; }
  .tell[aria-pressed='true'] { color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); opacity: 1; }
  .prev i { display: inline-block; width: 9px; height: 9px; margin-right: 6px; border-radius: 50%; }
  /* Beside it there is room to say it better. */
  .prev, .told .next { display: none; }
  @container sports (max-width: 30rem) and (max-height: 20.99rem) { .prev, .told .next { display: block; } }
  @container sports (max-height: 13rem) { .five.five, .next.next { display: none; } }
  @container sports (max-height: 10.5rem) { .top, .tell.tell, .line, .prev.prev { display: none; } }
</style>

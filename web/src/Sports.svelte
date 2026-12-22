<script lang="ts">
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import Tv from '@tabler/icons-svelte/icons/device-tv';
  import Swap from '@tabler/icons-svelte/icons/arrows-exchange';
  import { untrack } from 'svelte';
  import type { T, Key } from './i18n.ts';
  import { every, fetchJson, openOnPc, proxied } from './net.ts';
  import Popup from './Popup.svelte';
  import {
    arrange, chosenLeagues, findTeam, fixturesUrl, isMine, newsUrl, readNews, readSchedule, readScoreboard, readSummary, readTable, scheduleUrl,
    scoreboardUrl, summaryUrl, tableUrl, teamsUrl, type Headline, type League, type Match, type MyTeam, type Play, type Side, type Summary, type Table,
  } from './sports.ts';

  /**
   * Scores of the chosen leagues and teams, with tabs for the league table, the followed team (the first one named)
   * and the leagues' headlines. A tap on a match opens its plays, numbers and line-ups.
   */
  interface Props { title: string; leagues: string; teams: string; lang: string; now: number; t: T; say: (text: string) => void }
  let { title, leagues, teams, lang, now, t, say }: Props = $props();

  type Tab = 'games' | 'table' | 'team' | 'news';
  const chosen = $derived(chosenLeagues(leagues));
  const firstTeam = $derived(teams.split(',').map((x) => x.trim()).find(Boolean) ?? '');
  const tabs = $derived<Tab[]>(firstTeam ? ['games', 'table', 'team', 'news'] : ['games', 'table', 'news']);
  let tab = $state<Tab>('games');
  let leagueId = $state('');
  const league = $derived<League>(chosen.find((l) => l.id === leagueId) ?? chosen[0]);

  // ---- Matches, refreshed every 30 s while one is live ----
  let all = $state<Match[] | null>(null);
  let failed = $state(false);
  $effect(() => {
    const list = chosen;
    return every(async () => {
      const got = await Promise.allSettled(list.map(async (l) => readScoreboard(l, (await fetchJson<unknown>(scoreboardUrl(l))).data)));
      failed = got.every((g) => g.status === 'rejected');
      all = got.flatMap((g) => (g.status === 'fulfilled' ? g.value : []));
    }, () => (all?.some((m) => m.state === 'in') ? 30_000 : 5 * 60_000));
  });
  const shown = $derived(all ? arrange(all, teams) : []);
  const live = $derived(shown.some((m) => m.state === 'in'));

  // ---- The followed team: found once per league list, its schedule every 10 min ----
  let mine = $state<MyTeam | null | undefined>(undefined);
  $effect(() => {
    const name = firstTeam, list = chosen;
    if (!name) { mine = null; return; }
    mine = undefined;
    return every(async () => {
      for (const l of list) {
        const found = findTeam((await fetchJson<unknown>(teamsUrl(l)).catch(() => ({ data: null }))).data, name);
        if (!found) continue;
        const { next: soon, last } = readSchedule(l, (await fetchJson<unknown>(scheduleUrl(l, found.id))).data);
        const fixtures = fixturesUrl(l, found.id);
        const next = fixtures ? (readSchedule(l, (await fetchJson<unknown>(fixtures).catch(() => ({ data: null }))).data).next ?? soon) : soon;
        // A live match on the scoreboard is fresher than the schedule.
        const now = untrack(() => all)?.find((m) => m.state === 'in' && (m.home?.id === found.id || m.away?.id === found.id)) ?? null;
        mine = { league: l, ...found, next: now ?? next, last };
        return;
      }
      mine = null;
    }, () => 10 * 60_000);
  });

  // ---- Table and headlines of the league picked in the tab ----
  let tables = $state<Record<string, Table | 'failed'>>({});
  let headlines = $state<Record<string, Headline[] | 'failed'>>({});
  $effect(() => {
    const l = league, which = tab;
    if (which === 'table' && !tables[l.id]) fetchJson<unknown>(tableUrl(l)).then(({ data }) => (tables[l.id] = readTable(l, data, lang))).catch(() => (tables[l.id] = 'failed'));
    if (which === 'news' && !headlines[l.id]) fetchJson<unknown>(newsUrl(l, lang)).then(({ data }) => (headlines[l.id] = readNews(l, data))).catch(() => (headlines[l.id] = 'failed'));
  });

  // ---- The detail window ----
  let open = $state<Match | null>(null);
  let summary = $state<Summary | null | 'failed'>(null);
  let pane = $state<'plays' | 'stats' | 'lineups'>('plays');
  async function show(m: Match) {
    if (m.title) return;
    open = m; summary = null; pane = 'plays';
    try { summary = readSummary(m, (await fetchJson<unknown>(summaryUrl(m))).data, lang); } catch { summary = 'failed'; }
  }
  $effect(() => {
    // A live match keeps its window fresh.
    const m = open;
    if (!m || m.state !== 'in') return;
    const timer = setInterval(async () => { try { summary = readSummary(m, (await fetchJson<unknown>(summaryUrl(m))).data, lang); } catch { /* keeps the last */ } }, 30_000);
    return () => clearInterval(timer);
  });

  const when = (m: Match) => {
    if (m.state !== 'pre') return m.detail;
    const d = new Date(m.when), today = new Date(now);
    const time = d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === today.toDateString() ? `${t('today')} ${time}` : `${d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric' })} ${time}`;
  };
  const countdown = (at: number) => {
    const ms = at - now;
    if (ms <= 0) return t('liveNow');
    const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
    return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
  };
  const resultOf = (m: Match, teamId: string) => {
    const me = m.home?.id === teamId ? m.home : m.away, them = me === m.home ? m.away : m.home;
    const a = Number(me?.score), b = Number(them?.score);
    return { me, them, mark: a > b ? 'W' : a < b ? 'L' : 'D' };
  };
  const formClass = (c: string) => (c === 'W' || c === 'G' ? 'w' : c === 'L' || c === 'P' ? 'l' : 'd');
</script>

{#snippet crestOf(s: Side | null)}
  {#if s?.logo}<img class="crest" src={proxied(s.logo)} alt="" loading="lazy" />{:else}<i class="crest blank" style:background={s?.color || undefined}></i>{/if}
{/snippet}

{#snippet form(s: Side | null)}
  {#if s?.form}<span class="form" aria-label={t('sportsForm')}>{#each s.form.split('') as c, i (i)}<i class={formClass(c)}></i>{/each}</span>{/if}
{/snippet}

{#snippet play(p: Play)}
  <span class="play {p.kind}">{#if p.kind === 'goal'}<Ball size="1em" />{:else if p.kind === 'red' || p.kind === 'yellow'}<i class="card"></i>{:else if p.kind === 'sub'}<Swap size="1em" />{/if}{p.who || p.text} {p.minute}</span>
{/snippet}

{#snippet match(m: Match)}
  <button class="match {m.state}" class:mine={!!firstTeam && isMine(`${m.home?.name} ${m.away?.name}`, teams)} onclick={() => show(m)}>
    {#if m.title}
      <span class="row"><span class="title">{m.title}</span><span class="when">{when(m)}</span></span>
    {:else}
      <span class="row">
        <span class="team home"><span class="nm">{m.home?.short}</span>{@render crestOf(m.home)}</span>
        <span class="score">{m.state === 'pre' ? 'vs' : `${m.home?.score} – ${m.away?.score}`}</span>
        <span class="team away">{@render crestOf(m.away)}<span class="nm">{m.away?.short}</span></span>
        <span class="when">{when(m)}</span>
      </span>
      <span class="extra">
        {#if m.plays.length}
          <span class="plays">{#each m.plays.slice(0, 4) as p, i (i)}{@render play(p)}{/each}</span>
        {:else if m.state === 'pre' && (m.home?.form || m.away?.form)}
          <span class="forms">{@render form(m.home)}<span class="sep">·</span>{@render form(m.away)}</span>
        {:else}<span></span>{/if}
        {#if m.tv && m.state !== 'post'}<span class="tv"><Tv size="1em" />{m.tv}</span>{/if}
      </span>
      <span class="league">{m.league.name}</span>
    {/if}
  </button>
{/snippet}

{#snippet teamCard(big: boolean)}
  {#if mine === undefined}<span class="note">{t('loading')}</span>
  {:else if mine === null}<span class="note">{t('sportsTeamMissing', { name: firstTeam })}</span>
  {:else}
    {@const me = mine}
    <div class="myteam" class:big>
      <span class="who">{#if me.logo}<img class="crest" src={proxied(me.logo)} alt="" />{/if}<b>{me.name}</b><small>{me.league.name}</small></span>
      {#if me.next}
        {@const vs = me.next.home?.id === me.id ? me.next.away : me.next.home}
        <span class="count">{me.next.state === 'in' ? `${me.next.home?.score} – ${me.next.away?.score}` : countdown(me.next.when)}</span>
        <button class="nextgame" onclick={() => me.next && show(me.next)}>{me.next.state === 'in' ? t('liveNow') : t('sportsNext')} · {t('sportsVs')} {vs?.short} · {when(me.next)}</button>
      {:else}<span class="note">{t('sportsNoNext')}</span>{/if}
      {#if me.last}
        {@const r = resultOf(me.last, me.id)}
        <span class="last"><i class={formClass(r.mark)}></i>{t('sportsLast')}: {r.me?.score}–{r.them?.score} {t('sportsVs')} {r.them?.short}</span>
      {/if}
    </div>
  {/if}
{/snippet}

<div class="box">
  <div class="sports">
    <div class="top">
      <span class="label"><Ball size="1.1em" /><span class="name-text">{title || t('w_sports')}</span></span>
      <div class="tabs" role="tablist">
        {#each tabs as x (x)}<button role="tab" aria-selected={tab === x} onclick={() => (tab = x)}>{t(`sportsTab_${x}` as Key)}</button>{/each}
      </div>
      {#if (tab === 'table' || tab === 'news') && chosen.length > 1}
        <select class="pick" value={league.id} onchange={(e) => (leagueId = e.currentTarget.value)}>{#each chosen as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
      {:else if live}<span class="live">● {t('liveNow')}</span>{/if}
    </div>

    {#if tab === 'games'}
      {#if all === null}<span class="note">{t('loading')}</span>
      {:else if !shown.length && !firstTeam}<span class="note">{failed ? t('newsFailed') : t('sportsNone')}</span>
      {:else}
        <div class="games" class:with-team={!!firstTeam} class:empty={!shown.length}>
          <div class="list">
            {#each shown as m (m.id)}{@render match(m)}{:else}<span class="note">{t('sportsNone')}</span>{/each}
          </div>
          {#if firstTeam}<div class="side">{@render teamCard(false)}</div>{/if}
        </div>
      {/if}
    {:else if tab === 'team'}
      <div class="teampane">{@render teamCard(true)}</div>
    {:else if tab === 'table'}
      {@const table = tables[league.id]}
      {#if !table}<span class="note">{t('loading')}</span>
      {:else if table === 'failed' || !table.groups.length}<span class="note">{t('sportsNoTable')}</span>
      {:else}
        <div class="table">
          {#each table.groups as g (g.name)}
            {#if g.name}<span class="group">{g.name}</span>{/if}
            <div class="trow head"><span>#</span><span></span>{#each table.columns as c (c)}<span>{c}</span>{/each}</div>
            {#each g.rows as r (r.id)}
              <div class="trow" class:mine={isMine(r.name, teams) || r.id === (mine && mine.id)}>
                <span class="pos">{r.pos}</span>
                <span class="tname">{#if r.logo}<img class="crest" src={proxied(r.logo)} alt="" loading="lazy" />{/if}{r.name}</span>
                {#each r.cols as c, i (i)}<span>{c}</span>{/each}
              </div>
            {/each}
          {/each}
        </div>
      {/if}
    {:else}
      {@const news = headlines[league.id]}
      {#if !news}<span class="note">{t('loading')}</span>
      {:else if news === 'failed' || !news.length}<span class="note">{t('newsEmpty')}</span>
      {:else}
        <div class="headlines">
          {#each news as h (h.link)}
            <button class="headline" onclick={async () => say(await openOnPc(h.link) ? t('openedOnPc') : t('actionFailed'))}>
              {#if h.image}<img src={proxied(h.image)} alt="" loading="lazy" />{/if}
              <span>{h.title}</span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</div>

{#if open}
  {@const m = open}
  <Popup wide title={`${m.home?.name ?? ''} ${m.state === 'pre' ? 'vs' : `${m.home?.score} – ${m.away?.score}`} ${m.away?.name ?? ''} · ${when(m)}`} closeLabel={t('close')} onclose={() => (open = null)}>
    <div class="ptabs" role="tablist">
      {#each ['plays', 'stats', 'lineups'] as const as p (p)}<button role="tab" aria-selected={pane === p} onclick={() => (pane = p)}>{t(`sportsPane_${p}` as Key)}</button>{/each}
    </div>
    {#if summary === null}<span class="note">{t('loading')}</span>
    {:else if summary === 'failed'}<span class="note">{t('newsFailed')}</span>
    {:else if pane === 'plays'}
      {#if summary.plays.length}
        <div class="plist">
          {#each summary.plays as p, i (i)}
            <div class="pline {p.side}"><span class="min">{p.minute}</span>{@render play({ ...p, minute: '' })}<span class="pteam">{p.side === 'home' ? m.home?.short : p.side === 'away' ? m.away?.short : ''}</span></div>
          {/each}
        </div>
      {:else}<span class="note">{m.state === 'pre' ? t('sportsNotStarted') : t('sportsNoPlays')}</span>{/if}
    {:else if pane === 'stats'}
      {#if summary.stats.length}
        <div class="slist">
          <div class="sline names"><span>{m.home?.short}</span><span></span><span>{m.away?.short}</span></div>
          {#each summary.stats as s (s.label)}
            {@const a = parseFloat(s.home) || 0}
            {@const b = parseFloat(s.away) || 0}
            <div class="sline"><b>{s.home}</b><span>{s.label}</span><b>{s.away}</b></div>
            {#if a + b > 0}<div class="bar"><i style:width="{(a / (a + b)) * 100}%" style:background={m.home?.color || 'var(--accent)'}></i><i style:background={m.away?.color || 'var(--muted)'}></i></div>{/if}
          {/each}
        </div>
      {:else}<span class="note">{t('sportsNoStats')}</span>{/if}
    {:else}
      {#if summary.lineups.home.length || summary.lineups.away.length}
        <div class="lineups">
          <div><b>{m.home?.name}</b>{#each summary.lineups.home as n, i (i)}<span>{n}</span>{/each}</div>
          <div><b>{m.away?.name}</b>{#each summary.lineups.away as n, i (i)}<span>{n}</span>{/each}</div>
        </div>
      {:else}<span class="note">{t('sportsNoLineups')}</span>{/if}
    {/if}
  </Popup>
{/if}

<style>
  .box { flex: 1; min-height: 0; display: flex; container: sports / size; }
  .sports { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .top { display: flex; align-items: center; gap: 8px; flex: none; min-width: 0; }
  .tabs, .ptabs { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; min-width: 0; flex: 1; }
  .tabs.tabs button, .ptabs.ptabs button { min-height: 0; flex: none; border: 1px solid var(--line); background: none; color: var(--muted); border-radius: 999px; padding: 2px 9px; font: inherit; font-size: .74rem; }
  .tabs button[aria-selected='true'], .ptabs button[aria-selected='true'] { color: var(--accent); border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .ptabs { flex: none; }
  .ptabs.ptabs button { font-size: .85rem; padding: 4px 12px; }
  .pick { min-height: 0; background: var(--bg); color: var(--text); border: 1px solid var(--line); border-radius: 999px; padding: 2px 6px; font: inherit; font-size: .72rem; max-width: 8rem; }
  .live { color: var(--danger); font-size: .74rem; white-space: nowrap; }
  button { min-height: 0; border: 0; background: none; color: var(--text); font: inherit; text-align: left; padding: 0; }

  .games { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .games.with-team { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
  .list { min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; display: flex; flex-direction: column; scrollbar-width: none; }
  .match { display: flex; flex-direction: column; gap: 2px; padding: 5px 0; border-top: 1px solid var(--line); font-size: clamp(.8rem, 4.2cqmin, .95rem); }
  .match:first-child { border-top: 0; padding-top: 0; }
  .match.mine .nm { color: var(--accent); }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto; align-items: center; gap: 6px; }
  .team { display: flex; align-items: center; gap: 5px; min-width: 0; }
  .home { justify-content: flex-end; }
  .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .crest { width: 1.2em; height: 1.2em; object-fit: contain; flex: none; border-radius: 50%; }
  .crest.blank { display: inline-block; background: var(--line); }
  .score { font-weight: 700; font-variant-numeric: tabular-nums; min-width: 3em; text-align: center; }
  .pre .score { color: var(--muted); font-weight: 500; font-size: .85em; }
  .title { grid-column: 1 / 4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .when { color: var(--muted); font-size: .78em; white-space: nowrap; text-align: right; min-width: 3.5em; }
  .in .when { color: var(--danger); font-weight: 600; }
  .extra { display: flex; justify-content: space-between; align-items: center; gap: 8px; color: var(--muted); font-size: .72em; min-height: 1em; }
  .plays, .forms { display: flex; gap: 8px; overflow: hidden; white-space: nowrap; min-width: 0; align-items: center; }
  .play { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
  .play.goal :global(svg) { color: var(--ok); }
  .card { display: inline-block; width: .55em; height: .75em; border-radius: 1px; background: var(--danger); }
  .yellow .card { background: #f5c518; }
  .tv { display: inline-flex; gap: 3px; align-items: center; white-space: nowrap; flex: none; }
  .form { display: inline-flex; gap: 2px; }
  .form i, .last i { width: .55em; height: .55em; border-radius: 50%; display: inline-block; }
  .w { background: var(--ok); } .l { background: var(--danger); } .d { background: var(--muted); }
  .sep { opacity: .5; }
  .league { color: var(--muted); font-size: .66em; display: none; }
  @container sports (min-height: 16rem) { .league { display: block; } }

  .side { min-height: 0; overflow: hidden; border-left: 1px solid var(--line); padding-left: 10px; display: flex; }
  .myteam { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .myteam .who { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .myteam .who .crest { width: 1.8em; height: 1.8em; border-radius: 0; }
  .myteam .who small { color: var(--muted); font-size: .7rem; width: 100%; }
  .count { font-size: clamp(1.1rem, 9cqmin, 1.8rem); font-weight: 700; font-variant-numeric: tabular-nums; }
  .nextgame { color: var(--muted); font-size: .76rem; }
  .last { color: var(--muted); font-size: .76rem; display: flex; align-items: center; gap: 5px; border-top: 1px solid var(--line); padding-top: 4px; }
  .teampane { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
  .myteam.big { align-items: center; text-align: center; }
  .myteam.big .who { justify-content: center; }
  .myteam.big .who .crest { width: 3rem; height: 3rem; }
  .myteam.big .count { font-size: clamp(1.4rem, 14cqmin, 2.6rem); }

  .table { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; font-size: .8rem; }
  .group { display: block; color: var(--muted); font-size: .7rem; margin: 6px 0 2px; }
  .trow { display: grid; grid-template-columns: 1.6em minmax(0, 1fr) 2.6em 2.6em 3em; align-items: center; gap: 4px; padding: 3px 0; border-top: 1px solid var(--line); font-variant-numeric: tabular-nums; }
  .trow span:nth-child(n + 3) { text-align: right; }
  .trow.head { color: var(--muted); font-size: .7rem; border-top: 0; }
  .trow.mine { color: var(--accent); font-weight: 600; }
  .pos { color: var(--muted); }
  .tname { display: flex; gap: 5px; align-items: center; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .tname .crest { border-radius: 0; }

  .headlines { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 8px; align-content: start; }
  .headline { display: flex; gap: 8px; align-items: center; font-size: .8rem; line-height: 1.25; }
  .headline img { width: 4.2rem; height: 2.6rem; object-fit: cover; border-radius: 7px; flex: none; }
  .headline span { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }

  .plist, .slist { display: flex; flex-direction: column; gap: 4px; font-size: .88rem; }
  .pline { display: grid; grid-template-columns: 3.2em minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 3px 0; border-top: 1px solid var(--line); }
  .min { color: var(--muted); font-variant-numeric: tabular-nums; }
  .pteam { color: var(--muted); font-size: .78rem; }
  .sline { display: grid; grid-template-columns: 3.5em minmax(0, 1fr) 3.5em; text-align: center; align-items: center; }
  .sline span { color: var(--muted); font-size: .8rem; }
  .sline.names { font-weight: 600; }
  .bar { display: flex; height: 5px; border-radius: 3px; overflow: hidden; gap: 2px; margin-bottom: 4px; }
  .bar i:last-child { flex: 1; }
  .lineups { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: .85rem; }
  .lineups div { display: flex; flex-direction: column; gap: 3px; }

  @container sports (max-width: 26rem) { .games.with-team { grid-template-columns: minmax(0, 1fr); } .side { display: none; } .name-text { display: none; }
    /* With no games to list, a narrow widget shows the team card in their place. */
    .games.with-team.empty .list { display: none; } .games.with-team.empty .side { display: flex; border-left: 0; padding-left: 0; } }
  @container sports (max-width: 15rem) {
    .row { grid-template-columns: minmax(0, 1fr) auto; } .home, .away { grid-column: 1; justify-content: flex-start; } .home { flex-direction: row-reverse; }
    .score { grid-column: 2; grid-row: 1 / 3; } .when { grid-column: 1 / -1; text-align: left; } .extra { display: none; }
  }
</style>

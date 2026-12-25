<script lang="ts">
  import { teamOf, leagueOf, type Fan } from '../../shared/fans.ts';
  import Badge from './Badge.svelte';
  import { credit, isEsport } from './esports.ts';
  import type { Key, T } from './i18n.ts';
  import { leagueById, matches, read } from './matches.svelte.ts';
  import MatchRow from './MatchRow.svelte';
  import { openOnPc, proxied } from './net.ts';
  import Popup from './Popup.svelte';
  import { arrange, newsUrl, readNews, readTable, tableUrl, type Headline, type League, type Match, type Table } from './sports.ts';

  /** Everything of a league: its matches, its table and its news. */
  interface Props { leagues: League[]; fans: Fan[]; start?: 'games' | 'table'; lang: string; now: number; t: T; say: (text: string) => void; show: (m: Match) => void; onclose: () => void }
  let { leagues, fans, start = 'games', lang, now, t, say, show, onclose }: Props = $props();
  // svelte-ignore state_referenced_locally
  let id = $state(leagues[0]?.id ?? ''), tab = $state<'games' | 'table' | 'news'>(start);
  const league = $derived(leagues.find((l) => l.id === id) ?? leagues[0]);
  const tabs = $derived(isEsport(league) || league.sport === 'mma' || league.sport === 'tennis' ? (['games', ...(isEsport(league) ? [] : ['news'])] as const) : (['games', 'table', 'news'] as const));
  const at = $derived((tabs as readonly string[]).includes(tab) ? tab : 'games');
  $effect(() => matches.show([league.id]));
  const board = $derived(matches.board(league.id));

  let tables = $state.raw<Record<string, Table | 'failed'>>({}), news = $state.raw<Record<string, Headline[] | 'failed'>>({});
  $effect(() => {
    const l = league;
    if (at === 'table' && !tables[l.id]) read(tableUrl(l), 5 * 60_000).then((d) => (tables = { ...tables, [l.id]: readTable(l, d, lang) })).catch(() => (tables = { ...tables, [l.id]: 'failed' }));
    if (at === 'news' && !news[l.id]) read(newsUrl(l, lang), 10 * 60_000).then((d) => (news = { ...news, [l.id]: readNews(l, d) })).catch(() => (news = { ...news, [l.id]: 'failed' }));
  });
  const mine = $derived(new Set(fans.filter((f) => leagueById(leagueOf(f))?.sport === league.sport).map(teamOf)));
</script>

<Popup wide tall title={league.name} closeLabel={t('close')} {onclose}>
  {#if leagues.length > 1}<div class="chips">{#each leagues as l (l.id)}<button aria-pressed={l.id === league.id} onclick={() => (id = l.id)}>{l.name}</button>{/each}</div>{/if}
  <div class="tabs" role="tablist">{#each tabs as x (x)}<button role="tab" aria-selected={at === x} onclick={() => (tab = x as typeof tab)}>{t(`sportsTab_${x}` as Key)}</button>{/each}<small>{credit(league)}</small></div>
  <div class="body">
    {#if at === 'games'}
      {#if !board}<p>{t('loading')}</p>{:else}{#each arrange(board.list) as m (m.id)}<MatchRow {m} {lang} {now} {t} mine={mine.has(m.home?.id ?? '') || mine.has(m.away?.id ?? '')} open={() => show(m)} />{:else}<p>{board.failed ? t('newsFailed') : t('sportsNone')}</p>{/each}{/if}
    {:else if at === 'table'}
      {@const table = tables[league.id]}
      {#if !table}<p>{t('loading')}</p>{:else if table === 'failed' || !table.groups.length}<p>{t('sportsNoTable')}</p>
      {:else}{#each table.groups as g (g.name)}
        {#if g.name}<h3>{g.name}</h3>{/if}
        <div class="row head"><span>#</span><span></span>{#each table.columns as c (c)}<span>{c}</span>{/each}</div>
        {#each g.rows as r (r.id)}<div class="row" class:mine={mine.has(r.id)}><span>{r.pos}</span><span class="who">{#if r.logo}<Badge name={r.name} logo={r.logo} />{/if}{r.name}</span>{#each r.cols as c, i (i)}<span>{c}</span>{/each}</div>{/each}
      {/each}{/if}
    {:else}
      {@const list = news[league.id]}
      {#if !list}<p>{t('loading')}</p>{:else if list === 'failed' || !list.length}<p>{t('newsEmpty')}</p>
      {:else}<div class="news">{#each list as h (h.link)}<button onclick={async () => say((await openOnPc(h.link)) ? t('openedOnPc') : t('actionFailed'))}>{#if h.image}<img src={proxied(h.image)} alt="" loading="lazy" />{/if}<span>{h.title}</span></button>{/each}</div>{/if}
    {/if}
  </div>
</Popup>

<style>
  .chips, .tabs { flex: none; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; align-items: center; }
  .chips button, .tabs button { flex: none; min-height: 40px; padding: 4px 15px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .9rem; }
  .chips [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .tabs button { background: none; color: var(--muted); padding: 4px 10px; border-radius: 0; border-bottom: 2px solid transparent; } .tabs [aria-selected='true'] { color: var(--text); border-color: var(--accent); }
  .tabs small { margin-left: auto; color: var(--muted); font-size: .74rem; white-space: nowrap; }
  .body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  p { color: var(--muted); } h3 { margin: 12px 0 2px; font-size: .86rem; font-weight: 500; color: var(--muted); }
  .row { display: grid; grid-template-columns: 2em minmax(0, 1fr) 2.8em 2.8em 3.2em; align-items: center; gap: 6px; min-height: 38px; border-top: 1px solid var(--line); font-variant-numeric: tabular-nums; }
  .row > span:nth-child(n + 3) { text-align: right; } .head { min-height: 26px; border: 0; color: var(--muted); font-size: .8rem; } .row > span:first-child { color: var(--muted); }
  .who { display: flex; align-items: center; gap: 8px; white-space: nowrap; overflow: hidden; } .mine { color: var(--accent); font-weight: 600; }
  .news { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 10px; }
  .news button { display: flex; align-items: center; gap: 10px; padding: 0; border: 0; background: none; color: var(--text); font: inherit; font-size: .9rem; text-align: left; min-height: 56px; }
  .news img { flex: none; width: 5rem; height: 3.2rem; object-fit: cover; border-radius: calc(8px * var(--round)); }
</style>

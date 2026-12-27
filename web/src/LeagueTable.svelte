<script lang="ts">
  import Badge from './Badge.svelte';
  import type { T } from './i18n.ts';
  import { read } from './matches.svelte.ts';
  import { readTable, tableUrl, type League, type Table } from './sports.ts';

  /** The table of a league, or of a championship, with whoever is followed marked. */
  interface Props { league: League; mine: Set<string>; lang: string; t: T }
  let { league, mine, lang, t }: Props = $props();
  let tables = $state.raw<Record<string, Table | 'failed'>>({});
  $effect(() => {
    const l = league;
    if (!tables[l.id]) read(tableUrl(l), 5 * 60_000).then((d) => (tables = { ...tables, [l.id]: readTable(l, d, lang) })).catch(() => (tables = { ...tables, [l.id]: 'failed' }));
  });
  const table = $derived(tables[league.id]);
</script>

{#if !table}<p>{t('loading')}</p>{:else if table === 'failed' || !table.groups.length}<p>{t('sportsNoTable')}</p>
{:else}<div class="groups" class:one={table.groups.length < 2} style:--cols={`2em minmax(0, 1fr) repeat(${table.columns.length}, 3em)`}>{#each table.groups as g (g.name)}
  <section>
    {#if g.name}<h3>{g.name}</h3>{/if}
    <div class="row head"><span>#</span><span></span>{#each table.columns as c (c)}<span>{c}</span>{/each}</div>
    {#each g.rows as r (r.id)}<div class="row" class:mine={mine.has(r.id)}><span>{r.pos}</span><span class="who">{#if r.logo}<Badge name={r.name} logo={r.logo} />{/if}{r.name}</span>{#each r.cols as c, i (i)}<span>{c}</span>{/each}</div>{/each}
  </section>
{/each}</div>{/if}

<style>
  .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr)); gap: 6px 28px; } .one { grid-template-columns: minmax(0, 1fr); }
  p { color: var(--muted); } h3 { margin: 10px 0 2px; font-size: .86rem; font-weight: 500; color: var(--muted); }
  .row { display: grid; grid-template-columns: var(--cols); align-items: center; gap: 6px; min-height: 38px; border-top: 1px solid var(--line); font-variant-numeric: tabular-nums; }
  .row > span:nth-child(n + 3) { text-align: right; } .head { min-height: 26px; border: 0; color: var(--muted); font-size: .8rem; } .row > span:first-child { color: var(--muted); }
  .who { display: flex; align-items: center; gap: 8px; white-space: nowrap; overflow: hidden; } .mine { color: var(--accent); font-weight: 600; }
</style>

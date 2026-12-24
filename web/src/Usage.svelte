<script lang="ts">
  import Chart from '@tabler/icons-svelte/icons/chart-bar';
  import type { AiState, AiUsageRow, Lang } from '../../shared/types.ts';
  import type { Look } from '../../shared/layout.ts';
  import Cells from './Cells.svelte';
  import Spark from './Spark.svelte';
  import { openAi, short } from './aidesk.ts';
  import { api } from './api.ts';
  import { duration } from './format.ts';
  import { untrack } from 'svelte';
  import type { T } from './i18n.ts';
  import { every } from './net.ts';

  /** What Claude Code used on this PC, by day and project, from its own files: small as a widget, `big` in its window. */
  interface Props { ai: AiState | null; lang: Lang; now: number; t: T; title?: string; look?: Look; big?: boolean }
  let { ai, lang, now, t, title = '', look = '', big = false }: Props = $props();
  let rows = $state.raw<AiUsageRow[] | null>(null);
  let failed = $state(false);
  let days = $state(untrack(() => (!big && look === 'map' ? 28 : 7)));
  $effect(() => { if (!big) days = look === 'map' ? 28 : 7; });
  $effect(() => every(async () => {
    try { const r = await api<{ rows?: AiUsageRow[]; busy?: boolean }>('GET', '/api/ai/history'); if (r.rows) rows = r.rows; failed = false; } catch { failed = true; }
  }, () => (rows ? 5 * 60_000 : failed ? 15_000 : 1000)));

  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = $derived(key(new Date(now)));
  const range = $derived.by(() => {
    const [y, m, d] = today.split('-').map(Number);
    return Array.from({ length: days }, (_, i) => new Date(y, m - 1, d - (days - 1 - i)));
  });
  const bars = $derived(range.map((d) => { const k = key(d); return { d, k, tokens: (rows ?? []).filter((r) => r.day === k).reduce((n, r) => n + r.tokens, 0) }; }));
  const most = $derived(Math.max(1, ...bars.map((b) => b.tokens)));
  const total = $derived(bars.reduce((n, b) => n + b.tokens, 0));
  const projects = $derived.by(() => {
    const from = bars[0].k, sum = new Map<string, number>();
    for (const r of rows ?? []) if (r.day >= from) sum.set(r.project, (sum.get(r.project) ?? 0) + r.tokens);
    return [...sum].sort((a, b) => b[1] - a[1]).slice(0, 5);
  });
  const week = $derived(ai?.claude?.quotas.find((q) => q.label === 'week'));
  const dayName = (d: Date, k: string) => (k === today ? t('usageToday') : d.toLocaleDateString(lang, { weekday: 'short' }).replace('.', ''));
  let picked = $state('');
  const shown = $derived(bars.find((b) => b.k === picked));
</script>

{#snippet chart()}
  <div class="bars" class:many={days > 7}>
    {#each bars as b (b.k)}
      {@const label = `${b.d.toLocaleDateString(lang, { day: 'numeric', month: 'long' })}: ${short(b.tokens, lang)} tokens`}
      {#if big}<button class="bar" class:now={b.k === today} class:picked={b.k === picked} aria-label={label} title={label} onclick={() => (picked = picked === b.k ? '' : b.k)}><i style:height="{(100 * b.tokens) / most}%"></i>{#if days <= 7}<small>{dayName(b.d, b.k)}</small>{/if}</button>
      {:else}<span class="bar" class:now={b.k === today}><i style:height="{(100 * b.tokens) / most}%"></i></span>{/if}
    {/each}
  </div>
{/snippet}

{#if big}
  {#if !rows}<p class="note" role="status">{t(failed ? 'usageFailed' : 'usageReading')}</p>
  {:else}
    <div class="chips">{#each [7, 30] as n}<button aria-pressed={days === n} onclick={() => { days = n; picked = ''; }}>{t('usageDays', { n: String(n) })}</button>{/each}
      <span class="note">{shown ? `${shown.d.toLocaleDateString(lang, { day: 'numeric', month: 'long' })}: ${short(shown.tokens, lang)} tokens` : t('usageTotal', { n: short(total, lang) })}</span></div>
    <div class="two">
      <div class="graph">{@render chart()}{#if days > 7}<span class="ends note"><span>{range[0].toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</span><span>{t('usageToday')}</span></span>{/if}</div>
      <div class="side">
        <span class="note">{t('usageProjects')}</span>
        {#each projects as [name, n] (name)}<div class="project"><span><b>{name}</b><em>{short(n, lang)}</em></span><div class="line"><i style:width="{(100 * n) / projects[0][1]}%"></i></div></div>
        {:else}<p class="note">{t('usageNone')}</p>{/each}
        {#if week}<div class="pace"><span class="note">{t('usagePace')}</span><b>{t('usageWeek', { n: String(Math.round(week.percent)) })}</b>
          <span class="note" class:warn={week.fullAt}>{week.fullAt ? t('usageOut', { day: new Date(week.fullAt).toLocaleDateString(lang, { weekday: 'long' }), t: duration(Math.max(60, (week.fullAt - now) / 1000)) }) : t('usageFine')}</span></div>{/if}
      </div>
    </div>
    <p class="note">{t('usageNote')}</p>
  {/if}
{:else}
  <button class="open" aria-label={t('usageTitle')} onclick={() => openAi({ view: 'usage' })}>
    <span class="label"><Chart size="1.1em" />{title || t('claudeUsage')}</span>
    {#if !rows}<span class="note">{t(failed ? 'usageFailed' : 'usageReading')}</span>
    {:else}<div class="mini"><span class="value" class:huge={look === 'number'}>{short(bars.at(-1)!.tokens, lang)}</span>
      {#if look === 'map'}<Cells values={bars.map((b) => b.tokens)} max={most} color="var(--accent)" count={28} columns={14} />
      {:else if look === 'line' || look === 'area'}<Spark series={[{ values: bars.map((b) => b.tokens), color: 'var(--accent)' }]} max={most} fill={look === 'area'} xs={bars.map((_, i) => i / (bars.length - 1))} />
      {:else if look !== 'number'}{@render chart()}{/if}</div><span class="label foot">{t('usageTokensToday')}</span>{/if}
  </button>
{/if}

<style>
  .open { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 6px; justify-content: space-between; border: 0; padding: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .mini { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
  .note { color: var(--muted); font-size: .85rem; margin: 0; }
  .warn { color: var(--warn); }
  .bars { flex: 1; min-height: 1rem; display: flex; align-items: stretch; gap: 5px; }
  .bars.many { gap: 2px; }
  .bar { flex: 1; min-width: 0; height: auto; border-radius: 0; overflow: visible; display: flex; flex-direction: column; justify-content: flex-end; border: 0; padding: 0; background: none; font: inherit; color: var(--muted); }
  .bar i { display: block; min-height: 2px; border-radius: 4px 4px 0 0; background: color-mix(in srgb, var(--accent) 55%, var(--card)); }
  .bar.now i, .bar.picked i { background: var(--accent); }
  .bar small { font-size: .75rem; text-align: center; margin-top: 5px; height: 1.2em; flex: none; }
  .graph { display: flex; flex-direction: column; gap: 5px; height: 11rem; }
  .graph .bar { height: 100%; }
  /* The day's name takes its own height; the rest is the bar's. */
  .graph .bar i { flex: none; max-height: calc(100% - 1.7em); }
  .graph .many .bar i { max-height: 100%; }
  .ends { display: flex; justify-content: space-between; }
  .chips { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .chips button { border: 0; border-radius: var(--pill); min-height: 38px; padding: 0 16px; font: inherit; font-size: .88rem; color: var(--text); background: color-mix(in srgb, var(--text) 8%, transparent); }
  .chips button[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .chips .note { margin-left: auto; }
  .two { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 18px; }
  .side { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
  .project span { display: flex; justify-content: space-between; gap: 8px; font-size: .88rem; }
  .project b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  em { font-style: normal; color: var(--muted); }
  .line { height: 6px; border-radius: 3px; background: var(--line); margin-top: 4px; overflow: hidden; }
  .line i { display: block; height: 100%; border-radius: 3px; background: var(--accent); }
  .pace { border-top: 1px solid var(--line); padding-top: 8px; display: flex; flex-direction: column; gap: 2px; }
  @container cell (max-height: 8rem) { .mini { flex-direction: row; align-items: stretch; gap: 14px; } .mini .value { align-self: center; } .mini .bars { max-width: 9rem; margin-left: auto; } }
  @media (max-width: 480px) { .two { grid-template-columns: minmax(0, 1fr); } }
</style>

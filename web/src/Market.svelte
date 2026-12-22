<script lang="ts">
  import Setup from './Setup.svelte';
  import X from '@tabler/icons-svelte/icons/x';
  import { onMount } from 'svelte';
  import { marketRanges, type Market, type MarketRange, type Quote } from '../../shared/market.ts';
  import type { Lang } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { Key, T } from './i18n.ts';
  import Spark from './Spark.svelte';

  interface Props { title: string; lang: Lang; t: T }
  let { title, lang, t }: Props = $props();

  let data = $state.raw<Market | null>(null);
  let failed = $state(false);
  let kind = $state('');
  let open = $state<Quote | null>(null);
  let range = $state<MarketRange>('1d');
  let detail = $state.raw<Quote | null>(null);
  let root = $state<HTMLElement>();

  // Yahoo's kinds, in the order the tabs show them.
  const kinds = ['EQUITY', 'ETF', 'CRYPTOCURRENCY', 'CURRENCY', 'INDEX', 'MUTUALFUND'];
  const present = $derived(kinds.filter((k) => data?.quotes.some((q) => q.type === k)));
  const shown = $derived((data?.quotes ?? []).filter((q) => !kind || q.type === kind));
  const tone = (q: Quote) => (q.pct > 0.005 ? 'up' : q.pct < -0.005 ? 'down' : 'flat');
  const color = (q: Quote) => (q.pct > 0.005 ? 'var(--ok)' : q.pct < -0.005 ? 'var(--danger)' : 'var(--muted)');

  /** Currency pairs are a rate, not a price; big numbers lose their cents. */
  function money(q: Quote, n: number) {
    const digits = q.type === 'CURRENCY' ? (n < 10 ? 4 : 2) : n >= 1000 ? 0 : n < 1 ? 4 : 2;
    const plain = n.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return q.type === 'CURRENCY' ? plain : q.currency === 'USD' ? `$${plain}` : `${plain} ${q.currency}`;
  }
  const pct = (q: Quote) => `${q.pct > 0 ? '+' : q.pct < 0 ? '−' : ''}${Math.abs(q.pct).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
  const label = (q: Quote) => (q.type === 'CURRENCY' ? q.symbol.replace('=X', '').replace(/^(\w{3})(\w{3})$/, '$1/$2') : q.symbol.replace(/-USD$/, ''));
  const short = (q: Quote) => (q.type === 'CURRENCY' ? q.symbol.slice(0, 3) : label(q).slice(0, 4));
  const hue = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

  let visible = false;
  async function load() {
    if (!visible || document.hidden) return;
    try { data = await api<Market>('GET', '/api/market'); failed = false; } catch { failed = true; }
  }
  onMount(() => {
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) void load(); else open = null; }, { threshold: 0.2 });
    seen.observe(root!);
    const timer = setInterval(load, 60_000);
    return () => { seen.disconnect(); clearInterval(timer); };
  });

  async function show(q: Quote, r: MarketRange) {
    open = q; range = r; detail = r === '1d' ? q : null;
    if (r === '1d') return;
    try { const d = await api<Quote | null>('GET', `/api/market/chart?symbol=${encodeURIComponent(q.symbol)}&range=${r}`); if (open?.symbol === q.symbol && range === r) detail = d; } catch { /* keeps the empty chart */ }
  }
  /** Over a longer range the change is from its first point, not from yesterday. */
  const over = $derived(detail && range !== '1d' && detail.series.length ? { ...detail, pct: ((detail.price - detail.series[0]) / detail.series[0]) * 100 } : detail);
</script>

<div class="market" bind:this={root}>
  <div class="tabs">
    <button aria-pressed={!kind} onclick={() => (kind = '')}>{title || t('marketMine')}</button>
    {#each present as k}<button aria-pressed={kind === k} onclick={() => (kind = k)}>{t(`mk_${k}` as Key)}</button>{/each}
  </div>
  {#if !data}<span class="note">{t(failed ? 'marketFailed' : 'loading')}</span>
  {:else}
    <div class="list">
      {#each shown as q (q.symbol)}
        <button class="row" onclick={() => show(q, '1d')}>
          <span class="badge" style:--h={hue(q.symbol)}>{short(q)}</span>
          <span class="name"><b>{label(q)}</b><small>{q.name}</small></span>
          <span class="spark">{#if q.series.length > 1}<Spark series={[{ values: q.series, color: color(q) }]} fit />{/if}</span>
          <span class="price"><b>{money(q, q.price)}</b><small class={tone(q)}>{pct(q)}</small></span>
        </button>
      {:else}<Setup text={t('marketEmpty')} section="market" {t} />{/each}
    </div>
    <span class="foot">{t('marketDelay')}{#if data.failed.length} · {t('marketMissing', { list: data.failed.join(', ') })}{/if}</span>
  {/if}
</div>

{#if open}
  <div class="sheet" role="dialog" aria-label={open.name}>
    <div class="head">
      <span class="badge large" style:--h={hue(open.symbol)}>{short(open)}</span>
      <span class="info"><b>{open.name}</b><small>{label(open)} · {open.open ? t('marketOpen') : t('marketClosed')}</small></span>
      <button class="x" aria-label={t('close')} onclick={() => (open = null)}><X size="1.1em" /></button>
    </div>
    <div class="now">
      <b>{money(open, (over ?? open).price)}</b>
      {#if over}<span class={tone(over)}>{pct(over)}</span>{/if}
    </div>
    <div class="chart">{#if over && over.series.length > 1}<Spark series={[{ values: over.series, color: color(over) }]} fill fit />{:else}<span class="note">{t('loading')}</span>{/if}</div>
    <div class="ranges">{#each marketRanges as r}<button aria-pressed={range === r} onclick={() => show(open!, r)}>{t(`range_${r}` as Key)}</button>{/each}</div>
  </div>
{/if}

<style>
  .market { display: flex; flex-direction: column; gap: 8px; min-height: 0; flex: 1; contain: size; container-type: inline-size; }
  .tabs { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; flex: none; }
  .tabs button { background: color-mix(in srgb, var(--text) 7%, transparent); border: 0; border-radius: 999px; padding: 5px 12px; color: var(--muted); font-size: .82rem; white-space: nowrap; }
  .tabs [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  /* Every symbol in the space the widget has: the rows share the height, in more columns when it is wide;
     only a very long list slides, inside the widget. */
  .list { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(2.5rem, 1fr); column-gap: 24px;
    overflow-y: auto; scrollbar-width: none; overscroll-behavior-y: contain; }
  @container (min-width: 34rem) { .list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @container (min-width: 52rem) { .list { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  .row { display: grid; grid-template-columns: 2.1rem minmax(0, 1fr) 3.6rem auto; gap: 10px; align-items: center; width: 100%; text-align: left;
    background: none; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; padding: 2px; color: var(--text); min-height: 0; }
  .row:active { background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .badge { width: 2.1rem; height: 2.1rem; border-radius: 9px; display: grid; place-items: center; font-size: .6rem; font-weight: 700; letter-spacing: .02em;
    background: hsl(var(--h) 55% 30%); color: hsl(var(--h) 80% 88%); }
  .badge.large { width: 2.6rem; height: 2.6rem; font-size: .72rem; }
  .name { min-width: 0; display: flex; flex-direction: column; }
  .name b { font-weight: 600; font-size: .92rem; }
  .name small, .info small { color: var(--muted); font-size: .74rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .spark { height: 1.6rem; display: flex; }
  .price { display: flex; flex-direction: column; align-items: flex-end; font-variant-numeric: tabular-nums; }
  .price b { font-weight: 600; font-size: .92rem; }
  .price small { font-size: .78rem; }
  .up { color: var(--ok); } .down { color: var(--danger); } .flat { color: var(--muted); }
  .foot { color: var(--muted); font-size: .72rem; flex: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sheet { position: fixed; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); width: min(34rem, calc(100vw - 20px)); z-index: 20;
    background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(var(--radius) * 1.1); padding: 14px;
    box-shadow: 0 14px 40px rgb(0 0 0 / .5); display: flex; flex-direction: column; gap: 10px; animation: rise .22s ease; }
  @keyframes rise { from { transform: translate(-50%, 24px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
  .head { display: flex; align-items: center; gap: 12px; }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .info b { font-size: 1rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .x { background: none; border: 0; color: var(--muted); padding: 6px; display: grid; }
  .now { display: flex; align-items: baseline; gap: 10px; font-variant-numeric: tabular-nums; }
  .now b { font-size: 1.8rem; font-weight: 600; }
  .chart { height: 8rem; display: flex; }
  .ranges { display: flex; gap: 6px; }
  .ranges button { flex: 1; background: color-mix(in srgb, var(--text) 7%, transparent); border: 0; border-radius: 8px; padding: 6px; color: var(--muted); font-size: .82rem; }
  .ranges [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
</style>

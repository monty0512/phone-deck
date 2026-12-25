<script lang="ts">
  import Search from '@tabler/icons-svelte/icons/search';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import { defaultMarket, type Found } from '../../shared/market.ts';
  import type { Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { Key, T } from './i18n.ts';
  import { offerUndo } from './bin.svelte.ts';
  import { moveTo, sortable } from './sortable.ts';

  interface Props { s: Settings; t: T; set: (patch: Partial<Settings>) => Promise<unknown> }
  let { s, t, set }: Props = $props();

  const list = $derived(s.market ?? defaultMarket);
  let q = $state('');
  let found = $state.raw<Found[]>([]);
  let problem = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;

  function typed() {
    clearTimeout(timer);
    problem = '';
    if (!q.trim()) { found = []; return; }
    timer = setTimeout(async () => {
      try { found = await api<Found[]>('GET', `/api/admin/market/search?q=${encodeURIComponent(q.trim())}`); }
      catch { found = []; problem = t('marketFailed'); }
    }, 350);
  }
  async function add(f: Found) {
    if (list.includes(f.symbol)) return;
    if (list.length >= 30) { problem = t('marketFull'); return; }
    await set({ market: [...list, f.symbol] });
    q = ''; found = [];
  }
  // While dragging, the new order shows at once; it is saved when it is let go.
  let order = $state.raw<string[] | null>(null);
  const shown = $derived(order ?? list);
  async function bin(symbol: string) {
    const was = list;
    order = null;
    await remove(symbol);
    offerUndo(t('binGone', { name: symbol }), t('undo'), () => void set({ market: was }));
  }
  const remove = (symbol: string) => set({ market: list.filter((x) => x !== symbol) });
</script>

<div class="card">
  <h2>{t('market')}</h2>
  <p class="help">{t('marketHelp')}</p>
  <label class="search"><Search size={18} /><input placeholder={t('marketSearch')} bind:value={q} oninput={typed} /></label>
  {#if problem}<p class="error" role="status">{problem}</p>{/if}
  {#if found.length}
    <div class="found">
      {#each found as f (f.symbol)}
        <button disabled={list.includes(f.symbol)} onclick={() => add(f)}>
          <b>{f.symbol}</b><span>{f.name}</span><small>{t(`mk_${f.type}` as Key) || f.type}{f.exchange ? ` · ${f.exchange}` : ''}</small>
        </button>
      {/each}
    </div>
  {/if}
  <div class="list" use:sortable={{ move: (a, b) => (order = moveTo(shown, (x) => x, a, b)), done: async () => { if (order) await set({ market: order }); order = null; }, drop: bin }}>
    {#each shown as symbol (symbol)}
      <div class="item" data-sort={symbol}><span>{symbol}</span><button class="icon" aria-label={t('remove')} onclick={() => remove(symbol)}><Trash size={16} /></button></div>
    {/each}
  </div>
  <p class="help">{t('marketDelay')}</p>
</div>

<style>
  .help { color: var(--muted); font-size: .88rem; margin: 0; }
  .search { display: flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: calc(var(--radius) * .6); padding: 0 10px; background: var(--bg); color: var(--muted); }
  .search input { border: 0; background: none; flex: 1; padding: 9px 0; }
  .found { display: flex; flex-direction: column; border: 1px solid var(--line); border-radius: calc(var(--radius) * .6); overflow: hidden; }
  .found button { display: grid; grid-template-columns: 6rem minmax(0, 1fr) auto; gap: 10px; align-items: center; text-align: left; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; padding: 8px 12px; }
  .found button:last-child { border-bottom: 0; }
  .found span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .found small { color: var(--muted); }
  .list { display: flex; flex-wrap: wrap; gap: 8px; }
  .item { display: flex; align-items: center; gap: 4px; border: 1px solid var(--line); border-radius: var(--pill); padding: 3px 4px 3px 12px; cursor: grab; font-weight: 600; font-size: .9rem; }
  .item .icon { border: 0; background: none; padding: 4px; display: grid; color: var(--muted); }
  .list :global(.held) { outline: 1.5px dashed var(--accent); }
  .error { color: var(--danger); margin: 0; }
</style>

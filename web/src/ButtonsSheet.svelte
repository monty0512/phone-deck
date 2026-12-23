<script lang="ts">
  import Lens from '@tabler/icons-svelte/icons/search';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import X from '@tabler/icons-svelte/icons/x';
  import { findApps, type FoundApp } from '../../shared/search.ts';
  import type { Lang, PanelGroup } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import type { T } from './i18n.ts';
  import type { SampleState } from './live.svelte.ts';
  import Sheet from './Sheet.svelte';
  import { openSettings } from './setup.ts';

  /** Buttons that open the PC's apps, chosen from the ones it has. Anything else is made on the PC. */
  interface Props { groups: PanelGroup[]; /** Without a PC, the apps are those each one had the last time. */ sample?: SampleState | null; t: T; lang: Lang; say: (text: string) => void; sure: (key: string) => boolean; armed: string; onclose: () => void }
  let { groups, sample = null, t, lang, say, sure, armed, onclose }: Props = $props();
  let chosen = $state('');
  const group = $derived(groups.find((g) => g.id === chosen) ?? groups[0]);
  let apps = $state.raw<FoundApp[] | null>(null);
  let query = $state(''), busy = $state('');
  let noIcon = $state<Record<string, boolean>>({});
  $effect(() => { void sample?.pc; apps = null; let last = true; void api<{ list: FoundApp[] }>('GET', '/api/search/apps').then((r) => { if (last) apps = r.list; }, () => { if (last) apps = []; }); return () => { last = false; }; });
  const pc = $derived(sample?.pcs.find((p) => p.id === sample.pc));
  const date = $derived(pc?.at ? new Date(pc.at).toLocaleDateString(lang, { day: 'numeric', month: 'long' }) : '');
  const shown = $derived((query.trim() ? findApps(apps ?? [], query, 60) : [...(apps ?? [])].sort((a, b) => a.name.localeCompare(b.name))).slice(0, 200));

  async function send(key: string, body: object, done: string) {
    if (busy) return;
    busy = key;
    try { await api('POST', '/api/edit/button', { group: group.id, ...body }); say(`✓ ${done}`); }
    catch (e) { say(t(e instanceof ApiError && e.message === 'only-pc' ? 'buttonOnlyPc' : e instanceof ApiError && e.message === 'too-many' ? 'buttonTooMany' : 'actionFailed')); }
    busy = '';
  }
</script>

<Sheet title={t('buttons')} {t} {onclose}>
  {#snippet tools()}{#if !sample}<button class="soft" onclick={() => openSettings('buttons', t)}>{t('buttonsOnPc')}</button>{/if}{/snippet}
  {#if sample?.pcs.length}
    <div class="pills pcs">{#each sample.pcs as p (p.id)}<button aria-pressed={p.id === sample.pc} onclick={() => void api('POST', '/api/edit/pc', { id: p.id }).catch(() => say(t('actionFailed')))}>{p.name}</button>{/each}{#if date}<span>{t('aloneListOf', { date })}</span>{/if}</div>
  {/if}
  {#if !group}<p>{t('noButtons')}</p>
  {:else}
    <div class="pills">{#each groups as g (g.id)}<button aria-pressed={g.id === group.id} onclick={() => (chosen = g.id)}>{g.name}</button>{/each}</div>
    <div class="mine">{#each group.buttons as b (b.id)}<span class="chip">{b.name}<button class:armed={armed === `del:${b.id}`} aria-label="{t('remove')}: {b.name}" disabled={!!busy} onclick={() => { if (sure(`del:${b.id}`)) void send(b.id, { remove: b.id }, t('buttonGone')); }}><X size="1.1em" /></button></span>{:else}<p>{t('buttonsNone')}</p>{/each}</div>
    <label class="find"><Lens size="1.2em" /><input type="search" placeholder={t('buttonsFind')} bind:value={query} /></label>
    {#if !apps}<p>{t('loading')}</p>{:else if sample && !apps.length}<p>{pc ? t('aloneNoList', { name: pc.name }) : t('aloneNoPc')}</p>{/if}
    <div class="apps">
      {#each shown as a (a.target)}
        <button disabled={busy === a.target} onclick={() => send(a.target, { target: a.target }, t('buttonAdded', { name: a.name, group: group.name }))}>
          {#if noIcon[a.target]}<i>{a.name.slice(0, 1).toUpperCase()}</i>{:else}<img src="/api/search/icon?target={encodeURIComponent(a.target)}" alt="" loading="lazy" onerror={() => (noIcon[a.target] = true)} />{/if}
          <span>{a.name}</span><Plus size="1.1em" />
        </button>
      {/each}
    </div>
    {#if sample && apps?.length}<p>{t('aloneNew')}</p>{/if}
  {/if}
</Sheet>

<style>
  p { margin: 0; color: var(--muted); font-size: .92rem; }
  .pills { flex: none; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .pills button { flex: none; min-height: 42px; padding: 6px 18px; border: 0; border-radius: 999px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; }
  .pcs { align-items: center; } .pcs span { flex: none; color: var(--muted); font-size: .88rem; }
  .pills [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .mine { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { display: flex; align-items: center; padding-left: 14px; border: 1px solid var(--line); border-radius: 999px; font-size: .92rem; }
  .chip button { width: 42px; height: 40px; display: grid; place-items: center; border: 0; background: none; color: var(--muted); }
  .chip .armed { color: var(--danger); }
  .find { flex: none; display: flex; align-items: center; gap: 10px; padding: 0 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--glass, var(--card)); color: var(--muted); }
  .find input { flex: 1; min-width: 0; min-height: 46px; border: 0; outline: 0; background: none; color: var(--text); font: inherit; }
  .apps { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 8px; }
  .apps button { min-width: 0; min-height: 52px; display: flex; align-items: center; gap: 12px; padding: 6px 14px; text-align: left; border: 1px solid var(--line); border-radius: 14px; background: var(--glass, var(--card)); color: var(--text); font: inherit; }
  .apps span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .apps button > :global(svg) { color: var(--accent); flex: none; }
  img, i { width: 30px; height: 30px; flex: none; object-fit: contain; }
  i { display: grid; place-items: center; border-radius: 8px; background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); font-style: normal; font-weight: 700; }
</style>

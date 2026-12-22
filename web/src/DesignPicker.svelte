<script lang="ts">
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import All from '@tabler/icons-svelte/icons/devices';
  import { systems } from '../../shared/systems.ts';
  import type { Page } from '../../shared/layout.ts';
  import type { AdminState, Design } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { systemIcon, systemName } from './systems.ts';

  /** On a phone: whose pages the editor changes. A PC shows its own design, or its system's, or everyone's. */
  interface Props { data: AdminState; design: string; t: T; pick: (id: string) => void; put: (d: Design, pages: Page[] | null) => void }
  let { data, design, t, pick, put }: Props = $props();

  const designs = $derived(data.designs ?? []);
  const of = (id: string) => designs.find((d) => d.id === id);
  const target = $derived(of(design));
  const pcs = $derived(designs.filter((d) => d.id.startsWith('pc-')));
  const nameOf = (id: string) => (id in systemName ? systemName[id as keyof typeof systemName] : of(id)?.name ?? t('designAll'));
  /** Where a design without pages of its own gets them. */
  const next = $derived(target && target.id !== target.system && target.system && of(target.system)?.pages ? target.system : '');
  const others = $derived(designs.filter((d) => d.pages && d.id !== design && d.id !== next));
  const here = $derived(pcs.find((d) => d.here));
</script>

{#snippet choice(id: string, name: string, Icon: typeof All, own: boolean)}
  <button aria-pressed={design === id} onclick={() => pick(id)}><Icon size={17} />{name}{#if own}<i class="own" title={t('designOwnMark')}></i>{/if}</button>
{/snippet}

<div class="card picker">
  <div class="line"><b>{t('designSystem')}</b>
    {@render choice('', t('designAll'), All, false)}
    {#each systems as x}{@render choice(x, systemName[x], systemIcon[x], !!of(x)?.pages)}{/each}
  </div>
  {#if pcs.length}
    <div class="line"><b>{t('designPc')}</b>
      {#each pcs as d (d.id)}{@render choice(d.id, d.name, d.system ? systemIcon[d.system] : Desktop, !!d.pages)}{/each}
    </div>
  {/if}
  {#if target}
    <div class="line state">
      <span>{target.pages ? t('designOwn', { name: nameOf(target.id) }) : t(next ? 'designUsesSystem' : 'designUsesAll', { name: nameOf(target.id), from: nameOf(next) })}</span>
      {#if target.pages}
        <button onclick={() => { if (confirm(t('designDropAsk', { name: nameOf(target.id), from: nameOf(next) }))) put(target, null); }}>{next ? t('designBackTo', { from: nameOf(next) }) : t('designBack')}</button>
      {:else}
        <button class="primary" onclick={() => put(target, of(next)?.pages ?? data.pages)}>{t('designCreate')}</button>
        {#each others as d (d.id)}<button onclick={() => put(target, d.pages)}>{t('designCopy', { name: nameOf(d.id) })}</button>{/each}
      {/if}
    </div>
  {/if}
  {#if here && data.design !== undefined && data.design !== design && (!target || target.pages)}<small>{t('designElsewhere', { name: here.name, from: nameOf(data.design) })}</small>{/if}
</div>

<style>
  .picker { margin-bottom: 12px; gap: 10px; }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .line > b { min-width: 6.5rem; font-weight: 500; }
  .line button { display: inline-flex; align-items: center; gap: 6px; }
  .line button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .own { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
  .state { border-top: 1px solid var(--line); padding-top: 10px; }
  .state span { flex: 1 1 14rem; }
  small { color: var(--muted); }
</style>

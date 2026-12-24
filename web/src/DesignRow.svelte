<script lang="ts">
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import All from '@tabler/icons-svelte/icons/devices';
  import { systems, type System } from '../../shared/systems.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import type { SampleState } from './live.svelte.ts';
  import { systemIcon, systemName } from './systems.ts';

  /** Without a PC: whose panel is being changed. */
  interface Props { at: SampleState; t: T; say: (text: string) => void; sure: (key: string) => boolean; armed: string }
  let { at, t, say, sure, armed }: Props = $props();
  const of = (id: string) => at.designs.find((d) => d.id === id);
  const now = $derived(of(at.design));
  const nameOf = (id: string) => (id in systemName ? systemName[id as System] : of(id)?.name ?? t('aloneAll'));
  /** Where one without a design of its own gets it. */
  const next = $derived(now && now.id !== now.system && now.system && of(now.system)?.own ? now.system : '');
  let row = $state<HTMLElement>();
  // The one chosen is always in sight, even with many computers.
  $effect(() => { void at.design; const b = row?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (row && b) row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; });
  const pick = (id: string, drop = false) => void api('POST', '/api/edit/design', { id, drop }).catch(() => say(t('actionFailed')));
</script>

{#snippet choice(id: string, name: string, Icon: typeof All)}
  <button aria-pressed={at.design === id} onclick={() => pick(id)}><Icon size="1.1em" />{name}{#if of(id)?.own}<i title={t('designOwnMark')}></i>{/if}</button>
{/snippet}

<div class="row" bind:this={row}>
  {@render choice('', t('aloneAll'), All)}
  {#each systems as s (s)}{@render choice(s, systemName[s], systemIcon[s])}{/each}
  {#each at.designs.filter((d) => d.id.startsWith('pc-')) as d (d.id)}{@render choice(d.id, d.name, d.system in systemIcon ? systemIcon[d.system as System] : Desktop)}{/each}
</div>
<div class="help">
  <span>{!now ? t('aloneAllHelp') : now.own ? t('designOwn', { name: nameOf(now.id) }) : `${t(next ? 'designUsesSystem' : 'designUsesAll', { name: nameOf(now.id), from: nameOf(next) })} ${t('aloneNext')}`}</span>
  {#if now?.own}<button class:armed={armed === `drop:${now.id}`} onclick={() => { if (sure(`drop:${now.id}`)) pick(now.id, true); }}>{next ? t('designBackTo', { from: nameOf(next) }) : t('designBack')}</button>{/if}
</div>

<style>
  .row { flex: none; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .row button { flex: none; min-height: 42px; display: inline-flex; align-items: center; gap: 7px; padding: 6px 16px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; }
  .row [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
  .help { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; color: var(--muted); font-size: .88rem; }
  .help button { min-height: 44px; margin: -13px 0; padding: 2px 6px; border: 0; background: none; color: var(--accent); font: inherit; }
  .help .armed { color: var(--danger); }
</style>

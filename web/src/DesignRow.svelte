<script lang="ts">
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import type { System } from '../../shared/systems.ts';
  import { api } from './api.ts';
  import DesignBar from './DesignBar.svelte';
  import type { T } from './i18n.ts';
  import type { SampleState } from './live.svelte.ts';
  import { pcs } from './pcs.svelte.ts';
  import Popup from './Popup.svelte';
  import { All, pcIcon, systemName } from './systems.ts';

  /** Without a PC: whose panel is being changed, of the PCs this phone knows. With none yet, it is the one the first will show. */
  interface Props { at: SampleState; t: T; say: (text: string) => void }
  let { at, t, say }: Props = $props();
  let open = $state(false);
  const cards = $derived(at.designs.filter((d) => d.id.startsWith('pc-')).map((d) => ({ id: d.id, name: d.name, own: true, like: '', Icon: pcIcon(d.system), when: systemName[d.system as System] })));
  const now = $derived(cards.find((d) => d.id === at.design)), Icon = $derived(now?.Icon ?? All);
  const pick = (id: string) => { open = false; void api('POST', '/api/edit/design', { id }).catch(() => say(t('actionFailed'))); };
</script>

{#if now}
  <div class="whose"><button aria-haspopup="dialog" disabled={cards.length < 2} onclick={() => (open = true)}><Icon size="1.2em" /><span>{t('designFor')} <b>{now.name}</b></span>{#if cards.length > 1}<Down size="1.1em" />{/if}</button></div>
{/if}
{#if open}
  <Popup wide title={t('dbTitle')} closeLabel={t('close')} onclose={() => (open = false)}>
    <div class="all"><DesignBar {cards} at={at.design} {t} {pick} rename={(id, name) => pcs.rename(id.slice(3), name)} /></div>
  </Popup>
{/if}

<style>
  .whose { flex: none; display: flex; align-items: center; }
  .whose button { min-width: 0; min-height: 44px; display: flex; align-items: center; gap: 9px; border: 0; border-radius: var(--pill); padding: 6px 16px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; }
  .whose span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .all :global(.designs) { flex-wrap: wrap; } .all :global(.one) { flex-basis: 15rem; }
</style>

<script lang="ts">
  import Shield from '@tabler/icons-svelte/icons/shield-question';
  import type { MacPermission } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';

  /** What macOS still has to be told, where it is missed. Only the person at the Mac can allow it: this opens the right page there. */
  interface Props { what: MacPermission; t: T; /** Only a small mark, for where a line does not fit. */ small?: boolean }
  let { what, t, small = false }: Props = $props();
  let open = $state(false), went = $state<'' | 'opened' | 'failed'>('');
  async function show() {
    open = true;
    const r = await api<{ ok: boolean }>('POST', '/api/allow', { what }).catch(() => null);
    went = r?.ok ? 'opened' : 'failed';
  }
</script>

{#if small}<button class="pill" aria-label={t('macNeeds')} onclick={show}><Shield size="1.15em" /><span>{t('macNeeds')}</span></button>
{:else}<div class="line"><Shield size="1.3em" /><span>{t(what === 'screen' ? 'macNeedsScreen' : 'macNeedsAccess')}</span><button onclick={show}>{t('macOpen')}</button></div>{/if}

{#if open}
  <Popup title={t('macTitle')} closeLabel={t('close')} onclose={() => (open = false)}>
    <p>{t(what === 'screen' ? 'macNeedsScreen' : 'macNeedsAccess')}</p>
    <ol>
      <li>{t(went === 'failed' ? 'macStepAlone' : 'macStepOpen', { where: t(what === 'screen' ? 'macWhereScreen' : 'macWhereAccess') })}</li>
      <li>{t('macStepAllow')}</li>
      {#if what === 'screen'}<li>{t('macStepAgain')}</li>{/if}
    </ol>
    <button class="go" onclick={show}>{t('macOpenAgain')}</button>
  </Popup>
{/if}

<style>
  .line { flex: none; display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 12px; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--warn) 17%, transparent); font-size: .84rem; line-height: 1.25; }
  .line > :global(svg) { color: var(--warn); flex: none; }
  .line span { flex: 1; min-width: 0; }
  .line button { flex: none; min-height: 40px; padding: 6px 14px; border: 0; border-radius: var(--pill); background: var(--warn); color: var(--bg); font: inherit; font-weight: 650; }
  .pill { flex: none; display: flex; align-items: center; gap: 5px; min-height: 0; margin: -6px 0; padding: 6px 10px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--warn) 20%, transparent); color: var(--warn); font: inherit; font-size: .78rem; font-weight: 600; }
  @container cell (max-width: 24rem) { .pill span { display: none; } .pill { padding: 6px 12px; } }
  p { margin: 0; }
  ol { margin: 0; padding-left: 1.4em; display: flex; flex-direction: column; gap: 6px; color: var(--text); line-height: 1.35; }
  .go { align-self: flex-end; min-height: 44px; padding: 8px 20px; border: 0; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; }
</style>

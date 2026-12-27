<script lang="ts">
  import { onMount } from 'svelte';
  import type { House } from '../../shared/house.ts';
  import { api } from './api.ts';
  import type { Key, T } from './i18n.ts';

  /** Where the person's Home Assistant is and its key: on the phone and on the PC's settings page. */
  interface Props { t: T; admin?: boolean; done?: () => void }
  let { t, admin = false, done }: Props = $props();
  const path = $derived(admin ? '/api/admin/house' : '/api/house');
  let link = $state.raw<House | null>(null), url = $state(''), token = $state(''), busy = $state(false), told = $state(''), sure = $state(false);
  onMount(async () => { try { link = await api<House>('GET', path); url = link.url; } catch { link = { connected: false, url: '' }; } });
  async function connect() {
    if (busy || !url.trim() || !token.trim()) return;
    busy = true; told = '';
    try {
      const r = await api<House & { result: string }>('PUT', path, { url: url.trim(), token: token.trim() });
      link = r; told = r.result;
      if (r.result === 'ok') { token = ''; done?.(); }
    } catch { told = 'no-answer'; }
    busy = false;
  }
  async function leave() { sure = false; told = ''; try { link = await api<House>('DELETE', path); } catch { /* it stays */ } }
</script>

{#if link?.connected}
  <p class="is">{t('houseConnected', { url: link.url })}</p>
  {#if sure}<div class="ask"><span>{t('houseLeaveAsk')}</span><button type="button" onclick={() => (sure = false)}>{t('cancel')}</button><button type="button" class="bad" onclick={leave}>{t('houseLeave')}</button></div>
  {:else}<div class="ask"><button type="button" onclick={() => (sure = true)}>{t('houseLeave')}</button></div>{/if}
{:else if link}
  <form onsubmit={(e) => { e.preventDefault(); void connect(); }}>
    <label><span>{t('houseUrl')}</span><input inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="290" placeholder="192.168.1.50:8123" bind:value={url} /></label>
    <label><span>{t('houseToken')}</span><input type="password" autocomplete="off" maxlength="1000" bind:value={token} /></label>
    <button class="go" disabled={busy || !url.trim() || !token.trim()}>{t(busy ? 'houseConnecting' : 'houseConnect')}</button>
  </form>
  {#if told}<p class="wrong" role="alert">{t(`house_${told}` as Key)}</p>{/if}
  <small>{t('houseTokenHelp')} {t('houseSafe')}</small>
{/if}

<style>
  form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px; align-items: end; }
  label { display: flex; flex-direction: column; gap: 6px; min-width: 0; font-size: .9rem; color: var(--muted); }
  input { min-width: 0; min-height: 44px; padding: 6px 12px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--bg); color: var(--text); font: inherit; }
  button { min-height: 44px; border: 0; border-radius: var(--pill); padding: 8px 20px; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .go { background: var(--accent); color: var(--on-accent); } .go:disabled { opacity: .45; } .bad { background: #d63a3a; color: #fff; }
  .ask { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .is { margin: 0; } .wrong { margin: 0; color: var(--warn); } small { color: var(--muted); line-height: 1.4; }
  @media (max-width: 40rem) { form { grid-template-columns: minmax(0, 1fr); } }
</style>

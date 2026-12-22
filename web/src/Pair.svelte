<script lang="ts">
  import Gauge from '@tabler/icons-svelte/icons/gauge';
  import { onMount } from 'svelte';
  import { api, ApiError } from './api.ts';
  import type { Key, T } from './i18n.ts';

  let { t, onpaired }: { t: T; onpaired: () => void } = $props();
  let code = $state('');
  let error = $state<Key | ''>('');
  let busy = $state(false);

  async function pair() {
    if (busy) return;
    if (!/^\d{6}$/.test(code)) { error = 'pairShort'; return; }
    busy = true;
    try {
      await api('POST', '/api/pair', { code });
      onpaired();
    } catch (e) {
      error = e instanceof ApiError && (e.message === 'wrong' || e.message === 'expired') ? `pair_${e.message}` : 'pair_error';
      code = '';
    }
    busy = false;
  }

  onMount(() => {
    const scanned = location.hash.slice(1);
    if (!/^\d{6}$/.test(scanned)) return;
    window.history.replaceState(null, '', '/');
    code = scanned;
    void pair();
  });
</script>

<main>
  <form onsubmit={(e) => { e.preventDefault(); void pair(); }}>
    <Gauge size={40} color="var(--accent)" />
    <h1>{t('pairTitle')}</h1>
    <p id="help">{t('pairHelp')}</p>
    <input aria-label={t('pairCode')} aria-describedby="help error" inputmode="numeric" autocomplete="one-time-code" placeholder="000000"
      bind:value={() => code, (v) => { code = v.replace(/\D/g, '').slice(0, 6); error = ''; }} />
    <p id="error" role="alert">{error && t(error)}</p>
    <button disabled={busy}>{t('pairGo')}</button>
    <p class="tip">{t('pairTip')}</p>
  </form>
</main>

<style>
  main { min-height: 100dvh; display: grid; place-items: center; padding: 20px; }
  form { display: flex; flex-direction: column; align-items: center; gap: 12px; max-width: 22rem; text-align: center; }
  h1 { font-size: 1.4rem; font-weight: 500; }
  p { color: var(--muted); }
  input { width: 12rem; text-align: center; font-size: 1.9rem; letter-spacing: .25em; padding: 10px 0 10px .25em; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); }
  button { background: var(--accent); color: var(--on-accent); border: 0; border-radius: var(--radius); padding: 12px 32px; font-weight: 500; }
  #error { color: var(--danger); min-height: 1.35em; }
  .tip { font-size: .85rem; }
</style>

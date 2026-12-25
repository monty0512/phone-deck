<script lang="ts">
  import { onMount } from 'svelte';
  import { chatApp, defaultNotify } from '../../shared/notices.ts';
  import type { Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';

  interface Props { s: Settings; t: T; set: (patch: Partial<Settings>) => Promise<unknown>; phone: boolean }
  let { s, t, set, phone }: Props = $props();

  let access = $state('');
  let apps = $state<string[]>(defaultNotify);
  const on = $derived(s.notify ?? defaultNotify);
  const chats = $derived([...new Set([...apps, ...on])].filter((a) => chatApp(a)));
  const others = $derived([...new Set([...apps, ...on])].filter((a) => !chatApp(a)).sort());

  onMount(async () => {
    if (phone) return;
    try { const r = await api<{ access: string; apps: string[] }>('GET', '/api/admin/notices'); access = r.access; apps = r.apps; } catch { /* keeps the known apps */ }
  });
  const toggle = (app: string) => set({ notify: on.includes(app) ? on.filter((a) => a !== app) : [...on, app] });
</script>

<div class="card">
  <h2>{t('notices')}</h2>
  {#if phone}<p class="help">{t('noticesPhone')}</p>
  {:else}
    <p class="help">{t('noticesHelp')}</p>
    {#if access && access !== 'Allowed' && access !== 'unknown'}<p class="warn" role="status">{t('noticesAccess')}</p>{/if}
    {#each chats as app (app)}
      <label class="row"><span>{app} <small>· {t('noticesCanReply')}</small></span><input type="checkbox" checked={on.includes(app)} onchange={() => toggle(app)} /></label>
    {/each}
    {#if others.length}
      <h3>{t('noticesOther')}</h3>
      {#each others as app (app)}
        <label class="row"><span>{app}</span><input type="checkbox" checked={on.includes(app)} onchange={() => toggle(app)} /></label>
      {/each}
    {/if}
  {/if}
</div>

<style>
  .help { color: var(--muted); font-size: .88rem; margin: 0; }
  .warn { color: var(--danger); margin: 0; font-size: .9rem; }
  h3 { font-size: .85rem; color: var(--muted); margin: 8px 0 0; font-weight: 600; }
  .row { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--line); }
  small { color: var(--muted); }
</style>

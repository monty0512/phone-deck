<script lang="ts">
  import Teams from '@tabler/icons-svelte/icons/brand-teams';
  import Slack from '@tabler/icons-svelte/icons/brand-slack';
  import WhatsApp from '@tabler/icons-svelte/icons/brand-whatsapp';
  import Discord from '@tabler/icons-svelte/icons/brand-discord';
  import Message from '@tabler/icons-svelte/icons/message';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Check from '@tabler/icons-svelte/icons/check';
  import { onMount } from 'svelte';
  import { chatApp, defaultNotify } from '../../shared/notices.ts';
  import type { Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import Told from './Told.svelte';

  interface Props { s: Settings; t: T; set: (patch: Partial<Settings>) => Promise<unknown> }
  let { s, t, set }: Props = $props();

  const faces = { teams: [Teams, '#5059c9'], slack: [Slack, '#6b2c6e'], whatsapp: [WhatsApp, '#1f8f57'], discord: [Discord, '#5865f2'], other: [Message, '#5b6070'] } as const;
  let access = $state('');
  let apps = $state<string[]>(defaultNotify);
  const on = $derived(s.notify ?? defaultNotify);
  const chats = $derived([...new Set([...apps, ...on])].filter((a) => chatApp(a)));
  const others = $derived([...new Set([...apps, ...on])].filter((a) => !chatApp(a)).sort());

  onMount(async () => {
    try { const r = await api<{ access: string; apps: string[] }>('GET', '/api/admin/notices'); access = r.access; if (Array.isArray(r.apps)) apps = r.apps; } catch { /* keeps the known apps */ }
  });
  const toggle = (app: string) => set({ notify: on.includes(app) ? on.filter((a) => a !== app) : [...on, app] });
</script>

{#snippet face(app: string)}{@const [Icon, color] = faces[chatApp(app) ?? 'other']}<span class="face" style:background={color}><Icon size={18} /></span>{/snippet}
<div class="two">
<section class="card">
  <Told title={t('noticesChats')} {t} text={[t('noticesHelp')]} />
  {#if access && access !== 'Allowed' && access !== 'unknown'}<p class="warn" role="status">{t('noticesAccess')}</p>{/if}
  <div class="tiles">
    {#each chats as app (app)}<label class="one">{@render face(app)}<b>{app}</b><input type="checkbox" role="switch" checked={on.includes(app)} onchange={() => toggle(app)} /></label>{/each}
  </div>
</section>
{#if others.length}<section class="card">
  <h3>{t('noticesOther')}</h3><p class="help">{t('noticesOnly')}</p>
  <div class="chips">{#each others as app (app)}<button aria-pressed={on.includes(app)} onclick={() => toggle(app)}>{#if on.includes(app)}<Check size={16} />{:else}<Plus size={16} />{/if}{app}</button>{/each}</div>
</section>{/if}
</div>

<style>
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 12px; }
  .card { gap: 0; padding: 10px 16px; min-width: 0; }
  h3 { display: flex; align-items: center; min-height: 30px; } .help { color: var(--muted); font-size: .82rem; margin: 0 0 9px; }
  .warn { color: var(--danger); margin: 0 0 8px; font-size: .88rem; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr)); gap: 0 24px; }
  .one { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: 1px solid var(--line); cursor: pointer; }
  .one b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .face { flex: none; display: grid; place-items: center; width: 30px; height: 30px; border-radius: calc(8px * var(--round)); color: #fff; }
  .chips { display: flex; flex-wrap: wrap; gap: 7px; }
  .chips button { display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--pill); font-size: .9rem; }
  .chips [aria-pressed='true'] { outline: 0; border-color: var(--accent); background: color-mix(in srgb, var(--accent) 18%, var(--card)); color: var(--accent); }
</style>

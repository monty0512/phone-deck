<script lang="ts">
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import { anyGame, defaultAutoPages, maxAutoRules, type AutoPages } from '../../shared/autopages.ts';
  import type { WindowInfo } from '../../shared/desk.ts';
  import type { Page } from '../../shared/layout.ts';
  import type { Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import { pageName } from './layout.ts';

  interface Props { s: Settings; pages: Page[]; t: T; set: (patch: Partial<Settings>) => Promise<void> }
  let { s, pages, t, set }: Props = $props();
  const auto = $derived(s.autoPages ?? defaultAutoPages());
  const save = (patch: Partial<AutoPages>) => set({ autoPages: { ...auto, ...patch } });

  const apps = $derived(auto.rules.filter((r) => r.app !== anyGame));
  const page = (app: string) => auto.rules.find((r) => r.app === app)?.page ?? '';
  /** '' takes the rule away. */
  function choose(app: string, name: string, to: string) {
    const rest = auto.rules.filter((r) => r.app !== app), i = auto.rules.findIndex((r) => r.app === app);
    if (to) rest.splice(i < 0 ? rest.length : i, 0, { app, name, page: to });
    void save({ rules: rest });
  }

  let open = $state.raw<{ exe: string; app: string }[] | null>(null);
  let picking = $state(false), failed = $state(false);
  async function pick() {
    picking = true; open = null; failed = false;
    try {
      const { list } = await api<{ list: WindowInfo[] | null }>('GET', '/api/windows');
      const seen = new Set(auto.rules.map((r) => r.app.toLowerCase()));
      open = (list ?? []).filter((w) => w.exe && !seen.has(w.exe.toLowerCase()) && !!seen.add(w.exe.toLowerCase())).map((w) => ({ exe: w.exe!, app: w.app })).sort((a, b) => a.app.localeCompare(b.app));
      failed = !list;
    } catch { failed = true; }
  }
  const add = (a: { exe: string; app: string }) => { picking = false; choose(a.exe, a.app, pages[0].id); };
</script>

{#snippet pageOf(app: string, name: string, none: boolean)}
  <label class="to">{t('autoOpens')}
    <select value={page(app)} aria-label="{name}: {t('autoOpens')}" onchange={(e) => choose(app, app === anyGame ? '' : name, e.currentTarget.value)}>
      {#if none}<option value="">{t('autoNothing')}</option>{:else if !pages.some((p) => p.id === page(app))}<option value={page(app)}>{t('autoGone')}</option>{/if}
      {#each pages as p (p.id)}<option value={p.id}>{pageName(p, t) || p.id}</option>{/each}
    </select>
  </label>
{/snippet}

<div class="card">
  <label class="row"><span><b>{t('autoPages')}</b><small>{t('autoPagesHelp')}</small></span><input type="checkbox" role="switch" checked={auto.on} onchange={(e) => save({ on: e.currentTarget.checked })} /></label>
</div>
<div class="card" class:off={!auto.on}>
  <div class="rule"><Gamepad size={20} /><span class="name"><b>{t('autoGame')}</b><small>{t('autoGameHelp')}</small></span>{@render pageOf(anyGame, t('autoGame'), true)}</div>
  {#each apps as r (r.app)}
    <div class="rule"><AppWindow size={20} /><span class="name"><b>{r.name || r.app}</b><small>{t('autoAppHelp')}</small></span>{@render pageOf(r.app, r.name || r.app, false)}
      <button class="x" aria-label="{t('remove')}: {r.name || r.app}" onclick={() => choose(r.app, '', '')}><Trash size={17} /></button></div>
  {/each}
  {#if picking}
    <div class="open">
      <b>{t('autoPick')}</b>
      {#if failed}<p class="muted">{t('autoNoApps')}</p>
      {:else if !open}<p class="muted">{t('loading')}</p>
      {:else}{#each open as a (a.exe)}<button onclick={() => add(a)}>{a.app}<small>{a.exe.replace(/^ApplicationFrameHost:.*/, '')}</small></button>{:else}<p class="muted">{t('autoNoMore')}</p>{/each}{/if}
      <button class="cancel" onclick={() => (picking = false)}>{t('cancel')}</button>
    </div>
  {:else if auto.rules.length < maxAutoRules}<button class="add" onclick={pick}><Plus size={17} />{t('autoAdd')}</button>{/if}
  <p class="muted">{t('autoNote')}</p>
</div>

<style>
  .off .rule { opacity: .55; }
  .rule { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding-bottom: 14px; border-bottom: 1px solid var(--line); }
  .rule > :global(svg) { color: var(--accent); flex: none; }
  .name { flex: 1; min-width: 10rem; }
  .name small { display: block; color: var(--muted); font-size: .82rem; }
  .to { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: .9rem; }
  .to select { color: var(--text); }
  .x { display: grid; place-items: center; padding: 8px; }
  .add { display: inline-flex; align-items: center; gap: 8px; align-self: flex-start; }
  .open { display: flex; flex-direction: column; gap: 6px; }
  .open button { display: flex; justify-content: space-between; gap: 12px; text-align: left; }
  .open button small { color: var(--muted); }
  .open .cancel { align-self: flex-start; margin-top: 4px; }
</style>

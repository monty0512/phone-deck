<script lang="ts">
  import { untrack } from 'svelte';
  import type { AiForm, AiSettings } from '../../shared/types.ts';
  import { ApiError } from './api.ts';
  import type { Key, T } from './i18n.ts';

  let { ai, t, change, phone = false }: { ai: AiForm; t: T; change: (method: string, path: string, body?: unknown) => Promise<void>; phone?: boolean } = $props();

  const plans: [number, string][] = [[0, ''], [1000, 'Pro'], [3900, 'Pro+'], [10000, 'Max']];
  let token = $state('');
  let error = $state<Key | ''>('');
  let credits = $state(untrack(() => String(ai.copilotCredits || '')));
  let custom = $state(untrack(() => !plans.some(([n]) => n === ai.copilotCredits)));

  async function run(method: string, path: string, body: object) {
    error = '';
    try { await change(method, path, body); return true; } catch (e) {
      error = e instanceof ApiError && e.message === 'claude-settings' ? 'hooksFailed' : e instanceof ApiError && e.message === 'bad-value:githubToken' ? 'badToken' : 'saveFailed';
      return false;
    }
  }
  const set = (patch: Partial<AiSettings>) => run('PATCH', '/api/admin/ai', patch);
  async function saveToken() { if (await set({ githubToken: token.trim(), github: true })) token = ''; }
  function plan(value: string) {
    custom = value === 'custom';
    if (!custom) void set({ copilotCredits: Number(value) });
  }
  function saveCredits() {
    const n = Number(credits);
    if (Number.isInteger(n) && n > 0 && n <= 1_000_000) void set({ copilotCredits: n });
    else error = 'badCredits';
  }
</script>

{#snippet toggle(label: Key, help: Key, on: boolean, save: (v: boolean) => void)}
  <label class="row"><span><b>{t(label)}</b><small>{t(help)}</small></span><input type="checkbox" role="switch" checked={on} onchange={(e) => save(e.currentTarget.checked)} /></label>
{/snippet}

{#if error}<p class="error" role="alert">{t(error)}</p>{/if}
<div class="card">
  <h2>Claude Code</h2>
  {@render toggle('claudeQuota', 'claudeQuotaHelp', ai.claude, (claude) => set({ claude }))}
  {@render toggle('chatOn', 'chatOnHelp', ai.chat, (chat) => set({ chat }))}
  {@render toggle('tasksOn', 'tasksOnHelp', ai.tasks, (tasks) => set({ tasks }))}
  <div class="row">
    <span><b>{t('hooks')}</b><small>{t(ai.hooks ? 'hooksOn' : 'hooksHelp')}</small></span>
    <button class:primary={!ai.hooks} class:danger={ai.hooks} onclick={() => run('POST', '/api/admin/hooks', { on: !ai.hooks })}>{t(ai.hooks ? 'disconnect' : 'connect')}</button>
  </div>
  {@render toggle('answers', 'answersHelp', ai.answers, (answers) => set({ answers }))}
  {#if phone}<p class="muted">{t('phoneHooks')}</p>{/if}
</div>
<div class="card">
  <h2>Codex</h2>
  {@render toggle('codexOn', 'codexHelp', ai.codex, (codex) => set({ codex }))}
</div>
<div class="card">
  <h2>GitHub</h2>
  {@render toggle('githubOn', 'githubHelp', ai.github, (github) => set({ github }))}
  {#if phone && ai.github && !ai.hasToken}<p class="muted">{t('phoneToken')}</p>{/if}
  {#if ai.github}
    {#if ai.hasToken}
      <div class="row"><span><b>{t('token')}</b><small>{t('tokenSaved')}</small></span><button class="danger" onclick={() => set({ githubToken: '' })}>{t('remove')}</button></div>
    {:else}
      <form class="row" onsubmit={(e) => { e.preventDefault(); void saveToken(); }}>
        <label for="token"><b>{t('token')}</b><small>{t('tokenHelp')} <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">{t('tokenCreate')}</a></small></label>
        <span class="inline"><input id="token" type="password" autocomplete="off" required bind:value={token} /><button>{t('save')}</button></span>
      </form>
    {/if}
    <div class="row">
      <span><b>{t('copilotPlan')}</b><small>{t('copilotHelp')}</small></span>
      <span class="inline">
        <select aria-label={t('copilotPlan')} value={custom ? 'custom' : String(ai.copilotCredits)} onchange={(e) => plan(e.currentTarget.value)}>
          {#each plans as [n, name]}<option value={String(n)}>{n ? `${name} (${n.toLocaleString()})` : t('dontShow')}</option>{/each}
          <option value="custom">{t('otherAmount')}</option>
        </select>
        {#if custom}<input size="7" inputmode="numeric" aria-label={t('copilotPlan')} bind:value={credits} /><button onclick={saveCredits}>{t('save')}</button>{/if}
      </span>
    </div>
  {/if}
</div>

<style>
  .inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .row > span:first-child, .row > label { flex: 1 1 14rem; }
  form.row { flex-wrap: wrap; }
  .row button { flex: none; align-self: center; }
  a { color: var(--accent); }
</style>

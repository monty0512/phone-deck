<script lang="ts">
  import Shield from '@tabler/icons-svelte/icons/shield-question';
  import Question from '@tabler/icons-svelte/icons/help-circle';
  import { openAi } from './aidesk.ts';
  import type { Permission } from '../../shared/types.ts';
  import type { T } from './i18n.ts';

  /** Something Claude Code wants to do, whole, with the ways to answer. */
  interface Props { p: Permission; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { p, t, act, say }: Props = $props();
  let sending = $state(false);
  async function answer(reply: 'allow' | 'always' | 'deny') {
    if (sending) return;
    sending = true;
    const r = await act('/api/permission', { id: p.id, answer: reply });
    sending = false;
    if (r) say(t(r.ok ? (reply === 'deny' ? 'denied' : 'allowed') : 'alreadyAnswered'));
  }
  const lines = (text?: string) => (text ? text.replace(/\r?\n$/, '').split(/\r?\n/) : []);
  const note = $derived(p.file !== undefined && p.text === 'overwrite' ? t('askOverwrite') : p.file !== undefined && p.text === 'replace_all' ? t('askReplaceAll') : '');
</script>

{#if p.questions || p.plan !== undefined}
<div class="permission">
  <span class="label warn"><Question size="1.2em" />{t(p.questions ? 'alertAiQuestion' : 'alertAiPlan')} · {p.project}</span>
  {#if p.questions}<span class="what">{p.questions[0].question}</span>{/if}
  <div class="answers"><button class="yes" onclick={() => openAi({ view: 'ask', id: p.id })}>{t(p.questions ? 'questionAnswer' : 'planSee')}</button></div>
</div>
{:else}
<div class="permission">
  <span class="label split warn"><span class="label warn"><Shield size="1.2em" />{t('asks')} · {p.project}</span><span>{p.tool}</span></span>
  {#if p.file !== undefined}
    <span class="file">{p.file}</span>
    {#if note}<span class="note warn">{note}</span>{/if}
    <code>{#each lines(p.old) as l}<span class="out">- {l}</span>{/each}{#each lines(p.new) as l}<span class="in">+ {l}</span>{/each}</code>
  {:else}<code>{p.text}</code>{/if}
  {#if p.cut}<span class="note">{t('tooLong')}</span>{/if}
  <div class="answers">
    {#if !p.cut}<button class="yes" disabled={sending} onclick={() => answer('allow')}>{t('allow')}</button>{/if}
    {#if p.always}<button disabled={sending} onclick={() => answer('always')}>{t('always')}</button>{/if}
    <button class="no" disabled={sending} onclick={() => answer('deny')}>{t('deny')}</button>
  </div>
  {#if p.always}<span class="note">{t('alwaysHelp')} <span class="rule">{p.always}</span></span>{/if}
</div>
{/if}

<style>
  .what { overflow-wrap: anywhere; line-height: 1.35; }
  .permission { border: 1.5px solid var(--warn); border-radius: calc(var(--radius) * .7); background: var(--bg); padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; flex: none; min-width: 0; }
  .label { display: flex; align-items: center; gap: 6px; color: var(--muted); font-size: .85rem; }
  .split { justify-content: space-between; }
  .warn { color: var(--warn); }
  .note { color: var(--muted); font-size: .82rem; }
  .note.warn { color: var(--warn); }
  .file { font-size: .82rem; color: var(--muted); overflow-wrap: anywhere; }
  code { font-family: ui-monospace, Consolas, monospace; font-size: .82rem; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 11rem; overflow-y: auto; }
  code span { display: block; padding: 0 4px; }
  .out { color: var(--danger); background: color-mix(in srgb, var(--danger) 12%, transparent); }
  .in { color: var(--ok); background: color-mix(in srgb, var(--ok) 12%, transparent); }
  .rule { font-family: ui-monospace, Consolas, monospace; overflow-wrap: anywhere; }
  .answers { display: flex; gap: 8px; flex-wrap: wrap; }
  .answers button { background: var(--card); color: var(--text); font: inherit; font-size: .92rem; border: 1px solid var(--line); border-radius: calc(var(--radius) * .6); padding: 10px 18px; min-height: 44px; touch-action: manipulation; }
  .answers .yes { background: var(--ok); border-color: var(--ok); color: #06130c; }
  .answers .no { color: var(--danger); border-color: var(--danger); }
  .answers button:disabled { opacity: .5; }
  :global(:root[data-theme='light']) .answers .yes { color: #fff; }
</style>

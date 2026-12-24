<script lang="ts">
  import Setup from './Setup.svelte';
  import Bubble from '@tabler/icons-svelte/icons/message-circle';
  import type { AiState } from '../../shared/types.ts';
  import { openAi, plain, problemKey } from './aidesk.ts';
  import type { T } from './i18n.ts';

  /** Talking with Claude, as a widget: the last answer, and a place to touch to go on. */
  interface Props { title: string; ai: AiState | null; t: T }
  let { title, ai, t }: Props = $props();
  const chat = $derived(ai?.chat ?? null);
  const mine = $derived(chat?.messages.filter((m) => m.me).at(-1)?.text ?? '');
  const last = $derived(chat?.messages.at(-1));
</script>

<button class="open" onclick={() => openAi({ view: 'chat' })}>
  <span class="label"><Bubble size="1.1em" />{title || t('ask')}</span>
  {#if !ai?.on.chat || ai.chat === undefined}{#if ai?.on.chat}<span class="note grow">{t('aiProblem_only_windows')}</span>{:else}<Setup text={t('chatOff')} section="ai" {t} />{/if}
  {:else}
    {#if mine}<span class="note one">{mine}</span>{/if}
    <span class="grow" class:note={!last || last.me}>{chat?.problem ? t(problemKey(chat.problem)) : !last ? t('chatStart') : last.me ? t('chatThinking') : plain(last.text)}</span>
    <span class="box">{t('chatHint')}</span>
  {/if}
</button>

<style>
  .open { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; border: 0; padding: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .note { color: var(--muted); font-size: .88rem; }
  .one { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: none; }
  .grow { flex: 1; min-height: 0; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.4; mask-image: linear-gradient(#000 80%, transparent); }
  .box { flex: none; border: 1px solid var(--line); border-radius: var(--pill); background: var(--bg); color: var(--muted); padding: 9px 16px; font-size: .92rem; }
  @container cell (max-height: 8rem) { .one, .box { display: none; } }
</style>

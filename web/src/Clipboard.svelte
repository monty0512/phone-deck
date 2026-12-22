<script lang="ts">
  import ClipboardIcon from '@tabler/icons-svelte/icons/clipboard';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import Mobile from '@tabler/icons-svelte/icons/device-mobile';
  import Up from '@tabler/icons-svelte/icons/arrow-up';
  import { onMount } from 'svelte';
  import type { Clipboard } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import { copyHere, pasteHere } from './dictation.ts';
  import type { T } from './i18n.ts';
  import { whileSeen } from './seen.ts';
  import './desk.css';

  interface Props { title: string; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, t, act, say }: Props = $props();

  let data = $state.raw<Clipboard | null>(null);
  let typing = $state<string | null>(null);
  let root = $state<HTMLElement>();

  async function load() { try { data = await api<Clipboard>('GET', '/api/clipboard'); } catch { /* keeps the last */ } }
  onMount(() => whileSeen(root!, load, 3000));

  async function take(text: string) { say(await copyHere(text) ? `✓ ${t('copiedHere')}` : t('actionFailed')); }
  async function sendText(text: string) {
    const r = await act<{ ok: boolean }>('/api/clipboard', { text });
    if (r) { say(r.ok ? `✓ ${t('copiedOnPc')}` : t('actionFailed')); if (r.ok) { typing = null; void load(); } }
  }
  // The phone may not let a page read what it copied: then a box to paste into.
  async function send() { const text = await pasteHere(); if (text) void sendText(text); else typing = ''; }
</script>

<div class="desk" bind:this={root}>
  <span class="label"><ClipboardIcon size="1.1em" />{title || t('clipboard')}</span>
  <div class="list">
    {#each data?.items ?? [] as c (c.id)}
      <div class="item">
        {#if c.from === 'pc'}<Desktop size="1.1em" />{:else}<Mobile size="1.1em" />{/if}
        <span class="grow">{c.text.replace(/\s+/g, ' ')}</span>
        {#if c.from === 'pc'}<button class="chip" onclick={() => take(c.text)}>{t('copyHere')}</button>{:else}<span class="small">{t('onPc')}</span>{/if}
      </div>
    {:else}<span class="note">{t(data ? 'clipEmpty' : 'loading')}</span>{/each}
    {#if data?.hidden}<span class="small">{t('clipHidden')}</span>{/if}
  </div>
  {#if typing !== null}
    <div class="paste">
      <textarea rows="2" bind:value={typing} placeholder={t('pasteHere')}></textarea>
      <div class="chips"><button class="chip" onclick={() => (typing = null)}>{t('cancel')}</button><button class="primary" disabled={!typing.trim()} onclick={() => sendText(typing!)}>{t('send')}</button></div>
    </div>
  {:else}
    <button class="primary" onclick={send}><Up size="1.1em" />{t('sendToPc')}</button>
  {/if}
</div>

<style>
  .paste { display: flex; flex-direction: column; gap: 8px; }
  .paste .chips { justify-content: flex-end; }
  textarea { width: 100%; resize: none; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--text); padding: 8px 10px; font: inherit; }
  .grow { font-size: .88rem; }
</style>

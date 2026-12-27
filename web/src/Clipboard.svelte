<script lang="ts">
  import ClipboardIcon from '@tabler/icons-svelte/icons/clipboard';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import Mobile from '@tabler/icons-svelte/icons/device-mobile';
  import Up from '@tabler/icons-svelte/icons/arrow-up';
  import { onMount } from 'svelte';
  import { linkOf, type Clipboard, type ClipItem, type PcName } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import { copyHere, pasteHere } from './dictation.ts';
  import type { T } from './i18n.ts';
  import { whileSeen } from './seen.ts';
  import { systemIcon } from './systems.ts';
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
  /** Another computer gets it only when someone says so here. */
  async function pass(to: PcName, body: object, done: string) {
    const r = await act<{ ok: boolean }>('/api/pcs', { id: to.id, ...body });
    if (r) { say(r.ok ? `✓ ${done}` : t('actionFailed')); if (r.ok) void load(); }
  }
  const others = (c: ClipItem) => (data?.pcs ?? []).filter((p) => p.id !== c.pc?.id);

  // The phone may not let a page read what it copied: then a box to paste into.
  async function send() { const text = await pasteHere(); if (text) void sendText(text); else typing = ''; }
</script>

<div class="desk" bind:this={root}>
  <span class="label"><ClipboardIcon size="1.1em" />{title || t('clipboard')}</span>
  <div class="list">
    {#each data?.items ?? [] as c (c.id)}
      {@const Icon = c.from === 'phone' ? Mobile : c.pc ? systemIcon[c.pc.system] : Desktop}
      {@const link = linkOf(c.text)}
      <div class="item" class:several={(data?.pcs?.length ?? 0) > 1}>
        <span class="text"><span class="from" title={c.pc?.name}><Icon size="1.1em" /></span>
          <span class="grow">{c.text.slice(0, 400).replace(/\s+/g, ' ')}</span>
          {#if c.from === 'phone'}<span class="small">{c.pc && (data?.pcs?.length ?? 0) > 1 ? t('clipIn', { name: c.pc.name }) : t('onPc')}</span>{/if}
        </span>
        <span class="to">
          {#if c.from === 'pc'}<button class="chip" onclick={() => take(c.text)}>{t('copyHere')}</button>{/if}
          {#each others(c) as p (p.id)}
            <button class="chip" onclick={() => pass(p, { action: 'clip', text: c.text }, t('clipCopiedIn', { name: p.name }))}>→ {p.name}</button>
            {#if link}<button class="chip" onclick={() => pass(p, { action: 'open', url: link }, t('clipOpenedIn', { name: p.name }))}>{t('clipOpenIn', { name: p.name })}</button>{/if}
          {/each}
        </span>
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
  .primary :global(svg) { flex: none; }
  @container cell (max-width: 13rem) and (max-height: 9rem) { .list { display: none; } .primary { margin-top: auto; } }
  @container cell (max-width: 13rem) { .primary { font-size: .82rem; line-height: 1.15; padding-inline: 8px; } }
  .paste { display: flex; flex-direction: column; gap: 8px; }
  .paste .chips { justify-content: flex-end; }
  textarea { width: 100%; resize: none; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--bg); color: var(--text); padding: 8px 10px; font: inherit; }
  .grow { font-size: .88rem; }
  .text { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; }
  .from { display: flex; flex: none; }
  .to { display: flex; gap: 6px; flex: none; }
  .to:empty { display: none; }
  /* With more than one computer there is more to choose: the text above, where it can go below. */
  .item.several { flex-direction: column; align-items: stretch; gap: 6px; }
  .several .to { overflow-x: auto; scrollbar-width: none; }
  .to::-webkit-scrollbar { display: none; }
  .to .chip { flex: none; white-space: nowrap; }
</style>

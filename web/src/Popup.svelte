<script lang="ts">
  import type { Snippet } from 'svelte';
  import Close from './Close.svelte';
  import { Leaving } from './leaving.svelte.ts';
  import type { T } from './i18n.ts';

  /** A window over the panel: dims the rest, closes with its X, the back of the screen, a tap outside or Escape. */
  interface Props { title: string; closeLabel: string; wide?: boolean; /** With changes not saved: it asks before closing, with these words. */ dirty?: boolean; t?: T; onclose: () => void;
    children: Snippet; tools?: Snippet; /** In place of the title. */ lead?: Snippet; /** Stays in sight under what slides. */ foot?: Snippet }
  let { title, closeLabel, wide = false, dirty = false, t, onclose, children, tools, lead, foot }: Props = $props();
  const leaving = new Leaving(() => dirty && !!t, () => onclose());

  /** Moves the window to the page itself, so no widget's own clipping or movement can hold it. */
  function portal(node: HTMLElement) {
    document.body.append(node);
    return { destroy: () => node.remove() };
  }
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leaving.back(); };
</script>

<svelte:window onkeydown={key} />
<div class="back" use:portal role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) leaving.leave(); }}>
  <div class="pop" class:wide role="dialog" aria-modal="true" aria-label={title}>
    <div class="head">
      {#if lead}<div class="lead">{@render lead()}</div>{:else}<b>{title}</b>{/if}
      {@render tools?.()}
      <Close label={closeLabel} onclick={leaving.leave} />
    </div>
    {#if leaving.asking && t}
      <div class="ask" role="alert"><span>{t('loseAsk')}</span><button onclick={leaving.stay}>{t('loseStay')}</button><button class="drop" onclick={leaving.drop}>{t('loseYes')}</button></div>
    {/if}
    <div class="body">{@render children()}</div>
    {#if foot}<div class="foot">{@render foot()}</div>{/if}
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; z-index: 40; background: rgb(0 0 0 / .5); display: flex; align-items: center; justify-content: center;
    padding: max(10px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));
    animation: fade .18s ease; color: var(--text); font-family: inherit; }
  .pop { width: min(30rem, 100%); max-height: 100%; min-height: 0; display: flex; flex-direction: column; gap: 8px; padding: 10px 10px 14px 16px;
    background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(var(--radius, 16px) * 1.1);
    box-shadow: 0 14px 40px rgb(0 0 0 / .5); animation: rise .22s ease; }
  .pop.wide { width: min(44rem, 100%); }
  .head { display: flex; align-items: center; gap: 10px; flex: none; }
  .head b { flex: 1; min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lead { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; }
  .ask, .foot { flex: none; margin-right: 6px; display: flex; align-items: center; gap: 8px; }
  .ask { flex-wrap: wrap; justify-content: flex-end; padding: 8px 8px 8px 14px; border-radius: 14px; background: color-mix(in srgb, var(--warn) 18%, transparent); }
  .ask span { flex: 1 1 auto; }
  .ask button { min-height: 40px; border: 0; border-radius: 999px; padding: 6px 16px; background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .ask .drop { background: var(--danger); color: var(--bg); }
  .body { flex: 1; min-height: 0; padding-right: 6px; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 10px; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes rise { from { transform: translateY(16px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .back, .pop { animation: none; } }
</style>

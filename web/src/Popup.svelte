<script lang="ts">
  import type { Snippet } from 'svelte';
  import X from '@tabler/icons-svelte/icons/x';

  /** A window over the panel: dims the rest, closes with its X, the back of the screen or Escape. */
  interface Props { title: string; closeLabel: string; wide?: boolean; onclose: () => void; children: Snippet; tools?: Snippet }
  let { title, closeLabel, wide = false, onclose, children, tools }: Props = $props();

  /** Moves the window to the page itself, so no widget's own clipping or movement can hold it. */
  function portal(node: HTMLElement) {
    document.body.append(node);
    return { destroy: () => node.remove() };
  }
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onclose(); };
</script>

<svelte:window onkeydown={key} />
<div class="back" use:portal role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="pop" class:wide role="dialog" aria-modal="true" aria-label={title}>
    <div class="head">
      <b>{title}</b>
      {@render tools?.()}
      <button class="x" aria-label={closeLabel} onclick={onclose}><X size="1.2em" /></button>
    </div>
    <div class="body">{@render children()}</div>
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; z-index: 40; background: rgb(0 0 0 / .5); display: flex; align-items: center; justify-content: center; padding: 10px;
    animation: fade .18s ease; color: var(--text); font-family: inherit; }
  .pop { width: min(30rem, 100%); max-height: calc(100dvh - 20px); display: flex; flex-direction: column; gap: 10px; padding: 14px 16px;
    background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(var(--radius, 16px) * 1.1);
    box-shadow: 0 14px 40px rgb(0 0 0 / .5); animation: rise .22s ease; }
  .pop.wide { width: min(44rem, 100%); }
  .head { display: flex; align-items: center; gap: 10px; flex: none; }
  .head b { flex: 1; min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .x.x { min-height: 0; border: 0; background: none; color: var(--muted); padding: 4px; display: flex; border-radius: 8px; }
  .body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 10px; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes rise { from { transform: translateY(16px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .back, .pop { animation: none; } }
</style>

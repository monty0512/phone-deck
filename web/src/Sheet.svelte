<script lang="ts">
  import type { Snippet } from 'svelte';
  import Back from '@tabler/icons-svelte/icons/arrow-left';
  import type { T } from './i18n.ts';

  /** A whole screen over the panel, with the way back at the top left. */
  interface Props { title: string; t: T; onclose: () => void; children: Snippet; tools?: Snippet }
  let { title, t, onclose, children, tools }: Props = $props();
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
  <header><button class="back" aria-label={t('close')} onclick={onclose}><Back size="1.4em" /></button><h2>{title}</h2>{@render tools?.()}</header>
  <div class="body">{@render children()}</div>
</div>

<style>
  .sheet { position: fixed; inset: 0; z-index: 35; background: var(--backdrop, var(--bg)); color: var(--text); display: flex; flex-direction: column; animation: rise .2s ease;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  header { flex: none; display: flex; align-items: center; gap: 10px; padding: 8px 16px 8px 8px; }
  @media (max-width: 34rem) { header { flex-wrap: wrap; } h2 { flex: 1 0 auto !important; max-width: calc(100% - 4rem); } }
  h2 { flex: 1; min-width: 0; margin: 0; font-size: 1.15rem; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .back { width: 48px; height: 48px; display: grid; place-items: center; border: 0; background: none; color: inherit; flex: none; }
  .body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; padding: 4px 18px 18px; display: flex; flex-direction: column; gap: 12px; }
  .sheet :global(.go), .sheet :global(.soft) { min-height: 44px; border: 0; border-radius: 999px; padding: 8px 20px; font: inherit; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex: none; }
  .sheet :global(.go) { background: var(--accent); color: var(--on-accent); }
  .sheet :global(.soft) { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .sheet :global(button:disabled) { opacity: .45; }
  .sheet :global(input[role='switch']) { appearance: none; flex: none; position: relative; width: 50px; height: 30px; margin: 0; border-radius: 15px; background: color-mix(in srgb, var(--text) 28%, transparent); transition: background .15s; }
  .sheet :global(input[role='switch']::after) { content: ''; position: absolute; top: 4px; left: 4px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / .4); transition: left .15s; }
  .sheet :global(input[role='switch']:checked) { background: var(--accent); }
  .sheet :global(input[role='switch']:checked::after) { left: 24px; }
  @keyframes rise { from { transform: translateY(14px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
</style>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import Back from '@tabler/icons-svelte/icons/arrow-left';
  import Close from './Close.svelte';
  import type { T } from './i18n.ts';
  import LeaveAsk from './LeaveAsk.svelte';
  import { Leaving } from './leaving.svelte.ts';

  /** A whole screen over the panel, with its X at the top right and, opened from another one, an arrow back to it. */
  interface Props { title: string; t: T; onclose: () => void; onback?: () => void; /** With something not saved: it asks before leaving. */ dirty?: boolean; children: Snippet; tools?: Snippet; /** What it does is kept: Cancel at the left and Save at the right. */ save?: () => void; busy?: boolean }
  let { title, t, onclose, onback, dirty = false, children, tools, save, busy = false }: Props = $props();
  const leaving = new Leaving(() => dirty, () => (onback ?? onclose)());
  /** A window over it closes first. */
  const onTop = () => !document.querySelector('body > .back');
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && onTop()) leaving.back(); }} />
<div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
  {#if save}<header class="pair"><button class="soft" data-cancel onclick={leaving.leave}>{t('cancel')}</button><h2>{title}</h2><button class="go" disabled={busy} onclick={save}>{t('save')}</button></header>
  {:else}<header>{#if onback}<button class="step" aria-label={t('back')} onclick={leaving.leave}><Back size="1.3em" /></button>{/if}<h2>{title}</h2>{@render tools?.()}<Close label={t('close')} onclick={() => leaving.go(onclose)} /></header>{/if}
  {#if leaving.asking}<div class="asked"><LeaveAsk {leaving} {t} /></div>{/if}
  <div class="body">{@render children()}</div>
</div>

<style>
  .sheet { position: fixed; inset: 0; z-index: 35; background: var(--backdrop, var(--bg)); color: var(--text); display: flex; flex-direction: column;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  header { flex: none; display: flex; align-items: center; gap: 10px; padding: 8px 12px 6px 18px; }
  @media (max-width: 34rem) { header:not(.pair) { flex-wrap: wrap; } header:not(.pair) h2 { order: -2; flex: 1 0 calc(100% - 4rem) !important; max-width: calc(100% - 4rem); } .step { order: -3; } header:not(.pair) .step + h2 { max-width: calc(100% - 94px); flex-basis: calc(100% - 94px) !important; } h2 { white-space: normal !important; line-height: 1.2; } header > :global(.close) { order: -1; } }
  .pair { padding-left: 12px; } .pair h2 { text-align: center; }
  .step { flex: none; width: 44px; height: 44px; margin: 0 -4px 0 -10px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--text); }
  .asked { flex: none; padding: 0 12px 8px 18px; }
  h2 { flex: 1; min-width: 0; margin: 0; font-size: 1.15rem; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; padding: 4px 18px 18px; display: flex; flex-direction: column; gap: 12px; }
  .sheet :global(.go), .sheet :global(.soft) { min-height: 44px; border: 0; border-radius: var(--pill); padding: 8px 20px; font: inherit; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex: none; }
  @media (max-width: 62rem) { header > :global(.soft.soft), header > :global(.go.go) { padding: 8px 13px; gap: 6px; font-size: .92rem; } }
  .sheet :global(.go) { background: var(--accent); color: var(--on-accent); }
  .sheet :global(.soft) { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .sheet :global(button:disabled) { opacity: .45; }
  .sheet :global(input[role='switch']) { appearance: none; flex: none; position: relative; width: 50px; height: 30px; margin: 0; border-radius: 15px; background: color-mix(in srgb, var(--text) 28%, transparent); transition: background .15s; }
  .sheet :global(input[role='switch']::after) { content: ''; position: absolute; top: 4px; left: 4px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / .4); transition: left .15s; }
  .sheet :global(input[role='switch']:checked) { background: var(--accent); }
  .sheet :global(input[role='switch']:checked::after) { left: 24px; }
</style>

<script lang="ts">
  import Blank from '@tabler/icons-svelte/icons/square-plus';
  import Ready from '@tabler/icons-svelte/icons/layout-grid';
  import Widget from '@tabler/icons-svelte/icons/layout-dashboard';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';

  /** What the + opens, on the phone and on the PC: a widget for the section in view, or another section. */
  interface Props { t: T; /** The section in view. */ name?: string; widget?: () => void; blank: () => void; ready: () => void; onclose: () => void }
  let { t, name = '', widget, blank, ready, onclose }: Props = $props();
  const ways = $derived([...(widget ? [['widget', Widget, t('addWidgetIn', { name }), t('addWidgetHelp'), widget] as const] : []), ['blank', Blank, t('addBlank'), t('addBlankHelp'), blank] as const, ['ready', Ready, t('addReady'), t('addReadyHelp'), ready] as const]);
</script>

<Popup title={t(widget ? 'editorAdd' : 'pagesAdd')} closeLabel={t('close')} {onclose}>
  <div class="ways">
    {#each ways as [id, Icon, title, help, go] (id)}
      <button data-way={id} onclick={go}><Icon size="1.5em" /><span><b>{title}</b><small>{help}</small></span></button>
    {/each}
  </div>
</Popup>

<style>
  .ways { display: grid; gap: 8px; }
  button { display: flex; align-items: center; gap: 14px; min-height: 58px; padding: 8px 16px; border: 1px solid var(--line); border-radius: calc(16px * var(--round)); background: color-mix(in srgb, var(--text) 6%, transparent); color: var(--text); font: inherit; text-align: left; }
  button > :global(svg) { flex: none; color: var(--accent); }
  span { min-width: 0; }
  b { display: block; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
  small { display: block; color: var(--muted); font-size: .84rem; line-height: 1.3; }
</style>

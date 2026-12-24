<script lang="ts" generics="V extends string | number">
  import Check from '@tabler/icons-svelte/icons/check';
  import Chevron from '@tabler/icons-svelte/icons/chevron-right';
  import Popup from './Popup.svelte';
  import type { T } from './i18n.ts';

  /** A choice that opens in a window over the panel, with large buttons, instead of the phone's own list. */
  interface Props { title: string; help?: string; value: V; options: [V, string][]; t: T; small?: boolean; onpick: (v: V) => void }
  let { title, help = '', value, options, t, small = false, onpick }: Props = $props();
  let open = $state(false);
  const named = $derived(options.find(([v]) => v === value)?.[1] ?? '');
  const long = $derived(options.some(([, text]) => text.length > 14));
</script>

<button class="pick" class:small aria-haspopup="dialog" aria-label="{title}: {named}" onclick={(e) => { e.preventDefault(); open = true; }}><span>{named}</span><Chevron size="1.1em" /></button>
{#if open}
  <Popup {title} closeLabel={t('close')} onclose={() => (open = false)}>
    {#if help}<p>{help}</p>{/if}
    <div class="grid" class:long>
      {#each options as [v, text] (v)}<button aria-pressed={v === value} onclick={() => { open = false; if (v !== value) onpick(v); }}>{#if v === value}<Check size="1.1em" />{/if}<span>{text}</span></button>{/each}
    </div>
  </Popup>
{/if}

<style>
  button { color: var(--text); font: inherit; min-width: 0; }
  .pick { flex: none; max-width: 100%; min-height: 44px; display: flex; align-items: center; gap: 6px; padding: 6px 10px 6px 16px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); }
  .pick.small { min-height: 38px; padding: 4px 8px 4px 12px; font-size: .92rem; }
  .pick span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pick :global(svg) { flex: none; color: var(--muted); }
  p { margin: 0; color: var(--muted); font-size: .92rem; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .grid.long { grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); }
  .grid button { min-height: 56px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 8px 12px; border: 1.5px solid var(--line); border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 6%, transparent); overflow-wrap: anywhere; }
  .grid button :global(svg) { flex: none; }
  .grid [aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 22%, transparent); font-weight: 600; }
</style>

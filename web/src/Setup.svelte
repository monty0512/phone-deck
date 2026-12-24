<script lang="ts">
  import Gear from '@tabler/icons-svelte/icons/settings';
  import type { T } from './i18n.ts';
  import { configure, type Tool } from './edits.ts';
  import { openSettings, type Section } from './setup.ts';

  /** What a widget says while it is not set up, and the way to do it. */
  interface Props { text: string; section: Section; t: T; /** What can be done on the phone itself. */ here?: Tool }
  let { text, section, t, here }: Props = $props();
  let busy = $state(false);
  async function open() { busy = true; await openSettings(section, t); busy = false; }
</script>

<div class="setup">
  <span class="note">{text}</span>
  {#if here}<button onclick={() => configure(here)}><Gear size="1.1em" />{t('setupHere')}</button>
  {:else}<button disabled={busy} onclick={open}><Gear size="1.1em" />{t('setupOnPc')}</button>{/if}
</div>

<style>
  .setup { container-type: inline-size; align-self: stretch; flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 8px; overflow: hidden; }
  .setup .note { white-space: normal; min-height: 0; overflow: hidden; }
  button { flex: none; display: inline-flex; align-items: center; gap: 7px; border: 0; border-radius: var(--pill); padding: 8px 13px; max-width: 100%; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); font: inherit; font-size: .84rem; font-weight: 600; white-space: nowrap; }
  button > :global(svg) { flex: none; }
  @container cell (max-height: 6.3rem) { .setup .note { flex: none; display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; } }
  @container (max-width: 11.5rem) { button > :global(svg) { display: none; } }
  @container (max-width: 10.6rem) { button { padding: 6px 12px; font-size: .76rem; white-space: normal; text-align: left; line-height: 1.15; border-radius: calc(14px * var(--round)); } }
  /* Hardly any room: what it does matters more than why. */
  @container cell (max-height: 9rem) and (max-width: 11rem) { .setup .note { display: none; } }
  button:disabled { opacity: .5; }
</style>

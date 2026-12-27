<script lang="ts">
  import type { Snippet } from 'svelte';
  import Help from '@tabler/icons-svelte/icons/help-circle';
  import type { T } from './i18n.ts';

  /** The name of a group of settings; what there is to know about it comes with its question mark. */
  interface Props { title: string; t: T; text: string[]; /** At the end of its line. */ children?: Snippet }
  let { title, t, text, children }: Props = $props();
  let told = $state(false);
</script>

<div class="line"><h3>{title}</h3><button class="about" aria-label="{t('noticesHow')}: {title}" title={t('noticesHow')} aria-expanded={told} onclick={() => (told = !told)}><Help size={18} /></button>{@render children?.()}</div>
{#if told}<div class="told">{#each text as x (x)}<p>{x}</p>{/each}</div>{/if}

<style>
  h3 { margin: 0; font-size: .95rem; font-weight: 500; }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; min-height: 30px; }
  .about { display: grid; place-items: center; padding: 6px; border: 0; border-radius: 50%; background: none; color: var(--muted); }
  .told { display: flex; flex-direction: column; gap: 6px; padding-bottom: 8px; color: var(--muted); font-size: .85rem; }
  p { margin: 0; }
</style>

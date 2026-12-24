<script lang="ts">
  import type { Store } from '../../shared/types.ts';
  import { storeInfo } from './games.svelte.ts';
  import { logoOf } from './sites.svelte.ts';

  /** A store's mark, as big as the text beside it. */
  let { store }: { store: Store } = $props();
  const info = $derived(storeInfo[store]);
  const logo = $derived(info.site ? logoOf(info.site) : '');
</script>

{#if info.icon}<info.icon size="1.25em" />{:else if logo}<img src={logo} alt="" />{:else}<b aria-hidden="true">{info.letter}</b>{/if}

<style>
  img { width: 1.25em; height: 1.25em; border-radius: 28%; object-fit: contain; display: block; background: #fff; }
  b { min-width: 1.25em; font-size: .8em; line-height: 1.5; font-weight: 700; text-align: center; }
</style>

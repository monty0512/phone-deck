<script lang="ts">
  import X from '@tabler/icons-svelte/icons/x';

  /** The one way out of everything that opens over the panel: always this round X, at the top right, big enough for a thumb. */
  interface Props { label: string; onclick: () => void }
  let { label, onclick }: Props = $props();
</script>

<button class="close" type="button" aria-label={label} {onclick}><X size="1.35em" /></button>

<style>
  .close.close { flex: none; width: 44px; height: 44px; min-width: 0; min-height: 0; margin: 0; padding: 0; display: grid; place-items: center; border: 0; border-radius: 50%;
    background: color-mix(in srgb, var(--text) 15%, transparent); color: var(--text); font-size: 1rem; }
  .close.close:active { background: color-mix(in srgb, var(--text) 28%, transparent); }
</style>

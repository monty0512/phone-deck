<script lang="ts">
  import type { Key, T } from './i18n.ts';
  import Popup from './Popup.svelte';

  interface Props { t: T; text: string; yes: Key; answer: (ok: boolean) => void }
  let { t, text, yes, answer }: Props = $props();
  const first = (node: HTMLElement) => node.focus();
</script>

<Popup title={t('sureTitle')} closeLabel={t('close')} onclose={() => answer(false)}>
  <p class="text">{text}</p>
  {#snippet foot()}<span class="space"></span><button class="b" use:first onclick={() => answer(false)}>{t('cancel')}</button><button class="b yes" data-yes onclick={() => answer(true)}>{t(yes)}</button>{/snippet}
</Popup>

<style>
  .text { margin: 0 0 6px; line-height: 1.45; }
  .space { flex: 1; }
  .b { min-height: 44px; border: 0; border-radius: var(--pill); padding: 8px 20px; background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .yes { background: var(--danger); color: var(--bg); }
</style>

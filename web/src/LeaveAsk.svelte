<script lang="ts">
  import type { T } from './i18n.ts';
  import type { Leaving } from './leaving.svelte.ts';

  /** Asked once before losing what was not saved. */
  interface Props { leaving: Leaving; t: T }
  let { leaving, t }: Props = $props();
</script>

<div class="ask" role="alert"><span>{t('loseAsk')}</span><button onclick={leaving.stay}>{t('loseStay')}</button><button class="drop" onclick={leaving.drop}>{t('loseYes')}</button></div>

<style>
  .ask { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin-right: 6px; padding: 8px 8px 8px 14px; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--warn) 18%, transparent); }
  .ask span { flex: 1 1 auto; }
  .ask button { min-height: 40px; border: 0; border-radius: var(--pill); padding: 6px 16px; background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .ask .drop { background: var(--danger); color: var(--bg); }
</style>

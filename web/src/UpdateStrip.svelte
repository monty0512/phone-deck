<script lang="ts">
  import { onMount } from 'svelte';
  import type { Lang } from '../../shared/types.ts';
  import { native } from './dictation.ts';
  import type { T } from './i18n.ts';
  import UpdatePopup from './UpdatePopup.svelte';
  import { updates } from './updates.svelte.ts';

  /** A newer Phone Deck: its window comes up once, and then a small button stays. In the app connected by command the app itself looks, downloads and installs; on a PC this only opens the page where it is. */
  interface Props { t: T; lang: Lang; /** Something else is on screen. */ busy: boolean }
  let { t, lang, busy }: Props = $props();
  let open = $state(false);
  $effect(() => { if (!updates.app && updates.latest && updates.kept.hidden !== updates.kept.latest && !busy) { updates.keep({ hidden: updates.kept.latest }); open = true; } });
  onMount(() => {
    const told = () => updates.sync(), check = () => void updates.check();
    addEventListener('phonedeck-update', told);
    const first = setTimeout(check, 8000), later = setInterval(check, 60_000);
    return () => { removeEventListener('phonedeck-update', told); clearTimeout(first); clearInterval(later); };
  });
</script>

{#if updates.latest}
  <button class="new" title={t('updateNew')} aria-label={t('updateChip', { v: updates.latest })} onclick={() => { if (updates.app) native!.showUpdate!(); else open = true; }}><i></i><span>{t('updateChip', { v: updates.latest })}</span></button>
{/if}
{#if open}<UpdatePopup {t} {lang} onclose={() => (open = false)} />{/if}

<style>
  .new { position: relative; z-index: 1; flex: none; height: 44px; margin: -12px -4px; padding: 0 8px; display: flex; align-items: center; gap: 6px; border: 0; background: none; color: inherit; font: inherit; font-size: .85rem; white-space: nowrap; }
  .new i { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
  /* Upright only the dot fits. */
  @media (max-width: 640px) { .new { width: 32px; justify-content: center; } .new span { display: none; } }
</style>

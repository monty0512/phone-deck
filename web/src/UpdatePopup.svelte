<script lang="ts">
  import Download from '@tabler/icons-svelte/icons/download';
  import { saidVersion } from '../../shared/update.ts';
  import type { Lang } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { updates } from './updates.svelte.ts';

  /** What a newer version brings, when it is the PC's. The app has its own window. */
  interface Props { t: T; lang: Lang; /** This page is a PC's, but Phone Deck is on the phone. */ phone?: boolean; onclose: () => void }
  let { t, lang, phone = false, onclose }: Props = $props();
</script>

<Popup title={t('updateNew')} closeLabel={t('close')} {onclose}>
  <div class="body">
    <small>{t('updateMine', { v: updates.latest, m: saidVersion(updates.mine) })}</small>
    {#if updates.kept[lang]?.length}<ul>{#each updates.kept[lang]!.slice(0, 5) as x (x)}<li>{x}</li>{/each}</ul>{/if}
    <small>{t(phone ? 'updateOnPhone' : 'updateOnPc')}</small>
  </div>
  {#snippet foot()}<div class="acts">{#if !phone}<button onclick={onclose}>{t('updateLater')}</button>{/if}<button class="get" onclick={() => { onclose(); if (!phone) updates.get(); }}>{#if phone}{t('done')}{:else}<Download size="1.2em" />{t('updateGet')}{/if}</button></div>{/snippet}
</Popup>

<style>
  button { border: 0; font: inherit; color: inherit; }
  .body { display: flex; flex-direction: column; gap: 10px; } small { color: var(--muted); font-size: .88rem; }
  ul { margin: 0; padding: 0 0 0 1.2em; display: flex; flex-direction: column; gap: 6px; } li::marker { color: var(--accent); }
  .acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .acts button { min-height: 46px; display: flex; align-items: center; gap: 8px; padding: 0 18px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); font-weight: 600; }
  .acts .get { background: var(--accent); color: var(--on-accent); }
</style>

<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Download from '@tabler/icons-svelte/icons/download';
  import Refresh from '@tabler/icons-svelte/icons/refresh';
  import { saidVersion } from '../../shared/update.ts';
  import type { Lang } from '../../shared/types.ts';
  import { native } from './dictation.ts';
  import type { T } from './i18n.ts';
  import UpdatePopup from './UpdatePopup.svelte';
  import { updates } from './updates.svelte.ts';

  /** Which version this is, and a button to look for a newer one right now, also with the notices turned off. */
  interface Props { t: T; lang: Lang; /** On a PC, for the Phone Deck of a phone. */ phone?: boolean }
  let { t, lang, phone = false }: Props = $props();
  let ended = $state<'' | 'last' | 'failed'>(''), open = $state(false);
  const m = saidVersion(updates.mine);
  const ago = (at: number) => { const n = Math.max(0, Math.round((Date.now() - at) / 60_000)); return n < 1 ? t('justNow') : n < 60 ? t('minAgo', { n: String(n) }) : n < 1440 ? t('hAgo', { n: String(Math.round(n / 60)) }) : new Date(at).toLocaleDateString(lang); };
  updates.sync();
  const newer = $derived(!!updates.latest && !updates.looking && ended !== 'failed');
  const says = $derived(updates.looking ? t('updateHave', { m }) : ended === 'failed' ? t('updateNoAnswer') : newer ? t('updateOut', { m, v: updates.latest }) : ended === 'last' ? t('updateLast', { m }) : updates.at ? `${t('updateHave', { m })} · ${t('updateLooked', { time: ago(updates.at) })}` : t('updateHave', { m }));
  async function press() {
    if (updates.looking) return;
    if (newer) { if (updates.app) native!.showUpdate!(); else open = true; return; }
    ended = '';
    ended = (await updates.look()) ? 'last' : 'failed';
  }
</script>

<div class="row version">
  <span><b>{t('updateVersion')}</b><small class:good={!updates.looking && !newer && ended === 'last'} class:bad={!updates.looking && ended === 'failed'} aria-live="polite">{says}</small></span>
  <button class="soft" class:new={newer} aria-busy={updates.looking} onclick={press}>
    {#if updates.looking}<span class="turn"><Refresh size="1.15em" /></span>{t('updateLooking')}
    {:else if ended === 'failed'}<Refresh size="1.15em" />{t('updateRetry')}
    {:else if newer}<Download size="1.15em" />{t('updateSee', { v: updates.latest })}
    {:else if ended === 'last'}<Check size="1.15em" />{t('updateDone')}
    {:else}<Refresh size="1.15em" />{t('updateLook')}{/if}
  </button>
</div>
{#if open}<UpdatePopup {t} {lang} {phone} onclose={() => (open = false)} />{/if}

<style>
  .row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 16px; min-height: 60px; border: 1px solid var(--line); border-radius: calc(16px * var(--round)); background: var(--glass, var(--card)); }
  .row > span:first-child { min-width: 0; }
  b { font-weight: 550; }
  small { display: block; color: var(--muted); font-size: .8rem; line-height: 1.3; }
  .good { color: var(--ok, #3ecf8e); }
  .bad { color: var(--warn); }
  button { flex: none; display: flex; align-items: center; gap: 7px; }
  .version button.new { background: var(--accent); color: var(--on-accent); }
  .turn { display: grid; animation: turn 1s linear infinite; }
  @keyframes turn { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .turn { animation: none; } }
</style>

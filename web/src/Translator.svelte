<script lang="ts">
  import Language from '@tabler/icons-svelte/icons/language';
  import Microphone from '@tabler/icons-svelte/icons/microphone';
  import Arrows from '@tabler/icons-svelte/icons/arrows-exchange';
  import Volume from '@tabler/icons-svelte/icons/volume';
  import { canListen, listen, speak } from './dictation.ts';
  import type { T } from './i18n.ts';
  import { pairOf, translate, type Lang } from './translate.ts';

  /** Speak in one language, see and hear it in the other. The arrows swap who is talking. */
  interface Props { title: string; source: string; t: T; say: (text: string) => void }
  let { title, source, t, say }: Props = $props();

  let swapped = $state(false);
  const pair = $derived(pairOf(source));
  const from = $derived<Lang>(swapped ? pair[1] : pair[0]);
  const to = $derived<Lang>(swapped ? pair[0] : pair[1]);
  let heard = $state(''), result = $state(''), phase = $state<'idle' | 'listening' | 'working'>('idle');
  let typed = $state('');

  async function run(text: string) {
    if (!text.trim()) { phase = 'idle'; return; }
    heard = text; result = ''; phase = 'working';
    try { result = await translate(text, from.code, to.code); speak(result, to.voice); }
    catch { say(t('translateFailed')); }
    phase = 'idle';
  }
  function talk() {
    if (phase !== 'idle') return;
    phase = 'listening';
    listen(from.voice, (words) => void run(words), () => { phase = 'idle'; say(t('dictationFailed')); });
  }
</script>

<div class="box">
  <div class="tr">
    <div class="head">
      <span class="label"><Language size="1.1em" /><span class="name-text">{title || t('w_translator')}</span></span>
      <span class="langs">
        <b>{from.name}</b>
        <button class="swap" aria-label={t('swapLanguages')} onclick={() => { swapped = !swapped; heard = ''; result = ''; }}><Arrows size="1.1em" /></button>
        <b>{to.name}</b>
      </span>
    </div>
    <div class="out">
      {#if phase === 'listening'}<span class="note">{t('listening')}</span>
      {:else if heard}
        <small class="said">{heard}</small>
        {#if phase === 'working'}<span class="note">{t('translating')}</span>
        {:else if result}<button class="result" onclick={() => speak(result, to.voice)}><span>{result}</span><Volume size="1.1em" /></button>{/if}
      {:else}<span class="note">{canListen ? t('translateHint', { lang: from.name }) : t('translateType')}</span>{/if}
    </div>
    <div class="foot">
      {#if canListen}
        <button class="mic" class:on={phase === 'listening'} disabled={phase === 'working'} aria-label={t('dictate')} onclick={talk}><Microphone size="1.5em" /></button>
      {/if}
      <form class="type" onsubmit={(e) => { e.preventDefault(); const x = typed; typed = ''; void run(x); }}>
        <input placeholder={t('translateTypeHint')} maxlength="500" bind:value={typed} />
      </form>
    </div>
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: tr / size; }
  .tr { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex: none; }
  .langs { display: flex; align-items: center; gap: 4px; font-size: .8rem; }
  .langs b { font-weight: 600; }
  .swap.swap { min-height: 0; border: 0; background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); border-radius: var(--pill); padding: 3px 7px; display: flex; }
  .out { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 4px; overflow-y: auto; justify-content: center; }
  .said { color: var(--muted); font-size: .8rem; }
  .result.result { min-height: 0; border: 0; background: none; color: var(--text); font: inherit; text-align: left; padding: 0; display: flex; gap: 8px; align-items: flex-start; }
  .result span { font-size: clamp(1rem, 8cqmin, 1.6rem); font-weight: 600; line-height: 1.2; }
  .result :global(svg) { color: var(--accent); flex: none; margin-top: .2em; }
  .foot { display: flex; gap: 8px; align-items: center; flex: none; }
  .mic.mic { min-height: 0; width: 2.8rem; height: 2.8rem; border-radius: 50%; border: 0; background: var(--accent); color: var(--bg); display: grid; place-items: center; flex: none; }
  .mic.on { background: var(--danger); animation: pulse 1s ease-in-out infinite; }
  @keyframes pulse { 50% { transform: scale(1.08); } }
  .type { flex: 1; min-width: 0; display: flex; }
  .type input { flex: 1; min-width: 0; background: var(--bg); border: 1px solid var(--line); border-radius: var(--pill); padding: 7px 12px; color: var(--text); font: inherit; font-size: .85rem; }
  @container tr (max-height: 9rem) { .said { display: none; } }
  @container tr (max-width: 14rem) { .type { display: none; } .langs { font-size: .7rem; } .name-text { display: none; } }
</style>

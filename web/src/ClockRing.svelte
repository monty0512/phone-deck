<script lang="ts">
  import Bell from '@tabler/icons-svelte/icons/alarm';
  import { onMount } from 'svelte';
  import type { Lang } from '../../shared/types.ts';
  import { clocks } from './clocks.svelte.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { buzz, chime } from './signal.ts';

  /** An alarm or a timer that is due: it is there until someone answers. In the app the phone makes the sound. */
  interface Props { lang: Lang; t: T }
  let { lang, t }: Props = $props();
  const r = $derived(clocks.all.ringing.find((r) => r.kind !== 'match'));
  onMount(() => {
    if (clocks.always) return;
    const sound = () => { chime(true); buzz(); };
    sound();
    const again = setInterval(sound, 1600), enough = setTimeout(() => clearInterval(again), 5 * 60_000);
    return () => { clearInterval(again); clearTimeout(enough); };
  });
</script>

{#if r}
  <Popup firm title={t(r.kind === 'alarm' ? 'ckAlarm' : 'ckTimer')} closeLabel={t('ckDone')} onclose={() => clocks.answer(r.id, false)}>
    <div class="ring">
      <Bell size="2.4rem" />
      <b>{r.name || t(r.kind === 'alarm' ? 'ckAlarm' : 'ckTimeUp')}</b>
      <span>{new Date(r.at).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })}</span>
      <div><button onclick={() => clocks.answer(r.id, true)}>{t('ckMore')}</button><button class="go" onclick={() => clocks.answer(r.id, false)}>{t('ckDone')}</button></div>
    </div>
  </Popup>
{/if}

<style>
  .ring { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding-bottom: 4px; }
  .ring > :global(svg) { color: var(--accent); }
  b { font-size: 1.4rem; font-weight: 600; overflow-wrap: anywhere; } span { color: var(--muted); }
  div div { display: flex; gap: 10px; margin-top: 10px; width: 100%; }
  button { flex: 1; min-height: 52px; border: 0; border-radius: var(--pill); padding: 8px 16px; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .go { background: var(--accent); color: var(--on-accent); }
</style>

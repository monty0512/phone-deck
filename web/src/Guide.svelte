<script lang="ts">
  import Hand from '@tabler/icons-svelte/icons/hand-finger';
  import LockIcon from '@tabler/icons-svelte/icons/lock';
  import Sideways from '@tabler/icons-svelte/icons/arrows-horizontal';
  import Upward from '@tabler/icons-svelte/icons/arrows-vertical';
  import type { T } from './i18n.ts';

  /** How the panel is used, the first time and whenever it is asked for. */
  interface Props { t: T; lock: boolean; onclose: () => void }
  let { t, lock, onclose }: Props = $props();
  const cards = $derived([[Sideways, t('guidePages')], [Upward, t('guideStack')], [Hand, t('guideHold')], ...(lock ? [[LockIcon, t('guideLock')]] : [])] as [typeof Hand, string][]);
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<div class="guide" role="dialog" aria-modal="true" aria-label={t('guideTitle')}>
  <div class="head"><h2>{t('guideTitle')}</h2><button class="skip" onclick={onclose}>{t('guideSkip')}</button></div>
  <div class="cards">{#each cards as [Icon, text]}<div class="card"><span><Icon size="1.9em" /></span><p>{text}</p></div>{/each}</div>
  <button class="start" onclick={onclose}>{t('guideStart')}</button>
</div>

<style>
  .guide { position: fixed; inset: 0; z-index: 50; background: var(--bg); color: var(--text); display: flex; flex-direction: column; gap: 14px; animation: fade .2s ease;
    padding: calc(env(safe-area-inset-top) + 18px) calc(env(safe-area-inset-right) + 22px) calc(env(safe-area-inset-bottom) + 18px) calc(env(safe-area-inset-left) + 22px); }
  .head { display: flex; align-items: center; justify-content: space-between; }
  h2 { margin: 0; font-size: 1.4rem; font-weight: 650; }
  button { border: 0; font: inherit; border-radius: 999px; min-height: 48px; }
  .skip { background: none; color: var(--muted); padding: 0 14px; }
  .start { align-self: center; padding: 0 44px; background: var(--accent); color: var(--on-accent); font-weight: 650; flex: none; }
  .cards { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); grid-auto-flow: column; grid-auto-columns: 1fr; gap: 12px; max-width: 70rem; width: 100%; margin: 0 auto; max-height: 22rem; align-self: center; }
  .card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 14px; text-align: center; background: var(--card); border: 1px solid var(--line); border-radius: max(var(--radius), 18px); overflow: hidden; }
  .card span { width: 4rem; height: 4rem; border-radius: 50%; display: grid; place-items: center; flex: none; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); }
  p { margin: 0; font-size: 1rem; line-height: 1.35; }
  @media (orientation: portrait) {
    .cards { grid-auto-flow: row; grid-template-columns: 1fr; max-height: none; }
    .card { flex-direction: row; justify-content: flex-start; text-align: left; padding: 12px 18px; }
  }
  @keyframes fade { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .guide { animation: none; } }
</style>

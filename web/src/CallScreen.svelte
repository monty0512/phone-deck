<script lang="ts">
  import Bell from '@tabler/icons-svelte/icons/bell-off';
  import Phone from '@tabler/icons-svelte/icons/phone';
  import Screen from '@tabler/icons-svelte/icons/device-desktop';
  import Video from '@tabler/icons-svelte/icons/video';
  import X from '@tabler/icons-svelte/icons/x';
  import Down from '@tabler/icons-svelte/icons/phone-off';
  import { onMount, untrack } from 'svelte';
  import type { Ring } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { buzz } from './signal.ts';
  import { initials } from './teams.ts';
  import { colorFor, gradient } from './tiles.ts';

  /** Someone is calling on the PC: over everything, until it is answered there or here. Where its buttons cannot be pressed from here, it only opens the app. */
  interface Props { ring: Ring; pc: string; t: T; act: <R>(path: string, body: object) => Promise<R | null>; /** This call needs no more screen. */ pass: (id: string) => void }
  let { ring, pc, t, act, pass }: Props = $props();
  // The one it was opened for: by the time of a second touch, or of the PC's answer, it may be over or be another.
  const id = untrack(() => ring.id);
  let hushed = $state(false), busy = $state(''), failed = $state(false);
  onMount(() => {
    buzz();
    const again = setInterval(() => { if (!hushed && !busy) buzz(); }, 2000);
    return () => clearInterval(again);
  });
  async function press(action: 'answer' | 'decline' | 'silence' | 'open') {
    if (busy) return;
    if (action === 'silence') { hushed = true; void act('/api/ring', { id, action }); return; }
    busy = action; failed = false;
    const r = await act<{ ok: boolean; result: string }>('/api/ring', { id, action });
    busy = '';
    // Gone: whoever called gave up, or it was answered on the PC.
    if (r?.ok || r?.result === 'gone') pass(id); else failed = true;
  }
</script>

<div class="calling" role="alertdialog" aria-label={t(ring.video ? 'callVideo' : 'callIn')}>
  <div class="caller">
    <span class="face" class:still={hushed} style:background={gradient(colorFor(ring.who || ring.app))}>{initials(ring.who || ring.app || '?')}</span>
    <div class="words">
      <small>{#if ring.video}<Video size="1.1em" />{:else}<Phone size="1.1em" />{/if}{t(ring.video ? 'callVideo' : 'callIn')}</small>
      <b>{ring.who || t('callSomeone')}</b>
      <span>{[ring.app, pc].filter(Boolean).join(' · ')}</span>
      {#if failed}<p role="status">{t('callFailed')}</p>{:else if !ring.can}<p>{t('callOnPc')}</p>{/if}
    </div>
  </div>
  <div class="acts">
    {#if ring.can}
      <button data-act="decline" class="no" disabled={!!busy} onclick={() => press('decline')}><Down size="1.7em" /><span>{t('callDecline')}</span></button>
      <button data-act="silence" disabled={!!busy || hushed} onclick={() => press('silence')}><Bell size="1.7em" /><span>{t(hushed ? 'callHushed' : 'callSilence')}</span></button>
      <button data-act="answer" class="yes" disabled={!!busy} onclick={() => press('answer')}><Phone size="1.7em" /><span>{t('callAnswer')}</span></button>
    {:else}
      <button data-act="close" onclick={() => pass(id)}><X size="1.7em" /><span>{t('close')}</span></button>
      <button data-act="open" class="yes" disabled={!!busy} onclick={() => press('open')}><Screen size="1.7em" /><span>{t('callOpen')}</span></button>
    {/if}
  </div>
</div>

<style>
  .calling { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: space-evenly; gap: 12px; background: var(--bg); color: var(--text);
    padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
  .caller { display: flex; align-items: center; justify-content: center; gap: 22px; max-width: 100%; min-width: 0; }
  .face { flex: none; width: clamp(5rem, 26vmin, 9rem); aspect-ratio: 1; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: clamp(1.8rem, 10vmin, 3.4rem); font-weight: 600; animation: rings 1.6s ease-out infinite; }
  .still { animation: none; }
  @keyframes rings { from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--ok) 55%, transparent); } to { box-shadow: 0 0 0 26px transparent; } }
  .words { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  small { display: flex; align-items: center; gap: 8px; font-size: 1rem; color: var(--ok); }
  b { font-size: clamp(1.5rem, 8vmin, 2.6rem); font-weight: 600; line-height: 1.1; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .words > span { color: var(--muted); font-size: 1.05rem; } p { margin: 2px 0 0; color: var(--warn); font-size: .92rem; }
  .acts { display: flex; gap: 14px; width: min(40rem, 100%); }
  button { flex: 1 1 0; min-width: 0; min-height: 76px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 0; border-radius: calc(20px * var(--round)); background: color-mix(in srgb, var(--text) 11%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  button:disabled { opacity: .55; }
  .no { background: #d63a3a; color: #fff; } .yes { background: #1f8f4e; color: #fff; }
  @media (orientation: portrait) { .caller { flex-direction: column; text-align: center; } small { justify-content: center; } }
  @media (prefers-reduced-motion: reduce) { .face { animation: none; } }
</style>

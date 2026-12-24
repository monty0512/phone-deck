<script lang="ts">
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import Crop from '@tabler/icons-svelte/icons/crop';
  import Stop from '@tabler/icons-svelte/icons/player-stop';
  import Swap from '@tabler/icons-svelte/icons/switch-horizontal';
  import Maximize from '@tabler/icons-svelte/icons/maximize';
  import { onMount } from 'svelte';
  import { carryView, type View } from './appview.ts';
  import Close from './Close.svelte';
  import { following } from './following.svelte.ts';
  import type { T } from './i18n.ts';
  import LiveView from './LiveView.svelte';

  /** The app on the whole screen, with nothing else: a touch shows what can be done and hides it again. */
  interface Props { id: string; name: string; view: View | null; box: number; t: T; front: () => void; stop: () => void; onstate: (s: string) => void; zone: () => void; change: () => void; onclose: () => void }
  let { id, name, view, box, t, front, stop, onstate, zone, change, onclose }: Props = $props();
  let bar = $state(true), status = $state(''), mine = $state.raw<View | null>(null), placed = false, root = $state<HTMLElement>();
  /** The same piece the widget has, in the shape of this screen. Moving it here does not change the widget. */
  function begin(app: number, here: number) { if (placed) return; placed = true; if (view) mine = carryView(view, app, box, here); }
  onMount(() => {
    following.full = true;
    const hide = setTimeout(() => (bar = false), 3500);
    return () => { following.full = false; clearTimeout(hide); };
  });
  function portal(node: HTMLElement) { document.body.append(node); return { destroy: () => node.remove() }; }
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && [...document.querySelectorAll('body > .back, body > .whole')].at(-1) === root) onclose(); };
</script>

<svelte:window onkeydown={key} />
<div class="whole" use:portal bind:this={root} role="dialog" aria-modal="true" aria-label={name}>
  <LiveView {id} view={mine} fast label={name} onview={(v) => (mine = v)} ontap={() => (bar = !bar)} onstate={(s) => { status = s; onstate(s); if (s === 'min' || s === 'gone') bar = true; }} onshape={begin} />
  {#if status === 'min' || status === 'gone' || status === 'failed'}<p>{t(status === 'min' ? 'appMin' : status === 'gone' ? 'appClosed' : 'appFailed')}</p>{/if}
  <div class="bar" class:off={!bar} inert={!bar}>
    <b>{name}</b>
    {#if mine}<button aria-label={t('appAll')} onclick={() => (mine = null)}><Maximize size="1.2em" /><span>{t('appAll')}</span></button>{/if}
    <button aria-label={t('appZone')} onclick={zone}><Crop size="1.2em" /><span>{t('appZone')}</span></button>
    <button aria-label={t('appChange')} onclick={change}><Swap size="1.2em" /><span>{t('appChange')}</span></button>
    <button aria-label={t('appFront')} onclick={front}><AppWindow size="1.2em" /><span>{t('appFront')}</span></button>
    <button class="stop" aria-label={t('appStop')} onclick={stop}><Stop size="1.2em" /><span>{t('appStop')}</span></button>
    <Close label={t('close')} onclick={onclose} />
  </div>
</div>

<style>
  .whole { position: fixed; inset: 0; z-index: 34; background: #000; color: #fff; --text: #fff; --muted: #c9d1dd; font-family: inherit; }
  .bar { position: absolute; top: 0; left: 0; right: 0; display: flex; align-items: center; gap: 8px; background: rgb(12 14 20 / .88);
    padding: calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 12px) 8px calc(env(safe-area-inset-left) + 16px); transition: opacity .18s; }
  .bar.off { opacity: 0; pointer-events: none; }
  b { flex: 1; min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar button:not(:global(.close)) { flex: none; min-height: 44px; min-width: 44px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 6px 14px; border: 0; border-radius: var(--pill); background: rgb(255 255 255 / .16); color: #fff; font: inherit; font-size: .92rem; font-weight: 600; }
  p { position: absolute; left: 50%; top: 50%; translate: -50% -50%; margin: 0; padding: 12px 20px; border-radius: 14px; background: rgb(12 14 20 / .88); text-align: center; }
  @media (max-width: 60rem) { .bar button:not(.stop) span { display: none; } }
  @media (max-width: 30rem) { .bar .stop span { display: none; } }
  @media (prefers-reduced-motion: reduce) { .bar { transition: none; } }
</style>

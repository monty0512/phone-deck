<script lang="ts">
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import Crop from '@tabler/icons-svelte/icons/crop';
  import Pin from '@tabler/icons-svelte/icons/pin-filled';
  import Play from '@tabler/icons-svelte/icons/player-play';
  import Stop from '@tabler/icons-svelte/icons/player-stop';
  import { onMount } from 'svelte';
  import type { WindowInfo } from '../../shared/desk.ts';
  import type { Placed } from '../../shared/layout.ts';
  import { api } from './api.ts';
  import AppFull from './AppFull.svelte';
  import AppPick from './AppPick.svelte';
  import AppZone from './AppZone.svelte';
  import { appOf, findWindow, keep, keptOf, sourceOf, type View } from './appview.ts';
  import type { T } from './i18n.ts';
  import type { Live } from './live.svelte.ts';
  import LiveView from './LiveView.svelte';
  import { tap } from './signal.ts';

  /** The window that was pinned, or a piece of it, always in sight: like a small second screen. */
  interface Props { w: Placed; live: Live; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; /** Back to all the windows. */ unpin: () => void; /** Another program is followed. */ change: (source: string) => void }
  let { w, live, t, act, say, unpin, change }: Props = $props();

  const source = $derived(w.source), name = $derived(w.title || appOf(source).name || t('windows'));
  const windows = $derived(/windows/i.test(live.snap?.os ?? 'windows'));
  let win = $state.raw<WindowInfo | null>(null), how = $state('loading'), open = $state<'' | 'pick' | 'zone' | 'full'>('');
  let view = $state.raw<View | null>(null), shape = $state({ app: 16 / 9, box: 16 / 9 });
  let root = $state<HTMLElement>(), inert = $state(false), stopped = $state(false);

  let loaded = '';
  $effect(() => { if (source === loaded) return; loaded = source; { const was = keptOf(w.id, source); view = was.view ?? null; stopped = !!was.stopped; } win = null; how = 'loading'; void find(); });

  async function find() {
    if (!source || !windows || stopped || document.hidden) return;
    const r = await api<{ list: WindowInfo[] | null }>('GET', '/api/windows').catch(() => null);
    if (!r) return;
    const got = findWindow(r.list ?? [], source, win ?? keptOf(w.id, source));
    if (!got) { how = 'gone'; return; }
    // Only what the picture itself does not say.
    if (got.id !== win?.id) how = 'loading';
    win = got;
    remember();
  }
  const remember = () => { if (!inert && source) keep(w.id, { id: win?.id, title: win?.title, source, view, box: shape.box, stopped }); };
  // Closed on the PC, or not found yet: it is looked for until it is there again.
  onMount(() => {
    inert = !!root?.closest('[inert]');
    const timer = setInterval(() => { if (!win || how === 'gone') void find(); }, 4000);
    return () => clearInterval(timer);
  });
  /** Nothing is asked of the PC until it is wanted again, also after closing the panel. */
  function stop() { tap(); open = ''; stopped = true; remember(); }
  function see() { tap(); stopped = false; how = 'loading'; remember(); void find(); }

  function pick(x: WindowInfo) {
    const next = sourceOf(x), same = next === source;
    keep(w.id, { id: x.id, title: x.title, source: next, view: null });
    stopped = false;
    if (same) { win = x; view = null; how = 'loading'; }
    open = 'zone';
    if (!same) change(next);
  }
  async function front() {
    if (!win) return;
    const r = await act<{ ok: boolean }>('/api/windows', { id: win.id, action: how === 'min' ? 'restore' : 'focus' });
    if (r) say(r.ok ? `✓ ${name}` : t('windowGone'));
  }
  const seen = (v: View | null) => { view = v; remember(); };
  const message = $derived(!windows || how === 'only-windows' ? t('appOnlyWindows') : how === 'gone' ? t('appClosed') : how === 'min' ? t('appMin') : how === 'failed' ? t('appFailed') : '');
</script>

<div class="follow" bind:this={root}>
  <span class="label">{#if win && how === 'ok' && !stopped}<i class="on"></i>{:else}<AppWindow size="1.1em" />{/if}<b>{name}</b>{#if win && how === 'ok' && !stopped}<small>{t('appLive')}</small>{/if}
    <span class="acts">
      {#if win && how === 'ok' && !stopped}<button class="crop" aria-label={t('appZone')} title={t('appZone')} onclick={() => (open = 'zone')}><Crop size="1.2em" /></button><button class="stop" aria-label={t('appStop')} title={t('appStop')} onclick={stop}><Stop size="1.2em" /></button>{/if}
      <button class="pin" aria-pressed="true" aria-label={t('winUnpin')} title={t('winUnpin')} onclick={unpin}><Pin size="1.2em" /></button>
    </span>
  </span>
  {#if stopped}
    <div class="place off">
      <small>{t('appStopped')}</small>
      <button class="see" aria-label={t('appSee')} onclick={see}><Play size="1.2em" /><span>{t('appSee')}</span></button>
      <button class="other" onclick={() => (open = 'pick')}>{t('appChange')}</button>
    </div>
  {:else}
    <div class="place">
      {#if win}<LiveView id={win.id} {view} still={inert} label={name} onview={seen} ontap={() => (open = 'full')} onstate={(s) => (how = s)} onshape={(app, box) => (shape = { app, box })} />{/if}
      {#if message}<button class="note" class:over={!!win} onclick={() => (open = how === 'gone' ? 'pick' : 'full')}><AppWindow size="1.3em" /><span>{message}</span></button>{/if}
    </div>
  {/if}
</div>

{#if open === 'pick'}<AppPick {t} {pick} onclose={() => (open = '')} />{/if}
{#if open === 'zone' && win}<AppZone id={win.id} {name} {view} box={shape.box} {t} done={(v) => { seen(v); open = ''; }} onclose={() => (open = '')} />{/if}
{#if open === 'full' && win}<AppFull id={win.id} {name} {view} box={shape.box} {t} {say} {front} pinned pin={() => { open = ''; unpin(); }} onstate={(s) => (how = s)} zone={() => (open = 'zone')} onclose={() => (open = '')} />{/if}

<style>
  .follow { flex: 1; min-height: 0; height: 100%; display: flex; flex-direction: column; gap: 6px; }
  .label { flex: none; display: flex; align-items: center; gap: 6px; min-width: 0; }
  .label b { font-weight: inherit; flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .label :global(svg) { flex: none; }
  .on { flex: none; width: .55em; height: .55em; margin: 0 2px; border-radius: 50%; background: var(--danger); }
  .label small { flex: none; }
  .acts { flex: none; margin-left: auto; display: flex; gap: 6px; }
  .acts.acts button { position: relative; width: 38px; height: 38px; min-height: 0; padding: 0; display: grid; place-items: center; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); }
  .acts button::after { content: ''; position: absolute; inset: -4px -3px; }
  .acts.acts .pin { background: color-mix(in srgb, var(--accent) 28%, transparent); color: var(--accent); }
  .off { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 6px; }
  .off small { color: var(--muted); }
  .off button { max-width: 100%; border: 0; font: inherit; }
  .see { flex: none; min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 6px 18px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent, #fff); font-weight: 600; }
  .see span, .other { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .other { flex: none; min-height: 36px; padding: 4px 12px; background: none; color: var(--muted); }
  @container cell (max-height: 11rem) { .off small, .other { display: none; } }
  @container cell (max-width: 9rem) { .off small, .other, .see span { display: none; } .off.off { padding: 0; } .see.see { width: 100%; height: 100%; min-height: 0; padding: 0; border-radius: 0; background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--text); } }
  @container cell (max-height: 5rem) { .off.off { padding: 0; } .see.see { min-height: 0; height: 100%; width: 100%; border-radius: 0; } }
  .place { position: relative; flex: 1; min-height: 0; border-radius: calc(10px * var(--round)); overflow: hidden; background: color-mix(in srgb, var(--text) 6%, transparent); }
  .note { border: 0; font: inherit; color: var(--muted); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; line-height: 1.2; padding: 6px; overflow: hidden; }
  .note { position: absolute; inset: 0; width: 100%; background: none; }
  .note.over { background: color-mix(in srgb, var(--bg) 62%, transparent); color: var(--text); }
  /* With little room, the app itself is what matters. */
  @container cell (max-height: 11rem) { .label { display: none; } }
  @container cell (max-width: 15rem) { .label small, .crop, .stop { display: none !important; } .acts.acts button { width: 34px; height: 34px; } }
  @container cell (max-width: 8rem) { .label b, .label > :global(svg), .label .on { display: none; } .acts.acts { margin: 0 auto; } .note { font-size: .74rem; gap: 3px; padding: 3px; } }
  @container cell (max-height: 5rem) { .note { flex-direction: row; font-size: .8rem; } }
  @container cell (max-width: 8rem) and (max-height: 5rem) { .note span { position: absolute; clip-path: inset(50%); } }
</style>

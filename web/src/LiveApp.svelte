<script lang="ts">
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import Crop from '@tabler/icons-svelte/icons/crop';
  import { onMount } from 'svelte';
  import type { WindowInfo } from '../../shared/desk.ts';
  import type { Placed } from '../../shared/layout.ts';
  import { api } from './api.ts';
  import AppFull from './AppFull.svelte';
  import AppPick from './AppPick.svelte';
  import AppZone from './AppZone.svelte';
  import { appOf, findWindow, keep, keptOf, sourceOf, type View } from './appview.ts';
  import { everyWidget, savePages } from './edits.ts';
  import type { T } from './i18n.ts';
  import type { Live } from './live.svelte.ts';
  import LiveView from './LiveView.svelte';

  /** An app of the PC, or a piece of it, always in sight: like a small second screen. */
  interface Props { w: Placed; live: Live; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { w, live, t, act, say }: Props = $props();

  // Chosen just now, before the design comes back with it.
  let picked = $state('');
  const source = $derived(picked || w.source), name = $derived(w.title || appOf(source).name || t('w_app'));
  const windows = $derived(/windows/i.test(live.snap?.os ?? 'windows'));
  let win = $state.raw<WindowInfo | null>(null), how = $state('loading'), open = $state<'' | 'pick' | 'zone' | 'full'>('');
  let view = $state.raw<View | null>(null), shape = $state({ app: 16 / 9, box: 16 / 9 });
  let root = $state<HTMLElement>(), inert = $state(false);

  let loaded = '';
  $effect(() => { if (source === loaded) return; loaded = source; view = keptOf(w.id, source).view ?? null; win = null; how = 'loading'; void find(); });
  $effect(() => { if (picked && w.source === picked) picked = ''; });

  async function find() {
    if (!source || !windows || document.hidden) return;
    const r = await api<{ list: WindowInfo[] | null }>('GET', '/api/windows').catch(() => null);
    if (!r) return;
    const got = findWindow(r.list ?? [], source, win ?? keptOf(w.id, source));
    if (!got) { how = 'gone'; return; }
    // Only what the picture itself does not say.
    if (got.id !== win?.id) how = 'loading';
    win = got;
    remember();
  }
  const remember = () => { if (!inert && source) keep(w.id, { id: win?.id, title: win?.title, source, view, box: shape.box }); };
  // Closed on the PC, or not found yet: it is looked for until it is there again.
  onMount(() => {
    inert = !!root?.closest('[inert]');
    const timer = setInterval(() => { if (!win || how === 'gone') void find(); }, 4000);
    return () => clearInterval(timer);
  });

  async function pick(x: WindowInfo) {
    const next = sourceOf(x), same = next === source;
    keep(w.id, { id: x.id, title: x.title, source: next, view: null });
    picked = next;
    if (same) { win = x; view = null; how = 'loading'; }
    open = 'zone';
    if (!same && !(await savePages(everyWidget(live.kept, (p) => (p.id === w.id ? { ...p, source: next } : p))))) say(t('actionFailed'));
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
  <span class="label"><AppWindow size="1.1em" /><b>{name}</b>
    {#if win && how === 'ok'}<i class="on" aria-label={t('appLive')}></i><button class="crop" aria-label={t('appZone')} onclick={() => (open = 'zone')}><Crop size="1.1em" /></button>{/if}
  </span>
  {#if !source || live.sample}
    <button class="ask" disabled={!!live.sample} onclick={() => (open = 'pick')}><AppWindow size="1.6em" /><span>{t(!windows ? 'appOnlyWindows' : 'appChoose')}</span></button>
  {:else}
    <div class="place">
      {#if win}<LiveView id={win.id} {view} still={inert} label={name} onview={seen} ontap={() => (open = 'full')} onstate={(s) => (how = s)} onshape={(app, box) => (shape = { app, box })} />{/if}
      {#if message}<button class="note" class:over={!!win} onclick={() => (open = how === 'gone' ? 'pick' : 'full')}><AppWindow size="1.3em" /><span>{message}</span></button>{/if}
    </div>
  {/if}
</div>

{#if open === 'pick'}<AppPick {t} {pick} onclose={() => (open = '')} />{/if}
{#if open === 'zone' && win}<AppZone id={win.id} {name} {view} box={shape.box} {t} done={(v) => { seen(v); open = ''; }} onclose={() => (open = '')} />{/if}
{#if open === 'full' && win}<AppFull id={win.id} {name} {view} box={shape.box} {t} {front} onstate={(s) => (how = s)} zone={() => (open = 'zone')} change={() => (open = 'pick')} onclose={() => (open = '')} />{/if}

<style>
  .follow { flex: 1; min-height: 0; height: 100%; display: flex; flex-direction: column; gap: 6px; }
  .label { flex: none; display: flex; align-items: center; gap: 6px; min-width: 0; }
  .label b { font-weight: inherit; flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .label :global(svg) { flex: none; }
  .on { flex: none; width: .5em; height: .5em; border-radius: 50%; background: var(--ok); }
  .crop.crop { margin: -10px -8px -10px auto; flex: none; width: 44px; height: 36px; min-height: 0; padding: 0; display: grid; place-items: center; border: 0; background: none; color: var(--muted); }
  .place { position: relative; flex: 1; min-height: 0; border-radius: calc(10px * var(--round)); overflow: hidden; background: color-mix(in srgb, var(--text) 6%, transparent); }
  .ask, .note { border: 0; font: inherit; color: var(--muted); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; line-height: 1.2; padding: 6px; overflow: hidden; }
  .ask { flex: 1; min-height: 0; border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--text); font-weight: 600; }
  .note { position: absolute; inset: 0; width: 100%; background: none; }
  .note.over { background: color-mix(in srgb, var(--bg) 62%, transparent); color: var(--text); }
  /* With little room, the app itself is what matters. */
  @container cell (max-height: 11rem) { .label { display: none; } }
  @container cell (max-width: 7rem) { .crop.crop { display: none; } }
  @container cell (max-width: 8rem) { .ask, .note { font-size: .74rem; gap: 3px; padding: 3px; } }
  @container cell (max-height: 5rem) { .ask, .note { flex-direction: row; font-size: .8rem; } }
  @container cell (max-width: 8rem) and (max-height: 5rem) { .ask span, .note span { position: absolute; clip-path: inset(50%); } }
</style>

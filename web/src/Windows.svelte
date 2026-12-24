<script lang="ts">
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import Minus from '@tabler/icons-svelte/icons/minus';
  import Maximize from '@tabler/icons-svelte/icons/maximize';
  import Minimize from '@tabler/icons-svelte/icons/arrows-minimize';
  import Swap from '@tabler/icons-svelte/icons/arrows-exchange';
  import X from '@tabler/icons-svelte/icons/x';
  import World from '@tabler/icons-svelte/icons/world';
  import { onMount } from 'svelte';
  import type { BrowserTab, WindowAction, WindowInfo } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import { whileSeen } from './seen.ts';
  import { colorFor, gradient } from './tiles.ts';
  import MacPermission from './MacPermission.svelte';
  import './desk.css';

  interface Props { title: string; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, t, act, say }: Props = $props();

  let list = $state.raw<WindowInfo[] | null | undefined>(undefined);
  /** A Mac that has not let itself be controlled yet. */
  let denied = $state(false);
  /** Its windows are seen, but not what is in them. */
  let blind = $state(false);
  const missing = $derived(denied ? 'access' : blind && list?.some((w) => !w.min) ? 'screen' : null);
  let center = $state(0);
  let tabs = $state.raw<BrowserTab[] | null>(null);
  let shots = $state<Record<string, string>>({});
  let root = $state<HTMLElement>();
  let track = $state<HTMLElement>();
  let frame = 0;

  const win = $derived(list?.[Math.min(center, (list?.length ?? 1) - 1)] ?? null);
  const screens = $derived([...new Set((list ?? []).map((w) => w.screen))].sort());

  async function load() {
    try { const r = await api<{ list: WindowInfo[] | null; problem?: string | null; noPictures?: boolean }>('GET', '/api/windows'); list = r.list; denied = r.problem === 'access'; blind = r.noPictures === true; } catch { return; }
    requestAnimationFrame(shape);
    void refreshShots();
    if (win && tabsFor !== win.id) void loadTabs();
  }

  /** Pictures of the window in the middle and its neighbours, loaded before they are shown so nothing flickers. */
  async function refreshShots() {
    if (!list) return;
    for (const w of list.slice(Math.max(0, center - 1), center + 2)) {
      if (w.min) { delete shots[w.id]; continue; }
      const url = `/api/windows/thumb?id=${w.id}&w=480&t=${Date.now()}`;
      const img = new Image();
      img.onload = () => { shots[w.id] = url; };
      img.onerror = () => { delete shots[w.id]; };
      img.src = url;
    }
  }
  onMount(() => whileSeen(root!, load, 4000));

  /** As on an iPhone: the card in the middle is full size, the ones beside it smaller and dimmer. */
  function shape() {
    frame = 0;
    if (!track) return;
    const box = track.getBoundingClientRect(), mid = box.left + box.width / 2;
    let best = 0, bestD = Infinity;
    track.querySelectorAll<HTMLElement>('.card').forEach((c, i) => {
      const r = c.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid), k = Math.min(1, d / (box.width * 0.6));
      c.style.transform = `scale(${(1 - k * 0.2).toFixed(3)})`;
      c.style.opacity = (1 - k * 0.5).toFixed(2);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best !== center) { center = best; tabs = null; void loadTabs(); void refreshShots(); }
  }
  const scrolled = () => { if (!frame) frame = requestAnimationFrame(shape); };

  let tabsFor = '';
  async function loadTabs() {
    const w = win;
    if (!w) return;
    tabsFor = w.id;
    const r = await api<{ list: BrowserTab[] | null }>('GET', `/api/windows/tabs?id=${w.id}`).catch(() => null);
    if (tabsFor === w.id) tabs = r?.list ?? null;
  }

  function tap(w: WindowInfo, i: number) {
    if (i !== center) { (track?.querySelectorAll('.card')[i] as HTMLElement)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); return; }
    void run(w.min ? 'restore' : 'focus');
  }
  async function run(action: WindowAction) {
    const w = win;
    if (!w) return;
    const r = await act<{ ok: boolean }>('/api/windows', { id: w.id, action });
    if (r && !r.ok) say(t(denied ? 'macAccess' : 'windowGone'));
    else if (r && action === 'focus') say(`✓ ${w.app}`);
    setTimeout(load, 450);
  }
  async function tab(x: BrowserTab, action: 'select' | 'close') {
    const w = win;
    if (!w) return;
    const r = await act<{ ok: boolean }>('/api/windows/tabs', { id: w.id, i: x.i, name: x.name, action });
    if (r && !r.ok) say(t('tabGone'));
    if (action === 'select' && r?.ok) void act('/api/windows', { id: w.id, action: 'focus' });
    setTimeout(() => { void loadTabs(); void refreshShots(); }, 400);
  }
</script>

<div class="desk" bind:this={root}>
  <span class="label">
    <AppWindow size="1.1em" />{title || t('windows')}
    {#if missing}<span class="mark"><MacPermission what={missing} {t} small /></span>{/if}
    {#if list?.length}<span class="small count">{t('nOfM', { n: String(center + 1), m: String(list.length) })}</span>{/if}
  </span>
  {#if list === undefined}<span class="note">{t('loading')}</span>
  {:else if list === null}<span class="note">{t('windowsOnly')}</span>
  {:else if !list.length}<span class="note">{t('noOpenApps')}</span>
  {:else}
    {#if missing}<div class="told"><MacPermission what={missing} {t} /></div>{/if}
    <div class="body">
      <div class="main">
        <div class="track" bind:this={track} onscroll={scrolled}>
          <span class="space" aria-hidden="true"></span>
          {#each list as w, i (w.id)}
            <button class="card" class:center={i === center} onclick={() => tap(w, i)} aria-label="{w.app}: {w.title}">
              <span class="head">
                {#if w.icon}<img class="icon" src="/api/task-icon?v={w.icon}" alt="" />{:else}<span class="icon letter" style:background={gradient(colorFor(w.app))}>{w.app.slice(0, 1)}</span>{/if}
                <b>{w.app}</b>
              </span>
              <span class="shot" class:front={w.front}>
                {#if shots[w.id] && !w.min}<img src={shots[w.id]} alt="" />
                {:else if w.icon}<img class="big" src="/api/task-icon?v={w.icon}" alt="" />
                {:else}<span class="big letter" style:background={gradient(colorFor(w.app))}>{w.app.slice(0, 1)}</span>{/if}
                {#if w.min}<span class="badge">{t('minimized')}</span>{:else if w.front}<span class="badge on">{t('inFront')}</span>{/if}
              </span>
            </button>
          {/each}
          <span class="space" aria-hidden="true"></span>
        </div>
        {#if tabs?.length}
          <div class="tabs" aria-label={t('tabs')}>
            {#each tabs as x (x.i + x.name)}
              <span class="tab" class:on={x.selected}>
                <button class="name" onclick={() => tab(x, 'select')}><World size="1em" />{x.name}</button>
                <button class="shut" aria-label="{t('close')}: {x.name}" onclick={() => tab(x, 'close')}><X size="1em" /></button>
              </span>
            {/each}
          </div>
        {/if}
      </div>
      {#if win}
        <div class="actions">
          <button onclick={() => run('min')}><Minus size="1.3em" />{t('win_min')}</button>
          {#if win.max}<button onclick={() => run('restore')}><Minimize size="1.3em" />{t('win_restore')}</button>
          {:else}<button onclick={() => run('max')}><Maximize size="1.3em" />{t('win_max')}</button>{/if}
          {#if screens.length > 1}<button onclick={() => run('next')}><Swap size="1.3em" />{t('win_next')}</button>{/if}
          <button class="danger" onclick={() => run('close')}><X size="1.3em" />{t('close')}</button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .count { margin-left: auto; }
  /* A line of its own where there is room; otherwise a mark beside the title. */
  .mark { display: none; }
  @container cell (max-height: 15rem) or (max-width: 24rem) { .told { display: none; } .mark { display: block; } }
  /* The windows and their tabs, and the buttons for the one in the middle: one above the other, or side by side
     when the widget is wide (a phone held sideways). Everything takes the size the widget has. */
  .body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
  .main { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  /* A card's size comes from the widget alone, never from the picture, icon or name inside it: a window without a
     picture (minimized, or a Mac that does not let its screen be seen) takes the same room as the others. */
  .track { flex: 1; min-height: 7rem; container-type: size; --head: calc(1.5rem + 6px); display: flex; align-items: stretch; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; touch-action: pan-x pan-y; }
  .track::-webkit-scrollbar { display: none; }
  .space { flex: 0 0 12%; }
  .card { flex: 0 0 auto; box-sizing: border-box; height: 100%; width: min(76cqw, (100cqh - var(--head)) * 16 / 9 + 8px); scroll-snap-align: center; background: none; border: 0; padding: 0 4px; display: flex; flex-direction: column; gap: 6px; color: var(--text); min-width: 0;
    transform-origin: center; will-change: transform, opacity; transition: transform .08s linear, opacity .08s linear; }
  .head { display: flex; align-items: center; gap: 8px; min-width: 0; height: 1.5rem; padding-left: 2px; flex: none; }
  .head b { font-size: .95rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .icon { width: 1.5rem; height: 1.5rem; border-radius: var(--icon); flex: none; }
  .letter { display: grid; place-items: center; color: #fff; font-weight: 700; }
  .shot { position: relative; flex: 1; min-height: 0; width: 100%; box-sizing: border-box; container-type: size; border-radius: calc(14px * var(--round)); overflow: hidden; border: 1px solid var(--line);
    background: color-mix(in srgb, var(--text) 6%, transparent); box-shadow: 0 8px 24px rgb(0 0 0 / .3); }
  .shot.front { border: 2px solid var(--accent); }
  .shot > img:not(.big) { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; animation: shot-in .25s ease; }
  @keyframes shot-in { from { opacity: .4; } }
  .big { --big: min(50cqh, 45cqw, 7rem); position: absolute; left: calc(50% - var(--big) / 2); top: calc(50% - var(--big) / 2); width: var(--big); height: var(--big); object-fit: contain; border-radius: var(--icon); font-size: calc(var(--big) / 2); }
  .badge { position: absolute; left: 8px; bottom: 8px; font-size: .72rem; padding: 2px 8px; border-radius: var(--pill); background: rgb(0 0 0 / .6); color: #fff; }
  .badge.on { background: var(--accent); }
  .tabs { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; flex: none; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab { flex: none; display: flex; align-items: center; max-width: 13rem; border: 1px solid var(--line); border-radius: var(--pill); }
  .tab.on { border-color: var(--accent); color: var(--accent); }
  .tab button { background: none; border: 0; color: inherit; display: flex; align-items: center; gap: 6px; min-height: 38px; font-size: .85rem; }
  .tab .name { padding: 0 4px 0 12px; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; display: block; }
  .tab .name :global(svg) { vertical-align: -2px; margin-right: 4px; }
  .tab .shut { padding: 0 10px 0 4px; color: var(--muted); }
  .actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(4.6rem, 1fr)); gap: 8px; flex: none; }
  .actions button { border: 1px solid var(--line); border-radius: calc(14px * var(--round)); background: none; color: var(--text); padding: 6px 4px; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 3px; font-size: .82rem; min-height: 3.2rem; min-width: 0; }
  .actions button:active { background: color-mix(in srgb, var(--text) 10%, transparent); }
  .actions .danger { color: var(--danger); }
  /* Wide: buttons in a column at the right, as tall as the widget. */
  @container cell (min-aspect-ratio: 5 / 4) {
    .body { flex-direction: row; }
    .actions { width: clamp(7rem, 30%, 11rem); grid-template-columns: 1fr; grid-auto-rows: minmax(0, 1fr); }
    .actions button { flex-direction: row; gap: 8px; min-height: 0; justify-content: flex-start; padding: 0 12px; }
  }
  /* Wide and short: the buttons two by two, so each stays big enough to tap. */
  @container cell (min-aspect-ratio: 5 / 4) and (max-height: 13rem) {
    .actions { width: clamp(9rem, 34%, 15rem); grid-template-columns: 1fr 1fr; }
    .actions button { flex-direction: column; gap: 2px; justify-content: center; padding: 2px; font-size: .75rem; }
    /* Three buttons: the last one takes the whole second row. */
    .actions button:last-child:nth-child(odd) { grid-column: 1 / -1; }
    .head { display: none; }
    .track { min-height: 0; --head: 0px; }
  }
  /* One column: the buttons are their signs alone; one row as well, the window's own name and icon give way. */
  @container cell (max-width: 13rem) {
    .count { display: none; }
    .actions { grid-template-columns: repeat(auto-fit, minmax(0, 1fr)) !important; display: flex; gap: 6px; }
    .actions button { flex: 1; min-height: 44px; font-size: 0; padding: 0; border-radius: calc(12px * var(--round)); }
    .actions button :global(svg) { width: 22px; height: 22px; }
    .card { width: 86cqw; }
  }
  @container cell (max-width: 13rem) and (max-height: 11rem) { .track { min-height: 0; } .shot { display: none; } .card { justify-content: center; } .label { display: none; } }
  @media (prefers-reduced-motion: reduce) { .card { transition: none; } .shot > img { animation: none; } }
</style>

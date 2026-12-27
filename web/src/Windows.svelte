<script lang="ts">
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import Pin from '@tabler/icons-svelte/icons/pin';
  import Minus from '@tabler/icons-svelte/icons/minus';
  import Maximize from '@tabler/icons-svelte/icons/maximize';
  import Minimize from '@tabler/icons-svelte/icons/arrows-minimize';
  import Swap from '@tabler/icons-svelte/icons/arrows-exchange';
  import X from '@tabler/icons-svelte/icons/x';
  import World from '@tabler/icons-svelte/icons/world';
  import type { BrowserTab, WindowAction, WindowInfo } from '../../shared/desk.ts';
  import type { Placed } from '../../shared/layout.ts';
  import { api } from './api.ts';
  import AppFull from './AppFull.svelte';
  import AppZone from './AppZone.svelte';
  import { keep, sourceOf, type View } from './appview.ts';
  import { everyWidget, savePages } from './edits.ts';
  import type { Live } from './live.svelte.ts';
  import LiveApp from './LiveApp.svelte';
  import type { T } from './i18n.ts';
  import { whileSeen } from './seen.ts';
  import { colorFor, gradient } from './tiles.ts';
  import MacPermission from './MacPermission.svelte';
  import './desk.css';

  /**
   * The open windows of the PC, one after another. On Windows a touch opens the one in the middle live, on the whole screen, and the pin
   * keeps it live in the widget itself; elsewhere a touch brings it to the front.
   */
  interface Props { w: Placed; live: Live; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { w: widget, live, t, act, say }: Props = $props();

  const sees = $derived(/windows/i.test(live.snap?.os ?? 'windows'));
  // Chosen just now, before the design comes back with it.
  let chosen = $state<string | null>(null);
  const pinned = $derived(chosen ?? widget.source);
  $effect(() => { if (chosen !== null && widget.source === chosen) chosen = null; });
  async function follow(source: string) {
    chosen = source;
    if (!(await savePages(everyWidget(live.kept, (p) => (p.id === widget.id ? { ...p, source } : p))))) { chosen = null; say(t('actionFailed')); }
  }
  /** The one seen on the whole screen, and what part of it. */
  let open = $state.raw<{ id: string; name: string; zone?: boolean } | null>(null), shape = $state({ app: 16 / 9, box: 16 / 9 });
  function pin(id: string, view: View | null = null) {
    const x = list?.find((y) => y.id === id);
    if (!x) return;
    keep(widget.id, { id: x.id, title: x.title, source: sourceOf(x), view, box: shape.box });
    open = null;
    void follow(sourceOf(x));
  }

  let list = $state.raw<WindowInfo[] | null | undefined>(undefined);
  /** A Mac that has not let itself be controlled yet. */
  let denied = $state(false);
  /** Its windows are seen, but not what is in them. */
  let blind = $state(false);
  const missing = $derived(sees ? null : denied ? 'access' : blind && list?.some((w) => !w.min) ? 'screen' : null);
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
    requestAnimationFrame(turn);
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
  $effect(() => { if (root) return whileSeen(root, load, 4000); });

  /** As on an iPhone: the card in the middle is full size, the ones beside it smaller and dimmer. */
  function turn() {
    frame = 0;
    if (!track) return;
    const box = track.getBoundingClientRect();
    let best = 0, bestD = Infinity;
    track.querySelectorAll<HTMLElement>('.card').forEach((c, i) => {
      const at = c.offsetLeft - track!.offsetLeft - track!.scrollLeft + c.offsetWidth / 2 - box.width / 2, d = Math.abs(at), k = Math.min(1, d / (box.width * 0.6));
      c.style.transform = `translateX(${(k * (at < 0 ? 16 : -16)).toFixed(1)}%) scale(${(1 - k * 0.2).toFixed(3)})`;
      c.style.opacity = (1 - k * 0.5).toFixed(2);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best !== center) { center = best; tabs = null; void loadTabs(); void refreshShots(); }
  }
  const scrolled = () => { if (!frame) frame = requestAnimationFrame(turn); };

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
    if (!sees) { void run(w.min ? 'restore' : 'focus'); return; }
    if (w.min) void run('restore');
    open = { id: w.id, name: w.app };
  }
  async function run(action: WindowAction) {
    const w = win;
    if (!w) return;
    const r = await act<{ ok: boolean }>('/api/windows', { id: open?.id ?? w.id, action });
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

{#if pinned && sees}<LiveApp w={{ ...widget, source: pinned }} {live} {t} {act} {say} unpin={() => void follow('')} change={(s) => void follow(s)} />
{:else}
<div class="desk windows" bind:this={root}>
  <span class="label top">
    {#if win?.icon}<img class="icon" src="/api/task-icon?v={win.icon}" alt="" />{:else if win}<span class="icon letter" style:background={gradient(colorFor(win.app))}>{win.app.slice(0, 1)}</span>{:else}<AppWindow size="1.1em" />{/if}
    <b>{widget.title || win?.app || t('windows')}</b>
    {#if missing}<span class="mark"><MacPermission what={missing} {t} small /></span>{/if}
    {#if list?.length}<span class="small count">{t('nOfM', { n: String(center + 1), m: String(list.length) })}</span>{/if}
    {#if win}<span class="acts">
      {#if sees}<button class="pin" aria-label={t('winPin')} title={t('winPin')} onclick={() => pin(win.id)}><Pin size="1.2em" /></button>{/if}
      <button class="less" aria-label={t('win_min')} title={t('win_min')} onclick={() => run('min')}><Minus size="1.2em" /></button>
      {#if win.max}<button class="less" aria-label={t('win_restore')} title={t('win_restore')} onclick={() => run('restore')}><Minimize size="1.2em" /></button>
      {:else}<button class="less" aria-label={t('win_max')} title={t('win_max')} onclick={() => run('max')}><Maximize size="1.2em" /></button>{/if}
      {#if screens.length > 1}<button class="less" aria-label={t('win_next')} title={t('win_next')} onclick={() => run('next')}><Swap size="1.2em" /></button>{/if}
      <button class="danger" aria-label={t('close')} title={t('close')} onclick={() => run('close')}><X size="1.2em" /></button>
    </span>{/if}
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
    </div>
  {/if}
</div>
{/if}
{#if open?.zone}<AppZone id={open.id} name={open.name} view={null} box={shape.box} {t} done={(v) => pin(open!.id, v)} onclose={() => (open = null)} />
{:else if open}<AppFull id={open.id} name={open.name} view={null} box={shape.box} {t} {say} front={() => void run('focus')} pin={() => pin(open!.id)} zone={() => (open = { ...open!, zone: true })} onstate={() => {}} onclose={() => { open = null; void refreshShots(); }} />{/if}

<style>
  .top { gap: 8px; }
  .top b { flex: 0 1 auto; min-width: 0; font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .count { flex: none; white-space: nowrap; }
  .acts { flex: none; margin-left: auto; display: flex; gap: 6px; }
  .acts.acts button { width: 38px; height: 38px; min-height: 0; padding: 0; display: grid; place-items: center; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); position: relative; }
  .acts button::after { content: ''; position: absolute; inset: -4px -3px; }
  .acts.acts .danger { background: var(--danger); color: #fff; }
  /* A line of its own where there is room; otherwise a mark beside the title. */
  .mark { display: none; }
  @container cell (max-height: 15rem) or (max-width: 24rem) { .told { display: none; } .mark { display: block; } }
  .body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
  .main { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  /* A card's size comes from the widget alone, never from the picture, icon or name inside it: a window without a
     picture (minimized, or a Mac that does not let its screen be seen) takes the same room as the others. */
  .track { flex: 1; min-height: 0; container-type: size; display: flex; align-items: stretch; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; touch-action: pan-x pan-y; }
  .track::-webkit-scrollbar { display: none; }
  /* The first and the last one get to the middle too. */
  .space { flex: 0 0 calc((100cqw - min(76cqw, 100cqh * 16 / 9 + 8px)) / 2); }
  .card { flex: 0 0 auto; align-self: center; max-height: 84cqw; box-sizing: border-box; height: 100%; width: min(76cqw, 100cqh * 16 / 9 + 8px); scroll-snap-align: center; background: none; border: 0; padding: 0 4px; display: flex; flex-direction: column; gap: 6px; color: var(--text); min-width: 0;
    transform-origin: center; will-change: transform, opacity; transition: transform .08s linear, opacity .08s linear; }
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
  /* With little room the name gives way first; then the buttons used least. */
  @container cell (max-width: 18rem) { .count { display: none; } .acts { gap: 4px; } .acts.acts button { width: 34px; height: 34px; } }
  @container cell (max-width: 15rem) { .less { display: none !important; } .card { width: 86cqw; } }
  @container cell (max-height: 13rem) { .tabs { display: none; } .windows { gap: 6px; } }
  @container cell (max-height: 8rem) { .windows { gap: 4px; } .acts.acts button { width: 30px; height: 30px; } .badge { display: none; } }
  @container cell (max-width: 9rem) { .top .icon { display: none; } }
  @media (prefers-reduced-motion: reduce) { .card { transition: none; } .shot > img { animation: none; } }
</style>

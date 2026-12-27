<script lang="ts">
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import Crop from '@tabler/icons-svelte/icons/crop';
  import PinOff from '@tabler/icons-svelte/icons/pin-filled';
  import PinIcon from '@tabler/icons-svelte/icons/pin';
  import Hand from '@tabler/icons-svelte/icons/hand-finger';
  import Keys from '@tabler/icons-svelte/icons/keyboard';
  import Maximize from '@tabler/icons-svelte/icons/maximize';
  import { onMount, tick } from 'svelte';
  import { maxTouchText, type Touch, type Touched } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import { carryView, type View } from './appview.ts';
  import Close from './Close.svelte';
  import { following } from './following.svelte.ts';
  import type { T } from './i18n.ts';
  import LiveView from './LiveView.svelte';

  /** The app on the whole screen, with nothing else: a touch shows what can be done, in a column at the right, and hides it again. */
  interface Props { id: string; name: string; view: View | null; box: number; t: T; say: (text: string) => void; front: () => void; /** Whether the widget keeps it, and to change that. */ pinned?: boolean; pin: () => void; onstate: (s: string) => void; zone: () => void; onclose: () => void }
  let { id, name, view, box, t, say, front, pinned = false, pin, onstate, zone, onclose }: Props = $props();
  let bar = $state(true), status = $state(''), mine = $state.raw<View | null>(null), placed = false, root = $state<HTMLElement>();
  /** The same piece the widget has, in the shape of this screen. Moving it here does not change the widget. */
  function begin(app: number, here: number) { if (placed) return; placed = true; if (view) mine = carryView(view, app, box, here); }
  onMount(() => {
    following.full = true;
    const hide = setTimeout(() => (bar = false), 3500);
    return () => { following.full = false; clearTimeout(hide); clearTimeout(hinting); };
  });

  /** Off, nothing here reaches the app. On, one finger is the PC's mouse, and it ends with this screen. */
  let touching = $state(false), hint = $state(false), writing = $state(false), text = $state(''), sending = $state(false), field = $state<HTMLInputElement>();
  let mark = $state.raw<{ left: number; top: number; n: number } | null>(null), hinting: ReturnType<typeof setTimeout>;
  function toggle() { touching = !touching; writing = false; mark = null; hint = touching; bar = true; clearTimeout(hinting); if (touching) hinting = setTimeout(() => (hint = false), 5000); }
  /** One at a time and in order: a click on a field comes before what is written in it. */
  let line: Promise<unknown> = Promise.resolve(), told = 0;
  function send(what: Partial<Touch> & Pick<Touch, 'kind'>): Promise<boolean> {
    const mine = id, next = line.then(async () => {
      const state = await api<{ state: Touched }>('POST', '/api/windows/touch', { id: mine, ...what }).then((r) => r.state, () => 'failed' as const);
      // Dragging would say it many times.
      if (state !== 'ok' && Date.now() - told > 3000) { told = Date.now(); say(t(state === 'admin' ? 'appAdmin' : state === 'covered' ? 'appCovered' : state === 'min' ? 'appMin' : state === 'gone' ? 'appClosed' : 'appNoTouch')); }
      return state === 'ok';
    });
    line = next;
    return next;
  }
  interface Point { x: number; y: number; left: number; top: number }
  let last: (Point & { at: number }) | null = null;
  function click(p: Point) {
    hint = false;
    // Two quick taps never land on the very same point, and Windows only takes them for a double click there.
    const again = last && Date.now() - last.at < 450 && Math.hypot(p.left - last.left, p.top - last.top) < 30 ? last : p;
    last = { ...again, at: Date.now() };
    mark = { left: p.left, top: p.top, n: (mark?.n ?? 0) + 1 };
    void send({ kind: 'click', x: again.x, y: again.y });
  }
  /** What the finger moved and the wheel has not turned yet: a step of it is about a hundred pixels. */
  let due = { x: 0, y: 0 }, rolling = false;
  async function drag(p: Point, dx: number, dy: number) {
    hint = false;
    due.x += dx; due.y += dy;
    if (rolling) return;
    rolling = true;
    for (;;) {
      const sx = Math.max(-20, Math.min(20, Math.trunc(due.x / 100))), sy = Math.max(-20, Math.min(20, Math.trunc(due.y / 100)));
      if (!sx && !sy) break;
      due.x -= sx * 100; due.y -= sy * 100;
      if (!await send({ kind: 'scroll', x: p.x, y: p.y, dx: -sx * 120 || 0, dy: sy * 120 })) { due = { x: 0, y: 0 }; break; }
    }
    rolling = false;
  }
  async function write() { writing = true; hint = false; await tick(); field?.focus(); }
  async function submit(e: Event) {
    e.preventDefault();
    if (sending) return;
    sending = true;
    // With nothing written, the key by itself: to search, or to send a message.
    if (await send(text ? { kind: 'text', text } : { kind: 'enter' })) text = '';
    sending = false;
    field?.focus();
  }
  function portal(node: HTMLElement) { document.body.append(node); return { destroy: () => node.remove() }; }
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && [...document.querySelectorAll('body > .back, body > .whole')].at(-1) === root) { if (writing) writing = false; else onclose(); } };
</script>

<svelte:window onkeydown={key} />
<div class="whole" class:touching use:portal bind:this={root} role="dialog" aria-modal="true" aria-label={name}>
  <div class="picture">
  <LiveView {id} view={mine} fast label={name} onview={(v) => (mine = v)} ontap={() => (bar = !bar)} onstate={(s) => { status = s; onstate(s); if (s === 'min' || s === 'gone') bar = true; }} onshape={begin}
    ontouch={touching ? click : undefined} ondrag={touching ? drag : undefined} />
  {#if mark}{#key mark.n}<i class="mark" style:left="{mark.left}px" style:top="{mark.top}px"></i>{/key}{/if}
  {#if hint}<span class="hint" role="status">{t('appTouchHint')}</span>{/if}
  {#if status === 'min' || status === 'gone' || status === 'failed'}<p>{t(status === 'min' ? 'appMin' : status === 'gone' ? 'appClosed' : 'appFailed')}</p>{/if}
  </div>
  {#if writing}
    <form class="write" onsubmit={submit}>
      <input bind:this={field} bind:value={text} maxlength={maxTouchText} aria-label={t('appWrite')} placeholder={name} autocomplete="off" enterkeyhint="send" />
      <button class="say go" onpointerdown={(e) => e.preventDefault()}><span>{t(text ? 'appSend' : 'appEnter')}</span></button>
      <Close label={t('close')} onclick={() => (writing = false)} />
    </form>
  {/if}
  {#if !writing}<div class="bar" class:off={!bar && !touching} inert={!bar && !touching}>
    <Close label={t('close')} onclick={onclose} />
    <button class="say" class:lit={touching} aria-pressed={touching} aria-label={t('appTouch')} onclick={toggle}><Hand size="1.45em" /><span>{t('appTouch')}</span></button>
    {#if touching}<button class="say" aria-label={t('appWrite')} onclick={write}><Keys size="1.45em" /><span>{t('appWrite')}</span></button>
    {:else}{#if mine}<button aria-label={t('appAll')} onclick={() => (mine = null)}><Maximize size="1.45em" /><span>{t('appAllShort')}</span></button>{/if}
    <button class="crop" aria-label={t('appZone')} onclick={zone}><Crop size="1.45em" /><span>{t('appZoneShort')}</span></button>
    <button class="keep" aria-pressed={pinned} aria-label={t(pinned ? 'winUnpin' : 'winPin')} onclick={pin}>{#if pinned}<PinOff size="1.45em" />{:else}<PinIcon size="1.45em" />{/if}<span>{t(pinned ? 'winPinned' : 'winPinShort')}</span></button>
    <button class="front" aria-label={t('appFront')} onclick={front}><AppWindow size="1.45em" /><span>{t('appFrontShort')}</span></button>{/if}
  </div>{/if}
  {#if !writing && !touching}<b class="name" class:off={!bar}>{name}</b>{/if}
</div>

<style>
  .whole { position: fixed; inset: 0; z-index: 34; background: #000; color: #fff; --text: #fff; --muted: #c9d1dd; font-family: inherit; }
  .bar { position: absolute; top: 0; bottom: 0; right: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; background: rgb(12 14 20 / .82); overflow-y: auto; scrollbar-width: none;
    padding: calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 6px) calc(env(safe-area-inset-bottom) + 8px) 6px; transition: opacity .18s; }
  .bar.off, .name.off { opacity: 0; pointer-events: none; }
  .name { position: absolute; top: calc(env(safe-area-inset-top) + 10px); left: calc(env(safe-area-inset-left) + 12px); max-width: 50%; padding: 6px 14px; border-radius: var(--pill); background: rgb(12 14 20 / .82); font-size: .9rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; transition: opacity .18s; }
  .bar button:not(:global(.close)) { flex: none; width: 60px; min-height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px 2px; border: 0; border-radius: 14px; background: none; color: #fff; font: inherit; font-size: .7rem; line-height: 1.1; }
  .bar button[aria-pressed='true']:not(:global(.close)) { color: var(--accent); }
  .bar :global(.close) { flex: none; }
  .picture { position: relative; width: 100%; height: 100%; }
  /* Touching, nothing lies over the picture: its top edge can be reached too. */
  .touching { display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) auto; }
  .touching .bar { position: static; grid-area: 2 / 2; }
  .touching .write { grid-area: 1 / 1 / 2 / 3; }
  .touching .picture { grid-area: 2 / 1; min-width: 0; min-height: 0; height: auto; margin: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); width: auto; }
  .touching .picture::after { content: ''; position: absolute; inset: 0; border: 3px solid var(--accent); pointer-events: none; }
  .bar button.lit:not(:global(.close)) { background: var(--accent); color: var(--on-accent); }
  .mark { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border: 3px solid var(--accent); border-radius: 50%; background: color-mix(in srgb, var(--accent) 30%, transparent); pointer-events: none; animation: land .7s ease-out forwards; }
  @keyframes land { from { scale: .5; opacity: 1; } 60% { scale: 1; opacity: 1; } to { scale: 1; opacity: 0; } }
  .hint { position: absolute; left: 50%; bottom: 14px; translate: -50% 0; max-width: calc(100% - 28px); padding: 8px 16px; border-radius: var(--pill); background: rgb(12 14 20 / .88); text-align: center; pointer-events: none; }
  .write { flex: none; display: flex; align-items: center; gap: 8px; background: rgb(12 14 20); padding: 8px calc(env(safe-area-inset-right) + 12px) 8px calc(env(safe-area-inset-left) + 12px); }
  .write input { flex: 1; min-width: 0; min-height: 44px; padding: 6px 14px; border: 1px solid rgb(255 255 255 / .3); border-radius: 12px; background: rgb(255 255 255 / .1); color: #fff; font: inherit; font-size: max(16px, 1em); }
  .write .go { flex: none; min-height: 44px; padding: 6px 16px; border: 0; border-radius: var(--pill); background: var(--accent); color: var(--on-accent, #fff); font: inherit; }
  p { position: absolute; left: 50%; top: 50%; translate: -50% -50%; margin: 0; padding: 12px 20px; border-radius: 14px; background: rgb(12 14 20 / .88); text-align: center; }
  /* Lying down, all of them without having to slide. */
  @media (max-height: 25rem) { .bar { gap: 2px; } .bar button:not(:global(.close)) { min-height: 44px; } }
  @media (prefers-reduced-motion: reduce) { .bar, .name { transition: none; } .mark { animation-timing-function: steps(1, start); } }
</style>

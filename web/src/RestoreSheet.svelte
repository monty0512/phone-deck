<script lang="ts">
  import Arrow from '@tabler/icons-svelte/icons/arrow-right';
  import { onMount, untrack } from 'svelte';
  import { basePages } from '../../shared/designs.ts';
  import { finePages, type Page } from '../../shared/layout.ts';
  import type { System } from '../../shared/systems.ts';
  import type { Lang } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { fitPage } from './cells.ts';
  import type { Key, T } from './i18n.ts';
  import { pageName, rowsOf, type Shape } from './layout.ts';
  import Mini from './Mini.svelte';
  import Popup from './Popup.svelte';
  import { drawn } from './screens.ts';
  import { sideways } from './sideways.ts';
  import { systemName } from './systems.ts';

  /** Back to the base design or to one there was before, each section seen large, as it is and as it would be: all of them, or only the one in view. */
  interface Props { pages: Page[]; /** The section it starts at. */ page?: Page; system: System | ''; shape: Shape; lang: Lang; t: T; /** Where the ones before are asked for. */ from?: string; busy?: boolean; go: (next: Page[]) => void; /** Opened from another window: an arrow back to it, like the rest. */ inside?: boolean; onclose: () => void }
  let { pages, page, system, shape, lang, t, from = '/api/edit/before', busy = false, go, inside = false, onclose }: Props = $props();
  /** With room for it the choice goes beside the title. */
  let across = $state(innerWidth);
  let before = $state.raw<{ at: number; pages: Page[] }[]>([]);
  onMount(() => void api<{ list: { at: number; pages: Page[] }[] }>('GET', from).then((r) => (before = r.list.slice(0, 3).map((b) => ({ ...b, pages: finePages(b.pages) }))), () => { /* the base is always there */ }));
  /** Which one: -1 is the base. */
  let which = $state(-1);
  const target = $derived(before[which]?.pages ?? basePages(system));
  const when = (at: number) => new Date(at).toLocaleString(lang, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  /** What of a section is seen: the same widgets in the same places is no change. */
  const face = (p: Page) => JSON.stringify([pageName(p, t), drawn((shape.cells ? fitPage(p, shape.form, shape.cells) : p)[shape.form], shape, rowsOf(shape)).map((o) => o.spots.map(({ w, col, row, cols, rows }) => [col, row, cols, rows, w.type, w.look ?? '', w.source ?? '', w.stack?.map((x) => x.type)].join()).sort())]);
  const seen = (p?: Page) => (p?.[shape.form].length ? p : undefined);
  /** Those of the one chosen in their order, and after them the ones that would go. */
  const list = $derived.by(() => {
    const pair = (now?: Page, after?: Page) => ({ id: (after ?? now)!.id, now: seen(now), after: seen(after), how: (!now ? 'baseNew' : !after ? 'baseGone' : face(now) === face(after) ? 'baseSame' : 'baseChanges') as Key });
    return [...target.map((p) => pair(pages.find((x) => x.id === p.id), p)), ...pages.filter((p) => !target.some((x) => x.id === p.id)).map((p) => pair(p))].filter((x) => x.now || x.after);
  });
  const allSame = $derived(JSON.stringify(target) === JSON.stringify(pages) || list.every((x) => x.how === 'baseSame'));

  let track = $state<HTMLElement>(), at = $state(untrack(() => Math.max(0, list.findIndex((x) => x.id === page?.id))));
  onMount(() => { if (at) track!.scrollLeft = at * width(); });
  const width = () => (track!.children[1] as HTMLElement | undefined)?.offsetLeft! - (track!.children[0] as HTMLElement).offsetLeft || track!.clientWidth;
  const moved = () => { at = Math.min(list.length - 1, Math.max(0, Math.round(track!.scrollLeft / width()))); };
  const to = (i: number) => track!.scrollTo({ left: Math.min(list.length - 1, Math.max(0, i)) * width(), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  function choose(i: number) { which = i; at = 0; if (track) track.scrollLeft = 0; }
  function one() {
    const x = list[at], after = target.find((p) => p.id === x.id)!;
    go(x.now ? pages.map((p) => (p.id === x.id ? after : p)) : [...pages.filter((p) => p.id !== x.id), after]);
  }

  // With a mouse it is dragged too, like with a finger.
  let held = $state<{ x: number; left: number } | null>(null);
  const grab = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button === 0) { held = { x: e.clientX, left: track!.scrollLeft }; e.preventDefault(); } };
  const pull = (e: PointerEvent) => { if (held) track!.scrollLeft = held.left - (e.clientX - held.x); };
  const drop = (e: PointerEvent) => { if (!held) return; const by = held.x - e.clientX, was = Math.round(held.left / width()); held = null; to(Math.abs(by) > 40 ? was + Math.sign(by) : was); };
</script>

<svelte:window bind:innerWidth={across} onpointermove={pull} onpointerup={drop} onpointercancel={drop} onkeydown={(e) => { if (e.key === 'ArrowRight') to(at + 1); else if (e.key === 'ArrowLeft') to(at - 1); }} />

{#snippet side(p: Page | undefined, title: string, on: boolean)}
  <div class="side" class:on><small>{title}</small>{#if p}<Mini page={p} {shape} {t} />{:else}<span class="none">{t(on ? 'baseGone' : 'baseNew')}</span>{/if}</div>
{/snippet}

{#snippet pick()}<div class="pick" use:sideways={which}>
    <button data-from="base" aria-pressed={which < 0} onclick={() => choose(-1)}>{system ? t('baseOf', { name: systemName[system] }) : t('baseAny')}</button>
    {#each before as b, i (b.at)}<button data-from={i} aria-pressed={which === i} onclick={() => choose(i)}>{when(b.at)}</button>{/each}
  </div>{/snippet}
{#snippet lead()}<div class="lead"><b>{t('rsTitle')}</b>{@render pick()}</div>{/snippet}
<Popup wide title={t('rsTitle')} lead={across >= 720 ? lead : undefined} closeLabel={t(inside ? 'back' : 'close')} {onclose} onback={inside ? onclose : undefined}>
  {#if across < 720}{@render pick()}{/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="track" class:held class:lone={list.length === 1} bind:this={track} onscroll={moved} onpointerdown={grab} use:sideways>
    {#each list as x, i (x.id)}
      <section data-base-page={x.id} aria-label={pageName((x.after ?? x.now)!, t)} inert={i !== at}>
        <div class="both">{@render side(x.now, t('baseNow'), false)}<Arrow size="1.4em" />{@render side(x.after, t('baseAfter'), true)}</div>
      </section>
    {/each}
  </div>
  <div class="under">{#if list[at]}<p class="which" aria-live="polite"><b>{pageName((list[at].after ?? list[at].now)!, t)}</b> <span>{#if list.length > 1}{t('baseOfN', { n: String(at + 1), m: String(list.length) })}{' · '}{/if}{t(list[at].how)}</span></p>{/if}
  {#if list.length > 1}<div class="dots">{#each list as x, i (x.id)}<button class:change={x.how !== 'baseSame'} aria-label={pageName((x.after ?? x.now)!, t)} aria-current={i === at ? 'true' : undefined} onclick={() => to(i)}><i></i></button>{/each}</div>{/if}</div>
  {#snippet foot()}<div class="end"><p>{t('rsKept')}</p><button data-one disabled={busy || !list[at]?.after || list[at].how === 'baseSame'} onclick={one}>{t('rsOne')}</button><button class="go" disabled={busy || allSame} onclick={() => go(target)}>{t('rsAll')}</button></div>{/snippet}
</Popup>

<style>
  .lead { display: flex; align-items: center; gap: 18px; min-width: 0; } .lead b { flex: none; } .lead .pick { flex: 1; min-width: 0; }
  .under { flex: none; display: flex; flex-direction: column; } @media (max-height: 30rem) { .under { flex-direction: row; justify-content: center; align-items: center; gap: 14px; } .under .which { flex: none; } .under .dots { margin: 0; } }
  .pick { flex: none; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .pick button { flex: none; } .pick button:first-child { margin-left: auto; } .pick button:last-child { margin-right: auto; }
  button { min-height: 40px; padding: 6px 16px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; }
  [aria-pressed='true'], .go { background: var(--accent); color: var(--on-accent); font-weight: 600; outline: 0; } button:disabled { opacity: .5; }
  button:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
  .track { position: relative; flex: none; display: flex; gap: 14px; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior-x: contain; touch-action: pan-x pan-y; cursor: grab; user-select: none; }
  .track::-webkit-scrollbar { display: none; }
  .track.held { scroll-snap-type: none; cursor: grabbing; } .track.lone { cursor: default; }
  section { flex: 0 0 94%; min-width: 0; scroll-snap-align: start; } .lone section { flex-basis: 100%; }
  section:last-child { margin-right: 6%; } .lone section:last-child { margin-right: 0; }
  .both { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; }
  .side { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .side > :global(.mini), .none { box-sizing: border-box; min-width: 0; height: clamp(6.5rem, calc(100dvh - 262px), 11.5rem); border: 1px solid var(--line); border-radius: calc(10px * var(--round)); }
  .none { display: grid; place-items: center; border-style: dashed; color: var(--muted); font-size: .9rem; }
  .on small { color: var(--accent); font-weight: 600; } .on > :global(.mini) { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
  small { color: var(--muted); font-size: .84rem; line-height: 1.35; }
  .which { flex: none; text-align: center; color: var(--text); } .which b { font-weight: 600; } .which span { color: var(--muted); font-size: .88rem; }
  .dots { flex: none; display: flex; justify-content: center; }
  .dots button { width: 28px; min-height: 28px; padding: 0; background: none; display: grid; place-items: center; }
  .dots i { width: 7px; height: 7px; border-radius: 5px; background: color-mix(in srgb, var(--text) 25%, transparent); } .dots .change i { background: color-mix(in srgb, var(--text) 60%, transparent); }
  .dots [aria-current] i { width: 20px; background: var(--accent); }
  .end { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px; }
  p { flex: 1 1 11rem; margin: 0; color: var(--muted); font-size: .9rem; }
  /* Standing up: one over the other. */
  @media (max-width: 34rem) { .both { grid-template-columns: minmax(0, 1fr); justify-items: center; } .side { width: 100%; } .both > :global(svg) { rotate: 90deg; } .side > :global(.mini), .none { height: clamp(7rem, 22dvh, 11rem); } }
</style>

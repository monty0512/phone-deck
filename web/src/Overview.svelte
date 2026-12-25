<script lang="ts">
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Widgets from '@tabler/icons-svelte/icons/layout-dashboard';
  import { onMount, tick } from 'svelte';
  import type { Page, PageIcon } from '../../shared/layout.ts';
  import AddSheet from './AddSheet.svelte';
  import { bin } from './bin.svelte.ts';
  import { blankPage } from './cells.ts';
  import type { T } from './i18n.ts';
  import { isUpright, pageName, type Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import Mini from './Mini.svelte';
  import PageGallery from './PageGallery.svelte';
  import { pageIcon } from './pageicons.ts';
  import Popup from './Popup.svelte';
  import SectionSheet from './SectionSheet.svelte';
  import { sortable } from './sortable.ts';

  /**
   * Every section as a card, the one in the middle bigger: a finger slides them and a tap on that one opens it.
   * While they are edited they are also added, named, put in order, and taken to the bin.
   */
  interface Props {
    pages: Page[]; live: Live; now: number; shape: Shape; cover: string; current: string; arranging: boolean; t: T;
    pick: (index: number) => void; move: (from: string, to: string) => void; drop: (id: string) => void; change: (id: string, patch: Partial<Page>) => void; add: (p: Page) => void;
    /** Saves, and goes to the widgets of one. */ edit: (id: string) => void; arrange: () => void; done: () => void; onclose: () => void; setup: () => void;
  }
  let { pages, live, now, shape, cover, current, arranging, t, pick, move, drop, change, add, edit, arrange, done, onclose, setup }: Props = $props();

  let row = $state<HTMLElement>();
  /** Which card is in the middle. */
  let at = $state(0);
  let adding = $state<'' | 'how' | 'ready'>(''), naming = $state(''), fresh = $state<Page | null>(null);
  const named = $derived(fresh ?? pages.find((p) => p.id === naming));

  const cards = () => [...(row?.children ?? [])] as HTMLElement[];
  const middleOf = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2;
  /** The further from the middle, the smaller. */
  function look() {
    if (!row) return;
    const list = cards(), here = row.scrollLeft + row.clientWidth / 2;
    let best = 0, least = Infinity;
    list.forEach((el, i) => {
      const far = Math.abs(middleOf(el) - here);
      if (far < least) { least = far; best = i; }
      el.style.setProperty('--far', String(Math.min(1, far / el.offsetWidth).toFixed(3)));
    });
    at = best;
  }
  function centre(i: number, smooth = true) {
    const el = cards()[i];
    if (el && row) row.scrollTo({ left: middleOf(el) - row.clientWidth / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  }
  onMount(() => { centre(Math.max(0, pages.findIndex((p) => p.id === current)), false); look();
    // Chrome forgets that a card just moved is listened to, and would slide the row with it held. Listening on the whole page while this is open, it does not.
    const nothing = () => { /* only to be asked first */ };
    addEventListener('touchstart', nothing, { passive: false });
    return () => removeEventListener('touchstart', nothing);
  });
  $effect(() => { void pages; void arranging; void shape; void tick().then(look); });

  function tapped(i: number) {
    if (slid) return;
    if (i !== at) centre(i);
    else if (!arranging) pick(i);
  }
  async function added(p: Page) { add(p); await tick(); centre(pages.length - 1); }
  function key(e: KeyboardEvent) {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, id = (e.target as HTMLElement).closest<HTMLElement>('[data-sort]')?.dataset.sort;
    if (!by) return;
    e.preventDefault();
    const i = pages.findIndex((p) => p.id === id);
    if (arranging && i >= 0 && pages[i + by]) { move(id!, pages[i + by].id); void tick().then(() => centre(i + by)); } else centre(at + by);
  }

  // ---- A mouse slides them as a finger does; one held by it while they are edited is moved instead ----
  let pull: { x: number; from: number } | null = null, slid = false, dragging = $state(false);
  function down(e: PointerEvent) {
    slid = false;
    if (e.pointerType === 'mouse' && !e.button && row && !(arranging && (e.target as HTMLElement).closest('[data-sort]'))) pull = { x: e.clientX, from: row.scrollLeft };
  }
  function drag(e: PointerEvent) {
    if (!pull || !row || (!slid && Math.abs(e.clientX - pull.x) < 6)) return;
    slid = dragging = true;
    row.scrollLeft = pull.from - (e.clientX - pull.x) * 1.2;
  }
  function up() { if (!pull) return; pull = null; if (dragging) { centre(at); setTimeout(() => (dragging = false), 260); } }
  let turned = 0;
  function wheel(node: HTMLElement) {
    const turn = (e: WheelEvent) => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); if (Date.now() - turned < 180) return; turned = Date.now(); centre(Math.max(0, Math.min(cards().length - 1, at + Math.sign(e.deltaY)))); };
    node.addEventListener('wheel', turn, { passive: false });
    return { destroy: () => node.removeEventListener('wheel', turn) };
  }
</script>

{#if adding === 'how'}<AddSheet {t} blank={() => { adding = ''; fresh = blankPage(t('newPage'), undefined); }} ready={() => (adding = 'ready')} onclose={() => (adding = '')} />{/if}
{#if adding === 'ready'}<PageGallery {pages} {live} {now} {shape} size={[innerWidth, Math.max(280, innerHeight - 60)]} door="/api/edit" {t} {cover} add={(p) => void added(p)} {drop} onclose={() => (adding = '')} />{/if}
{#if named}<SectionSheet {t} page={named} form={shape.form} fresh={!!fresh}
  rename={(name) => { if (fresh) fresh = { ...fresh, name }; else change(naming, { name }); }} icon={(icon: PageIcon | undefined) => { if (fresh) fresh = { ...fresh, icon }; else change(naming, { icon }); }}
  onclose={() => { const made = fresh; naming = ''; fresh = null; if (made) { add(made); edit(made.id); } }} />{/if}

<svelte:window onpointermove={drag} onpointerup={up} onpointercancel={up} onresize={look} />
<Popup wide title={t('pagesTitle')} closeLabel={t('close')} {onclose}>
  {#snippet tools()}
    <button class="tool" onclick={setup}><Gear size="1.15em" />{t('config')}</button>
    <button class="tool" class:on={arranging} data-edit onclick={arranging ? done : arrange}>{#if !arranging}<Pencil size="1.15em" />{/if}{t(arranging ? 'done' : 'pageEdit')}</button>
  {/snippet}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="wheel" class:arranging class:upright={isUpright(shape)} class:free={dragging} role="list" bind:this={row} onscroll={look} onpointerdown={down} onkeydown={key} use:wheel use:sortable={{ move, drop, drops: () => pages.length > 1, off: !arranging }}>
    {#each pages as p, i (p.id)}
      {@const Icon = pageIcon(p, shape.form)}
      <div class="card" class:mid={i === at} role="listitem" data-sort={p.id}>
        <div class="face">
          <button class="open" aria-label={pageName(p, t)} aria-current={p.id === current ? 'page' : undefined} onclick={() => tapped(i)}><Mini page={p} {shape} {t} {cover} /></button>
          {#if arranging && i === at}<button class="widgets" onclick={() => { if (!slid) edit(p.id); }}><Widgets size="1.2em" />{t('editWidgets')}</button>{/if}
          {#if arranging}<button class="who" onclick={() => { if (i === at) naming = p.id; else centre(i); }}><Icon size="1.15em" /><span>{pageName(p, t)}</span><Pencil size=".95em" /></button>
          {:else}<span class="who"><Icon size="1.15em" /><span>{pageName(p, t)}</span></span>{/if}
        </div>
      </div>
    {/each}
    {#if arranging}
      <div class="card" class:mid={at === pages.length} role="listitem"><div class="face"><button class="open new" onclick={() => { if (!slid) adding = 'how'; }}><span><Plus size="1.8em" />{t('newPage')}</span></button><span class="who"></span></div></div>
    {/if}
  </div>
  <div class="under">
    {#if arranging}<span class:quiet={bin.on || bin.undo}>{t('sortHint')}</span>
    {:else}<span class="dots" aria-hidden="true">{#each pages as p, i (p.id)}<i class:on={i === at}></i>{/each}</span>{/if}
  </div>
</Popup>

<style>
  .tool { flex: none; display: flex; align-items: center; gap: 7px; min-height: 42px; padding: 6px 16px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .92rem; font-weight: 600; }
  .tool.on { background: var(--accent); color: var(--on-accent); }
  .wheel { --wide: min(24rem, 56vw, max(12rem, (100dvh - 212px) * 1.62)); flex: none; position: relative; display: flex; align-items: center; margin: 0 -6px 0 -16px; padding: 4px calc(50% - var(--wide) / 2);
    overflow-x: auto; overscroll-behavior: contain; scroll-snap-type: x mandatory; scrollbar-width: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .wheel.upright { --wide: min(17rem, 58vw, max(9rem, (100dvh - 260px) * .64)); }
  .wheel::-webkit-scrollbar { display: none; }
  .wheel.free, .wheel:global(.sorting) { scroll-snap-type: none; }
  .card { flex: none; width: var(--wide); scroll-snap-align: center; }
  .face { position: relative; display: flex; flex-direction: column; gap: 8px; transform: scale(calc(1 - var(--far, 0) * .2)); opacity: calc(1 - var(--far, 0) * .45); }
  button { font: inherit; color: var(--text); }
  .open { width: 100%; box-sizing: border-box; padding: 0; border: 2px solid var(--line); border-radius: calc(16px * var(--round)); background: var(--bg); overflow: hidden; }
  .open > :global(.mini) { width: 100%; box-sizing: border-box; aspect-ratio: 16 / 9.2; }
  .upright .open > :global(.mini), .upright .new { aspect-ratio: 10 / 15; }
  .mid .open { border-color: var(--accent); }
  .arranging .open { border-style: dashed; }
  .arranging .mid .open > :global(.mini) { opacity: .45; }
  .new { aspect-ratio: 16 / 9.2; display: grid; place-items: center; background: none; }
  .new span { display: grid; justify-items: center; gap: 6px; font-weight: 600; color: var(--accent); }
  .widgets { position: absolute; left: 0; right: 0; width: max-content; margin: 0 auto; top: calc(50% - 44px); display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 20px; border: 0; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; white-space: nowrap; }
  .who { align-self: center; box-sizing: border-box; max-width: 100%; min-height: 36px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 2px 14px; border: 0; border-radius: var(--pill); background: none; font-size: .98rem; font-weight: 600; }
  button.who { background: color-mix(in srgb, var(--text) 9%, transparent); }
  .who > :global(svg:first-child) { flex: none; color: var(--accent); }
  .who > :global(svg:last-child:not(:first-child)) { flex: none; color: var(--muted); }
  .who span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .under { flex: none; min-height: 22px; display: grid; place-items: center; color: var(--muted); font-size: .86rem; text-align: center; }
  .quiet { visibility: hidden; }
  .dots { display: flex; gap: 7px; }
  .dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); opacity: .45; transition: width .15s; }
  .dots i.on { width: 20px; border-radius: 4px; background: var(--accent); opacity: 1; }
</style>

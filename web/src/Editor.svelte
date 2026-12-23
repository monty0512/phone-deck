<script lang="ts">
  import Left from '@tabler/icons-svelte/icons/arrow-left';
  import Right from '@tabler/icons-svelte/icons/arrow-right';
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Chart from '@tabler/icons-svelte/icons/chart-donut-3';
  import Check from '@tabler/icons-svelte/icons/check';
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Target from '@tabler/icons-svelte/icons/click';
  import StackIcon from '@tabler/icons-svelte/icons/stack-2';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import X from '@tabler/icons-svelte/icons/x';
  import { onDestroy, tick, untrack } from 'svelte';
  import { maxRows, maxStack, place, type Look, type Page, type Placed, type WidgetType } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import { lyricsOn, savePages } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import { isUpright, pageName, spanOf, type Shape } from './layout.ts';
  import LookPick from './LookPick.svelte';
  import { isChart, looksOf } from './looks.ts';
  import { freshWidget, library, widgetName } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import { pageIcon } from './pageicons.ts';
  import { drawn, placeNear, rowsFor, screensOf } from './screens.ts';
  import Sheet from './Sheet.svelte';
  import { tap } from './signal.ts';
  import { dragArea, ownTouch } from './sortable.ts';
  import { cardStyle } from './theme.ts';

  /** The panel put together with a finger, like a phone's home screen: every page side by side; a tap chooses a widget, its edges size it, and holding it moves it, to another page too. Nothing changes until it is saved. */
  interface Props { live: Live; shape: Shape; start: string; now: number; t: T; say: (text: string) => void; onclose: () => void }
  let { live, shape, start, now, t, say, onclose }: Props = $props();

  const saved = untrack(() => live.pages);
  let pages = $state.raw(saved);
  let past = $state.raw<Page[][]>([]);
  let pageId = $state(untrack(() => (saved.some((p) => p.id === start) ? start : saved[0].id)));
  let chosen = $state('');
  let drawer = $state<'' | 'color' | 'stack' | 'source' | 'look' | 'pages'>('');
  /** What the library is open for: a new widget or one more for the stack. */
  let adding = $state<'' | 'page' | 'stack'>('');
  let busy = $state(false), leaving = $state(false);

  const form = $derived(shape.form);
  const page = $derived(pages.find((p) => p.id === pageId) ?? pages[0]);
  const list = $derived(page[form]);
  const widget = $derived(list.find((w) => w.id === chosen));
  /** In a stack, the one that shows: its chart is the one that changes. */
  let part = $state('');
  const shown = $derived(widget?.stack?.find((x) => x.id === part) ?? widget?.stack?.at(-1) ?? widget);
  const dirty = $derived(pages !== saved);

  let box = $state<HTMLElement>();
  let boxW = $state(0), boxH = $state(0);
  const rem = $derived.by(() => { void boxW; return parseFloat(getComputedStyle(document.documentElement).fontSize) || 17.5; });
  const rows = $derived(form === 'phone' ? rowsFor(boxH - 14, rem) : 60);
  // Drawn exactly as the panel does; while one is being sized, each shows its own size and does not grow into free room.
  const slides = $derived(boxW ? pages.flatMap((p) => {
    const l = p[form], raw = !!sizing && p.id === page.id;
    const screens = !l.length ? [{ spots: [], rows: 1 }] : raw ? screensOf(l, shape, rows).map((spots) => ({ spots, rows: form === 'phone' ? rows : Math.max(1, ...spots.map((x) => x.row + x.rows - 1)) })) : drawn(l, shape, rows);
    return screens.map((x, at) => ({ page: p, at, ...x }));
  }) : []);
  /** The screen in view. */
  let here = $state.raw({ id: untrack(() => pageId), at: 0 });
  const index = $derived(Math.max(0, slides.findIndex((x) => x.page.id === here.id && x.at === here.at)));
  function scrolled() {
    if (!box || !boxW) return;
    const x = slides[Math.round(box.scrollLeft / boxW)];
    if (!x || (x.page.id === here.id && x.at === here.at)) return;
    here = { id: x.page.id, at: x.at };
    if (held || sizing || x.page.id === pageId) return;
    pageId = x.page.id; chosen = ''; drawer = '';
  }
  // A page that gets or loses a screen does not move the one in view.
  $effect(() => {
    void slides; void boxW;
    untrack(() => {
      if (!box || !boxW || Date.now() < calm) return;
      let i = slides.findIndex((x) => x.page.id === here.id && x.at === here.at);
      if (i < 0) i = slides.findIndex((x) => x.page.id === here.id) + slides.filter((x) => x.page.id === here.id).length - 1;
      if (i >= 0 && Math.abs(box.scrollLeft - i * boxW) > 2) box.scrollTo({ left: i * boxW, behavior: 'instant' });
    });
  });
  const goTo = (i: number, smooth = true) => { calm = Date.now() + 450; box?.scrollTo({ left: i * boxW, behavior: smooth ? 'smooth' : 'instant' }); };

  const put = (next: Page[]) => { past = [...past.slice(-49), pages]; pages = next; };
  const withList = (l: Placed[]) => pages.map((p) => (p.id === page.id ? { ...p, [form]: l } : p));
  const edit = (change: (w: Placed) => Placed) => put(withList(list.map((w) => (w.id === chosen ? change(w) : w))));
  function undo() { pages = past.at(-1)!; past = past.slice(0, -1); if (!pages.some((p) => p.id === pageId)) pageId = pages[0].id; if (!pages.some((p) => p.id === here.id)) here = { id: pageId, at: 0 }; chosen = ''; drawer = ''; }

  // ---- Size, colour, stack ----
  const mostRows = $derived(Math.min(maxRows, form === 'phone' ? rows : maxRows));
  const sized = (w: Placed, c: number, r: number): Placed => ({ ...w, h: Math.max(1, Math.min(mostRows, r)), ...(isUpright(shape) ? { narrow: Math.max(1, Math.min(shape.columns, c)) } : { w: Math.max(1, Math.min(shape.columns, c)) }) });
  const colors = ['', '#111318', '#23262e', '#16324a', '#143d33', '#4a1f2d', '#3a2458', '#5a3412', '#f4eee3', '#ffffff'];
  const accents = ['', '#5b8cff', '#38c6d9', '#3ecf8e', '#f5a524', '#ff6b6b', '#ff4fae', '#a98bff'];
  const setLook = (look: Look) => { const id = shown!.id; edit((w) => (w.id === id ? { ...w, look } : { ...w, stack: (w.stack ?? []).map((x) => (x.id === id ? { ...x, look } : x)) })); };
  function toStack() {
    edit((w) => ({ ...place(w.id, 'stack', w.w, w.narrow), h: w.h, stack: [{ ...w, id: crypto.randomUUID() }], turn: 0 }));
    adding = 'stack';
  }
  function dropPart(id: string) {
    // The last one left goes back to being just a widget.
    edit((w) => { const rest = (w.stack ?? []).filter((x) => x.id !== id); return rest.length === 1 ? { ...rest[0], id: w.id, w: w.w, h: w.h, narrow: w.narrow } : { ...w, stack: rest }; });
    if (widget?.type !== 'stack') drawer = '';
  }
  async function add(type: WidgetType) {
    const fresh = freshWidget(type, form);
    // Whoever turned the words on does not have to do it again.
    if ((type === 'lyrics' || type === 'player') && lyricsOn(pages)) fresh.source = 'on';
    if (adding === 'stack') { edit((w) => ({ ...w, stack: [...(w.stack ?? []), fresh] })); drawer = 'stack'; }
    else { put(withList([...list, fresh])); chosen = fresh.id; drawer = ''; }
    adding = '';
    await tick();
    show(chosen);
  }
  function remove() { put(withList(list.filter((w) => w.id !== chosen))); chosen = ''; drawer = ''; }
  const show = (id: string) => { const i = slides.findIndex((x) => x.spots.some((y) => y.w.id === id)); if (i >= 0 && i !== index) goTo(i); };
  let kind = $state<Key | ''>('');
  const offered = $derived((kind ? library.filter(([k]) => k === kind) : library).flatMap(([, items]) => items).filter(([type]) => adding !== 'stack' || type !== 'stack'));

  async function store() {
    if (!dirty) { onclose(); return; }
    busy = true;
    const ok = await savePages(pages);
    busy = false;
    say(ok ? `✓ ${t('editorSaved')}` : t('actionFailed'));
    if (ok) onclose();
  }
  const leave = () => { if (dirty && !leaving) leaving = true; else onclose(); };

  // ---- Moving and sizing with a finger ----
  /** `gx`, `gy`: where on the widget the finger is; `w`, `h`: its size on the screen; `x`, `y`: the finger. */
  interface Held { id: string; /** Its page: two pages may have widgets with the same id. */ page: string; pointer: number; sx: number; sy: number; x: number; y: number; gx: number; gy: number; w: number; h: number; moving: boolean }
  let held = $state.raw<Held | null>(null);
  const flying = $derived(held?.moving ? pages.find((p) => p.id === held!.page)?.[form].find((w) => w.id === held!.id) : undefined);
  let sizing = $state.raw<{ pointer: number; way: string; x: number; y: number; dx: number; dy: number; cols: number; rows: number; stepX: number; stepY: number; w: number; h: number } | null>(null);
  /** Over the place that removes it; the side whose page is next. */
  let binned = $state(false), side = $state(0);
  let head = $state<HTMLElement>();
  let before: Page[] | null = null, hold: ReturnType<typeof setTimeout> | undefined, turning: ReturnType<typeof setTimeout> | undefined, placedAt = 0, made = '';
  /** Until when the screens are on the move and nothing is placed. */
  let calm = 0;
  onDestroy(() => { clearTimeout(hold); clearTimeout(turning); });

  const grab = (pointer: number) => { try { box?.setPointerCapture(pointer); } catch { /* already lifted */ } };
  function lift() {
    if (!held) return;
    clearTimeout(hold);
    before = pages; made = '';
    held = { ...held, moving: true };
    chosen = held.id; pageId = held.page; drawer = ''; leaving = false;
    grab(held.pointer);
    tap();
  }
  function down(e: PointerEvent) {
    if (e.button > 0 || held || sizing) return;
    const el = e.target as HTMLElement, cell = el.closest<HTMLElement>('[data-id]'), id = cell?.dataset.id;
    if (!cell || !id) return;
    ownTouch(e, () => !!held?.moving || !!sizing);
    const way = el.closest<HTMLElement>('[data-way]')?.dataset.way, r = cell.getBoundingClientRect();
    if (way) {
      const slide = slides[index], spot = slide.spots.find((x) => x.w.id === id)!;
      before = pages;
      sizing = { pointer: e.pointerId, way, x: e.clientX, y: e.clientY, dx: 0, dy: 0, cols: spot.cols, rows: spot.rows, stepX: r.width / spot.cols, stepY: r.height / spot.rows, w: r.width, h: r.height };
      drawer = '';
      grab(e.pointerId);
      tap();
      return;
    }
    held = { id, page: here.id, pointer: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, gx: e.clientX - r.left, gy: e.clientY - r.top, w: r.width, h: r.height, moving: false };
    if (e.pointerType !== 'mouse') hold = setTimeout(lift, 260);
  }
  function move(e: PointerEvent) {
    if (sizing?.pointer === e.pointerId) {
      const dx = sizing.way === 'y' ? 0 : e.clientX - sizing.x, dy = sizing.way === 'x' ? 0 : e.clientY - sizing.y;
      sizing = { ...sizing, dx, dy };
      // A little past the middle of the next cell is enough.
      const next = sized(widget!, sizing.cols + Math.round(dx / sizing.stepX), sizing.rows + Math.round(dy / sizing.stepY));
      if (spanOf(next, shape) !== spanOf(widget!, shape) || next.h !== widget!.h) { pages = withList(list.map((w) => (w.id === chosen ? next : w))); tap(); }
      return;
    }
    if (held?.pointer !== e.pointerId) return;
    if (!held.moving) {
      const dx = Math.abs(e.clientX - held.sx), dy = Math.abs(e.clientY - held.sy);
      if (Math.hypot(dx, dy) < 10) return;
      // Sideways over a widget that is not chosen goes to the next page, as in the panel. Anything else moves it.
      if (e.pointerType !== 'mouse' && held.id !== chosen && dx >= dy) { clearTimeout(hold); held = null; return; }
      lift();
    }
    held = { ...held!, x: e.clientX, y: e.clientY };
    binned = !!head && e.clientY < head.getBoundingClientRect().bottom;
    const r = box!.getBoundingClientRect(), to = binned ? 0 : e.clientX < r.left + 34 ? -1 : e.clientX > r.right - 34 ? 1 : 0;
    if (to !== side) { side = to; clearTimeout(turning); if (to) turning = setTimeout(turn, 380); }
    settle();
  }
  /** The finger stays at an edge: the page beside it, or a new one after the last. */
  async function turn() {
    if (!held?.moving || !side) return;
    const i = index + side;
    if (i >= slides.length) {
      const last = pages.at(-1)!;
      if (made || !last[form].filter((w) => w !== flying).length) return;
      made = crypto.randomUUID();
      pages = [...pages, { id: made, name: t('newPage'), phone: [], tablet: [] }];
      await tick();
    }
    if (i < 0) return;
    goTo(i);
    turning = setTimeout(() => { if (side) turning = setTimeout(turn, 420); else settle(); }, 470);
  }
  /** Puts it in the place nearest to where it is held; the others make room. Not while it waits at an edge: it is on its way to another page. */
  function settle() {
    if (!held?.moving || binned || side || Date.now() < calm || Date.now() - placedAt < 140) return;
    const grid = box!.children[index] as HTMLElement | undefined, slide = slides[index], w = flying;
    if (!grid || !slide || !w) return;
    const r = grid.getBoundingClientRect(), from = pages.find((p) => p[form].includes(w))!;
    const x = Math.max(0, Math.min(shape.columns, ((held.x - held.gx + held.w / 2 - r.left) / r.width) * shape.columns)), y = Math.max(0, Math.min(slide.rows, ((held.y - held.gy + held.h / 2 - r.top) / r.height) * slide.rows));
    const was = from.id === slide.page.id ? from[form].indexOf(w) : -1, rest = slide.page[form].filter((o) => o !== w);
    const i = placeNear(rest, w, shape, rows, slide.at, x, y, was);
    if (i < 0 || i === was) return;
    placedAt = Date.now();
    // Two pages may each have, say, the clock that came with them.
    const one = rest.some((o) => o.id === w.id) ? { ...w, id: crypto.randomUUID() } : w;
    pages = pages.map((p) => (p.id === slide.page.id ? { ...p, [form]: [...rest.slice(0, i), one, ...rest.slice(i)] } : p === from ? { ...p, [form]: p[form].filter((o) => o !== w) } : p));
    held = { ...held, id: one.id, page: slide.page.id };
    chosen = one.id; pageId = slide.page.id;
  }
  function up(e: PointerEvent) {
    if (e.pointerId !== held?.pointer && e.pointerId !== sizing?.pointer) return;
    clearTimeout(hold); clearTimeout(turning);
    const was = held, dropped = e.type === 'pointerup';
    if (was?.moving && dropped) { placedAt = calm = side = 0; settle(); }
    const id = held?.id ?? '', from = held?.page, out = binned;
    held = null; sizing = null; binned = false; side = 0;
    if (before) {
      if (!dropped) pages = before;
      else if (out) { pages = pages.map((p) => (p.id === from ? { ...p, [form]: p[form].filter((w) => w.id !== id) } : p)); chosen = ''; }
      // The new page only stays if something was left on it.
      if (made && !pages.find((p) => p.id === made)?.[form].length) pages = pages.filter((p) => p.id !== made);
      if (!pages.some((p) => p.id === here.id)) here = { id: pages.at(-1)!.id, at: 0 };
      if (!pages.some((p) => p.id === pageId && p[form].some((w) => w.id === chosen))) { pageId = here.id; chosen = ''; }
      if (before !== pages) past = [...past.slice(-49), before];
      before = null; made = '';
      if (chosen) void tick().then(() => show(chosen));
      return;
    }
    if (was && dropped) { tap(); if (chosen === was.id) chosen = ''; else { pageId = here.id; chosen = was.id; } drawer = ''; leaving = false; }
  }
  const none = async () => null;
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={(e) => { if (e.key === 'Escape' && !adding) leave(); }} />
<div class="editor" role="dialog" aria-modal="true" aria-label={t('editorTitle')}>
  <header bind:this={head}>
    {#if held?.moving}<span class="bin" class:over={binned}><Trash size="1.2em" />{t('editorBin')}</span>
    {:else}
    <button class="soft" onclick={leave}>{t(leaving ? 'editorDrop' : 'cancel')}</button>
    <button class="which" aria-expanded={drawer === 'pages'} onclick={() => { chosen = ''; drawer = drawer === 'pages' ? '' : 'pages'; }}><span>{t('editorOf', { name: pageName(page, t) })}</span><Down size="1.1em" /></button>
    {#if live.sample}<span class="made">{t('aloneData')}</span>{/if}
    <button class="go" disabled={busy} onclick={store}>{t('save')}</button>
    {/if}
  </header>

  <div class="middle">
  <div class="screens screen" class:busy={held?.moving || sizing} bind:this={box} bind:clientWidth={boxW} bind:clientHeight={boxH} use:dragArea={() => !!held?.moving || !!sizing} onpointerdown={down} onscroll={scrolled} role="presentation">
    {#each slides as s, i (`${s.page.id}:${s.at}`)}
      <section class="grid split" aria-label={pageName(s.page, t)} style:grid-template-columns="repeat({shape.columns}, minmax(0, 1fr))" style:grid-template-rows="repeat({s.rows}, minmax(0, 1fr))">
        {#each s.spots as { w, col, row, cols: c, rows: h } (w.id)}
          {@const on = w.id === chosen && s.page.id === page.id}
          <article class="cell" class:plain={w.plain} class:on class:hole={flying === w} data-id={w.id} data-type={w.type}
            style="{flying === w ? '' : cardStyle(w)};grid-column:{col} / span {c};grid-row:{row} / span {h}">
            {#if Math.abs(i - index) < 2}<div class="inside" inert><Cell {w} {shape} {live} {t} {now} armed="" showing={(on ? shown?.id : w.stack?.at(-1)?.id) ?? ''} sure={() => false} act={none} say={() => {}} onkill={() => {}} /></div>{/if}
            {#if on && !held?.moving}
              <span class="grip x" data-way="x"></span><span class="grip y" data-way="y"></span><span class="grip xy" data-way="xy"></span>
              {#if sizing}<b class="measure">{spanOf(w, shape)} × {w.h}</b>{/if}
            {/if}
          </article>
        {:else}<p class="empty">{t('editorEmpty')}</p>{/each}
      </section>
    {/each}
  </div>
  {#if held?.moving}
    {@const left = slides[index - 1]?.page}
    {@const right = slides[index + 1]?.page}
    {#if left}<span class="beside left" class:near={side < 0}><Left size="1.3em" />{left.id === here.id ? '' : pageName(left, t)}</span>{/if}
    <span class="beside right" class:near={side > 0}>{#if right}<Right size="1.3em" />{right.id === here.id ? '' : pageName(right, t)}{:else}<Plus size="1.3em" />{t('newPage')}{/if}</span>
  {/if}
  </div>

  {#if drawer === 'pages'}
    <div class="drawer">{#each pages as p (p.id)}<button class="soft" aria-pressed={p.id === page.id} onclick={() => { drawer = ''; const i = slides.findIndex((x) => x.page.id === p.id); if (i >= 0) goTo(i, false); }}>{pageName(p, t)}</button>{/each}</div>
  {:else if widget && drawer === 'color'}
    <div class="drawer">
      <em>{t('colorBack')}</em>{#each colors as c, i (c)}<button class="dot" class:auto={!c} aria-label={c || t('accentDefault')} title={c || t('accentDefault')} aria-pressed={widget.background === c} style:background={c || 'var(--card)'} onclick={() => edit((w) => ({ ...w, background: c }))}></button>{/each}
      <em>{t('colorAccent')}</em>{#each accents as c (c)}<button class="dot" class:auto={!c} aria-label={c || t('accentDefault')} title={c || t('accentDefault')} aria-pressed={widget.accent === c} style:background={c || 'var(--accent)'} onclick={() => edit((w) => ({ ...w, accent: c }))}></button>{/each}
    </div>
  {:else if widget?.type === 'stack' && drawer === 'stack'}
    <div class="drawer">
      {#each widget.stack ?? [] as x (x.id)}<span class="part" class:seen={shown?.id === x.id}><button class="name" aria-pressed={shown?.id === x.id} onclick={() => (part = x.id)}>{x.title || widgetName(x.type, t)}</button><button aria-label="{t('remove')}: {x.title || widgetName(x.type, t)}" onclick={() => dropPart(x.id)}><X size="1.1em" /></button></span>{/each}
      {#if (widget.stack?.length ?? 0) < maxStack}<button class="soft" onclick={() => (adding = 'stack')}><Plus size="1.1em" />{t('stackAdd')}</button>{/if}
    </div>
  {:else if shown && widget && drawer === 'look'}
    <div class="drawer"><LookPick w={shown} {t} onpick={setLook} /></div>
  {:else if widget && drawer === 'source'}
    <div class="drawer">
      {#if widget.type === 'buttons'}
        <button class="soft" aria-pressed={!widget.source} onclick={() => edit((w) => ({ ...w, source: '' }))}>{t('allGroups')}</button>
        {#each live.groups as g (g.id)}<button class="soft" aria-pressed={widget.source === g.id} onclick={() => edit((w) => ({ ...w, source: g.id }))}>{g.name}</button>{/each}
      {:else}{#each live.groups.flatMap((g) => g.buttons) as b (b.id)}<button class="soft" aria-pressed={widget.source === b.id} onclick={() => edit((w) => ({ ...w, source: b.id }))}>{b.name}</button>{/each}{/if}
    </div>
  {/if}

  <footer>
    {#if held?.moving}{@render dots()}
    {:else if widget}
      <button class="act" aria-pressed={drawer === 'color'} onclick={() => (drawer = drawer === 'color' ? '' : 'color')}><Palette size="1.2em" />{t('color')}</button>
      {#if shown && looksOf(shown.type).length}<button class="act" aria-pressed={drawer === 'look'} onclick={() => (drawer = drawer === 'look' ? '' : 'look')}><Chart size="1.2em" />{t(isChart(shown.type) ? 'chart' : 'look')}</button>{/if}
      {#if widget.type === 'buttons' || widget.type === 'button'}<button class="act" aria-pressed={drawer === 'source'} onclick={() => (drawer = drawer === 'source' ? '' : 'source')}><Target size="1.2em" />{t('editorShows')}</button>{/if}
      <button class="act" aria-pressed={drawer === 'stack'} onclick={() => { if (widget.type === 'stack') drawer = drawer === 'stack' ? '' : 'stack'; else toStack(); }}><StackIcon size="1.2em" />{t(widget.type === 'stack' ? 'w_stack' : 'makeStack')}</button>
      <button class="act out" onclick={remove}><Trash size="1.2em" />{t('remove')}</button>
      <button class="go" onclick={() => { chosen = ''; drawer = ''; }}><Check size="1.2em" />{t('done')}</button>
    {:else}
      <button class="go" onclick={() => { adding = 'page'; kind = ''; }}><Plus size="1.2em" />{t('editorAdd')}</button>
      <button class="act" disabled={!past.length} onclick={undo}><Undo size="1.2em" />{t('undo')}</button>
      <span class="hint">{leaving ? t('editorUnsaved') : t('editorHint')}</span>
      {@render dots()}
    {/if}
  </footer>
</div>

{#snippet dots()}
  <span class="dots" class:wide={held?.moving} aria-hidden="true">{#each pages as p (p.id)}{#if p.id === here.id}{@const Icon = pageIcon(p, form)}<i class="now"><Icon size="1.25em" /></i>{:else}<i></i>{/if}{/each}</span>
{/snippet}

{#if held?.moving && flying}
  <div class="flying screen" class:out={binned} style="width:{held.w}px;height:{held.h}px;transform:translate({held.x - held.gx}px,{held.y - held.gy}px) scale({binned ? .6 : .94})" inert>
    <section class="grid split"><article class="cell" class:plain={flying.plain} data-type={flying.type} style={cardStyle(flying)}><div class="inside"><Cell w={flying} {shape} {live} {t} {now} armed="" showing={flying.stack?.at(-1)?.id ?? ''} sure={() => false} act={none} say={() => {}} onkill={() => {}} /></div></article></section>
  </div>
{/if}

{#if adding}
  <Sheet title={t(adding === 'stack' ? 'stackAdd' : 'editorAdd')} {t} onclose={() => { adding = ''; if (widget?.type === 'stack' && (widget.stack?.length ?? 0) < 2) undo(); }}>
    <div class="kinds"><button class="soft" aria-pressed={!kind} onclick={() => (kind = '')}>{t('searchAll')}</button>{#each library as [k] (k)}<button class="soft" aria-pressed={kind === k} onclick={() => (kind = k)}>{t(k)}</button>{/each}</div>
    <div class="library">{#each offered as [type, , Icon] (type)}<button onclick={() => add(type)}><Icon size="1.5em" /><span>{widgetName(type, t)}</span></button>{/each}</div>
  </Sheet>
{/if}

<style>
  .editor { position: fixed; inset: 0; z-index: 32; background: var(--backdrop, var(--bg)); color: var(--text); display: flex; flex-direction: column; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  header, footer { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 14px; }
  header { justify-content: space-between; }
  .made { min-width: 0; padding: 5px 13px; border-radius: 999px; background: color-mix(in srgb, var(--warn) 20%, transparent); color: var(--warn); font-size: .85rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 34rem) { .made { display: none; } }
  footer { overflow-x: auto; scrollbar-width: none; padding: 6px 14px 8px; }
  button { font: inherit; }
  .which { min-width: 0; flex: 0 1 auto; overflow: hidden; display: flex; align-items: center; gap: 6px; min-height: 42px; border: 0; background: none; color: var(--text); font-weight: 650; white-space: nowrap; }
  .which span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .which :global(svg) { flex: none; }
  .go, .soft, .act { flex: none; min-height: 42px; border: 0; border-radius: 999px; padding: 6px 18px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; }
  .go { background: var(--accent); color: var(--on-accent); }
  .soft, .act { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .act.out { color: var(--danger); }
  [aria-pressed='true']:not(.dot) { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  button:disabled { opacity: .45; }
  .hint { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  footer .go:last-child { margin-left: auto; }
  .hint { color: var(--muted); font-size: .9rem; margin-left: 6px; line-height: 1.2; }
  @media (max-width: 34rem) { header .go, header .soft { padding: 6px 13px; } header { padding: 6px 10px; gap: 4px; } .which { font-size: .95rem; padding: 0 2px; } }
  .screens { flex: 1; min-height: 0; display: flex; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; }
  section { scroll-snap-align: start; scroll-snap-stop: always; }
  .cell.cell { animation: none; outline: 1px dashed color-mix(in srgb, var(--text) 32%, transparent); outline-offset: 2px; touch-action: pan-x; }
  .cell.on { outline: 2.5px solid var(--accent); touch-action: none; }
  .cell.hole { background: color-mix(in srgb, var(--accent) 12%, transparent); border-color: transparent; }
  .cell.hole > .inside { visibility: hidden; }
  .middle { flex: 1; min-height: 0; display: flex; position: relative; }
  .busy.screens { scroll-snap-type: none; overflow-x: hidden; }
  .flying { position: fixed; left: 0; top: 0; z-index: 34; pointer-events: none; display: flex; opacity: .95; transition: opacity .15s; }
  .flying.out { opacity: .5; }
  .flying .grid.grid { flex: 1; padding: 0; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .flying .cell { outline: 2.5px solid var(--accent); outline-offset: 0; box-shadow: 0 18px 40px rgb(0 0 0 / .5); background-color: var(--card); }
  .beside { position: absolute; z-index: 4; top: 8px; bottom: 8px; width: 30px; display: flex; align-items: center; justify-content: center; gap: 8px; writing-mode: vertical-rl; font-size: .85rem; white-space: nowrap; pointer-events: none;
    background: color-mix(in srgb, var(--accent) 24%, var(--bg)); color: var(--text); opacity: .8; transition: width .15s, background .15s; }
  .beside.left { left: 0; border-radius: 0 12px 12px 0; }
  .beside.right { right: 0; border-radius: 12px 0 0 12px; }
  .beside.near { width: 46px; opacity: 1; background: var(--accent); color: var(--on-accent); }
  .bin { flex: 1; min-height: 42px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1.5px dashed var(--danger); border-radius: 999px; color: var(--danger); font-weight: 600; }
  .bin.over { background: var(--danger); color: #fff; }
  .dots { margin-left: auto; flex: none; display: flex; align-items: center; gap: 7px; min-height: 42px; padding-left: 10px; }
  .dots.wide { margin: 0 auto; padding: 0; }
  @media (orientation: portrait) { .hint { display: none; } .dots { gap: 5px; padding: 0; } }
  .dots i { width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--text) 30%, transparent); }
  .dots .now { width: auto; height: auto; background: none; color: var(--accent); display: grid; }
  .inside { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: inherit; gap: inherit; }
  /* More to touch than what shows. */
  .grip { position: absolute; z-index: 2; touch-action: none; display: grid; place-items: center; }
  .grip.x { right: 0; top: 0; bottom: 44px; width: 32px; justify-items: end; }
  .grip.y { left: 0; right: 44px; bottom: 0; height: 32px; align-items: end; }
  .grip.xy { right: 0; bottom: 0; width: 52px; height: 52px; place-items: end; }
  .grip::after { content: ''; background: var(--accent); border: 2px solid var(--bg); border-radius: 9px; }
  .grip.x::after { width: 10px; height: min(48px, 70%); margin-right: 2px; }
  .grip.y::after { height: 10px; width: min(48px, 70%); margin-bottom: 2px; }
  .grip.xy::after { width: 24px; height: 24px; border-width: 3px; border-radius: 50%; margin: 0 4px 4px 0; }
  .measure { position: absolute; z-index: 3; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 6px 18px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-size: 1.3rem; white-space: nowrap; }
  .empty { grid-column: 1 / -1; margin: auto; color: var(--muted); }
  .drawer { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 14px; overflow-x: auto; scrollbar-width: none; }
  .drawer em { flex: none; font-style: normal; color: var(--muted); font-size: .88rem; }
  .drawer em:not(:first-child) { margin-left: 14px; }
  .dot { flex: none; width: 38px; height: 38px; padding: 0; border-radius: 50%; border: 2px solid var(--line); }
  .dot.auto { border-style: dashed; }
  .dot[aria-pressed='true'] { outline: 3px solid var(--accent); outline-offset: 1px; }
  .part { flex: none; display: flex; align-items: center; overflow: hidden; border: 1px solid var(--line); border-radius: 999px; }
  .part .name.name { width: auto; padding: 0 4px 0 14px; color: var(--text); background: none; }
  .part.seen { border-color: var(--accent); }
  .part button { width: 42px; height: 40px; display: grid; place-items: center; border: 0; background: none; color: var(--muted); }
  .kinds { flex: none; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .library { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 10px; }
  .library button { min-width: 0; min-height: 5.2rem; display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 16px; background: var(--glass, var(--card)); color: var(--text); text-align: left; }
  .library button > :global(svg) { color: var(--accent); }
  .library span { font-size: .92rem; line-height: 1.2; }
</style>

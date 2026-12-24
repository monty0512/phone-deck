<script lang="ts">
  import { sideways } from './sideways.ts';
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Left from '@tabler/icons-svelte/icons/arrow-left';
  import Right from '@tabler/icons-svelte/icons/arrow-right';
  import Phone from '@tabler/icons-svelte/icons/device-mobile';
  import Tablet from '@tabler/icons-svelte/icons/device-tablet';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Rotate from '@tabler/icons-svelte/icons/rotate-2';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Cross from '@tabler/icons-svelte/icons/x';
  import Grip from '@tabler/icons-svelte/icons/grip-vertical';
  import { onMount, untrack } from 'svelte';
  import EditBar, { type Panel } from './EditBar.svelte';
  import { cursorOf, edgeAt } from './edges.ts';
  import { restyled } from './looks.ts';
  import WidgetGallery from './WidgetGallery.svelte';
  import { builtIn, columns, defaultPages, maxRows, maxStack, place, turns, type Form, type Page, type Placed, type WidgetType } from '../../shared/layout.ts';
  import type { Group } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import Cell from './Cell.svelte';
  import type { Key, T } from './i18n.ts';
  import { pageName, shapeOf, spanOf, tallOf } from './layout.ts';
  import { doubled, freshWidget, widgetName } from './library.ts';
  import { pageIcon } from './pageicons.ts';
  import { drawn, endless, freeCells, pinned, putAt, putFree, rowsFor, sized } from './screens.ts';
  import { bare, tidy } from './edits.ts';
  import { Live } from './live.svelte.ts';
  import { clearUndo, hideBin, offerUndo, overBin, showBin } from './bin.svelte.ts';
  import { moveTo, sortable } from './sortable.ts';
  import { cardStyle } from './theme.ts';
  import './widgets.css';

  interface Props { saved: Page[]; device: string; groups: Group[]; online: number; lang: string; t: T; /** A type of widget to show ready to be turned on. */ seek?: string; save: (pages: Page[]) => Promise<void>; dirty: boolean }
  let { saved, device, groups, online, lang, t, seek = '', save, dirty = $bindable() }: Props = $props();

  const nameOf = (type: WidgetType) => widgetName(type, t);

  const live = new Live('/api/stream?editor');
  let now = $state(Date.now());
  let pages = $state.raw(untrack(() => saved));
  let kept = $state.raw(untrack(() => saved));
  let past = $state.raw<Page[][]>([]);
  let pageId = $state(untrack(() => saved[0].id));
  let form = $state<Form>('phone');
  let upright = $state(false);
  let chosen = $state('');
  let error = $state<Key | ''>('');
  let busy = $state(false);
  let room = $state(0);
  let root = $state<HTMLElement>();
  let grid = $state<HTMLElement>();
  let drag = $state.raw<{ id: string; x: number; y: number; moved: boolean; fresh: Placed | null; name: string; before: Page[]; /** Where on the widget it is held, from 0 to 1. */ gx: number; gy: number; carried: Placed; base: Placed[]; tried: string } | null>(null);
  let resize = $state.raw<{ way: string; x: number; y: number; stepX: number; stepY: number; before: Page[]; from: Placed[]; apart: Placed[] | null } | null>(null);

  const page = $derived(pages.find((p) => p.id === pageId) ?? pages[0]);
  const list = $derived(page[form]);
  const widget = $derived(list.find((w) => w.id === chosen));
  /** Inside a stack, the widget being set up: the one its place shows here. */
  let part = $state('');
  const child = $derived(widget?.type === 'stack' ? widget.stack?.find((x) => x.id === part) ?? widget.stack?.[0] : undefined);
  const focus = $derived(child ?? widget);
  const shape = $derived(shapeOf(form, upright));
  const other = $derived<Form>(form === 'phone' ? 'tablet' : 'phone');
  // Ordinary screens: the widgets are drawn at their real size and then shrunk to fit.
  const size = $derived(form === 'phone' ? (upright ? [390, 844] : [844, 390]) : upright ? [820, 1180] : [1180, 820]);
  // A phone shows the page as the screens it is split into, each widget where the phone will put it
  // (header and dots take about 57 px, the grid's padding 24 px, and the phone's text is 17.5 px).
  const phoneRows = $derived(rowsFor(size[1] - 67 - 14, 17.5));
  const rows = $derived(form === 'phone' ? phoneRows : endless);
  const moving = $derived(!!drag?.moved || !!resize);
  const screens = $derived.by(() => { const l = drawn(list, shape, rows, moving); return l.length ? l : [{ spots: [], rows: form === 'phone' ? rows : 4 }]; });
  // Lying down, the whole screen fits between the bars; standing up it would be too small for that.
  let windowHeight = $state(900);
  const tallest = $derived(upright ? 620 : Math.max(260, Math.min(620, windowHeight - 660)));
  const scale = $derived(Math.min(1, room / size[0], tallest / size[1]));
  let tall = $state(false);
  $effect(() => { void list; void shape; void now; if (grid && form !== 'phone') tall = grid.scrollHeight > grid.clientHeight + 4; else tall = false; });
  const known = $derived(new Set(kept.flatMap((p) => [...p.phone, ...p.tablet].map((w) => w.id))));
  const same = (a: Page[], b: Page[]) => a === b || JSON.stringify(a) === JSON.stringify(b);
  $effect(() => { dirty = !same(pages, kept); });

  // Arriving from the panel's "Set up on the PC": the first widget of that type still off, on whatever page it is.
  $effect(() => {
    if (!seek) return;
    untrack(() => {
      for (const kind of ['phone', 'tablet'] as const) for (const p of pages) for (const w of p[kind]) {
        const off = [w, ...(w.stack ?? [])].find((x) => x.type === seek && x.source !== 'on');
        if (off) { pageId = p.id; form = kind; chosen = w.id; if (off !== w) part = off.id; return; }
      }
    });
  });
  // The words are off until someone turns them on, so choosing the widget shows the switch.
  const offNow = $derived((focus?.type === 'lyrics' || focus?.type === 'player') && focus.source !== 'on' ? focus.id : '');
  $effect(() => { if (offNow) drawer = { id: offNow, what: 'content' }; });

  // ---- The connected devices show each change while it is being made ----
  let timer: ReturnType<typeof setTimeout>;
  let queue: Promise<unknown> = Promise.resolve();
  const send = (draft: Page[] | null) => (queue = queue.then(() => api('POST', '/api/admin/preview', { pages: draft, device })).catch(() => {}));
  function show(next: Page[]) {
    pages = next;
    clearTimeout(timer);
    timer = setTimeout(() => send(same(pages, kept) ? null : pages), 200);
  }
  const forget = () => { if (dirty) void fetch('/api/admin/preview', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: null, device }) }); };

  onMount(() => {
    live.connect();
    const clock = setInterval(() => (now = Date.now()), 1000);
    return () => {
      live.close();
      clearInterval(clock);
      clearTimeout(timer);
      clearUndo(); hideBin();
      if (!same(pages, kept)) void send(null);
    };
  });

  // ---- Changes ----
  let typing = '';
  /** `key` joins a run of small changes, like typing a title, into one step back. */
  function change(next: Page[], key = '') {
    clearUndo();
    if (!key || key !== typing) past = [...past, pages].slice(-100);
    typing = key;
    error = '';
    show(next);
  }
  function undo() {
    if (!past.length || drag) return;
    clearUndo();
    typing = '';
    show(past[past.length - 1]);
    past = past.slice(0, -1);
  }
  const withPage = (patch: Partial<Page>, all = pages) => all.map((p) => (p.id === page.id ? { ...p, ...patch } : p));
  const withList = (next: Placed[]) => withPage({ [form]: next });

  /** What a widget shows is the same everywhere; its size belongs to each kind of device. */
  function everywhere(to: (w: Placed) => Placed, key = '') {
    const apply = (l: Placed[]) => l.map((w) => (w.id === chosen ? to(w) : w));
    change(withPage({ phone: apply(page.phone), tablet: apply(page.tablet) }), key);
  }
  function edit(patch: Partial<Placed>, key = '') {
    const at = child?.id;
    everywhere((w) => (at ? { ...w, stack: w.stack?.map((x) => (x.id === at ? { ...x, ...patch } : x)) } : { ...w, ...patch }), key && `${at ?? chosen}.${key}`);
  }

  // ---- Stacks ----
  const inStack = (to: (list: Placed[]) => Placed[], key = '') => everywhere((w) => ({ ...w, stack: to(w.stack ?? []) }), key);
  let stacking = $state(false);
  function addToStack(w: Placed) {
    stacking = false;
    inStack((l) => [...l, w]);
    part = w.id;
    drawer = { id: w.id, what: asks.includes(w.type) ? 'content' : 'stack' };
  }
  /** The place and size of a widget, for the one that takes over from it. */
  const spaceOf = ({ w, h, narrow, at, up }: Placed) => ({ w, h, narrow, at, up });
  /** The widget chosen becomes the first of a stack in its same place. */
  function makeStack() {
    const id = crypto.randomUUID();
    everywhere((w) => ({ ...place(w.id, 'stack', w.w, w.narrow), ...spaceOf(w), stack: [{ ...w, id }], turn: 0 }));
    part = id;
    drawer = { id, what: 'stack' };
    stacking = true;
  }
  /** And the last one left goes back to being just a widget. */
  const unstack = () => everywhere((w) => ({ ...w.stack![0], id: w.id, ...spaceOf(w) }));
  /** The page in view with every widget held where it is seen. */
  const still = () => pinned(list, shape, rows);
  /** Where a widget of a held page is: its screen and its first cell. */
  function whereIs(l: Placed[], id: string) {
    const all = drawn(l, shape, rows, true), s = all.findIndex((x) => x.spots.some((o) => o.w.id === id)), o = all[s].spots.find((x) => x.w.id === id)!;
    return { s, x: o.col - 1, y: o.row - 1, cols: o.cols, rows: o.rows, high: form === 'phone' ? all[s].rows : endless };
  }
  /** `way` says which sides move; without it, the right and the lower ones. */
  function resized(from: Placed[], cols: number, tall: number, way = 'se') {
    const o = whereIs(from, chosen), w = from.find((x) => x.id === chosen)!, [least, low] = [1, 1];
    const left = way.includes('w'), up = way.includes('n'), right = o.x + o.cols, foot = o.y + o.rows;
    const wide = Math.max(Math.min(least, o.cols), Math.min(left ? right : shape.columns, cols)), high = Math.max(Math.min(low, o.rows), Math.min(up ? foot : o.high, tall));
    // Past the edge it grows towards the other side, and with no room there it gets a screen of its own.
    return sized(from, w, shape, rows, o.s, left ? right - wide : o.x, up ? foot - high : o.y, wide, high);
  }
  const setSize = (cols: number, tall: number) => { const next = resized(still(), cols, tall); change(withList(next.apart ?? next.list)); };

  const create = freshWidget;
  /** They need something said before they are of any use. */
  const asks: WidgetType[] = ['note', 'chat', 'home', 'frame', 'lyrics', 'player'];
  function add(w: Placed) {
    change(withList(putFree(list, w, shape, rows, 0)));
    chosen = w.id;
    if (asks.includes(w.type)) drawer = { id: w.id, what: 'content' };
  }
  function double() {
    const w = doubled(widget!), there = page[other].find((x) => x.id === chosen);
    change(withPage({ [form]: putFree(list, w, shape, rows, whereIs(still(), chosen).s), ...(there && { [other]: [...page[other], { ...there, ...(({ id, stack }) => ({ id, ...(stack && { stack }) }))(w), at: undefined, up: undefined }] }) }));
    chosen = w.id;
  }
  function remove() {
    change(emptied(withList(still().filter((w) => w.id !== chosen))));
    chosen = '';
  }
  /** The last widget takes its page with it. */
  function emptied(next: Page[]): Page[] {
    if (next.length < 2 || !bare(next.find((p) => p.id === page.id)!)) return next;
    const i = next.findIndex((p) => p.id === page.id), rest = next.filter((_, k) => k !== i);
    pageId = rest[Math.max(0, i - 1)].id;
    return rest;
  }
  /** One cell that way, or as many as it takes to change places with who is there. */
  function move(dx: number, dy: number) {
    const from = still(), o = whereIs(from, chosen), w = from.find((x) => x.id === chosen)!, many = drawn(from, shape, rows).length;
    for (let k = 1; ; k++) {
      const x = o.x + dx * k, y = o.y + dy * k;
      if (x < 0 || y < 0 || x + o.cols > shape.columns || y + o.rows > o.high || k > endless) return;
      const next = putAt(from, w, shape, rows, o.s, x, y, o.cols, o.rows), to = whereIs(next, chosen);
      if ((to.x !== o.x || to.y !== o.y) && drawn(next, shape, rows).length <= many) return change(withList(next));
    }
  }

  const shownOn = $derived(page[other].some((w) => w.id === chosen) ? 'both' : form);
  function showOn(value: string) {
    const w = widget!;
    const there = page[other].some((x) => x.id === w.id);
    const copy = { ...w, ...(({ w, h, narrow }) => ({ w, h, narrow, at: undefined, up: undefined }))(create(w.type, other, w.id)) };
    change(withPage({
      [form]: value === other ? list.filter((x) => x.id !== w.id) : list,
      [other]: value === form ? page[other].filter((x) => x.id !== w.id) : there ? page[other] : [...page[other], copy],
    }));
    if (value === other) chosen = '';
  }

  function addPage() {
    const p: Page = { id: crypto.randomUUID(), name: t('newPage'), fine: true, phone: [], tablet: [] };
    change([...pages, p]);
    pageId = p.id;
    chosen = '';
  }
  function movePage(by: number) {
    const i = pages.findIndex((p) => p.id === page.id), next = [...pages];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    change(next);
  }
  function removePage() {
    if (page.phone.length + page.tablet.length && !confirm(t('removePageAsk', { name: pageName(page, t) }))) return;
    change(pages.filter((p) => p.id !== page.id));
    pageId = pages[0].id;
  }
  /** Out with it; the way back is the same as Undo's. */
  function binned(name: string, next: Page[]) { typing = ''; change(next); offerUndo(t('binGone', { name }), t('undo'), undo); }
  function dropPage(id: string) {
    const gone = pages.find((p) => p.id === id)!;
    binned(pageName(gone, t), pages.filter((p) => p !== gone));
    if (pageId === id) { pageId = pages[0].id; chosen = ''; }
  }
  function dropPart(id: string) {
    const x = widget!.stack!.find((y) => y.id === id)!;
    const apply = (l: Placed[]) => l.map((w) => (w.id === chosen ? { ...w, stack: w.stack?.filter((y) => y.id !== id) } : w));
    binned(x.title || nameOf(x.type), withPage({ phone: apply(page.phone), tablet: apply(page.tablet) }));
  }
  let near = $state(false);
  function restore() {
    change(defaultPages());
    pageId = pages[0].id;
    chosen = '';
  }

  async function store() {
    busy = true;
    clearTimeout(timer);
    await queue;
    const sent = tidy(pages);
    if (sent.length < pages.length) { pages = sent; if (!sent.some((p) => p.id === pageId)) { pageId = sent[0].id; chosen = ''; } }
    try {
      await save(sent);
      kept = sent;
      error = '';
    } catch (e) { error = e instanceof ApiError && e.message.startsWith('bad-value') ? 'badLayout' : 'saveFailed'; }
    busy = false;
  }

  // ---- Dragging ----
  function grab(e: PointerEvent, fresh: Placed | null, id: string, name: string) {
    // A finger scrolls the library; there it adds with a tap.
    if (e.button !== 0 || (fresh && e.pointerType === 'touch')) return;
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(), from = still();
    drag = { id, x: e.clientX, y: e.clientY, moved: false, fresh, name, before: pages, gx: fresh ? .5 : (e.clientX - b.left) / b.width, gy: fresh ? .5 : (e.clientY - b.top) / b.height,
      carried: fresh ?? from.find((w) => w.id === id)!, base: from.filter((w) => w.id !== id), tried: '' };
  }
  function dragged(e: PointerEvent) {
    if (resize) {
      const o = whereIs(resize.from, chosen), { way } = resize, dx = Math.round((e.clientX - resize.x) / resize.stepX), dy = Math.round((e.clientY - resize.y) / resize.stepY);
      const made = resized(resize.from, o.cols + (way.includes('w') ? -dx : way.includes('e') ? dx : 0), o.rows + (way.includes('n') ? -dy : way.includes('s') ? dy : 0), way), w = made.list.find((x) => x.id === chosen)!;
      if (spanOf(w, shape) !== spanOf(widget!, shape) || tallOf(w, shape) !== tallOf(widget!, shape)) { resize.apart = made.apart; show(withList(made.list)); }
      return;
    }
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      root!.setPointerCapture(e.pointerId);
      if (!drag.fresh) showBin();
    }
    near = overBin(e.clientX, e.clientY);
    const d = (drag = { ...drag, x: e.clientX, y: e.clientY, moved: true });
    if (near) return;
    const box = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.canvas [data-screen]');
    if (!box) {
      if (d.fresh && list.some((w) => w.id === d.id)) { show(d.before); drag = { ...d, tried: '' }; }
      return;
    }
    const css = getComputedStyle(box), b = box.getBoundingClientRect(), left = parseFloat(css.paddingLeft) * scale, top = parseFloat(css.paddingTop) * scale, gap = (parseFloat(css.columnGap) || 0) * scale;
    const s = Number(box.dataset.screen), high = screens[s]?.rows ?? rows, cols = spanOf(d.carried, shape), tall = tallOf(d.carried, shape);
    const stepX = (b.width - 2 * left + gap) / shape.columns, stepY = (b.height - 2 * top + gap) / high;
    const x = Math.round((e.clientX - b.left - left) / stepX - d.gx * cols), y = Math.round((e.clientY - b.top - top + box.scrollTop * scale) / stepY - d.gy * tall), now = [s, x, y].join();
    if (now === d.tried) return;
    drag = { ...d, tried: now };
    show(withList(putAt(d.base, d.carried, shape, rows, s, x, y, cols, tall)));
  }
  /** Keeps what the drag did as a single step back. */
  function settle(before: Page[]) {
    if (same(before, pages)) return;
    typing = '';
    past = [...past, before].slice(-100);
  }
  function drop() {
    if (resize) { if (resize.apart) show(withList(resize.apart)); settle(resize.before); resize = null; }
    if (drag?.moved && near) {
      const { before, base, carried } = drag;
      drag = null;
      show(emptied(withList(base))); settle(before); chosen = '';
      offerUndo(t('binGone', { name: carried.title || nameOf(carried.type) }), t('undo'), undo);
    }
    else if (drag?.moved) { settle(drag.before); if (list.some((w) => w.id === drag!.id)) chosen = drag.id; }
    drag = null; near = false;
    hideBin();
  }
  function cancel() {
    const before = drag?.moved ? drag.before : resize?.before;
    if (before) show(before);
    drag = resize = null; near = false;
    hideBin();
  }
  const wayOf = (e: PointerEvent) => edgeAt((e.currentTarget as HTMLElement).getBoundingClientRect(), e.clientX, e.clientY, e.pointerType !== 'mouse');
  /** Taken by an edge or a corner it changes its size; by the middle it moves. */
  function take(e: PointerEvent, w: Placed) {
    const way = e.button ? '' : wayOf(e), box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    chosen = w.id;
    if (!way) { grab(e, null, w.id, w.title || nameOf(w.type)); return; }
    const from = still(), o = whereIs(from, w.id);
    resize = { way, x: e.clientX, y: e.clientY, stepX: box.width / o.cols, stepY: box.height / o.rows, before: pages, from, apart: null };
    root!.setPointerCapture(e.pointerId);
  }
  const hover = (e: PointerEvent) => { if (!moving && e.pointerType === 'mouse') (e.currentTarget as HTMLElement).style.cursor = cursorOf(wayOf(e)); };

  function shortcut(e: KeyboardEvent) {
    if (e.key === 'Escape') return cancel();
    if (e.defaultPrevented || stacking || (e.target as HTMLElement).closest('input, textarea, select')) return;
    if (widget && e.key === 'Delete') { e.preventDefault(); remove(); }
    if (widget && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); double(); }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  }
  function cellKey(e: KeyboardEvent, id: string) {
    const by = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1] }[e.key];
    if (!by && !['Enter', ' ', 'Delete', 'Backspace'].includes(e.key)) return;
    e.preventDefault();
    chosen = id;
    if (by) move(by[0], by[1]);
    else if (e.key === 'Delete' || e.key === 'Backspace') remove();
  }
  const nothing = () => {};

  // ---- The bars ----
  /** What a widget has opens over the bar, and closes when another one is chosen. */
  let drawer = $state<{ id: string; what: Panel } | null>(null);
  const opened = $derived<Panel>(drawer && drawer.id === focus?.id ? drawer.what : '');
</script>

<svelte:window bind:innerHeight={windowHeight} onpointermove={dragged} onpointerup={drop} onpointercancel={cancel} onkeydown={shortcut} onpagehide={forget} onbeforeunload={(e) => { if (dirty) e.preventDefault(); }} />

<div class="editor" class:dragging={drag?.moved} bind:this={root}>
  <div class="bar-top">
    <div class="tabs" title={t('dragToSort')} use:sideways={page.id} use:sortable={{ move: (a, b) => change(moveTo(pages, (p) => p.id, a, b), 'sort-pages'), done: () => (typing = ''), drop: dropPage, drops: () => pages.length > 1 }}>
      {#each pages as p (p.id)}
        <button data-sort={p.id} aria-current={p.id === page.id ? 'page' : undefined} onclick={() => { pageId = p.id; chosen = ''; }}>{pageName(p, t)}</button>
      {/each}
      <button aria-label={t('newPage')} title={t('newPage')} onclick={addPage}><Plus size={18} /></button>
    </div>
    <div class="tools">
      {#each [['phone', Phone], ['tablet', Tablet]] as const as [f, Icon]}
        <button aria-pressed={form === f} onclick={() => { form = f; }}><Icon size={18} />{t(f)}</button>
      {/each}
      <button aria-label={t('rotate')} title={t('rotate')} onclick={() => (upright = !upright)}><Rotate size={18} /></button>
      <button aria-label={t('undo')} title={t('undo')} disabled={!past.length} onclick={undo}><Undo size={18} /></button>
      <button class="primary" disabled={!dirty || busy} onclick={store}>{t('save')}</button>
    </div>
  </div>
  {#if error}<p class="error" role="alert">{t(error)}</p>{/if}

  <div class="strip library">
    <WidgetGallery {live} {form} {t} {now} grid={[shape.columns, form === 'phone' ? phoneRows : maxRows]} row {add} grab={(e, w, name) => grab(e, w, w.id, name)} />
  </div>

  <div class="canvas" bind:clientWidth={room}>
      <span class="muted">{t('gridInfo', { form: t(form), side: t(upright ? 'upright' : 'wide').toLowerCase(), n: String(shape.columns) })}</span>
      {#snippet cellOf(w: Placed, column: string, row: string)}
        <div class="cell" class:plain={w.plain} class:chosen={chosen === w.id} class:unsaved={!known.has(w.id)} class:held={drag?.moved && drag.id === w.id} data-cell={w.id} style={cardStyle(w)}
          role="button" tabindex="0" aria-label={w.title || nameOf(w.type)} aria-pressed={chosen === w.id}
          style:grid-column={column} style:grid-row={row}
          onpointermove={hover} onpointerdown={(e) => take(e, w)} onkeydown={(e) => cellKey(e, w.id)}>
          <div class="inside" inert><Cell {w} {shape} {live} {t} {now} armed="" showing={(chosen === w.id && child?.id) || w.stack?.[0]?.id || '-'} sure={() => false} act={async () => null} say={nothing} onkill={nothing} /></div>
          {#if resize && chosen === w.id}<b class="measure">{spanOf(w, shape)} × {tallOf(w, shape)}</b>{/if}
        </div>
      {/snippet}
      {#each screens as o, k}
        {#if screens.length > 1}<span class="muted">{t('screenOf', { n: String(k + 1), m: String(screens.length) })}</span>{/if}
        <div class="frame" style:width="{size[0] * scale}px" style:height="{size[1] * scale}px">
          <div class="screen" style:width="{size[0]}px" style:height="{size[1]}px" style:transform="scale({scale})" style:--px="{1 / scale}px">
            <div class="label top">Phone Deck · {pageName(page, t)}</div>
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="grid" class:phone={form === 'phone'} data-screen={k} bind:this={grid} style:grid-template-columns="repeat({shape.columns}, minmax(0, 1fr))"
              style:grid-template-rows={form === 'phone' ? `repeat(${o.rows}, minmax(0, 1fr))` : undefined} onclick={(e) => { if (e.target === e.currentTarget) chosen = ''; }}>
              {#each o.spots as s (s.w.id)}{@render cellOf(s.w, `${s.col} / span ${s.cols}`, `${s.row} / span ${s.rows}`)}
              {:else}{#if !moving}<p class="empty">{t('emptyPage')}<br />{t('hiddenHere')}</p>{/if}{/each}
              {#if moving}{#each freeCells(o, shape.columns) as [x, y] (`${x},${y}`)}<i class="free" style:grid-column={x} style:grid-row={y}></i>{/each}{/if}
            </div>
            <div class="dots" style:gap="{Math.max(3, Math.min(26, (size[0] - 40) / pages.length - 18))}px">{#each pages.filter((p) => p[form].length || p === page) as p (p.id)}{@const Icon = pageIcon(p, form)}<span class:on={p === page}><Icon size="1.15em" /></span>{/each}</div>
          </div>
        </div>
      {/each}
      {#if tall}<span class="tall">{t(page.fit === false ? 'tallPage' : 'tallFit')}</span>{/if}
      <span class="muted">{t('liveHint')}{widget ? '' : ` ${t('pageHint')}`}</span>
    </div>

    <div class="props">
      <div class="strip options">
      {#if widget && focus}
        <EditBar {live} {now} w={widget} {focus} {shape} most={form === 'phone' ? phoneRows : maxRows} {t} {lang} {groups} disks={(live.snap?.disks ?? []).map((d) => d.name)}
          open={opened} onopen={(what) => (drawer = what ? { id: focus!.id, what } : null)} {edit} look={(look) => { const { source } = restyled(focus!, look); edit({ look, source }); }} size={setSize} stack={makeStack} {double} {remove}>
          {#snippet parts()}
            {@const list = widget!.stack ?? []}
            <div class="parts" title={t('dragToSort')} use:sideways={child?.id} use:sortable={{ move: (a, b) => inStack((l) => moveTo(l, (x) => x.id, a, b), 'sort-stack'), done: () => (typing = ''), drop: dropPart, drops: () => list.length > 1 }}>
              {#each list as x (x.id)}
                <span class="part" data-sort={x.id} class:on={x.id === child?.id}>
                  <button aria-pressed={x.id === child?.id} onclick={() => { part = x.id; drawer = { id: x.id, what: 'stack' }; }}><Grip size={14} />{x.title || nameOf(x.type)}</button>
                  {#if list.length > 1}<button class="out" aria-label="{t('remove')}: {x.title || nameOf(x.type)}" onclick={() => inStack((l) => l.filter((y) => y.id !== x.id))}><Cross size={14} /></button>{/if}
                </span>
              {/each}
            </div>
            {#if list.length < maxStack}<button class="small" onclick={() => (stacking = true)}><Plus size={16} />{t('stackAdd')}</button>{/if}
            <span class="chips"><span class="muted">{t('stackTurn')}</span>{#each turns as n (n)}<button aria-pressed={(widget!.turn ?? 0) === n} onclick={() => everywhere((w) => ({ ...w, turn: n }))}>{n === 0 ? t('stackNever') : n === 60 ? t('everyMinute') : t('everySeconds', { n: String(n) })}</button>{/each}</span>
            {#if list.length === 1}<button class="small" onclick={unstack}>{t('unstack')}</button>{/if}
          {/snippet}
          {#snippet places()}
            <span class="chips"><span class="muted">{t('barShowOn')}</span>{#each [['both', 'onBoth'], ['phone', 'onPhone'], ['tablet', 'onTablet']] as const as [v, name] (v)}<button aria-pressed={shownOn === v} onclick={() => showOn(v)}>{t(name)}</button>{/each}</span>
            <button class="small" aria-label={t('moveWidgetBack')} title={t('moveWidgetBack')} onclick={() => move(-1, 0)}><Left size={18} /></button>
            <button class="small" aria-label={t('moveWidgetOn')} title={t('moveWidgetOn')} onclick={() => move(1, 0)}><Right size={18} /></button>
            <small class="muted">{t('uprightOnly')}</small>
          {/snippet}
        </EditBar>
      {:else}
        {@const i = pages.indexOf(page)}
        <h2>{t('pageProps')}</h2>
        <label class="field"><span>{t('name')}</span>
          <input maxlength="30" value={page.name} placeholder={builtIn.includes(page.id) ? t(page.id as Key) : ''} oninput={(e) => change(withPage({ name: e.currentTarget.value }), `${page.id}.name`)} />
        </label>
          <button aria-label={t('pageLeft')} title={t('pageLeft')} disabled={i === 0} onclick={() => movePage(-1)}><Left size={18} /></button>
          <button aria-label={t('pageRight')} title={t('pageRight')} disabled={i === pages.length - 1} onclick={() => movePage(1)}><Right size={18} /></button>
        <label class="check" title={t('fitScreenHelp')}><input type="checkbox" checked={page.fit !== false} onchange={(e) => change(withPage({ fit: e.currentTarget.checked }))} />{t('fitScreen')}</label>
        <span class="end">
          <button onclick={restore}>{t('restore')}</button>
          <button class="danger" disabled={pages.length === 1} onclick={removePage}><Trash size={17} />{t('removePage')}</button>
        </span>
      {/if}
      </div>
    </div>
  <div class="foot muted"><span>{t('devicesNow', { n: String(online) })}</span><span role="status">{t(dirty ? 'unsaved' : 'allSaved')}</span></div>
</div>
{#if stacking}<WidgetGallery {live} {form} {t} {now} title={t('stackAdd')} without={['stack']} add={addToStack} onclose={() => (stacking = false)} />{/if}
{#if drag?.moved}<div class="ghost" class:near style:left="{drag.x}px" style:top="{drag.y}px">{drag.name}</div>{/if}

<style>
  .editor { display: flex; flex-direction: column; gap: 12px; }
  .editor.dragging { cursor: grabbing; user-select: none; }
  .bar-top { display: flex; justify-content: space-between; gap: 12px; }
  .tabs, .tools { display: flex; gap: 6px; align-items: center; }
  .tabs { min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .tabs button { flex: none; }
  .tools { flex: none; }
  .tabs button { background: none; border-color: transparent; color: var(--muted); max-width: 12rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tabs [aria-current] { background: var(--card); border-color: var(--line); color: var(--text); }
  .tabs button { cursor: grab; }
  .tabs:global(.sorting) button { cursor: grabbing; }
  .tabs :global(.held) { outline: 1.5px dashed var(--accent); color: var(--accent); }
  .check { display: flex; gap: 8px; align-items: center; cursor: pointer; white-space: nowrap; }
  .tools button { display: flex; align-items: center; gap: 6px; align-self: stretch; }
  button:disabled { opacity: .45; cursor: default; }
  /* Every menu lies along its own line: the widgets above the phone, what is chosen below it. */
  .strip { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 8px 10px; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .library > :global(*) { flex: 1; }
  .small { flex: none; display: flex; align-items: center; gap: 6px; padding: 6px 10px; font-size: .88rem; }
  .canvas { display: flex; flex-direction: column; align-items: center; gap: 10px; min-width: 0; text-align: center; }
  .frame { border-radius: calc(14px * var(--round)); outline: 6px solid var(--line); margin: 6px; overflow: hidden; background: var(--bg); text-align: left; }
  .screen { transform-origin: 0 0; display: flex; flex-direction: column; }
  .top { flex: none; padding: 8px 14px 4px; }
  .screen .grid { flex: 1 1 0; min-height: 0; }
  .screen .grid.phone { gap: 12px; padding: 6px 14px 8px; overflow: hidden; }
  .screen .grid.phone .cell { min-height: 0; container: cell / size; }
  .cell { position: relative; cursor: grab; touch-action: none; user-select: none; overflow: visible; outline-offset: 2px; }
  .cell.chosen, .cell:focus-visible { outline: calc(2 * var(--px)) solid var(--accent); outline-offset: 0; }
  .cell.unsaved { border: calc(1.5 * var(--px)) dashed var(--ok); }
  .cell.held { opacity: .45; }
  .ghost.near { opacity: .5; }
  .inside { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: inherit; gap: inherit; overflow: hidden; }
  .free { border: calc(1.5 * var(--px)) dashed var(--line); border-radius: calc(12px * var(--round)); min-height: 0; }
  .measure { position: absolute; z-index: 1; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: calc(4 * var(--px)) calc(14 * var(--px)); border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-size: calc(18 * var(--px)); white-space: nowrap; }
  .tall { color: var(--warn); font-size: .9rem; }
  .empty { grid-column: 1 / -1; align-self: center; text-align: center; color: var(--muted); }
  .dots { flex: none; display: flex; justify-content: center; align-items: center; gap: 26px; height: 34px; }
  .dots span { display: flex; color: var(--muted); }
  .dots .on { color: var(--accent); }
  .field { display: flex; flex-direction: column; gap: 5px; font-size: .88rem; min-width: 0; }
  .field > span:first-child { color: var(--muted); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips button { padding: 5px 10px; font-size: .85rem; }
  .chips button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .props { position: sticky; bottom: 8px; z-index: 3; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .props .strip { flex-wrap: wrap; box-shadow: 0 6px 22px rgb(0 0 0 / .28); }
  .options h2 { margin: 0 4px 0 0; white-space: nowrap; }
  .options .field { flex-direction: row; align-items: center; gap: 7px; white-space: nowrap; }
  .props .options { gap: 8px; }
  .options .field, .options .check { font-size: .86rem; }
  .options .field input { width: 7.5rem; padding: 6px 8px; font-size: .86rem; }
  .options > button, .end button { padding: 6px 10px; font-size: .88rem; }
  .options button { display: flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; }
  .end { display: flex; gap: 8px; margin-left: auto; }
  .parts { flex: 0 1 auto; min-width: 0; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .part { display: flex; flex: none; border: 1px solid var(--line); border-radius: var(--pill); }
  .part.on { border-color: var(--accent); }
  .part button { display: flex; align-items: center; gap: 5px; border: 0; background: none; padding: 5px 10px; font-size: .86rem; white-space: nowrap; cursor: grab; }
  .part.on button { color: var(--accent); }
  .part .out { padding: 5px 9px 5px 2px; color: var(--muted); cursor: pointer; }
  .part:global(.held) { outline: 1.5px dashed var(--accent); }
  .foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .ghost { position: fixed; transform: translate(12px, 12px); pointer-events: none; background: var(--accent); color: var(--on-accent); border-radius: calc(8px * var(--round)); padding: 5px 10px; font-size: .88rem; z-index: 10; }
  @media (max-width: 760px) {
    .bar-top { flex-direction: column; }
    .tools { flex-wrap: wrap; }
    .library { flex-wrap: wrap; }
    .props .options { flex-wrap: nowrap; overflow-x: auto; }
    .options > :global(*) { flex: none; }
  }
</style>

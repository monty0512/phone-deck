<script lang="ts">
  import { onMount } from 'svelte';
  import { teach } from './tips.svelte.ts';
  import Left from '@tabler/icons-svelte/icons/arrow-left';
  import Right from '@tabler/icons-svelte/icons/arrow-right';
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Cells from '@tabler/icons-svelte/icons/grid-dots';
  import X from '@tabler/icons-svelte/icons/x';
  import { onDestroy, tick, untrack } from 'svelte';
  import { maxStack, place, type Look, type Page, type Placed } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import { clearUndo, hideBin, offerUndo, overBin, showBin } from './bin.svelte.ts';
  import { bare, lyricsOn, savePages, tidy } from './edits.ts';
  import type { T } from './i18n.ts';
  import EditBar, { type Panel } from './EditBar.svelte';
  import { isUpright, pageName, spanOf, tallOf, type Shape } from './layout.ts';
  import { cursorOf, edgeAt } from './edges.ts';
  import { restyled } from './looks.ts';
  import { doubled, widgetName } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import { pageIcon } from './pageicons.ts';
  import { drawn, freeCells, holeAt, pinned, putAt, putFree, sized } from './screens.ts';
  import { blankPage, fitPages } from './cells.ts';
  import ScreenSheet from './ScreenSheet.svelte';
  import WidgetGallery from './WidgetGallery.svelte';
  import { tap } from './signal.ts';
  import { dragArea, moveTo, ownTouch, sortable } from './sortable.ts';
  import { cardStyle } from './theme.ts';

  /** The panel put together with a finger, like a phone's home screen: every page side by side; a tap chooses a widget, its edges size it, and holding it moves it, to another page too. Nothing changes until it is saved. */
  interface Props { live: Live; shape: Shape; /** How many the panel has: the bars here leave less room, but the rows are the same, only a little lower. */ panelRows: number; start: string; now: number; t: T; say: (text: string) => void; onclose: () => void }
  let { live, shape, panelRows, start, now, t, say, onclose }: Props = $props();

  let saved = $state.raw(untrack(() => live.pages));
  let pages = $state.raw(untrack(() => saved));
  let past = $state.raw<Page[][]>([]);
  let pageId = $state(untrack(() => (saved.some((p) => p.id === start) ? start : saved[0].id)));
  let chosen = $state('');
  let drawer = $state<Panel | 'pages' | 'hole'>('');
  /** The free place that was touched. */
  let hole = $state.raw<{ x: number; y: number; w: number; h: number } | null>(null);
  /** What the library is open for: a new widget or one more for the stack. */
  let adding = $state<'' | 'page' | 'stack'>('');
  /** Something from the gallery is on its way to its place. */
  let bringing = $state(false);
  let busy = $state(false), leaving = $state(false);

  const form = $derived(shape.form);
  const page = $derived(pages.find((p) => p.id === pageId) ?? pages[0]);
  const list = $derived(page[form]);
  const widget = $derived(list.find((w) => w.id === chosen));
  /** In a stack, the one that shows: its chart is the one that changes. */
  let part = $state('');
  const shown = $derived(widget?.stack?.find((x) => x.id === part) ?? widget?.stack?.at(-1) ?? widget);
  const dirty = $derived(pages !== saved);

  /** A page left empty goes away by itself: from here at once, and from the design when it is saved. One opened empty waits for its first widget, and while something is being moved everyone stays. */
  let had = $state.raw(new Set(untrack(() => (page[form].length ? [] : [page.id]))));
  const seen = $derived.by(() => { const l = pages.filter((p) => p[form].length || had.has(p.id) || p.id === made); return l.length ? l : pages.slice(0, 1); });
  /** After a page has gone, the one beside it is in view. */
  function stay(was: Page[]) {
    if (seen.some((p) => p.id === here.id)) return;
    const i = was.findIndex((p) => p.id === here.id), left = was.slice(0, i).reverse().concat(was.slice(i + 1)).find((p) => seen.some((x) => x.id === p.id)) ?? seen[0];
    here = { id: left.id, at: 0 }; pageId = left.id; chosen = '';
  }

  let box = $state<HTMLElement>();
  let boxW = $state(0);
  const rows = $derived(panelRows);
  // Other cells were chosen, or it is another screen now (a phone that unfolds): what was being changed goes into them.
  let cells = untrack(() => shape.cells), kind = untrack(() => shape.form);
  $effect.pre(() => {
    const next = shape.cells, now = shape.form;
    if (!next || (now === kind && next.join() === cells?.join())) return;
    cells = next; kind = now;
    untrack(() => {
      const clean = pages === saved, fit = (l: Page[]) => fitPages(l, now, next);
      saved = live.pages; pages = clean ? saved : fit(pages); past = past.map(fit);
      hole = null; drawer = ''; clearUndo();
      if (!pages.some((p) => p.id === pageId)) pageId = pages[0].id;
      here = { id: pageId, at: 0 };
    });
  });
  let dividing = $state(false);
  // Drawn exactly as the panel does; while something moves, a screen left empty stays until it is let go.
  const slides = $derived(boxW ? seen.flatMap((p) => {
    const l = p[form], screens = l.length ? drawn(l, shape, rows, !!held?.moving || !!sizing) : [];
    return (screens.length ? screens : [{ spots: [], rows }]).map((x, at) => ({ page: p, at, ...x }));
  }) : []);
  /** How many screens the page in view has. */
  const parted = $derived(slides.filter((x) => x.page.id === here.id).length);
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

  /** `key` joins a run of small changes, like typing a title, into one step back. */
  let typing = '';
  const put = (next: Page[], key = '') => { clearUndo(); if (!key || key !== typing) past = [...past.slice(-49), pages]; typing = key; pages = next; };
  const withList = (l: Placed[]) => pages.map((p) => (p.id === page.id ? { ...p, [form]: l } : p));
  /** The page in view with every widget held where it is seen. */
  const still = () => pinned(list, shape, rows);
  const edit = (change: (w: Placed) => Placed, key = '') => put(withList(list.map((w) => (w.id === chosen ? change(w) : w))), key);
  function undo() { clearUndo(); typing = ''; pages = past.at(-1)!; past = past.slice(0, -1); if (!pages.some((p) => p.id === pageId)) pageId = pages[0].id; if (!pages.some((p) => p.id === here.id)) here = { id: pageId, at: 0 }; chosen = ''; drawer = ''; }

  // ---- Size, colour, stack ----
  /** On the widget, or on the one that shows in its stack. */
  const change = (to: (w: Placed) => Placed, key = '') => { const id = shown!.id; edit((w) => (w.id === id ? to(w) : { ...w, stack: (w.stack ?? []).map((x) => (x.id === id ? to(x) : x)) }), key && `${id}.${key}`); };
  const setLook = (look: Look) => change((w) => restyled(w, look));
  function setSize(cols: number, tall: number) {
    const from = still(), all = drawn(from, shape, rows, true), s = all.findIndex((x) => x.spots.some((o) => o.w.id === chosen)), o = all[s].spots.find((x) => x.w.id === chosen)!;
    const next = sized(from, from.find((w) => w.id === chosen)!, shape, rows, s, o.col - 1, o.row - 1, cols, tall);
    put(withList(next.apart ?? next.list));
    if (next.apart) say(t('editorApart'));
    void tick().then(() => show(chosen));
  }
  function double() {
    const w = doubled(widget!), name = widget!.title || widgetName(widget!.type, t);
    put(withList(putFree(list, w, shape, rows, here.id === page.id ? here.at : 0)));
    chosen = w.id; drawer = '';
    say(`✓ ${t('editDoubled', { name })}`);
    void tick().then(() => show(chosen));
  }
  /** The place and size of a widget, for the one that takes over from it. */
  const spaceOf = ({ w, h, narrow, at, up }: Placed) => ({ w, h, narrow, at, up });
  function toStack() {
    edit((w) => ({ ...place(w.id, 'stack', w.w, w.narrow), ...spaceOf(w), stack: [{ ...w, id: crypto.randomUUID() }], turn: 0 }));
    adding = 'stack';
  }
  function dropPart(id: string) {
    // The last one left goes back to being just a widget.
    edit((w) => { const rest = (w.stack ?? []).filter((x) => x.id !== id); return rest.length === 1 ? { ...rest[0], id: w.id, ...spaceOf(w) } : { ...w, stack: rest }; });
    if (widget?.type !== 'stack') drawer = '';
  }
  let partsWere: Page[] | null = null;
  function sortPart(a: string, b: string) { partsWere ??= pages; pages = withList(list.map((w) => (w.id === chosen ? { ...w, stack: moveTo(w.stack ?? [], (x) => x.id, a, b) } : w))); }
  function sortedParts() { if (partsWere) { clearUndo(); past = [...past.slice(-49), partsWere]; } partsWere = null; }
  function binPart(id: string) {
    const x = widget!.stack!.find((y) => y.id === id)!, on = chosen;
    if (partsWere) { pages = partsWere; partsWere = null; }
    dropPart(id);
    offerUndo(t('binGone', { name: x.title || widgetName(x.type, t) }), t('undo'), () => { undo(); chosen = on; drawer = 'stack'; });
  }
  /** Whoever turned the words on does not have to do it again. */
  const ready = (w: Placed): Placed => ((w.type === 'lyrics' || w.type === 'player') && lyricsOn(pages) ? { ...w, source: 'on' } : w);
  async function add(made: Placed) {
    const fresh = ready(made);
    if (adding === 'stack') { edit((w) => ({ ...w, stack: [...(w.stack ?? []), fresh] })); drawer = 'stack'; }
    else { put(withList(putFree(list, fresh, shape, rows, here.id === page.id ? here.at : 0))); chosen = fresh.id; drawer = ''; }
    adding = '';
    await tick();
    show(chosen);
  }
  /** In the free place that was touched. */
  function fill(w: Placed) {
    if (!hole) return;
    put(withList(putAt(still(), ready(w), shape, rows, here.id === page.id ? here.at : 0, hole.x, hole.y, w.w, w.h)));
    chosen = w.id; drawer = ''; hole = null; tap();
  }
  function touchHole(x: number, y: number) {
    chosen = ''; leaving = false;
    const next = holeAt(slides[index], shape.columns, x - 1, y - 1);
    if (!next || (drawer === 'hole' && hole && hole.x === next.x && hole.y === next.y && hole.w === next.w && hole.h === next.h)) { drawer = ''; hole = null; return; }
    hole = next; drawer = 'hole'; tap();
  }
  function remove() { const was = pages; put(withList(still().filter((w) => w.id !== chosen))); chosen = ''; drawer = ''; had = new Set(); stay(was); }
  const show = (id: string) => { const i = slides.findIndex((x) => x.spots.some((y) => y.w.id === id)); if (i >= 0 && i !== index) goTo(i); };

  async function store() {
    if (!dirty) { void close(); return; }
    busy = true;
    const ok = await savePages(tidy(pages));
    busy = false;
    say(ok ? `✓ ${t('editorSaved')}` : t('actionFailed'));
    if (ok) onclose();
  }
  /** Leaving a page as empty as it was opened takes it away. */
  async function close() {
    if (saved.some(bare) && !saved.every(bare)) { busy = true; await savePages(tidy(saved)); busy = false; }
    onclose();
  }
  const leave = () => { if (dirty && !leaving) leaving = true; else void close(); };

  // ---- Moving and sizing with a finger ----
  /** `gx`, `gy`: where on the widget the finger is; `w`, `h`: its size on the screen; `x`, `y`: the finger. */
  interface Held { id: string; /** Its page: two pages may have widgets with the same id. */ page: string; pointer: number; sx: number; sy: number; x: number; y: number; gx: number; gy: number; w: number; h: number; moving: boolean }
  let held = $state.raw<Held | null>(null);
  const flying = $derived(held?.moving ? pages.find((p) => p.id === held!.page)?.[form].find((w) => w.id === held!.id) : undefined);
  let sizing = $state.raw<{ pointer: number; way: string; x: number; y: number; dx: number; dy: number; cols: number; rows: number; stepX: number; stepY: number; from: Placed[]; s: number; col: number; row: number; /** Pulled by its left or upper edge. */ left: boolean; up: boolean; /** What it becomes when it no longer fits there. */ apart: Placed[] | null } | null>(null);
  /** Over the place that removes it; the side whose page is next. */
  let binned = $state(false), side = $state(0);
  /** The page made by taking something past the last one. */
  let made = $state('');
  let before: Page[] | null = null, hold: ReturnType<typeof setTimeout> | undefined, turning: ReturnType<typeof setTimeout> | undefined;
  /** The pages as they were when it was picked up, without it: every place is tried on these, so whoever made room comes back. */
  let base: Page[] = [], carried: Placed | null = null, twin = '', tried = '';
  /** Until when the screens are on the move and nothing is placed. */
  let calm = 0;
  onDestroy(() => { clearTimeout(hold); clearTimeout(turning); hideBin(); clearUndo(); });

  /** The side of the chosen widget that is under a point: any of them pulls. */
  function edgeOf(e: PointerEvent): string {
    const cell = chosen && page.id === here.id ? box?.children[index]?.querySelector('.cell.on') : null;
    return cell ? edgeAt(cell.getBoundingClientRect(), e.clientX, e.clientY, e.pointerType !== 'mouse') : '';
  }
  const grab = (pointer: number) => { try { box?.setPointerCapture(pointer); } catch { /* already lifted */ } };
  function lift() {
    if (!held) return;
    clearTimeout(hold);
    before = pages; made = ''; tried = ''; twin = crypto.randomUUID();
    const l = pinned(pages.find((p) => p.id === held!.page)![form], shape, rows);
    carried = l.find((w) => w.id === held!.id)!;
    base = pages.map((p) => (p.id === held!.page ? { ...p, [form]: l.filter((w) => w !== carried) } : p));
    pages = pages.map((p) => (p.id === held!.page ? { ...p, [form]: l } : p));
    had = new Set(seen.map((p) => p.id));
    held = { ...held, moving: true };
    chosen = held.id; pageId = held.page; drawer = ''; leaving = false;
    grab(held.pointer);
    showBin();
    tap();
  }
  /** From the gallery: held a moment, or pulled with the mouse, it leaves the gallery and goes with the finger. */
  function bring(e: PointerEvent, brought: Placed) {
    if (e.button > 0 || held || sizing) return;
    ownTouch(e, () => bringing);
    const x = e.clientX, y = e.clientY, id = e.pointerId;
    let now = { x, y };
    const stop = () => { clearTimeout(hold); removeEventListener('pointermove', watch); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); };
    const start = () => {
      stop();
      if (!slides[index]) return;
      const fresh = ready(brought), r = box!.children[index].getBoundingClientRect(), cols = spanOf(fresh, shape), tall = tallOf(fresh, shape), w = (r.width - 28) * (cols / shape.columns) - 12, h = (r.height - 14) * (tall / slides[index].rows) - 12;
      before = pages; made = ''; tried = ''; twin = crypto.randomUUID(); carried = fresh;
      base = pages.map((p) => (p.id === here.id ? { ...p, [form]: pinned(p[form], shape, rows) } : p));
      had = new Set(seen.map((p) => p.id));
      bringing = true; pageId = here.id; chosen = ''; drawer = ''; hole = null; leaving = false;
      held = { id: fresh.id, page: here.id, pointer: id, sx: x, sy: y, x: now.x, y: now.y, gx: w / 2, gy: h / 2, w, h, moving: true };
      tap();
      settle();
    };
    const watch = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      now = { x: m.clientX, y: m.clientY };
      if (Math.hypot(m.clientX - x, m.clientY - y) < 9) return;
      // A finger that moves first is only looking through them.
      if (e.pointerType === 'mouse') start(); else stop();
    };
    addEventListener('pointermove', watch); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
    if (e.pointerType !== 'mouse') hold = setTimeout(start, 300);
  }
  function down(e: PointerEvent) {
    if (e.button > 0 || held || sizing) return;
    const way = edgeOf(e), cell = way ? box!.children[index].querySelector<HTMLElement>('.cell.on') : (e.target as HTMLElement).closest<HTMLElement>('[data-id]'), id = cell?.dataset.id;
    if (!cell || !id) return;
    ownTouch(e, () => !!held?.moving || !!sizing);
    const r = cell.getBoundingClientRect();
    if (way) {
      const slide = slides[index], spot = slide.spots.find((x) => x.w.id === id)!;
      before = pages;
      const from = still(), seen = drawn(from, shape, rows, true), s = seen.findIndex((x) => x.spots.some((y) => y.w.id === id)), own = seen[s].spots.find((y) => y.w.id === id)!;
      pages = withList(from);
      sizing = { pointer: e.pointerId, way, x: e.clientX, y: e.clientY, dx: 0, dy: 0, cols: own.cols, rows: own.rows, stepX: r.width / spot.cols, stepY: r.height / own.rows, from, s, col: own.col - 1, row: own.row - 1, left: way.includes('w'), up: way.includes('n'), apart: null };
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
      const dx = /[we]/.test(sizing.way) ? e.clientX - sizing.x : 0, dy = /[ns]/.test(sizing.way) ? e.clientY - sizing.y : 0;
      sizing = { ...sizing, dx, dy };
      // A little past the middle of the next cell is enough.
      const w = widget!, high = drawn(sizing.from, shape, rows)[0].rows;
      const { left, up, col, row } = sizing, right = col + sizing.cols, foot = row + sizing.rows;
      const cols = Math.max(1, Math.min(left ? right : shape.columns - col, sizing.cols + Math.round((left ? -dx : dx) / sizing.stepX)));
      const tall = Math.max(1, Math.min(up ? foot : high - row, sizing.rows + Math.round((up ? -dy : dy) / sizing.stepY)));
      if (cols !== spanOf(w, shape) || tall !== tallOf(w, shape)) {
        const next = sized(sizing.from, w, shape, rows, sizing.s, left ? right - cols : col, up ? foot - tall : row, cols, tall);
        pages = withList(next.list); sizing = { ...sizing, apart: next.apart };
        tap();
      }
      return;
    }
    if (!held && !sizing && e.pointerType === 'mouse' && box) box.style.cursor = cursorOf(edgeOf(e));
    if (held?.pointer !== e.pointerId) return;
    if (!held.moving) {
      const dx = Math.abs(e.clientX - held.sx), dy = Math.abs(e.clientY - held.sy);
      if (Math.hypot(dx, dy) < 10) return;
      // Sideways over a widget that is not chosen goes to the next page, as in the panel. Anything else moves it.
      if (e.pointerType !== 'mouse' && held.id !== chosen && dx >= dy) { clearTimeout(hold); held = null; return; }
      lift();
    }
    held = { ...held!, x: e.clientX, y: e.clientY };
    binned = overBin(e.clientX, e.clientY);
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
      const fresh = blankPage(t('newPage'), shape.cells && { [form]: shape.cells });
      made = fresh.id;
      pages = [...pages, fresh];
      await tick();
    }
    if (i < 0) return;
    goTo(i);
    turning = setTimeout(() => { if (side) turning = setTimeout(turn, 420); else settle(); }, 470);
  }
  /** Puts it in the cells under it; the others make room. Not while it waits at an edge: it is on its way to another page. */
  function settle() {
    if (!held?.moving || !carried || binned || side || Date.now() < calm) return;
    const grid = box!.children[index] as HTMLElement | undefined, slide = slides[index];
    if (!grid || !slide) return;
    const css = getComputedStyle(grid), r = grid.getBoundingClientRect(), left = parseFloat(css.paddingLeft), top = parseFloat(css.paddingTop), gap = parseFloat(css.columnGap) || 0;
    const cols = spanOf(carried, shape), tall = tallOf(carried, shape), into = base.find((p) => p.id === slide.page.id) ?? { ...slide.page, phone: [], tablet: [] };
    const l = pinned(into[form], shape, rows), high = drawn(l, shape, rows)[0]?.rows ?? rows;
    const x = Math.round((held.x - held.gx - r.left - left) / ((r.width - 2 * left + gap) / shape.columns));
    const y = Math.round((held.y - held.gy - r.top + grid.scrollTop - top) / ((r.height - 2 * top + gap) / high));
    const now = [slide.page.id, slide.at, x, y].join();
    if (now === tried) return;
    tried = now;
    // Two pages may each have, say, the clock that came with them.
    const one = l.some((o) => o.id === carried!.id) ? { ...carried, id: twin } : carried, next = putAt(l, one, shape, rows, slide.at, x, y, cols, tall);
    pages = pages.map((p) => { const was = base.find((b) => b.id === p.id); return p.id === slide.page.id ? { ...p, [form]: next } : was ?? { ...p, [form]: [] }; });
    held = { ...held, id: one.id, page: slide.page.id };
    chosen = one.id; pageId = slide.page.id;
  }
  function up(e: PointerEvent) {
    if (e.pointerId !== held?.pointer && e.pointerId !== sizing?.pointer) return;
    clearTimeout(hold); clearTimeout(turning);
    // Touched and not pulled: it was a tap on the widget.
    if (sizing && before && Math.hypot(e.clientX - sizing.x, e.clientY - sizing.y) < 6) { pages = before; before = null; sizing = null; if (e.type === 'pointerup') { tap(); chosen = ''; leaving = false; } return; }
    const was = held;
    let dropped = e.type === 'pointerup';
    if (was?.moving && dropped) { calm = side = 0; settle(); }
    const out = binned, apart = dropped && sizing?.apart, all = pages;
    if (apart) { pages = withList(apart); say(t('editorApart')); }
    held = null; sizing = null; had = new Set(); binned = false; side = 0;
    hideBin();
    if (bringing) {
      // The click that ends it is not a tap on the gallery.
      const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, { capture: true }), 350);
      bringing = false;
      // Let go before it had a place, the gallery is there again.
      if (dropped && pages.some((p) => p[form].some((w) => w.id === was?.id))) adding = ''; else dropped = false;
    }
    if (before) {
      if (!dropped) pages = before;
      // Whoever made room for it on the way goes back.
      else if (out) { pages = base; chosen = ''; }
      // The new page only stays if something was left on it.
      if (made && !pages.find((p) => p.id === made)?.[form].length) pages = pages.filter((p) => p.id !== made);
      const empty = made; made = '';
      if (empty && here.id === empty && !pages.some((p) => p.id === empty)) here = { id: seen.at(-1)!.id, at: 0 };
      const from = here;
      stay(all);
      if (!pages.some((p) => p.id === pageId && p[form].some((w) => w.id === chosen))) { pageId = here.id; chosen = ''; }
      if (before !== pages) past = [...past.slice(-49), before];
      before = null;
      if (dropped && out && carried) offerUndo(t('binGone', { name: carried.title || widgetName(carried.type, t) }), t('undo'), () => { undo(); if (seen.some((p) => p.id === from.id)) { here = from; pageId = from.id; } });
      if (chosen) void tick().then(() => show(chosen));
      return;
    }
    if (was && dropped) { tap(); if (chosen === was.id) chosen = ''; else { pageId = here.id; chosen = was.id; } drawer = ''; leaving = false; }
  }
  const none = async () => null;
  onMount(() => teach('editor'));
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={(e) => { if (e.key === 'Escape' && !adding && !dividing && drawer !== 'content') leave(); }} />
<div class="editor" role="dialog" aria-modal="true" aria-label={t('editorTitle')}>
  <header>
    <button class="soft" onclick={leave}>{t(leaving ? 'editorDrop' : 'cancel')}</button>
    <button class="which" aria-expanded={drawer === 'pages'} onclick={() => { chosen = ''; hole = null; drawer = drawer === 'pages' ? '' : 'pages'; }}><span>{t('editorOf', { name: pageName(page, t) })}</span><Down size="1.1em" /></button>
    {#if live.sample}<span class="made">{t('aloneData')}</span>{/if}
    <button class="go" disabled={busy} onclick={store}>{t('save')}</button>
  </header>

  <div class="middle">
  <div class="screens screen" class:busy={held?.moving || sizing} bind:this={box} bind:clientWidth={boxW} use:dragArea={() => !!held?.moving || !!sizing} onpointerdown={down} onscroll={scrolled} role="presentation">
    {#each slides as s, i (`${s.page.id}:${s.at}`)}
      <section class="grid split" aria-label={pageName(s.page, t)} style:grid-template-columns="repeat({shape.columns}, minmax(0, 1fr))" style:grid-template-rows="repeat({s.rows}, minmax(0, 1fr))">
        {#each s.spots as { w, col, row, cols: c, rows: h } (w.id)}
          {@const on = w.id === chosen && s.page.id === page.id}
          <article class="cell" class:plain={w.plain} class:on class:hole={flying === w} data-id={w.id} data-type={w.type}
            style="{flying === w ? '' : cardStyle(w)};grid-column:{col} / span {c};grid-row:{row} / span {h}">
            {#if Math.abs(i - index) < 2}<div class="inside" inert><Cell {w} {shape} {live} {t} {now} armed="" showing={(on ? shown?.id : w.stack?.at(-1)?.id) ?? ''} sure={() => false} act={none} say={() => {}} onkill={() => {}} /></div>{/if}
            {#if on && sizing}
              <b class="measure">{spanOf(w, shape)} × {tallOf(w, shape)}{#if sizing.apart}<small>{t('editorOwn')}</small>{/if}</b>
            {/if}
          </article>
        {/each}
        {#if (held?.moving || sizing) && i === index}{#each freeCells(s, shape.columns) as [x, y] (`${x},${y}`)}<i class="free" style:grid-column={x} style:grid-row={y}></i>{/each}
        {:else if !held?.moving && !sizing && Math.abs(i - index) < 2}
          {#if hole && drawer === 'hole' && i === index}<button class="hole here" aria-label={t('widHole')} aria-pressed="true" style="grid-column:{hole.x + 1} / span {hole.w};grid-row:{hole.y + 1} / span {hole.h}" onclick={() => { drawer = ''; hole = null; }}><Plus size="1.6em" /></button>{/if}
          {#each freeCells(s, shape.columns) as [x, y] (`${x},${y}`)}{#if !(hole && drawer === 'hole' && i === index && x > hole.x && x <= hole.x + hole.w && y > hole.y && y <= hole.y + hole.h)}<button class="hole" aria-label="{t('widHole')} {x}, {y}" style:grid-column={x} style:grid-row={y} onclick={() => touchHole(x, y)}><Plus size="1.1em" /></button>{/if}{/each}
        {/if}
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
    <div class="drawer">{#each seen as p (p.id)}<button class="soft" aria-pressed={p.id === page.id} onclick={() => { drawer = ''; const i = slides.findIndex((x) => x.page.id === p.id); if (i >= 0) goTo(i, false); }}>{pageName(p, t)}</button>{/each}</div>
  {:else if drawer === 'hole' && hole}
    <div class="fits"><WidgetGallery {live} {form} {t} {now} fits={[hole.w, hole.h]} add={fill} onall={() => { drawer = ''; hole = null; adding = 'page'; }} onclose={() => { drawer = ''; hole = null; }} /></div>
  {/if}

  {#if !(drawer === 'hole' && hole)}<footer class:editing={widget && !held?.moving}>
    {#if held?.moving}{@render dots()}
    {:else if widget && shown}
      <EditBar {live} {now} w={widget} focus={shown} {shape} most={rows} {t} lang={live.settings!.lang} groups={live.groups} disks={(live.snap?.disks ?? []).map((d) => d.name)} onphone
        open={drawer === 'pages' || drawer === 'hole' ? '' : drawer} onopen={(p) => (drawer = p)} edit={(patch, key) => change((w) => ({ ...w, ...patch }), key)} look={setLook} size={setSize} stack={toStack} {double} {remove} done={() => { chosen = ''; drawer = ''; }}>
        {#snippet parts()}
          <div class="parts" use:sortable={{ move: sortPart, done: sortedParts, drop: binPart, drops: () => (widget?.stack?.length ?? 0) > 1, touch: true }}>
            {#each widget.stack ?? [] as x (x.id)}<span class="part" data-sort={x.id} class:seen={shown?.id === x.id}><button class="name" aria-pressed={shown?.id === x.id} onclick={() => (part = x.id)}>{x.title || widgetName(x.type, t)}</button><button aria-label="{t('remove')}: {x.title || widgetName(x.type, t)}" onclick={() => dropPart(x.id)}><X size="1.1em" /></button></span>{/each}
          </div>
          {#if (widget.stack?.length ?? 0) < maxStack}<button class="soft" onclick={() => (adding = 'stack')}><Plus size="1.1em" />{t('stackAdd')}</button>{/if}
        {/snippet}
      </EditBar>
    {:else}
      <button class="go" onclick={() => { hole = null; drawer = ''; adding = 'page'; }}><Plus size="1.2em" />{t('editorAdd')}</button>
      <button class="act grid-size" onclick={() => { hole = null; drawer = ''; dividing = true; }}><Cells size="1.2em" /><span>{t('cellsButton')}</span> {shape.columns} × {rows}</button>
      <button class="act" disabled={!past.length} onclick={undo}><Undo size="1.2em" />{t('undo')}</button>
      <span class="hint">{leaving ? t('editorUnsaved') : t('editorHint')}</span>
      {@render dots()}
      {#if parted > 1}<span class="nth">{t('screenOf', { n: String(here.at + 1), m: String(parted) })}</span>{/if}
    {/if}
  </footer>{/if}
</div>

{#snippet dots()}
  <span class="dots" class:wide={held?.moving} aria-hidden="true">{#each seen as p (p.id)}{#if p.id === here.id}{@const Icon = pageIcon(p, form)}<i class="now"><Icon size="1.25em" /></i>{:else}<i></i>{/if}{/each}</span>
{/snippet}

{#if held?.moving && flying}
  <div class="flying screen" class:out={binned} style="width:{held.w}px;height:{held.h}px;transform:translate({held.x - held.gx}px,{held.y - held.gy}px) scale({binned ? .6 : .94})" inert>
    <section class="grid split"><article class="cell" class:plain={flying.plain} data-type={flying.type} style={cardStyle(flying)}><div class="inside"><Cell w={flying} {shape} {live} {t} {now} armed="" showing={flying.stack?.at(-1)?.id ?? ''} sure={() => false} act={none} say={() => {}} onkill={() => {}} /></div></article></section>
  </div>
{/if}

{#if dividing}<ScreenSheet {t} onclose={() => (dividing = false)} />{/if}
{#if adding}
  <WidgetGallery {live} {form} {t} {now} grid={[shape.columns, rows]} title={t(adding === 'stack' ? 'stackAdd' : 'editorAdd')} without={adding === 'stack' ? ['stack'] : []} {add} grab={adding === 'page' ? bring : undefined} away={bringing}
    onclose={() => { adding = ''; if (widget?.type === 'stack' && (widget.stack?.length ?? 0) < 2) undo(); }} />
{/if}

<style>
  .editor { position: fixed; inset: 0; z-index: 32; background: var(--backdrop, var(--bg)); color: var(--text); display: flex; flex-direction: column; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  header, footer { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 14px; }
  header { justify-content: space-between; }
  .made { min-width: 0; padding: 5px 13px; border-radius: var(--pill); background: color-mix(in srgb, var(--warn) 20%, transparent); color: var(--warn); font-size: .85rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 34rem) { .made { display: none; } }
  footer { overflow-x: auto; scrollbar-width: none; padding: 6px 14px 8px; }
  button { font: inherit; }
  .which { min-width: 0; flex: 0 1 auto; overflow: hidden; display: flex; align-items: center; gap: 6px; min-height: 42px; border: 0; background: none; color: var(--text); font-weight: 650; white-space: nowrap; }
  .which span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .which :global(svg) { flex: none; }
  .go, .soft, .act { flex: none; min-height: 42px; border: 0; border-radius: var(--pill); padding: 6px 18px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; }
  .go { background: var(--accent); color: var(--on-accent); }
  .soft, .act { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  [aria-pressed='true']:not(.hole) { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  button:disabled { opacity: .45; }
  .hint { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nth { flex: none; color: var(--muted); font-size: .88rem; white-space: nowrap; }
  @media (max-width: 34rem) { .grid-size span { display: none; } }
  footer .go:last-child { margin-left: auto; }
  .hint { color: var(--muted); font-size: .9rem; margin-left: 6px; line-height: 1.2; }
  @media (max-width: 34rem) { header .go, header .soft { padding: 6px 13px; } header { padding: 6px 10px; gap: 4px; } .which { font-size: .95rem; padding: 0 2px; } }
  .screens { flex: 1; min-height: 0; display: flex; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; }
  section { scroll-snap-align: start; scroll-snap-stop: always; }
  .cell.cell { animation: none; outline: 1px dashed color-mix(in srgb, var(--text) 32%, transparent); outline-offset: 2px; touch-action: pan-x; }
  .cell.on { outline: 2.5px solid var(--accent); touch-action: none; }
  .cell.hole { background: color-mix(in srgb, var(--accent) 12%, transparent); border-color: transparent; }
  .cell.hole > .inside { visibility: hidden; }
  .free { border: 1.5px dashed color-mix(in srgb, var(--text) 24%, transparent); border-radius: calc(12px * var(--round)); min-height: 0; }
  .middle { flex: 1; min-height: 0; display: flex; position: relative; }
  .busy.screens { scroll-snap-type: none; overflow-x: hidden; }
  .flying { position: fixed; left: 0; top: 0; z-index: 34; pointer-events: none; display: flex; opacity: .95; transition: opacity .15s; }
  .flying.out { opacity: .5; }
  .flying .grid.grid { flex: 1; padding: 0; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .flying .cell { outline: 2.5px solid var(--accent); outline-offset: 0; box-shadow: 0 18px 40px rgb(0 0 0 / .5); background-color: var(--card); }
  .beside { position: absolute; z-index: 4; top: 8px; bottom: 8px; width: 30px; display: flex; align-items: center; justify-content: center; gap: 8px; writing-mode: vertical-rl; font-size: .85rem; white-space: nowrap; pointer-events: none;
    background: color-mix(in srgb, var(--accent) 24%, var(--bg)); color: var(--text); opacity: .8; transition: width .15s, background .15s; }
  .beside.left { left: 0; border-radius: 0 calc(12px * var(--round)) calc(12px * var(--round)) 0; }
  .beside.right { right: 0; border-radius: calc(12px * var(--round)) 0 0 calc(12px * var(--round)); }
  .beside.near { width: 46px; opacity: 1; background: var(--accent); color: var(--on-accent); }
  .dots { margin-left: auto; flex: none; display: flex; align-items: center; gap: 7px; min-height: 42px; padding-left: 10px; }
  .dots.wide { margin: 0; padding: 0; }
  @media (orientation: portrait) { .hint { display: none; } .dots { gap: 5px; padding: 0; } }
  .dots i { width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--text) 30%, transparent); }
  .dots .now { width: auto; height: auto; background: none; color: var(--accent); display: grid; }
  .inside { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: inherit; gap: inherit; }
  .measure small { display: block; font-size: .85rem; font-weight: 600; text-align: center; }
  .measure { position: absolute; z-index: 3; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 6px 18px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-size: 1.3rem; white-space: nowrap; }
  .drawer { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 14px; overflow-x: auto; scrollbar-width: none; }
  .part { flex: none; display: flex; align-items: center; overflow: hidden; border: 1px solid var(--line); border-radius: var(--pill); }
  .part .name.name { width: auto; padding: 0 4px 0 14px; color: var(--text); background: none; }
  .part.seen { border-color: var(--accent); }
  .part button { width: 42px; height: 40px; display: grid; place-items: center; border: 0; background: none; color: var(--muted); }
  .parts { display: flex; gap: 8px; }
  .fits { flex: none; padding: 5px 14px 8px; border-top: 1px solid var(--line); }
  footer.editing { padding: 6px 0 8px; }
  button.hole { min-width: 0; min-height: 0; display: grid; place-items: center; padding: 0; border: 1.5px dashed color-mix(in srgb, var(--text) 16%, transparent); border-radius: calc(14px * var(--round)); background: none; color: color-mix(in srgb, var(--text) 34%, transparent); touch-action: pan-x; }
  button.hole.here { border: 2px solid var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); }
</style>

<script lang="ts" module>
  export type Spot = '' | 'pages' | 'add';
</script>

<script lang="ts">
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Pages from '@tabler/icons-svelte/icons/layout-dashboard';
  import Finger from '@tabler/icons-svelte/icons/hand-finger';
  import { sideways } from './sideways.ts';
  import Before from '@tabler/icons-svelte/icons/chevron-left';
  import After from '@tabler/icons-svelte/icons/chevron-right';
  import AddSheet from './AddSheet.svelte';
  import NewSection from './NewSection.svelte';
  import Edges from './Edges.svelte';
  import PageStrip from './PageStrip.svelte';
  import SectionBar from './SectionBar.svelte';
  import SectionSheet from './SectionSheet.svelte';
  import Left from '@tabler/icons-svelte/icons/arrow-left';
  import Right from '@tabler/icons-svelte/icons/arrow-right';
  import Back from '@tabler/icons-svelte/icons/restore';
  import Phone from '@tabler/icons-svelte/icons/device-mobile';
  import Tablet from '@tabler/icons-svelte/icons/device-tablet';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import RestoreSheet from './RestoreSheet.svelte';
  import BeforeSheet from './BeforeSheet.svelte';
  import Copies from '@tabler/icons-svelte/icons/copy';
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import type { System } from '../../shared/systems.ts';
  import PageGallery from './PageGallery.svelte';
  import { keepPage } from './kept.ts';
  import Rotate from '@tabler/icons-svelte/icons/rotate-2';
  import Cross from '@tabler/icons-svelte/icons/x';
  import Grip from '@tabler/icons-svelte/icons/grip-vertical';
  import { onMount, tick, untrack } from 'svelte';
  import EditBar, { type Panel } from './EditBar.svelte';
  import { boxOf, cursorOf, edgeAt, leastOf, marginsTo, pulled, rulerOf, type Box, type Ruler } from './edges.ts';
  import { glide, placesOf } from './glide.ts';
  import { joined, joins } from './join.ts';
  import { restyled } from './looks.ts';
  import WidgetGallery from './WidgetGallery.svelte';
  import { builtIn, maxStack, place, turns, type Form, type Page, type Placed, type WidgetType } from '../../shared/layout.ts';
  import type { DeviceScreen, Group, Lang } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import Cell from './Cell.svelte';
  import type { Key, T } from './i18n.ts';
  import { pageName, rowsOf, shapeOf, spanOf, tallOf } from './layout.ts';
  import { doubled, freshWidget, widgetName } from './library.ts';
  import { addedPage } from '../../shared/readypages.ts';
  import { drawn, freeCells, nextName, pinned, putAt, putFree, putIn, sized, splitPage } from './screens.ts';
  import { blankPage, cellsFor, fitPages, formFor } from './cells.ts';
  import { bare, named, tidy } from './edits.ts';
  import { Live } from './live.svelte.ts';
  import { matches } from './matches.svelte.ts';
  import { Ahead } from './ahead.svelte.ts';
  import { sure } from './sure.ts';
  import type { Steps } from './steps.svelte.ts';
  import type { Snippet } from 'svelte';
  import { clearUndo, hideBin, offerUndo, overBin, showBin } from './bin.svelte.ts';
  import { moveTo, sortable } from './sortable.ts';
  import { cardStyle } from './theme.ts';
  import './widgets.css';

  interface Props { /** The designs of other PCs, to copy one here. */ others?: { name: string; pages: Page[] }[]; /** The system this design is for, for its base; '' for everyone's. */ system: System | ''; saved: Page[]; device: string; groups: Group[]; online: number; lang: string; t: T; /** A type of widget to show ready to be turned on. */ seek?: string; /** The devices that use this design, as they measured themselves; the last one first. */ screens?: DeviceScreen[]; /** Kept by itself after each change; `more`: it goes on from the last time. */ save: (device: string, pages: Page[], more: boolean) => Promise<void>; steps: Steps; /** What of the phone is being changed when no widget is. */ spot?: Spot; /** To begin with. */ start?: string; onpage?: (id: string) => void; /** What to look for among the widgets. */ look?: string; /** Beside what a widget has: where what it shows is set up. */ about: Snippet<[WidgetType]>; /** More for the pages. */ whole: Snippet; /** Over the bar. */ lead?: Snippet; /** The windows of the themes and of the profiles. */ themes: () => void; profiles: () => void; onseek?: () => void; dirty: boolean }
  let { others = [], system, saved, device, groups, online, lang, t, seek = '', screens: measured = [], save, steps, spot = $bindable(''), start = '', onpage, look = '', about, whole, lead, themes, profiles, onseek, dirty = $bindable() }: Props = $props();

  // Each kind of device is drawn with the screen of the one that is really there, or else with an ordinary one.
  const usual = { phone: [844, 390], tablet: [1180, 820] } as const;
  const screenOfKind = untrack(() => {
    const of = (kind: Form) => {
      const mine = measured.find((x) => formFor(x.long, x.short) === kind), [long, short] = mine ? [mine.long, mine.short] : usual[kind];
      return { long, short, cells: mine?.cells ?? saved.find((p) => p.grid?.[kind])?.grid?.[kind] ?? cellsFor(long, short) };
    };
    return { phone: of('phone'), tablet: of('tablet') };
  });
  const cellsNow = { phone: screenOfKind.phone.cells, tablet: screenOfKind.tablet.cells };
  const fitted = (l: Page[]) => fitPages(fitPages(l, 'phone', cellsNow.phone), 'tablet', cellsNow.tablet);
  const mineNow = untrack(() => fitted(saved));

  /** When it was last kept: what follows soon after is the same change. */
  let at = 0;
  // The design being changed: what is still to be kept goes to it, even if another is chosen meanwhile.
  const whose = untrack(() => device), keepIt = untrack(() => save);
  const nameOf = (type: WidgetType) => widgetName(type, t);

  const live = new Live('/api/stream?editor');
  let now = $state(Date.now());
  const beat = $derived(Math.floor(now / 5000));
  $effect(() => { void beat; const fans = live.settings?.fans; if (fans) untrack(() => matches.tick(fans, Date.now(), false)); });
  let pages = $state.raw(mineNow);
  let kept = $state.raw(mineNow);
  let past = $state.raw<Page[][]>([]);
  const ahead = new Ahead<Page[]>();
  let pageId = $state(untrack(() => (saved.find((p) => p.id === start) ?? saved[0]).id));
  let form = $state<Form>('phone');
  let upright = $state(false);
  let chosen = $state('');
  let error = $state<Key | ''>('');
  let busy = $state(false);
  let room = $state(0);
  let root = $state<HTMLElement>();
  let grid = $state<HTMLElement>();
  let drag = $state.raw<{ id: string; x: number; y: number; moved: boolean; fresh: Placed | null; name: string; before: Page[]; /** Where on the widget it is held, from 0 to 1. */ gx: number; gy: number; carried: Placed; base: Placed[]; tried: string; /** The section it was taken from, and its name there: another one may already have one called the same. */ home: string; own: string; twin: string; /** Where the hand has it over the screen. */ float?: Box | null } | null>(null);
  let resize = $state.raw<{ r: Ruler; start: Box; float: Box; way: string; x: number; y: number; stepX: number; stepY: number; before: Page[]; from: Placed[]; apart: Placed[] | null } | null>(null);

  const page = $derived(pages.find((p) => p.id === pageId) ?? pages[0]);
  const list = $derived(page[form]);
  const widget = $derived(list.find((w) => w.id === chosen));
  /** Inside a stack, the widget being set up: the one its place shows here. */
  let part = $state('');
  const child = $derived(widget?.type === 'stack' ? widget.stack?.find((x) => x.id === part) ?? widget.stack?.[0] : undefined);
  const focus = $derived(child ?? widget);
  const shape = $derived(shapeOf(form, upright, cellsNow[form]));
  const other = $derived<Form>(form === 'phone' ? 'tablet' : 'phone');
  // The widgets are drawn at their real size and then shrunk to fit.
  const size = $derived(upright ? [screenOfKind[form].short, screenOfKind[form].long] : [screenOfKind[form].long, screenOfKind[form].short]);
  const rows = $derived(rowsOf(shape));
  const moving = $derived(!!drag?.moved || !!resize);
  const screens = $derived.by(() => { const l = drawn(list, shape, rows, moving); return l.length ? l : [{ spots: [], rows }]; });
  /** Which of its screens is in view; while something moves it may be a new one after the last. */
  let screen = $state(0);
  const view = $derived(screens[screen] ?? { spots: [], rows: screens[0].rows });
  /** The sections of the phone's bar, and which one this is. */
  const bar = $derived(pages.filter((p) => p[form].length || p === page || bare(p)));
  const nth = $derived(bar.indexOf(page));
  // Only another section starts at its first screen: a change in this one stays where it is.
  const pageNow = $derived(page.id);
  $effect(() => { void pageNow; void form; void upright; untrack(() => (screen = 0)); });
  $effect(() => { if (!moving && screen >= screens.length) screen = screens.length - 1; });
  // What is being changed is always in view.
  const homeOf = $derived(chosen ? screens.findIndex((o) => o.spots.some((x) => x.w.id === chosen)) : -1);
  $effect(() => { void list; if (homeOf >= 0 && !drag?.moved) untrack(() => (screen = homeOf)); });
  const canTurn = (by: number) => (moving ? !resize && (screen + by >= 0 && screen + by < screens.length || !!bar[nth + by] || (by > 0 && roomAfter())) : bar.length > 1 || screens.length > 1);
  /** After the last section, one more screen of it, unless this one has nothing else. */
  const roomAfter = () => view.spots.some((x) => x.w.id !== drag?.id);
  /** An arrow: the next screen of the section or, after the last one, the next section. Past the end it goes round, as the bar of the panel does. */
  async function step(by: number) {
    chosen = '';
    if (screens[screen + by]) { screen += by; return; }
    pageId = bar[(nth + by + bar.length) % bar.length].id;
    await tick();
    screen = by < 0 ? screens.length - 1 : 0;
  }
  /** Something held over an arrow goes on to that screen. */
  let turning: ReturnType<typeof setTimeout> | undefined, turnBy = 0;
  function over(by: number) {
    if (by === turnBy) return;
    turnBy = by; clearTimeout(turning);
    const go = () => {
      if (!drag?.moved || !turnBy || !canTurn(turnBy)) return;
      const to = screen + turnBy, beside = bar[nth + turnBy];
      // A screen left empty by the one in the hand is not on the way.
      if (screens[to] || !beside) { screen = to; drag = { ...drag, tried: '' }; } else void carryTo(beside.id, turnBy < 0);
      turning = setTimeout(go, 700);
    };
    if (by) turning = setTimeout(go, 400);
  }
  /** What is held goes on to another section: it leaves the one in view as it was without it. */
  async function carryTo(id: string, last = false) {
    const d = drag, to = pages.find((p) => p.id === id);
    if (!d?.moved || !to || id === page.id) return;
    const left = d.fresh ? d.before.find((p) => p.id === page.id)?.[form] ?? d.base : d.base;
    show(withList(left));
    const there = pinned(to[form], shape, rows), name = there.some((w) => w.id === d.own) ? d.twin : d.own;
    drag = { ...d, id: name, carried: { ...d.carried, id: name }, base: there, tried: '', float: null };
    chosen = ''; pageId = id;
    await tick();
    screen = last ? screens.length - 1 : 0;
  }
  /** Held over the icon of a section, in the bar, that one opens. Once open the icons have moved: only going to another one counts. */
  let asked = '', opening: ReturnType<typeof setTimeout> | undefined, since: [number, number] | null = null;
  function overIcon(id: string, x: number, y: number) {
    if (id && since && Math.hypot(x - since[0], y - since[1]) < 24) id = '';
    if (id === asked) return;
    asked = id; clearTimeout(opening);
    if (id && id !== page.id) opening = setTimeout(() => { asked = ''; if (drag) since = [drag.x, drag.y]; void carryTo(id); }, 350);
  }
  /** The bar at the foot of the phone, in its own size whatever that of the phone. */
  const barHigh = 48;
  /** What opens below the phone has its room kept, so nothing moves when it opens or closes. */
  let below = $state(0);
  // Lying down, the whole screen fits between the bars; standing up it would be too small for that.
  let windowHeight = $state(900);
  const tallest = $derived(upright ? 620 : Math.max(260, Math.min(760, windowHeight - 430)));
  const scale = $derived(Math.min(1.7, Math.max(0, room - 120) / size[0], tallest / size[1]));
  const known = $derived(new Set(kept.flatMap((p) => [...p.phone, ...p.tablet].map((w) => w.id))));
  const same = (a: Page[], b: Page[]) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const changed = $derived(!same(pages, kept));
  $effect(() => { dirty = changed; });
  $effect(() => { onpage?.(page.id); });
  $effect(() => { if (chosen) spot = ''; });
  $effect(() => { if (spot) chosen = ''; });

  // Arriving from the panel's "Set up on the PC": the first widget of that type still off, on whatever page it is.
  $effect(() => {
    if (!seek) return;
    untrack(() => {
      for (const kind of ['phone', 'tablet'] as const) for (const p of pages) for (const w of p[kind]) {
        const off = [w, ...(w.stack ?? [])].find((x) => x.type === seek && x.source !== 'on');
        if (off) { onseek?.(); pageId = p.id; form = kind; chosen = w.id; if (off !== w) part = off.id; drawer = { id: off.id, what: 'content' }; return; }
      }
    });
  });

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
      clearTimeout(timer); clearTimeout(turning); clearTimeout(opening);
      clearUndo(); hideBin();
      gone = true; clearTimeout(later); steps.forget('pages');
      // After whatever is still on its way, or the draft would come last and stay on the panels.
      if (!same(pages, kept)) void queue.then(() => keepIt(whose, named(tidy(pages), t('newPage')), true)).catch(() => send(null));
      else void send(null);
    };
  });

  // ---- Changes ----
  let typing = '';
  /** `key` joins a run of small changes, like typing a title, into one step back. */
  function change(next: Page[], key = '') {
    clearUndo();
    if (!key || key !== typing) mark(pages);
    typing = key;
    error = '';
    show(next);
  }
  /** A step back more, in line with those of the other options. */
  function mark(was: Page[]) { past = [...past, was].slice(-100); steps.did({ of: 'pages', undo, redo }); }
  function undo() {
    if (!past.length || drag || resize) return false;
    clearUndo();
    typing = '';
    const was = pages;
    show(past[past.length - 1]);
    past = past.slice(0, -1);
    ahead.undone(was, pages);
  }
  function redo() {
    if (!ahead.can(pages) || drag || resize) return false;
    clearUndo();
    typing = '';
    past = [...past, pages].slice(-100);
    show(ahead.peek());
    ahead.redone(pages);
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
  /** The next widget touched goes in the same place as the chosen one. */
  let joining = $state(false);
  $effect(() => { if (!chosen) joining = false; });
  function joinWith(id: string) {
    const from = still(), a = from.find((w) => w.id === chosen)!, b = from.find((w) => w.id === id)!;
    joining = false;
    if (!joins(a, b)) return;
    const names = new Map<string, string>(), name = (x: string) => names.get(x) ?? names.set(x, crypto.randomUUID()).get(x)!;
    const next = joined(from, chosen, id, name), there = joined(page[other], chosen, id, name);
    const home = next.find((w) => w.type === 'stack' && (w.id === chosen || w.id === id) && !from.includes(w))!;
    // Where only one of them is, the stack takes its place too, so nothing of it is lost there.
    change(withPage({ [form]: next, [other]: there }));
    chosen = home.id; part = home.stack!.at(-1)!.id;
    drawer = { id: part, what: 'stack' };
  }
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
    joining = false;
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
    return { s, x: o.col - 1, y: o.row - 1, cols: o.cols, rows: o.rows, high: all[s].rows };
  }
  /** `way` says which sides move; without it, the right and the lower ones. */
  function resized(from: Placed[], cols: number, tall: number, way = 'se') {
    const o = whereIs(from, chosen), w = from.find((x) => x.id === chosen)!, [least, low] = [1, 1];
    const left = way.includes('w'), up = way.includes('n'), right = o.x + o.cols, foot = o.y + o.rows;
    const wide = Math.max(Math.min(least, o.cols), Math.min(left ? right : shape.columns, cols)), high = Math.max(Math.min(low, o.rows), Math.min(up ? foot : o.high, tall));
    // Past the edge it grows towards the other side, and with no room there it gets a screen of its own.
    return sized(from, w, shape, rows, o.s, left ? right - wide : o.x, up ? foot - high : o.y, wide, high);
  }
  const plan = (from: Placed[], cols: number, tall: number, at?: [number, number]) => { const next = at ? sized(from, from.find((x) => x.id === chosen)!, shape, rows, whereIs(from, chosen).s, ...at, cols, tall) : resized(from, cols, tall); return { list: next.apart ?? next.list, alone: !!next.apart }; };

  const create = freshWidget;
  /** They need something said before they are of any use. */
  const asks: WidgetType[] = ['note', 'chat', 'home', 'frame', 'lyrics', 'player'];
  function add(w: Placed) {
    change(withList(hole ? putIn(list, w, shape, rows, screen, hole.x - 1, hole.y - 1) : putFree(list, w, shape, rows, screen)));
    chosen = w.id; spot = ''; touched = null;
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
      if (x < 0 || y < 0 || x + o.cols > shape.columns || y + o.rows > o.high || k > 60) return;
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

  /** The gallery of pages ready to be added. */
  let choosing = $state(false), /** What the + adds. */ adding = $state(false), /** The window of a new section. */ making = $state(false), /** Its name and icon. */ looking = $state<'' | 'new' | 'all'>(''), told = $state('');
  function addReady(p: Page) { change([...pages, fitted([p])[0]]); pageId = p.id; chosen = ''; }
  async function keep() {
    const ok = await keepPage('/api/admin', page, t).catch(() => null), name = pageName(page, t);
    told = ok === null ? t('saveFailed') : ok ? `✓ ${t('pgKept', { name })}` : t('pgKeepFull');
    setTimeout(() => (told = ''), 5000);
  }
  function addPage(p: Page, empty: boolean) {
    making = false;
    change([...pages, empty ? p : fitted([p])[0]]);
    pageId = p.id;
    chosen = '';
    spot = 'pages';
  }
  function doublePage() {
    const p = { ...addedPage(page, crypto.randomUUID()), name: nextName(pageName(page, t), pages.map((x) => pageName(x, t))) }, i = pages.indexOf(page);
    looking = '';
    change([...pages.slice(0, i + 1), p, ...pages.slice(i + 1)]);
    pageId = p.id; chosen = '';
  }
  /** From the screen in view on, a section of its own; from the first one, all the rest. */
  async function split() {
    const id = crypto.randomUUID(), name = nextName(pageName(page, t), pages.map((p) => pageName(p, t)));
    change(splitPage(pages, page.id, form, shape, rows, Math.max(1, screen), { id, name }));
    pageId = id; chosen = '';
    await tick();
    spot = 'pages'; looking = 'new';
  }
  async function removePage() {
    if (page.phone.length + page.tablet.length && !(await sure(t, t('removePageAsk', { name: pageName(page, t) })))) return;
    change(pages.filter((p) => p.id !== page.id));
    pageId = pages[0].id;
  }
  /** Out with it; the way back is the same as Undo's. */
  function binned(name: string, next: Page[]) { typing = ''; change(next); offerUndo(t('binGone', { name }), t('undo'), steps.undo); }
  function dropPart(id: string) {
    const x = widget!.stack!.find((y) => y.id === id)!;
    const apply = (l: Placed[]) => l.map((w) => (w.id === chosen ? { ...w, stack: w.stack?.filter((y) => y.id !== id) } : w));
    binned(x.title || nameOf(x.type), withPage({ phone: apply(page.phone), tablet: apply(page.tablet) }));
  }
  /** A whole section, its icon dragged to the bin. */
  function binPage(id: string) {
    const gone = pages.find((p) => p.id === id)!, i = pages.indexOf(gone), rest = pages.filter((p) => p !== gone), away = page.id === id;
    binned(pageName(gone, t), rest);
    if (away) { pageId = rest[Math.max(0, i - 1)].id; chosen = ''; }
  }
  let near = $state(false);
  /** The way back to the base design, and the ones there were before. */
  let back = $state<'' | 'restore' | 'copy'>('');
  /** Another design in its place: what there is now is kept among the ones before. */
  function swap(next: Page[]) {
    back = ''; at = 0; clearUndo();
    change(fitted(next)); chosen = '';
    if (!pages.some((p) => p.id === pageId)) pageId = pages[0].id;
    offerUndo(t('baseDone'), t('undo'), steps.undo);
  }

  // ---- Kept by itself, a moment after the last change ----
  let gone = false, seen = untrack(() => JSON.stringify(saved)), later: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!changed || moving || busy) return;
    void pages;
    later = setTimeout(store, 700);
    return () => clearTimeout(later);
  });
  async function store() {
    busy = true;
    clearTimeout(timer);
    await queue;
    const mine = pages;
    try {
      // A page still empty is not kept, but stays here to be filled.
      await keepIt(whose, named(tidy(mine), t('newPage')), Date.now() - at < 10 * 60_000);
      at = Date.now(); seen = JSON.stringify(saved);
      kept = mine;
      error = '';
      busy = false;
    } catch (e) {
      const bad = e instanceof ApiError && e.message.startsWith('bad-value');
      error = bad ? 'badLayout' : 'saveFailed';
      // Tried again by itself: Phone Deck may be starting again.
      if (!bad && !gone) setTimeout(() => (busy = false), 4000); else busy = false;
    }
  }
  /** Changed from somewhere else, like the phone itself: shown here too. */
  $effect(() => {
    const next = JSON.stringify(saved);
    untrack(() => {
      if (next === seen || changed || busy || drag || resize) return;
      seen = next; at = 0; pages = kept = fitted(saved); past = []; ahead.forget(); steps.forget('pages');
      if (!pages.some((p) => p.id === pageId)) { pageId = pages[0].id; chosen = ''; }
      if (!page[form].some((w) => w.id === chosen)) chosen = '';
    });
  });

  // ---- Dragging ----
  function grab(e: PointerEvent, fresh: Placed | null, id: string, name: string) {
    // A finger scrolls the library; there it adds with a tap.
    if (e.button !== 0 || (fresh && e.pointerType === 'touch')) return;
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(), from = still();
    drag = { id, x: e.clientX, y: e.clientY, moved: false, fresh, name, before: pages, gx: fresh ? .5 : (e.clientX - b.left) / b.width, gy: fresh ? .5 : (e.clientY - b.top) / b.height,
      carried: fresh ?? from.find((w) => w.id === id)!, base: from.filter((w) => w.id !== id), tried: '', home: page.id, own: id, twin: crypto.randomUUID() };
  }
  function dragged(e: PointerEvent) {
    if (resize) {
      const o = whereIs(resize.from, chosen), { way } = resize;
      resize = { ...resize, float: pulled(resize.start, way, (e.clientX - resize.x) / scale, (e.clientY - resize.y) / scale, resize.r, leastOf(resize.r)) };
      const dx = Math.round((e.clientX - resize.x) / resize.stepX), dy = Math.round((e.clientY - resize.y) / resize.stepY);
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
    const under = document.elementFromPoint(e.clientX, e.clientY);
    over(near ? 0 : Number(under?.closest<HTMLElement>('[data-turn]')?.dataset.turn ?? 0));
    overIcon((!near && under?.closest<HTMLElement>('.bar [data-goes]')?.dataset.goes) || '', e.clientX, e.clientY);
    const d = (drag = { ...drag, x: e.clientX, y: e.clientY, moved: true, float: null });
    if (near) return;
    const box = under?.closest<HTMLElement>('.canvas [data-screen]');
    if (!box) {
      if (d.fresh && list.some((w) => w.id === d.id)) { show(d.before); drag = { ...d, tried: '' }; }
      return;
    }
    const css = getComputedStyle(box), b = box.getBoundingClientRect(), left = parseFloat(css.paddingLeft) * scale, top = parseFloat(css.paddingTop) * scale, gap = (parseFloat(css.columnGap) || 0) * scale;
    const s = Number(box.dataset.screen), high = view.rows, cols = spanOf(d.carried, shape), tall = tallOf(d.carried, shape);
    const stepX = (b.width - 2 * left + gap) / shape.columns, stepY = (b.height - 2 * top + gap) / high;
    const ru = rulerOf(box, shape.columns, high), size = boxOf(ru, { col: 1, row: 1, cols, rows: tall });
    drag = { ...d, float: pulled({ ...size, x: (e.clientX - b.left - left) / scale - d.gx * size.w, y: (e.clientY - b.top - top) / scale - d.gy * size.h }, '', 0, 0, ru, size) };
    const x = Math.round((e.clientX - b.left - left) / stepX - d.gx * cols), y = Math.round((e.clientY - b.top - top + box.scrollTop * scale) / stepY - d.gy * tall), now = [s, x, y].join();
    if (now === d.tried) return;
    drag = { ...drag, tried: now };
    show(withList(putAt(d.base, d.carried, shape, rows, s, x, y, cols, tall)));
  }
  /** Keeps what the drag did as a single step back. */
  function settle(before: Page[]) {
    if (same(before, pages)) return;
    typing = '';
    mark(before);
  }
  function drop() {
    over(0); overIcon('', 0, 0); since = null;
    // Let go over the bar or an arrow, in the section it had just gone to: the first place there is.
    if (drag?.moved && !near && !drag.fresh && !list.some((w) => w.id === drag!.id)) show(withList(putFree(drag.base, drag.carried, shape, rows, screen)));
    // The section it left empty goes with it.
    if (drag?.moved && drag.home !== page.id) { const from = pages.find((p) => p.id === drag!.home); if (from && bare(from)) show(pages.filter((p) => p !== from)); }
    if (resize) { if (resize.apart) show(withList(resize.apart)); settle(resize.before); resize = null; }
    if (drag?.moved && near) {
      const { before, base, carried } = drag;
      drag = null;
      show(emptied(withList(base))); settle(before); chosen = '';
      offerUndo(t('binGone', { name: carried.title || nameOf(carried.type) }), t('undo'), steps.undo);
    }
    else if (drag?.moved) { if (drag.fresh) swallow(); settle(drag.before); if (list.some((w) => w.id === drag!.id)) chosen = drag.id; }
    drag = null; near = false;
    hideBin();
  }
  /** The click that ends a drag from the gallery is not a tap on what is under it. */
  function swallow() { const no = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', no, { capture: true, once: true }); setTimeout(() => removeEventListener('click', no, { capture: true }), 200); }
  function cancel() {
    over(0); overIcon('', 0, 0); since = null;
    if (drag?.moved && drag.home !== page.id) pageId = drag.home;
    const before = drag?.moved ? drag.before : resize?.before;
    if (before) show(before);
    drag = resize = null; near = false;
    hideBin();
  }
  const wayOf = (e: PointerEvent) => edgeAt((e.currentTarget as HTMLElement).getBoundingClientRect(), e.clientX, e.clientY, e.pointerType !== 'mouse');
  /** Taken by an edge or a corner it changes its size; by the middle it moves. */
  function take(e: PointerEvent, w: Placed) {
    const way = e.button ? '' : wayOf(e), box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (joining && w.id !== chosen) { joinWith(w.id); return; }
    chosen = w.id;
    if (!way) { grab(e, null, w.id, w.title || nameOf(w.type)); return; }
    const from = still(), o = whereIs(from, w.id);
    const r = rulerOf(grid!, shape.columns, view.rows), start = boxOf(r, view.spots.find((s) => s.w.id === w.id)!);
    resize = { r, start, float: start, way, x: e.clientX, y: e.clientY, stepX: box.width / o.cols, stepY: box.height / o.rows, before: pages, from, apart: null };
    root!.setPointerCapture(e.pointerId);
  }
  /** The sides of the chosen one that the mouse is on. */
  let near_ = $state('');
  const hover = (e: PointerEvent, id: string) => { if (moving || e.pointerType !== 'mouse') return; const way = wayOf(e); (e.currentTarget as HTMLElement).style.cursor = cursorOf(way); if (id === chosen) near_ = way; };
  /** The one in the hand is drawn where it is held, over the cells where it will land. */
  const inHand = $derived(resize ? { id: chosen, box: resize.float } : drag?.moved && drag.float ? { id: drag.id, box: drag.float } : null);
  const handStyle = (s: { w: Placed; col: number; row: number; cols: number; rows: number }) => (inHand?.id === s.w.id && grid ? `;${marginsTo(boxOf(rulerOf(grid, shape.columns, view.rows), s), inHand.box)}` : '');

  function shortcut(e: KeyboardEvent) {
    if (e.key === 'Escape') { if (joining) joining = false; return cancel(); }
    if (e.defaultPrevented || stacking || (e.target as HTMLElement).closest('input, textarea, select')) return;
    if (widget && e.key === 'Delete') { e.preventDefault(); remove(); }
    if (widget && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); double(); }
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

  // ---- The free places: what is chosen after touching one goes there ----
  let touched = $state.raw<{ at: string; x: number; y: number } | null>(null);
  const seenAt = $derived([page.id, screen, form, upright].join());
  const hole = $derived(spot === 'add' && touched?.at === seenAt ? touched : null);
  function touch(x: number, y: number) { chosen = ''; touched = { at: seenAt, x, y }; spot = 'add'; }

  // ---- The bars ----
  /** What a widget has opens over the bar, and closes when another one is chosen. */
  let drawer = $state<{ id: string; what: Panel } | null>(null);
  const opened = $derived<Panel>(drawer && drawer.id === focus?.id ? drawer.what : '');
</script>

<svelte:window bind:innerHeight={windowHeight} onpointermove={dragged} onpointerup={drop} onpointercancel={cancel} onkeydown={shortcut} onpagehide={forget} onbeforeunload={(e) => { if (dirty) e.preventDefault(); }} />

<div class="editor" class:dragging={drag?.moved} bind:this={root}>
  {@render lead?.()}
  <div class="bar-top">
    <div class="tools" role="toolbar" use:sideways>
      {#each [['phone', Phone], ['tablet', Tablet]] as const as [f, Icon]}
        <button aria-label={t(f)} title={t(f)} aria-pressed={form === f} onclick={() => { form = f; }}><Icon size={18} /></button>
      {/each}
      <button aria-label={t('rotate')} title={t('rotate')} aria-pressed={upright} onclick={() => (upright = !upright)}><Rotate size={18} /></button>
      <i class="gap"></i>
      <button data-tool="pages" aria-label={t('pagesWord')} title={t('pagesWord')} aria-pressed={spot === 'pages'} onclick={() => (spot = spot === 'pages' ? '' : 'pages')}><Pages size={18} /><span>{t('pagesWord')}</span></button>
      <button data-tool="themes" aria-label={t('themes')} title={t('themes')} onclick={themes}><Palette size={18} /><span>{t('themes')}</span></button>
      <button data-tool="profiles" aria-label={t('profiles')} title={t('profiles')} onclick={profiles}><Bolt size={18} /><span>{t('profiles')}</span></button>
      <i class="gap"></i>
      {#if others.length}<button data-copy aria-label={t('copyFrom')} title={t('copyFrom')} onclick={() => (back = 'copy')}><Copies size={18} /><span>{t('rsCopy')}</span></button>{/if}
      <button data-restore aria-label={t('rsTitle')} title={t('rsTitle')} onclick={() => (back = 'restore')}><Back size={18} /><span>{t('rsGo')}</span></button>
    </div>
  </div>
  {#if error}<p class="error" role="alert">{t(error)}</p>{/if}

  <div class="canvas" bind:clientWidth={room}>
      {#snippet cellOf(w: Placed, column: string, row: string, hand: string)}
        <div class="cell" class:plain={w.plain} class:chosen={chosen === w.id} class:unsaved={!known.has(w.id)} class:held={drag?.moved && drag.id === w.id && !hand} class:in-hand={hand} data-cell={w.id} style={cardStyle(w) + hand}
          role="button" tabindex="0" aria-label={w.title || nameOf(w.type)} aria-pressed={chosen === w.id}
          style:grid-column={column} style:grid-row={row}
          onpointermove={(e) => hover(e, w.id)} onpointerleave={() => (near_ = '')} onpointerdown={(e) => take(e, w)} ondblclick={() => { if (focus) drawer = { id: focus.id, what: 'content' }; }} onkeydown={(e) => cellKey(e, w.id)}>
          <div class="inside" inert><Cell {w} {shape} {live} {t} {now} armed="" showing={(chosen === w.id && child?.id) || w.stack?.[0]?.id || '-'} sure={() => false} act={async () => null} say={nothing} onkill={nothing} /></div>
          {#if chosen === w.id && !joining}<Edges way={resize?.way ?? near_} />{/if}
          {#if joining && chosen !== w.id}<b class="take"><Plus size={28} /></b>{/if}
          {#if resize && chosen === w.id}<b class="measure">{spanOf(w, shape)} × {tallOf(w, shape)}</b>{/if}
        </div>
      {/snippet}
      <button class="turn" data-turn="-1" class:off={!canTurn(-1)} disabled={!moving && !canTurn(-1)} aria-label={t('goBefore')} title={t('goBefore')} onclick={() => step(-1)}><Before size={26} /></button>
        <div class="frame" style:width="{size[0] * scale}px" style:height="{size[1] * scale}px">
          <div class="screen" style:width="{size[0]}px" style:height="{size[1]}px" style:transform="scale({scale})" style:--px="{1 / scale}px">
            <button class="top" data-spot="theme" aria-label={t('themes')} title={t('themes')} onclick={themes}><span>Phone Deck</span><b>{pageName(page, t)}</b><span class="nth">{#if screens.length > 1 || screen}{t('screenOf', { n: String(screen + 1), m: String(Math.max(screens.length, screen + 1)) })}{/if}<Palette size="1.1em" /></span></button>
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="grid phone" data-screen={screen} bind:this={grid} use:glide={{ at: `${page.id}/${screen}/${form}|${placesOf(view.spots)}`, but: inHand?.id ?? drag?.id ?? '' }} style:grid-template-columns="repeat({shape.columns}, minmax(0, 1fr))"
              style:grid-template-rows="repeat({view.rows}, minmax(0, 1fr))" onclick={(e) => { if (e.target === e.currentTarget) chosen = ''; }}>
              {#each view.spots as s (s.w.id)}{@render cellOf(s.w, `${s.col} / span ${s.cols}`, `${s.row} / span ${s.rows}`, handStyle(s))}
              {/each}
              {#if drag && inHand}{@const s = view.spots.find((x) => x.w.id === inHand.id)}{#if s}<i class="land" style:grid-column="{s.col} / span {s.cols}" style:grid-row="{s.row} / span {s.rows}"></i>{/if}{/if}
              {#if moving}{#each freeCells(view, shape.columns) as [x, y] (`${x},${y}`)}<i class="free" style:grid-column={x} style:grid-row={y}></i>{/each}
              {:else if !joining}
                {#each freeCells(view, shape.columns) as [x, y] (`${x},${y}`)}<button class="hole" class:held-open={hole?.x === x && hole.y === y} aria-label="{t('widHole')} {x}, {y}" style:grid-column={x} style:grid-row={y} onclick={() => touch(x, y)}><Plus size="1.3em" /></button>{/each}
              {/if}
            </div>
            <i class="under-bar" style:height="{barHigh / scale}px"></i>
          </div>
          <div class="bar" class:on={spot === 'pages'}><PageStrip pages={bar} {form} current={nth} at={screen} of={screens.length} {t} pull go={(i, k) => { pageId = bar[i].id; chosen = ''; spot = 'pages'; if (k) screen = k; }}
            move={(a, b) => change(moveTo(pages, (p) => p.id, a, b))} drop={pages.length > 1 ? binPage : undefined} more={() => { chosen = ''; spot = 'pages'; }} add={() => { touched = null; adding = true; }} /></div>
        </div>
      <button class="turn" data-turn="1" class:off={!canTurn(1)} disabled={!moving && !canTurn(1)} aria-label={t('goAfter')} title={t('goAfter')} onclick={() => step(1)}><After size={26} /></button>
    </div>

    <div class="props" bind:clientHeight={below}>
      <div class="strip options">
      {#if widget && focus}
        <EditBar {live} {now} w={widget} {focus} {shape} most={rows} {t} {lang} {groups} disks={(live.snap?.disks ?? []).map((d) => d.name)}
          open={opened} onopen={(what) => (drawer = what ? { id: focus!.id, what } : null)} {edit} look={(look) => { const { source } = restyled(focus!, look); edit({ look, source }); }} list={still()} {plan} place={(l) => change(withList(l), `${chosen}.size`)} {double} {joining} onjoin={(on) => { drawer = null; if (on && list.length < 2) makeStack(); else joining = on; }} fresh={makeStack} done={() => { chosen = ''; }}>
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
            <small class="muted">{t('uprightOnly')}</small>
          {/snippet}
        </EditBar>
        {@render about(focus.type)}
      {:else if spot === 'pages'}
        <SectionBar {t} name={pageName(page, t) || t('newPage')} empty={!list.length} {told} custom={() => (looking = 'all')} double={doublePage} split={screens.length > 1 ? { word: t(screen ? 'splitHere' : 'splitTwo'), go: () => void split() } : undefined} done={() => (spot = '')} />
      {:else}
        <span class="touch"><Finger size={20} />{t('touchHint')}</span>
      {/if}
      </div>
    </div>
    <i style:height="{Math.max(0, 204 - below)}px"></i>
</div>
{#if adding}<AddSheet {t} name={pageName(page, t)} widget={() => { adding = false; spot = 'add'; }} section={() => { adding = false; making = true; }} onclose={() => (adding = false)} />{/if}
{#if making}<NewSection {pages} {shape} {t} blank={() => blankPage('', cellsNow)} add={addPage} ready={() => { making = false; choosing = true; }} onclose={() => (making = false)} />{/if}
{#if looking}<SectionSheet {t} {page} {form} fresh={looking === 'new'} keep={list.length ? () => { looking = ''; void keep(); } : undefined} drop={pages.length > 1 ? () => { looking = ''; void removePage(); } : undefined} rename={(name) => change(withPage({ name }), `${page.id}.name`)} icon={(icon) => change(withPage({ icon }))} onclose={() => (looking = '')}>
    {#snippet more()}{@render whole()}<button onclick={() => { looking = ''; back = 'restore'; }}><Back size="1.15em" />{t('rsGo')}</button>{/snippet}
  </SectionSheet>{/if}
{#if back === 'copy'}<BeforeSheet given={others} take={swap} {shape} lang={lang as Lang} {t} onclose={() => (back = '')} />
{:else if back}<RestoreSheet from="/api/admin/before?device={encodeURIComponent(device)}" {pages} {page} {system} {shape} lang={lang as Lang} {t} go={swap} onclose={() => (back = '')} />{/if}
{#if spot === 'add'}{#key look}<WidgetGallery {live} {form} {t} {now} seek={look} grid={[shape.columns, rows]} {add} grab={(e, w, name) => grab(e, w, w.id, name)} away={!!drag?.moved && !!drag.fresh} onclose={() => { spot = ''; touched = null; }} />{/key}{/if}
{#if stacking}<WidgetGallery {live} {form} {t} {now} title={t('stackAdd')} without={['stack']} add={addToStack} onclose={() => (stacking = false)} />{/if}
{#if choosing}<PageGallery {pages} {live} {now} {shape} size={[size[0], size[1] - 60]} door="/api/admin" {t} add={addReady} drop={(id) => { change(pages.filter((p) => p.id !== id)); if (pageId === id) { pageId = pages[0].id; chosen = ''; } }} onclose={() => (choosing = false)} />{/if}
{#if drag?.moved && !inHand}<div class="ghost" class:near style:left="{drag.x}px" style:top="{drag.y}px">{drag.name}</div>{/if}

<style>
  .editor { display: flex; flex-direction: column; gap: 12px; }
  .editor.dragging { cursor: grabbing; user-select: none; }
  /* One line, always: with less room the names go, and then it slides. */
  .bar-top { container: tools / inline-size; }
  .tools { display: flex; justify-content: center; gap: 6px; align-items: center; } .gap { flex: none; width: 1px; height: 22px; margin: 0 4px; background: var(--line); }
  .tools button { flex: none; display: flex; align-items: center; justify-content: center; gap: 7px; min-width: 42px; min-height: 40px; white-space: nowrap; }
  @container tools (max-width: 47rem) { .tools span { display: none; } }
  @container tools (max-width: 27rem) { .tools { justify-content: flex-start; gap: 4px; overflow-x: auto; scrollbar-width: none; } .tools button { min-width: 38px; padding: 6px; } .gap { margin: 0; } }
  button:disabled { opacity: .45; cursor: default; }
  /* What was touched on the phone opens below it, along its own lines. */
  .strip { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 8px 10px; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .small { flex: none; display: flex; align-items: center; gap: 6px; padding: 6px 10px; font-size: .88rem; }
  .canvas { display: flex; justify-content: center; align-items: center; gap: 4px; min-width: 0; }
  .turn.turn { flex: none; width: 40px; height: 64px; display: grid; place-items: center; padding: 0; border: 0; border-radius: calc(14px * var(--round)); background: none; color: var(--text); }
  .turn:hover, .dragging .turn:not(.off) { background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .turn.off { visibility: hidden; }
  .nth { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
  .under-bar { flex: none; }
  .bar { position: absolute; inset: auto 0 0; height: 48px; display: flex; flex-direction: column; justify-content: center; }
  .frame { border-radius: calc(26px * var(--round)); position: relative; flex: none; outline: 11px solid color-mix(in srgb, var(--text) 16%, var(--bg)); margin: 11px 11px 14px; overflow: hidden; background: var(--bg); text-align: left; }
  .frame { box-sizing: content-box; }
  .screen { transform-origin: 0 0; display: flex; flex-direction: column; }
  .top { flex: none; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; margin: 4px 10px 0; padding: 5px 8px; border: 0; background: none; color: var(--muted); font: inherit; font-size: .95rem; text-align: left; cursor: pointer; }
  .top b { font-weight: 600; color: var(--text); }
  .top :global(svg) { opacity: 0; }
  .top:hover { background: color-mix(in srgb, var(--accent) 16%, transparent); outline: calc(2 * var(--px)) solid var(--accent); outline-offset: 0; border-radius: calc(10px * var(--round)); }
  .top:hover :global(svg) { opacity: 1; }
  .screen .grid { flex: 1 1 0; min-height: 0; }
  .screen .grid.phone { gap: 12px; padding: 6px 14px 8px; overflow: hidden; }
  .screen .grid.phone .cell { min-height: 0; container: cell / size; }
  .cell { --u: var(--px); position: relative; cursor: grab; touch-action: none; user-select: none; overflow: visible; outline-offset: 2px; }
  .cell.chosen, .cell:focus-visible { outline: calc(2 * var(--px)) solid var(--accent); outline-offset: 0; }
  .cell.unsaved { border: calc(1.5 * var(--px)) dashed var(--ok); }
  .cell.held { opacity: .45; }
  .cell { transition: margin .16s ease-out; }
  .cell.in-hand { transition: none; z-index: 3; }
  .land { box-sizing: border-box; min-height: 0; border: calc(2 * var(--px)) solid var(--accent); border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .take { position: absolute; z-index: 2; inset: 0; display: grid; place-items: center; border-radius: inherit; background: color-mix(in srgb, var(--accent) 30%, transparent); }
  .ghost.near { opacity: .5; }
  .inside { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: inherit; gap: inherit; overflow: hidden; }
  .free { border: calc(1.5 * var(--px)) dashed var(--line); border-radius: calc(12px * var(--round)); min-height: 0; }
  .measure { position: absolute; z-index: 1; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: calc(4 * var(--px)) calc(14 * var(--px)); border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-size: calc(18 * var(--px)); white-space: nowrap; }
  .hole { min-width: 0; min-height: 0; display: grid; place-items: center; padding: 0; border: calc(1.5 * var(--px)) dashed color-mix(in srgb, var(--text) 18%, transparent); border-radius: calc(14px * var(--round)); background: none; color: color-mix(in srgb, var(--text) 36%, transparent); cursor: pointer; }
  .hole:hover { border-color: var(--accent); color: var(--accent); }
  .hole.held-open { outline: 0; border: calc(2 * var(--px)) solid var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); }
  .touch { display: flex; align-items: center; gap: 8px; flex: 1 1 16rem; color: var(--muted); }
  .options > :global(.go) { background: var(--accent); color: var(--on-accent); border-color: transparent; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips button { padding: 5px 10px; font-size: .85rem; }
  .chips button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .props { position: sticky; bottom: 8px; z-index: 3; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .props .strip { flex-wrap: wrap; box-shadow: 0 6px 22px rgb(0 0 0 / .28); }
  .props .options { gap: 8px; }
  .options > :global(button), .options :global(.links button), .options :global(.set button:not(.dot)) { padding: 6px 10px; font-size: .88rem; }
  .options :global(button:not(.dot)) { display: flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; }
  .parts { flex: 0 1 auto; min-width: 0; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .part { display: flex; flex: none; border: 1px solid var(--line); border-radius: var(--pill); }
  .part.on { border-color: var(--accent); }
  .part button { display: flex; align-items: center; gap: 5px; border: 0; background: none; padding: 5px 10px; font-size: .86rem; white-space: nowrap; cursor: grab; }
  .part.on button { color: var(--accent); }
  .part .out { padding: 5px 9px 5px 2px; color: var(--muted); cursor: pointer; }
  .part:global(.held) { outline: 1.5px dashed var(--accent); }
  .ghost { position: fixed; transform: translate(12px, 12px); pointer-events: none; background: var(--accent); color: var(--on-accent); border-radius: calc(8px * var(--round)); padding: 5px 10px; font-size: .88rem; z-index: 10; }
  @media (max-width: 760px) {
    .props { position: static; }
  }
</style>

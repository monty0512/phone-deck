<script lang="ts">
  import Bubble from '@tabler/icons-svelte/icons/message-circle';
  import { sideways } from './sideways.ts';
  import Bars from '@tabler/icons-svelte/icons/chart-bar';
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Sun from '@tabler/icons-svelte/icons/brightness-half';
  import ClockPower from '@tabler/icons-svelte/icons/clock-stop';
  import ClipboardIcon from '@tabler/icons-svelte/icons/clipboard';
  import FileUpload from '@tabler/icons-svelte/icons/file-upload';
  import Checklist from '@tabler/icons-svelte/icons/checklist';
  import ChartLine from '@tabler/icons-svelte/icons/chart-line';
  import Ping from '@tabler/icons-svelte/icons/activity';
  import Sliders from '@tabler/icons-svelte/icons/adjustments-horizontal';
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Before from '@tabler/icons-svelte/icons/chevron-left';
  import Next from '@tabler/icons-svelte/icons/chevron-right';
  import Left from '@tabler/icons-svelte/icons/arrow-left';
  import Right from '@tabler/icons-svelte/icons/arrow-right';
  import Copilot from '@tabler/icons-svelte/icons/brand-github-copilot';
  import Github from '@tabler/icons-svelte/icons/brand-github';
  import Codex from '@tabler/icons-svelte/icons/brand-openai';
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import Chart from '@tabler/icons-svelte/icons/chart-line';
  import Timer from '@tabler/icons-svelte/icons/clock-play';
  import Clock from '@tabler/icons-svelte/icons/clock';
  import Cloud from '@tabler/icons-svelte/icons/cloud';
  import Cpu from '@tabler/icons-svelte/icons/cpu';
  import Memory from '@tabler/icons-svelte/icons/database';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import Phone from '@tabler/icons-svelte/icons/device-mobile';
  import Tablet from '@tabler/icons-svelte/icons/device-tablet';
  import Grid from '@tabler/icons-svelte/icons/layout-grid';
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import List from '@tabler/icons-svelte/icons/list';
  import Music from '@tabler/icons-svelte/icons/music';
  import Network from '@tabler/icons-svelte/icons/network';
  import Note from '@tabler/icons-svelte/icons/note';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Rotate from '@tabler/icons-svelte/icons/rotate-2';
  import Server from '@tabler/icons-svelte/icons/server';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Claude from '@tabler/icons-svelte/icons/sparkles';
  import Square from '@tabler/icons-svelte/icons/square-rounded';
  import Terminal from '@tabler/icons-svelte/icons/terminal-2';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Video from '@tabler/icons-svelte/icons/video';
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import Cards from '@tabler/icons-svelte/icons/cards';
  import MeetingIcon from '@tabler/icons-svelte/icons/video';
  import DiscordIcon from '@tabler/icons-svelte/icons/brand-discord';
  import Wave from '@tabler/icons-svelte/icons/wave-sine';
  import Twitch from '@tabler/icons-svelte/icons/brand-twitch';
  import StackIcon from '@tabler/icons-svelte/icons/stack-2';
  import LyricsIcon from '@tabler/icons-svelte/icons/microphone-2';
  import Devices from '@tabler/icons-svelte/icons/devices';
  import Cross from '@tabler/icons-svelte/icons/x';
  import Grip from '@tabler/icons-svelte/icons/grip-vertical';
  import { onMount, untrack } from 'svelte';
  import { builtIn, columns, defaultPages, gauges, maxRows, maxStack, place, turns, type Form, type Look, type Page, type Placed, type WidgetType } from '../../shared/layout.ts';
  import type { Group } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import Cell from './Cell.svelte';
  import type { Key, T } from './i18n.ts';
  import { isUpright, pageName, shapeOf, spanOf } from './layout.ts';
  import { pageIcon } from './pageicons.ts';
  import { rowsFor, screensOf } from './screens.ts';
  import { Live } from './live.svelte.ts';
  import { moveTo, sortable } from './sortable.ts';
  import { cardStyle } from './theme.ts';
  import './widgets.css';
  import Gauge from '@tabler/icons-svelte/icons/gauge';
  import Heartbeat from '@tabler/icons-svelte/icons/heartbeat';
  import NewsIcon from '@tabler/icons-svelte/icons/news';
  import Package from '@tabler/icons-svelte/icons/package';
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import HomeIcon from '@tabler/icons-svelte/icons/home';
  import Language from '@tabler/icons-svelte/icons/language';
  import PhotoIcon from '@tabler/icons-svelte/icons/photo';
  import Camera from '@tabler/icons-svelte/icons/camera';
  import { services, defaultServices } from './services.ts';
  import { leagues, defaultLeagues } from './sports.ts';
  import { languages, pairOf } from './translate.ts';
  import { sections, defaultSections } from './newsfeed.ts';
  import { native as phoneApp } from './dictation.ts';

  interface Props { saved: Page[]; device: string; groups: Group[]; online: number; t: T; /** A type of widget to show ready to be turned on. */ seek?: string; save: (pages: Page[]) => Promise<void>; dirty: boolean }
  let { saved, device, groups, online, t, seek = '', save, dirty = $bindable() }: Props = $props();

  const library: [Key, [WidgetType, Key, typeof Clock][]][] = [
    ['cat_daily', [['clock', 'w_clock', Clock], ['weather', 'weather', Cloud], ['media', 'w_media', Music], ['pomodoro', 'pomodoro', Timer], ['calendar', 'w_calendar', CalendarIcon], ['note', 'note', Note], ['machine', 'machine', Desktop], ['lyrics', 'w_lyrics', LyricsIcon], ['stack', 'w_stack', StackIcon]]],
    ['cat_system', [['computers', 'w_computers', Devices], ['cpu', 'cpu', Cpu], ['gpu', 'gpu', Desktop], ['mem', 'memory', Memory], ['net', 'network', Network], ['ping', 'ping', Ping], ['disk', 'disk', Server],
      ['cpuChart', 'w_cpuChart', Chart], ['gpuChart', 'w_gpuChart', Chart], ['memDetail', 'w_memDetail', Memory], ['netChart', 'w_netChart', Chart], ['disks', 'disks', Server], ['procs', 'w_procs', List], ['tasks', 'w_tasks', AppWindow], ['market', 'w_market', ChartLine]]],
    ['cat_control', [['button', 'w_button', Square], ['buttons', 'w_buttons', Grid], ['mixer', 'mixer', Sliders], ['obs', 'recording', Video], ['system', 'systemMedia', Gear]]],
    ['cat_desk', [['capture', 'w_capture', Camera], ['profiles', 'profiles', Bolt], ['screens', 'screens', Sun], ['windows', 'windows', AppWindow], ['timer', 'shutdownTimer', ClockPower], ['clipboard', 'clipboard', ClipboardIcon], ['files', 'sendFiles', FileUpload], ['notes', 'notes', Checklist], ['meeting', 'w_meeting', MeetingIcon]]],
    ['cat_play', [['game', 'w_game', Gamepad], ['games', 'w_games', Cards], ['discord', 'w_call', DiscordIcon], ['visualizer', 'w_visualizer', Wave], ['chat', 'w_chat', Twitch]]],
    ['cat_info', [['speed', 'w_speed', Gauge], ['status', 'w_status', Heartbeat], ['news', 'w_news', NewsIcon], ['parcels', 'w_parcels', Package], ['sports', 'w_sports', Ball],
      ['home', 'w_home', HomeIcon], ['translator', 'w_translator', Language], ['frame', 'w_frame', PhotoIcon]]],
    ['cat_ai', [['claude', 'ai', Claude], ['copilot', 'ai', Copilot], ['codex', 'ai', Codex], ['github', 'ai', Github], ['agents', 'agents', Terminal], ['ask', 'ask', Bubble], ['usage', 'claudeUsage', Bars]]],
  ];
  const brands: Partial<Record<WidgetType, string>> = { obs: 'OBS', claude: 'Claude', copilot: 'Copilot', codex: 'Codex', github: 'GitHub' };
  const keys = new Map(library.flatMap(([, list]) => list.map(([type, key]) => [type, key])));
  const nameOf = (type: WidgetType) => brands[type] ?? t(keys.get(type)!);
  const simple = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

  const live = new Live('/api/stream?editor');
  let now = $state(Date.now());
  let pages = $state.raw(untrack(() => saved));
  let kept = $state.raw(untrack(() => saved));
  let past = $state.raw<Page[][]>([]);
  let pageId = $state(untrack(() => saved[0].id));
  let form = $state<Form>('phone');
  let upright = $state(false);
  let chosen = $state('');
  let query = $state('');
  let error = $state<Key | ''>('');
  let busy = $state(false);
  let room = $state(0);
  let root = $state<HTMLElement>();
  let grid = $state<HTMLElement>();
  let drag = $state.raw<{ id: string; x: number; y: number; moved: boolean; fresh: Placed | null; name: string; before: Page[] } | null>(null);
  let resize: { x: number; y: number; w: number; h: number; stepX: number; stepY: number; before: Page[] } | null = null;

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
  const phoneScreens = $derived(form === 'phone' ? screensOf(list, shape, phoneRows) : null);
  // Lying down, the whole screen fits between the bars; standing up it would be too small for that.
  let windowHeight = $state(900);
  const tallest = $derived(upright ? 620 : Math.max(260, Math.min(620, windowHeight - 420)));
  const scale = $derived(Math.min(1, room / size[0], tallest / size[1]));
  let tall = $state(false);
  $effect(() => { void list; void shape; void now; if (grid && form !== 'phone') tall = grid.scrollHeight > grid.clientHeight + 4; else tall = false; });
  const found = $derived(library.map(([cat, items]) => [cat, items.filter(([type]) => simple(nameOf(type)).includes(simple(query.trim())))] as const).filter(([, items]) => items.length));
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
  const offNow = $derived(focus?.type === 'lyrics' && focus.source !== 'on' ? focus.id : '');
  $effect(() => { if (offNow) drawer = { id: offNow, what: 'more' }; });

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
      if (!same(pages, kept)) void send(null);
    };
  });

  // ---- Changes ----
  let typing = '';
  /** `key` joins a run of small changes, like typing a title, into one step back. */
  function change(next: Page[], key = '') {
    if (!key || key !== typing) past = [...past, pages].slice(-100);
    typing = key;
    error = '';
    show(next);
  }
  function undo() {
    if (!past.length || drag) return;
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
  function addToStack(type: WidgetType) {
    const w = create(type, form);
    inStack((l) => [...l, w]);
    part = w.id;
    if (asks.includes(type)) drawer = { id: w.id, what: 'more' };
  }
  /** The widget chosen becomes the first of a stack in its same place. */
  function makeStack() {
    const id = crypto.randomUUID();
    everywhere((w) => ({ ...place(w.id, 'stack', w.w, w.narrow), h: w.h, stack: [{ ...w, id }], turn: 0 }));
    part = id;
  }
  /** And the last one left goes back to being just a widget. */
  const unstack = () => everywhere((w) => ({ ...w.stack![0], id: w.id, w: w.w, h: w.h, narrow: w.narrow }));
  const sized = (w: Placed, cols: number, rows: number): Placed => ({ ...w, h: rows, ...(isUpright(shape) ? { narrow: cols } : { w: cols }) });
  const setSize = (cols: number, rows: number) => change(withList(list.map((w) => (w.id === chosen ? sized(w, cols, rows) : w))));

  const feedSuggestions: [string, string][] = [
    ['BBC Mundo', 'https://feeds.bbci.co.uk/mundo/rss.xml'], ['El País', 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada'],
    ['CNN Español', 'https://cnnespanol.cnn.com/feed/'], ['Xataka', 'https://www.xataka.com/feedburner.xml'], ['The Verge', 'https://www.theverge.com/rss/index.xml'],
    ['3DJuegos', 'https://www.3djuegos.com/feedburner.xml'], ['IGN', 'https://feeds.feedburner.com/ign/all'],
  ];
  let albums = $state<{ id: string; name: string; count: number }[] | 'permission' | null>(null);
  function loadAlbums() {
    if (!phoneApp?.albums) return;
    const got = JSON.parse(phoneApp.albums());
    albums = Array.isArray(got) ? got : 'permission';
  }
  if (typeof addEventListener === 'function') addEventListener('phonedeck-photos', loadAlbums);

  const originals = defaultPages();
  function create(type: WidgetType, where: Form, id: string = crypto.randomUUID()): Placed {
    const usual = originals.flatMap((p) => p[where]).find((w) => w.type === type) ?? originals.flatMap((p) => p[other]).find((w) => w.type === type);
    const w = Math.min(usual?.w ?? (['note', 'calendar', 'game', 'games', 'visualizer', 'chat', 'speed', 'status', 'news', 'parcels', 'sports', 'home', 'translator', 'frame', 'capture', 'ask', 'computers', 'lyrics', 'stack'].includes(type) ? 2 : 1), columns[where].wide);
    // A month needs height: the calendar starts two rows tall.
    return { ...place(id, type, w, Math.min(usual?.narrow ?? 0, columns[where].upright)), h: ['calendar', 'games', 'chat', 'status', 'news', 'parcels', 'sports', 'translator', 'frame', 'computers', 'lyrics', 'stack'].includes(type) ? 2 : 1, ...(type === 'stack' && { stack: [], turn: 0 }) };
  }
  /** They need something said before they are of any use. */
  const asks: WidgetType[] = ['note', 'chat', 'home', 'frame', 'lyrics'];
  function add(type: WidgetType) {
    const w = create(type, form);
    change(withList([...list, w]));
    chosen = w.id;
    if (asks.includes(type)) drawer = { id: w.id, what: 'more' };
  }
  function remove() {
    change(withList(list.filter((w) => w.id !== chosen)));
    chosen = '';
  }
  function move(by: number) {
    const i = list.findIndex((w) => w.id === chosen), j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    change(withList(next));
  }

  const shownOn = $derived(page[other].some((w) => w.id === chosen) ? 'both' : form);
  function showOn(value: string) {
    const w = widget!;
    const there = page[other].some((x) => x.id === w.id);
    const copy = { ...w, ...(({ w, h, narrow }) => ({ w, h, narrow }))(create(w.type, other, w.id)) };
    change(withPage({
      [form]: value === other ? list.filter((x) => x.id !== w.id) : list,
      [other]: value === form ? page[other].filter((x) => x.id !== w.id) : there ? page[other] : [...page[other], copy],
    }));
    if (value === other) chosen = '';
  }

  function addPage() {
    const p: Page = { id: crypto.randomUUID(), name: t('newPage'), phone: [], tablet: [] };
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
  function restore() {
    change(defaultPages());
    pageId = pages[0].id;
    chosen = '';
  }

  async function store() {
    busy = true;
    clearTimeout(timer);
    await queue;
    const sent = pages;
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
    drag = { id, x: e.clientX, y: e.clientY, moved: false, fresh, name, before: pages };
  }
  function dragged(e: PointerEvent) {
    if (resize) {
      const w = widget!;
      const cols = Math.max(1, Math.min(shape.columns, resize.w + Math.round((e.clientX - resize.x) / resize.stepX)));
      const rows = Math.max(1, Math.min(form === 'phone' ? phoneRows : maxRows, resize.h + Math.round((e.clientY - resize.y) / resize.stepY)));
      if (cols !== spanOf(w, shape) || rows !== w.h) show(withList(list.map((x) => (x.id === w.id ? sized(x, cols, rows) : x))));
      return;
    }
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      root!.setPointerCapture(e.pointerId);
    }
    const d = (drag = { ...drag, x: e.clientX, y: e.clientY, moved: true });
    const inside = !!document.elementFromPoint(e.clientX, e.clientY)?.closest('.canvas .grid');
    const self = list.find((w) => w.id === d.id) ?? d.fresh!;
    const rest = list.filter((w) => w.id !== d.id);
    if (!inside) {
      if (d.fresh && rest.length < list.length) show(withList(rest));
      return;
    }
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]');
    if (cell?.dataset.cell === d.id) return;
    let i = rest.length;
    if (cell) {
      const b = cell.getBoundingClientRect();
      i = rest.findIndex((w) => w.id === cell.dataset.cell) + (e.clientX > b.left + b.width / 2 ? 1 : 0);
    }
    if (list[i]?.id !== d.id) show(withList([...rest.slice(0, i), self, ...rest.slice(i)]));
  }
  /** Keeps what the drag did as a single step back. */
  function settle(before: Page[]) {
    if (same(before, pages)) return;
    typing = '';
    past = [...past, before].slice(-100);
  }
  function drop() {
    if (resize) { settle(resize.before); resize = null; }
    if (drag?.moved) { settle(drag.before); if (list.some((w) => w.id === drag!.id)) chosen = drag.id; }
    drag = null;
  }
  function cancel() {
    const before = drag?.moved ? drag.before : resize?.before;
    if (before) show(before);
    drag = resize = null;
  }
  function stretch(e: PointerEvent) {
    e.stopPropagation();
    const w = widget!, box = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(grid!).columnGap) * scale, cols = spanOf(w, shape);
    resize = { x: e.clientX, y: e.clientY, w: cols, h: w.h, stepX: (box.width + gap) / cols, stepY: (box.height + gap) / w.h, before: pages };
    root!.setPointerCapture(e.pointerId);
  }

  function shortcut(e: KeyboardEvent) {
    if (e.key === 'Escape') return cancel();
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !(e.target as HTMLElement).closest('input, textarea')) { e.preventDefault(); undo(); }
  }
  function cellKey(e: KeyboardEvent, id: string) {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!by && !['Enter', ' ', 'Delete', 'Backspace'].includes(e.key)) return;
    e.preventDefault();
    chosen = id;
    if (by) move(by);
    else if (e.key === 'Delete' || e.key === 'Backspace') remove();
  }
  const nothing = () => {};

  // ---- The bars ----
  type Drawer = 'more' | 'look' | 'accent' | 'background';
  /** What a widget has beyond a line's worth opens over the bar, and closes when another one is chosen. */
  let drawer = $state<{ id: string; what: Drawer } | null>(null);
  const opened = $derived(drawer && drawer.id === focus?.id ? drawer.what : '');
  const toggle = (what: Drawer) => { drawer = opened === what ? null : { id: focus!.id, what }; };
  const withMore: WidgetType[] = ['chat', 'discord', 'speed', 'capture', 'parcels', 'status', 'sports', 'news', 'home', 'translator', 'frame', 'note', 'lyrics'];
  let shelf = $state<HTMLElement>();
  let edges = $state({ left: false, right: false });
  function measure() { if (shelf) edges = { left: shelf.scrollLeft > 2, right: shelf.scrollLeft + shelf.clientWidth < shelf.scrollWidth - 2 }; }
  $effect(() => { void found; if (!shelf) return; const o = new ResizeObserver(measure); o.observe(shelf); measure(); return () => o.disconnect(); });
  const slideShelf = (by: number) => shelf?.scrollBy({ left: by * shelf.clientWidth * .8, behavior: 'smooth' });
</script>

<svelte:window bind:innerHeight={windowHeight} onpointermove={dragged} onpointerup={drop} onpointercancel={cancel} onkeydown={shortcut} onpagehide={forget} onbeforeunload={(e) => { if (dirty) e.preventDefault(); }} />

{#snippet chips(label: Key, options: [Look, Key][], value: Look)}
  <div class="field"><span>{t(label)}</span>
    <div class="chips">{#each options as [look, name]}<button type="button" aria-pressed={value === look} onclick={() => edit({ look })}>{t(name)}</button>{/each}</div>
  </div>
{/snippet}

{#snippet swatches(label: Key, key: 'accent' | 'background', value: string, colors: string[])}
  <div class="field"><span>{t(label)}</span>
    <div class="swatches">
      <button type="button" class="swatch own" aria-pressed={value === ''} title={t('themeColor')} aria-label={t('themeColor')} onclick={() => edit({ [key]: '' })}>T</button>
      {#each colors as c}<button type="button" class="swatch" style:background={c} aria-pressed={value === c} aria-label={c} onclick={() => edit({ [key]: c })}></button>{/each}
      <label class="swatch pick" title={t('otherColor')} style:background={value && !colors.includes(value) ? value : null}>
        <Plus size={14} /><input type="color" aria-label={t('otherColor')} value={value || '#5b8cff'} oninput={(e) => edit({ [key]: e.currentTarget.value }, key)} />
      </label>
    </div>
  </div>
{/snippet}

{#snippet stepper(label: Key, value: number, max: number, set: (n: number) => void)}
  <div class="field"><span>{t(label)}</span>
    <span class="stepper">
      <button aria-label="{t(label)} −" disabled={value <= 1} onclick={() => set(value - 1)}>−</button><b>{value}</b><button aria-label="{t(label)} +" disabled={value >= max} onclick={() => set(value + 1)}>+</button>
    </span>
  </div>
{/snippet}
{#snippet pick(label: Key, options: [string, string][], usual: string[], most: number)}
  {@const on = focus!.source.split(',').filter(Boolean).length ? focus!.source.split(',').filter(Boolean) : usual}
  <div class="field"><span>{t(label)}</span>
    <div class="chips">{#each options as [id, name] (id)}
      <button type="button" aria-pressed={on.includes(id)} disabled={!on.includes(id) && on.length >= most}
        onclick={() => { const next = on.includes(id) ? on.filter((x) => x !== id) : [...on, id]; edit({ source: next.join(',') }); }}>{name}</button>
    {/each}</div>
  </div>
{/snippet}

{#snippet source(label: Key, none: Key, options: [string, string][])}
  <label class="field"><span>{t(label)}</span>
    <select value={focus!.source} onchange={(e) => edit({ source: e.currentTarget.value })}>
      <option value="">{t(none)}</option>{#each options as [v, name]}<option value={v}>{name}</option>{/each}
    </select>
  </label>
{/snippet}

<div class="editor" class:dragging={drag?.moved} bind:this={root}>
  <div class="bar-top">
    <div class="tabs" title={t('dragToSort')} use:sideways={page.id} use:sortable={{ move: (a, b) => change(moveTo(pages, (p) => p.id, a, b), 'sort-pages'), done: () => (typing = '') }}>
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
    <input type="search" aria-label={t('searchWidget')} placeholder={t('searchWidget')} bind:value={query} />
    <button class="arrow" aria-label={t('previous')} disabled={!edges.left} onclick={() => slideShelf(-1)}><Before size={18} /></button>
    <div class="items" bind:this={shelf} onscroll={measure} use:sideways>
      {#each found as [cat, items] (cat)}
        <span class="cat">{t(cat)}</span>
        {#each items as [type, , Icon] (type)}
          <button title={t('dragHint')} onclick={() => add(type)} onpointerdown={(e) => { const w = create(type, form); grab(e, w, w.id, nameOf(type)); }}><Icon size={17} /><span>{nameOf(type)}</span></button>
        {/each}
      {:else}<span class="muted">{t('noWidget')}</span>{/each}
    </div>
    <button class="arrow" aria-label={t('next')} disabled={!edges.right} onclick={() => slideShelf(1)}><Next size={18} /></button>
  </div>

  <div class="canvas" bind:clientWidth={room}>
      <span class="muted">{t('gridInfo', { form: t(form), side: t(upright ? 'upright' : 'wide').toLowerCase(), n: String(shape.columns) })}</span>
      {#snippet cellOf(w: Placed, column: string, row: string)}
        <div class="cell" class:plain={w.plain} class:chosen={chosen === w.id} class:unsaved={!known.has(w.id)} class:held={drag?.moved && drag.id === w.id} data-cell={w.id} style={cardStyle(w)}
          role="button" tabindex="0" aria-label={w.title || nameOf(w.type)} aria-pressed={chosen === w.id}
          style:grid-column={column} style:grid-row={row}
          onpointerdown={(e) => { chosen = w.id; grab(e, null, w.id, w.title || nameOf(w.type)); }} onkeydown={(e) => cellKey(e, w.id)}>
          <div class="inside" inert><Cell {w} {shape} {live} {t} {now} armed="" showing={(chosen === w.id && child?.id) || w.stack?.[0]?.id || '-'} sure={() => false} act={async () => null} say={nothing} onkill={nothing} /></div>
          <!-- svelte-ignore a11y_no_static_element_interactions (the size steppers in the bar below do the same by keyboard) -->
          {#if chosen === w.id}<i class="handle" onpointerdown={stretch}></i>{/if}
        </div>
      {/snippet}
      {#each phoneScreens ?? [null] as spots, k}
        {#if phoneScreens && phoneScreens.length > 1}<span class="muted">{t('screenOf', { n: String(k + 1), m: String(phoneScreens.length) })}</span>{/if}
        <div class="frame" style:width="{size[0] * scale}px" style:height="{size[1] * scale}px">
          <div class="screen" style:width="{size[0]}px" style:height="{size[1]}px" style:transform="scale({scale})" style:--px="{1 / scale}px">
            <div class="label top">Phone Deck · {pageName(page, t)}</div>
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="grid" class:phone={!!spots} bind:this={grid} style:grid-template-columns="repeat({shape.columns}, minmax(0, 1fr))"
              style:grid-template-rows={spots ? `repeat(${phoneRows}, minmax(0, 1fr))` : undefined} onclick={(e) => { if (e.target === e.currentTarget) chosen = ''; }}>
              {#if spots}
                {#each spots as s (s.w.id)}{@render cellOf(s.w, `${s.col} / span ${s.cols}`, `${s.row} / span ${s.rows}`)}{/each}
              {:else}
                {#each list as w (w.id)}{@render cellOf(w, `span ${spanOf(w, shape)}`, `span ${w.h}`)}
                {:else}<p class="empty">{t('emptyPage')}<br />{t('hiddenHere')}</p>{/each}
              {/if}
            </div>
            <div class="dots" style:gap="{Math.max(3, Math.min(26, (size[0] - 40) / pages.length - 18))}px">{#each pages.filter((p) => p[form].length || p === page) as p (p.id)}{@const Icon = pageIcon(p, form)}<span class:on={p === page}><Icon size="1.15em" /></span>{/each}</div>
          </div>
        </div>
      {:else}
        <div class="frame" style:width="{size[0] * scale}px" style:height="{size[1] * scale}px">
          <div class="screen" style:width="{size[0]}px" style:height="{size[1]}px" style:transform="scale({scale})" style:--px="{1 / scale}px">
            <div class="label top">Phone Deck · {pageName(page, t)}</div>
            <div class="grid" bind:this={grid}><p class="empty">{t('emptyPage')}<br />{t('hiddenHere')}</p></div>
          </div>
        </div>
      {/each}
      {#if tall}<span class="tall">{t(page.fit === false ? 'tallPage' : 'tallFit')}</span>{/if}
      <span class="muted">{t('liveHint')}{widget ? '' : ` ${t('pageHint')}`}</span>
    </div>

    <div class="props">
      {#if widget?.type === 'stack'}
        {@const parts = widget.stack ?? []}
        <div class="strip stack">
          <h2><StackIcon size={17} />{t('w_stack')}</h2>
          <div class="parts" title={t('dragToSort')} use:sideways={child?.id} use:sortable={{ move: (a, b) => inStack((l) => moveTo(l, (x) => x.id, a, b), 'sort-stack'), done: () => (typing = '') }}>
            {#each parts as x (x.id)}
              <span class="part" data-sort={x.id} class:on={x.id === child?.id}>
                <button aria-pressed={x.id === child?.id} onclick={() => (part = x.id)}><Grip size={14} />{x.title || nameOf(x.type)}</button>
                {#if parts.length > 1}<button class="out" aria-label="{t('remove')}: {x.title || nameOf(x.type)}" onclick={() => inStack((l) => l.filter((y) => y.id !== x.id))}><Cross size={14} /></button>{/if}
              </span>
            {/each}
          </div>
          {#if parts.length < maxStack}
            <select aria-label={t('stackAdd')} value="" onchange={(e) => { const type = e.currentTarget.value as WidgetType; e.currentTarget.value = ''; if (type) addToStack(type); }}>
              <option value="">+ {t('stackAdd')}</option>
              {#each library as [cat, items] (cat)}<optgroup label={t(cat)}>{#each items.filter(([type]) => type !== 'stack') as [type] (type)}<option value={type}>{nameOf(type)}</option>{/each}</optgroup>{/each}
            </select>
          {/if}
          <label class="field side"><span>{t('stackTurn')}</span>
            <select value={widget.turn ?? 0} onchange={(e) => { const turn = Number(e.currentTarget.value); everywhere((w) => ({ ...w, turn })); }}>{#each turns as n (n)}<option value={n}>{n === 0 ? t('stackNever') : n === 60 ? t('everyMinute') : t('everySeconds', { n: String(n) })}</option>{/each}</select>
          </label>
          {#if parts.length === 1}<button onclick={unstack}>{t('unstack')}</button>{/if}
        </div>
      {/if}
      {#if focus && opened}
        {@const w = focus}
        <div class="strip drawer">
          {#if opened === 'more'}
        {#if w.type === 'chat'}
          <label class="field"><span>{t('chatChannel')}</span><input maxlength="60" value={w.source} placeholder="mi_canal" autocapitalize="off" autocomplete="off" spellcheck="false" oninput={(e) => edit({ source: e.currentTarget.value }, 'source')} /></label>
        {:else if w.type === 'discord'}
          <small class="muted">{t('discordHelp')}</small>
        {:else if w.type === 'speed'}
          <small class="muted">{t('speedHelp')}</small>
        {:else if w.type === 'capture'}
          <small class="muted">{t('captureHelp')}</small>
        {:else if w.type === 'parcels'}
          <small class="muted">{t('parcelHelp')}</small>
        {:else if w.type === 'status'}
          {@render pick('statusWhich', services.map((s) => [s.id, s.name]), defaultServices, 12)}
        {:else if w.type === 'sports'}
          {@render pick('sportsLeagues', leagues.map((l) => [l.id, l.name]), defaultLeagues, 8)}
          <label class="field"><span>{t('sportsTeams')}</span><input maxlength="300" value={w.text} placeholder="Real Madrid, Nacional, Lakers" oninput={(e) => edit({ text: e.currentTarget.value }, 'text')} /></label>
          <small class="muted">{t('sportsHelp')}</small>
        {:else if w.type === 'news'}
          {@render pick('newsSections', [...sections.map((s) => [s, t(`news_${s}` as Key)] as [string, string])], defaultSections, 8)}
          <label class="field"><span>{t('newsFeeds')}</span><textarea rows="4" maxlength="2000" value={w.text} placeholder="https://…/rss.xml" oninput={(e) => edit({ text: e.currentTarget.value }, 'text')}></textarea></label>
          <div class="field"><span>{t('newsSuggest')}</span>
            <div class="chips">{#each feedSuggestions as [name, url] (url)}
              <button type="button" aria-pressed={w.text.includes(url)} onclick={() => edit({ text: w.text.includes(url) ? w.text.split(/\s+/).filter((x) => x && x !== url).join('\n') : [w.text.trim(), url].filter(Boolean).join('\n') })}>{name}</button>
            {/each}</div>
          </div>
          <label class="row"><span>{t('newsHere')}</span><input type="checkbox" role="switch" checked={w.look === 'here'} onchange={(e) => edit({ look: e.currentTarget.checked ? 'here' : '' })} /></label>
        {:else if w.type === 'home'}
          <label class="field"><span>{t('homeButtons')}</span><textarea rows="4" maxlength="400" value={w.text} placeholder={`${t('homeLights')}\n${t('homeTv')}\n${t('homeAir')}`} oninput={(e) => edit({ text: e.currentTarget.value }, 'text')}></textarea></label>
          <small class="muted">{t('homeHelp')}</small>
        {:else if w.type === 'translator'}
          {@const pair = pairOf(w.source)}
          <div class="pair">
            <label class="field"><span>{t('translateFrom')}</span>
              <select value={pair[0].code} onchange={(e) => edit({ source: `${e.currentTarget.value}>${pair[1].code}` })}>{#each languages as l (l.code)}<option value={l.code}>{l.name}</option>{/each}</select>
            </label>
            <label class="field"><span>{t('translateTo')}</span>
              <select value={pair[1].code} onchange={(e) => edit({ source: `${pair[0].code}>${e.currentTarget.value}` })}>{#each languages as l (l.code)}<option value={l.code}>{l.name}</option>{/each}</select>
            </label>
          </div>
          <small class="muted">{t('translateHelp')}</small>
        {:else if w.type === 'frame'}
          {@const fromPhone = w.source.startsWith('phone:')}
          <div class="field"><span>{t('frameFrom')}</span>
            <div class="chips">
              <button type="button" aria-pressed={!fromPhone} onclick={() => edit({ source: 'pc:' })}>{t('framePc')}</button>
              <button type="button" aria-pressed={fromPhone} onclick={() => { edit({ source: 'phone:' }); loadAlbums(); }}>{t('framePhone')}</button>
            </div>
          </div>
          {#if fromPhone}
            {#if !phoneApp?.albums}<small class="muted">{t('frameAppOnly')}</small>
            {:else if albums === 'permission'}<small class="muted">{t('framePermission')}</small><button type="button" onclick={loadAlbums}>{t('frameRetry')}</button>
            {:else}
              <label class="field"><span>{t('frameAlbum')}</span>
                <select value={w.source.slice(6)} onfocus={() => { if (!albums) loadAlbums(); }} onchange={(e) => edit({ source: `phone:${e.currentTarget.value}` })}>
                  <option value="">{t('choose')}</option>{#each albums ?? [] as a (a.id)}<option value={a.id}>{a.name} ({a.count})</option>{/each}
                </select>
              </label>
            {/if}
          {:else}
            <label class="field"><span>{t('frameFolder')}</span><input maxlength="190" value={w.source.replace(/^pc:/, '')} placeholder="%USERPROFILE%\iCloudPhotos" autocomplete="off" spellcheck="false" oninput={(e) => edit({ source: `pc:${e.currentTarget.value}` }, 'source')} /></label>
            <small class="muted">{t('frameFolderHelp')}</small>
          {/if}
        {:else if w.type === 'lyrics'}
          <label class="row"><span>{t('lyricsOn')}</span><input type="checkbox" role="switch" checked={w.source === 'on'} onchange={(e) => edit({ source: e.currentTarget.checked ? 'on' : '' })} /></label>
          <small class="muted">{t('lyricsHelp')}</small>
        {:else if w.type === 'note'}
          <label class="field"><span>{t('text')}</span><textarea rows="5" maxlength="2000" value={w.text} oninput={(e) => edit({ text: e.currentTarget.value }, 'text')}></textarea></label>
        {/if}
          {:else if opened === 'look'}
        {#if gauges.includes(w.type)}
          {@render chips('look', [['', 'look_bar'], ['ring', 'look_ring'], ['line', 'look_line'], ['number', 'look_number'], ['ringLine', 'look_ringLine'], ['area', 'look_area'], ['heat', 'look_heat']], w.look)}
        {:else if w.type === 'calendar'}
          {@render chips('calLook', [['', 'calAuto'], ['number', 'calDate'], ['full', 'calMonth'], ['line', 'calAgenda']], w.look)}
        {:else if w.type === 'clock'}
          {@render chips('clockLook', [['', 'clockBig'], ['full', 'clockFull'], ['sky', 'clockSky']], w.look)}
          <label class="field"><span>{t('hours')}</span>
            <select value={w.hours} onchange={(e) => edit({ hours: e.currentTarget.value as Placed['hours'] })}><option value="">{t('hoursAuto')}</option><option value="12">{t('h12')}</option><option value="24">{t('h24')}</option></select>
          </label>
          <label class="row"><span>{t('showSeconds')}</span><input type="checkbox" role="switch" checked={w.seconds} onchange={(e) => edit({ seconds: e.currentTarget.checked })} /></label>
        {/if}
          {:else if opened === 'accent'}
        {@render swatches('accentColor', 'accent', w.accent, ['#5b8cff', '#3ecf8e', '#f5a524', '#ff6b6b', '#d4537e', '#8b7cf6', '#22c3c3'])}
          {:else}
        {#if !w.plain}{@render swatches('backgroundColor', 'background', w.background, ['#0c2a4d', '#0b3a30', '#3d2606', '#2a2361', '#4a1b0c', '#e6f1fb', '#fdf0d9'])}{/if}
        <label class="row"><span>{t('plain')}</span><input type="checkbox" role="switch" checked={w.plain} onchange={(e) => edit({ plain: e.currentTarget.checked, background: '' })} /></label>
          {/if}
        </div>
      {/if}
      <div class="strip options">
      {#if widget && focus}
        {@const w = focus}
        <h2>{nameOf(w.type)}</h2>
        {#if w.type !== 'stack'}<label class="field"><span>{t('title')}</span><input maxlength="40" value={w.title} placeholder={nameOf(w.type)} oninput={(e) => edit({ title: e.currentTarget.value }, 'title')} /></label>{/if}
        {#if w.type === 'button'}
          <label class="field"><span>{t('whichButton')}</span>
            <select value={w.source} onchange={(e) => edit({ source: e.currentTarget.value })}>
              <option value="">{t('choose')}</option>
              {#each groups as g (g.id)}<optgroup label={g.name}>{#each g.buttons as b (b.id)}<option value={b.id}>{b.name}</option>{/each}</optgroup>{/each}
            </select>
          </label>
        {:else if w.type === 'buttons'}{@render source('whichGroup', 'anyGroup', groups.map((g) => [g.id, g.name]))}
        {:else if w.type === 'disk'}{@render source('whichDisk', 'mainDisk', (live.snap?.disks ?? []).map((d) => [d.name, d.name]))}
        {/if}
        <div class="sizes" title={t('uprightOnly')}>
          {@render stepper('columnsOf', spanOf(widget, shape), shape.columns, (n) => setSize(n, widget!.h))}
          {@render stepper('rowsOf', widget.h, form === 'phone' ? phoneRows : maxRows, (n) => setSize(spanOf(widget!, shape), n))}
        </div>
        {#if withMore.includes(w.type)}<button aria-expanded={opened === 'more'} onclick={() => toggle('more')}>{t('widgetOptions')}</button>{/if}
        {#if gauges.includes(w.type) || w.type === 'calendar' || w.type === 'clock'}<button aria-expanded={opened === 'look'} onclick={() => toggle('look')}>{t('look')}</button>{/if}
        {#if w.type !== 'stack'}<button aria-expanded={opened === 'accent'} onclick={() => toggle('accent')}><i class="ink" style:background={w.accent || 'var(--accent)'}></i>{t('barColor')}</button>
        <button aria-expanded={opened === 'background'} onclick={() => toggle('background')}><i class="ink" style:background={w.background || 'var(--card)'}></i>{t('barBackground')}</button>{/if}
        {#if widget.type !== 'stack'}<button title={t('makeStackHelp')} onclick={makeStack}><StackIcon size={16} />{t('makeStack')}</button>{/if}
        <label class="field"><span>{t('barShowOn')}</span>
          <select value={shownOn} onchange={(e) => showOn(e.currentTarget.value)}><option value="both">{t('onBoth')}</option><option value="phone">{t('onPhone')}</option><option value="tablet">{t('onTablet')}</option></select>
        </label>
        <span class="end">
          <button aria-label={t('moveWidgetBack')} title={t('moveWidgetBack')} disabled={list[0].id === widget.id} onclick={() => move(-1)}><Left size={18} /></button>
          <button aria-label={t('moveWidgetOn')} title={t('moveWidgetOn')} disabled={list[list.length - 1].id === widget.id} onclick={() => move(1)}><Right size={18} /></button>
          <button class="danger" title={t('removeWidget')} onclick={remove}><Trash size={17} />{t('barRemove')}</button>
        </span>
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
{#if drag?.moved}<div class="ghost" style:left="{drag.x}px" style:top="{drag.y}px">{drag.name}</div>{/if}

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
  .library input { width: 10.5rem; flex: none; }
  .items { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .items::-webkit-scrollbar { display: none; }
  .items button { display: flex; align-items: center; gap: 7px; padding: 6px 10px; font-size: .88rem; white-space: nowrap; cursor: grab; flex: none; user-select: none; }
  .items button:hover { border-color: var(--accent); }
  .items button > :global(svg) { flex: none; }
  .arrow { display: flex; padding: 6px; flex: none; }
  .cat { color: var(--muted); font-size: .8rem; margin-left: 8px; flex: none; white-space: nowrap; }
  .cat:first-child { margin-left: 0; }
  .canvas { display: flex; flex-direction: column; align-items: center; gap: 10px; min-width: 0; text-align: center; }
  .frame { border-radius: 14px; outline: 6px solid var(--line); margin: 6px; overflow: hidden; background: var(--bg); text-align: left; }
  .screen { transform-origin: 0 0; display: flex; flex-direction: column; }
  .top { flex: none; padding: 8px 14px 4px; }
  .screen .grid { flex: 1 1 0; min-height: 0; }
  .screen .grid.phone { gap: 12px; padding: 6px 14px 8px; overflow: hidden; }
  .screen .grid.phone .cell { min-height: 0; container: cell / size; }
  .cell { position: relative; cursor: grab; touch-action: none; user-select: none; overflow: visible; outline-offset: 2px; }
  .cell.chosen, .cell:focus-visible { outline: calc(2 * var(--px)) solid var(--accent); outline-offset: 0; }
  .cell.unsaved { border: calc(1.5 * var(--px)) dashed var(--ok); }
  .cell.held { opacity: .45; }
  .inside { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: inherit; gap: inherit; overflow: hidden; }
  .handle { position: absolute; right: 0; bottom: 0; width: calc(18 * var(--px)); height: calc(18 * var(--px)); border-radius: calc(var(--radius) * .6) 0 var(--radius); background: var(--accent); cursor: nwse-resize; touch-action: none; z-index: 1; }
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
  .swatches { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
  .swatch { width: 24px; height: 24px; border-radius: 50%; padding: 0; border: 1px solid var(--line); display: grid; place-items: center; font-size: .7rem; position: relative; flex: none; }
  .swatch[aria-pressed='true'] { outline: 2px solid var(--text); outline-offset: 2px; }
  .swatch.own { background: var(--bg); color: var(--muted); }
  .swatch.pick { border-style: dashed; cursor: pointer; color: var(--muted); }
  .swatch.pick input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
  .props { position: sticky; bottom: 8px; z-index: 3; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .props .strip { flex-wrap: wrap; box-shadow: 0 6px 22px rgb(0 0 0 / .28); }
  .options h2 { margin: 0 4px 0 0; white-space: nowrap; }
  .options .field { flex-direction: row; align-items: center; gap: 7px; white-space: nowrap; }
  .props .options { gap: 8px; }
  .options .field, .options .check { font-size: .86rem; }
  .options .field input { width: 7.5rem; padding: 6px 8px; font-size: .86rem; }
  .options .field select { max-width: 8.6rem; padding: 6px 8px; font-size: .86rem; }
  .options > button, .end button { padding: 6px 10px; font-size: .88rem; }
  .options .stepper button { padding: 5px 8px; }
  .options button { display: flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; }
  .options [aria-expanded='true'] { border-color: var(--accent); color: var(--accent); }
  .sizes { display: flex; gap: 8px; }
  .end { display: flex; gap: 8px; margin-left: auto; }
  .stack h2 { display: flex; align-items: center; gap: 7px; margin: 0; white-space: nowrap; }
  .stack select, .stack > button { padding: 6px 8px; font-size: .86rem; max-width: 12rem; }
  .side { flex-direction: row; align-items: center; gap: 7px; white-space: nowrap; }
  .parts { flex: 0 1 auto; min-width: 0; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .part { display: flex; flex: none; border: 1px solid var(--line); border-radius: 999px; }
  .part.on { border-color: var(--accent); }
  .part button { display: flex; align-items: center; gap: 5px; border: 0; background: none; padding: 5px 10px; font-size: .86rem; white-space: nowrap; cursor: grab; }
  .part.on button { color: var(--accent); }
  .part .out { padding: 5px 9px 5px 2px; color: var(--muted); cursor: pointer; }
  .part:global(.held) { outline: 1.5px dashed var(--accent); }
  .ink { width: 14px; height: 14px; border-radius: 50%; border: 1px solid var(--line); flex: none; }
  .drawer { gap: 10px 20px; max-height: 40vh; overflow-y: auto; }
  .drawer > .field:has(textarea), .drawer > .field:has(input:not([type])) { flex: 1 1 18rem; }
  .drawer small { flex: 1 1 100%; }
  .pair { display: flex; gap: 12px; }
  .stepper { display: flex; align-items: center; border: 1px solid var(--line); border-radius: calc(var(--radius) * .6); }
  .stepper button { border: 0; background: none; padding: 6px 11px; }
  .drawer .row { font-size: .9rem; gap: 10px; }
  input[type='color'] { width: 100%; height: 34px; padding: 0; border: 0; background: none; }
  textarea { font: inherit; color: inherit; resize: vertical; }
  .foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .ghost { position: fixed; transform: translate(12px, 12px); pointer-events: none; background: var(--accent); color: var(--on-accent); border-radius: 8px; padding: 5px 10px; font-size: .88rem; z-index: 10; }
  @media (max-width: 760px) {
    .bar-top { flex-direction: column; }
    .tools { flex-wrap: wrap; }
    .library { flex-wrap: wrap; }
    .library input { width: 100%; }
    .props .options, .props .stack { flex-wrap: nowrap; overflow-x: auto; }
    .options > :global(*), .stack > :global(*) { flex: none; }
  }
</style>

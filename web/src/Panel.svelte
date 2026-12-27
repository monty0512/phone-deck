<script lang="ts">
  import Gauge from '@tabler/icons-svelte/icons/gauge';
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Screen from '@tabler/icons-svelte/icons/device-desktop';
  import Maximize from '@tabler/icons-svelte/icons/maximize';
  import LockIcon from '@tabler/icons-svelte/icons/lock';
  import Lens from '@tabler/icons-svelte/icons/search';
  import LockOpen from '@tabler/icons-svelte/icons/lock-open';
  import { ScreenLock, canLock, holdFor } from './screenlock.svelte.ts';
  import { onMount, tick, untrack } from 'svelte';
  import type { Proc } from '../../shared/types.ts';
  import Shield from '@tabler/icons-svelte/icons/shield-question';
  import { api, ApiError } from './api.ts';
  import AlertStrip from './AlertStrip.svelte';
  import { following } from './following.svelte.ts';
  import { native } from './dictation.ts';
  import { lessonsSince } from './lessons.ts';
  import { leaveCards, leaveEvents, onOpening } from './outside.ts';
  import { AutoPager, defaultAutoPages, wantedPage } from '../../shared/autopages.ts';
  import Search from './Search.svelte';
  import AiDesk from './AiDesk.svelte';
  import { openAi, type AiView } from './aidesk.ts';
  import Cell from './Cell.svelte';
  import HouseSheet from './HouseSheet.svelte';
  import CallScreen from './CallScreen.svelte';
  import Notices from './Notices.svelte';
  import QuietSheet from './QuietSheet.svelte';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import { fullQuiet, quietNow } from '../../shared/quiet.ts';
  import { translator, type Key } from './i18n.ts';
  import { isUpright, pageName, rowsOf, shapeOf } from './layout.ts';
  import ScreenSheet from './ScreenSheet.svelte';
  import { screen as mine } from './screen.svelte.ts';
  import { Live } from './live.svelte.ts';
  import Overview from './Overview.svelte';
  import { coverUrl } from './net.ts';
  import PcList from './PcList.svelte';
  import { pcs } from './pcs.svelte.ts';
  import PageStrip from './PageStrip.svelte';
  import { Gears, nearest } from './wheel.ts';
  import Pair from './Pair.svelte';
  import { longPress, moveTo } from './sortable.ts';
  import { applyTheme, cardStyle, dressAs, themeNow } from './theme.ts';
  import { buzz, feel } from './signal.ts';
  import { drawn, type Spot } from './screens.ts';
  import Setup from './Setup.svelte';
  import UpdateStrip from './UpdateStrip.svelte';
  import Configure from './Configure.svelte';
  import { clearUndo, offerUndo } from './bin.svelte.ts';
  import { carrierNames, dayOf, type Parcel } from '../../shared/packages.ts';
  import { configure, editSection, lyricsOn, named, savePages, setLyrics } from './edits.ts';
  import { heroOf } from './hero.ts';
  import MiniPlayer from './MiniPlayer.svelte';
  import MusicFull from './MusicFull.svelte';
  import ClockApp from './ClockApp.svelte';
  import ClockRing from './ClockRing.svelte';
  import { clocks, type ClockTab } from './clocks.svelte.ts';
  import { agenda, line, matches } from './matches.svelte.ts';
  import MatchFull from './MatchFull.svelte';
  import ScoreStrip from './ScoreStrip.svelte';
  import { chosenLeagues, scored, wordOf, type Match } from './sports.ts';
  import SportsApp from './SportsApp.svelte';
  import { openSports, type SportsAt } from './fans.svelte.ts';
  import Rest from './Rest.svelte';
  import { fade } from 'svelte/transition';
  import { useArt } from './games.svelte.ts';
  import { dressFrom } from './pictures.svelte.ts';
  import type { Dress } from './songdress.ts';
  import { trial } from './trial.svelte.ts';
  import { inside, type Page } from '../../shared/layout.ts';
  import { basePages } from '../../shared/designs.ts';

  /** `learning`: the tutorial is over it. */
  let { learning = false }: { learning?: boolean } = $props();
  const browserLang = navigator.language.startsWith('es') ? 'es' : 'en';
  let pairing = $state(false);
  const live = new Live('/api/stream', () => (pairing = true));
  let latency = $state<number | null>(null);
  let now = $state(Date.now());
  let width = $state(innerWidth);
  let height = $state(innerHeight);
  let page = $state(0);
  let pager = $state<HTMLElement>();
  let asking = $state.raw<Proc | null>(null);
  let dialog = $state<HTMLDialogElement>();
  let toast = $state('');
  let armed = $state('');

  const t = $derived(translator(live.settings?.lang ?? browserLang));
  $effect.pre(() => { const w = width, h = height; untrack(() => mine.measure(w, h)); });
  $effect.pre(() => { mine.text = live.settings?.textSize === 'large' ? 1.18 : 1; });
  $effect.pre(() => { live.grid = { form: mine.form, cells: mine.cells }; });
  $effect(() => { if (live.settings) { void mine.cells; untrack(() => mine.tell()); } });
  const layout = $derived(shapeOf(mine.form, mine.upright, mine.cells));
  const form = $derived(layout.form);
  /** How the screen was divided, the first time the app is opened. */
  const dividing = $derived(!mine.asked && !!live.settings && (!!live.snap || !!live.sample));
  // Tapping the page's name shows every page, where they are also put in order.
  let overview = $state(false);
  let searching = $state(false);
  let choosing = $state(false);
  /** Opens the list of computers ready to add one. */
  let addingPc = $state(false);
  /** The tutorial, on this same page with an invented PC. In the app it was already given before connecting. */
  function learn(had: string, itself = false) {
    const u = new URL(location.href);
    u.searchParams.set('learn', had); u.searchParams.set('lang', live.settings!.lang);
    if (itself) u.searchParams.set('new', '1');
    location.assign(u.href);
  }
  /** The first time the panel is ready: in a browser, what it can do (all of it for someone new); then, what the panel is for. */
  let begun = false;
  $effect(() => { if (live.snap && live.settings && live.kept.length && !live.sample && !learning && !dividing) untrack(begin); });
  function begin() {
    if (begun) return;
    begun = true;
    try {
      if (!native) {
        const had = localStorage.taught ?? (localStorage.guide || localStorage.tips ? '0.5.0' : '');
        if (had !== __VERSION__) { localStorage.taught = __VERSION__; if (!had || lessonsSince(had, false).length) { learn(had || 'all', true); return; } }
      }
      if (!localStorage.guide) { localStorage.guide = '1'; if (fresh7) configure('designs'); }
    } catch { /* private browsing */ }
  }
  const others = $derived(pcs.now?.list.some((p) => p.asks && p.id !== pcs.now!.viewing));
  const pcName = $derived(pcs.now?.list.find((p) => p.id === pcs.now!.viewing)?.name ?? '');
  /** Another PC on screen: its readings, its windows and its questions take the place of the ones before. */
  function follow() {
    const was = pcs.shown;
    if (!pcs.sync()) return;
    // What was being changed belongs to the one before: it is kept there, and never covers this one's design.
    if (arranging && order && was) void savePages(named(order, t('newPage')), was);
    dispatchEvent(new CustomEvent('pc-left', { detail: was }));
    arranging = overview = false; order = null; clearUndo();
    choosing = false; searching = false; claude = null; asking = null; latency = null; armed = '';
    live.reset();
    setTimeout(measure, 500);
  }
  let claude = $state.raw<AiView | null>(null);
  let arranging = $state(false);
  let order = $state.raw<Page[] | null>(null);
  $effect(() => { void live.pages; untrack(() => { if (!arranging) order = null; }); });
  /** A page can be empty on one kind of device; there it is left out. */
  const pages = $derived((order ?? live.pages).filter((p) => p[form].length));
  async function finishPages(): Promise<boolean> {
    arranging = false;
    if (!order) return true;
    clearUndo();
    // One added, changed or taken out is a change to the design; only another order is not.
    const r = order.length !== live.pages.length || order.some((p) => !live.pages.includes(p)) ? await savePages(named(order, t('newPage'))) : await act('/api/order', { pages: order.map((p) => p.id) });
    if (r) say(`✓ ${t('orderSaved')}`);
    else { order = null; if (r === false) say(t('actionFailed')); }
    return !!r;
  }
  const changePage = (id: string, patch: Partial<Page>) => { clearUndo(); order = (order ?? live.pages).map((p) => (p.id === id ? { ...p, ...patch } : p)); };
  /** What was changed is kept first, and then its widgets are opened. */
  async function editWidgets(id: string) {
    const was = live.pages, changed = !!order;
    overview = false;
    if (!(await finishPages())) return;
    // What was just saved takes a moment to come back.
    for (let i = 0; i < 30 && changed && live.pages === was; i++) await new Promise((r) => setTimeout(r, 100));
    editSection(id);
  }
  function dropPage(id: string) {
    const was = order, all = order ?? live.pages, gone = all.find((p) => p.id === id)!;
    order = all.filter((p) => p !== gone);
    offerUndo(t('binGone', { name: pageName(gone, t) }), t('undo'), () => (order = was));
  }
  /** Moves one shown page to another's place; pages this device does not show keep theirs. */
  function movePage(from: string, to: string) {
    const all = order ?? live.pages, shown = moveTo(pages, (p) => p.id, from, to), was = current?.id;
    let i = 0;
    order = all.map((p) => (p[form].length ? shown[i++] : p));
    // Stay on the page that was on screen.
    void put(firstOf(Math.max(0, shown.findIndex((p) => p.id === was))));
  }
  /** Its icon dragged to the bin: gone at once, with a way back for a moment. */
  async function binPage(id: string) {
    const was = live.pages, gone = was.find((p) => p.id === id);
    if (!gone || was.length < 2) return;
    order = was.filter((p) => p !== gone);
    if (await savePages(order)) offerUndo(t('binGone', { name: pageName(gone, t) }), t('undo'), async () => { order = was; if (!(await savePages(was))) { order = null; say(t('actionFailed')); } });
    else { order = null; say(t('actionFailed')); }
  }
  /** From the bar below: moved and kept at once. */
  function putPage(from: string, to: string) { movePage(from, to); void finishPages(); }
  // A page never scrolls: it is split into as many screens as its widgets need at this size,
  // and those are swiped like pages. `page` counts screens; the dots show pages, and small ones the screens in it.
  let boxW = $state(0);
  const rows = $derived(rowsOf(layout));
  type Slide = { page: Page; at: number; of: number; screen: Spot[]; rows: number };
  const slides = $derived<Slide[]>(pages.flatMap((p): Slide[] => {
    if (!boxW) return [];
    const all = drawn(p[form], layout, rows);
    return all.map((o, at) => ({ page: p, at, of: all.length, screen: o.spots, rows: o.rows }));
  }));
  const slide = $derived(slides[Math.min(page, slides.length - 1)]);
  const current = $derived(slide?.page);
  const firstOf = (i: number) => Math.max(0, slides.findIndex((s) => s.page === pages[i]));
  function measureBox() {
    if (!pager) return;
    boxW = pager.getBoundingClientRect().width;
  }
  $effect(() => { if (!pager) return; measureBox(); const o = new ResizeObserver(measureBox); o.observe(pager); return () => o.disconnect(); });
  $effect(() => { void form; void width; void height; void live.settings?.textSize; measureBox(); requestAnimationFrame(measureBox); });
  const agents = $derived(pages.findIndex((p) => inside(p[form]).some((w) => w.type === 'agents')));
  // A hiccup of the Wi-Fi is not a PC that went away.
  const fresh = $derived(now - live.received < 10_000);
  // Each time it went away and came back is noted in the phone, for a report of a problem.
  let awayFrom = 0;
  $effect(() => {
    const here = fresh;
    untrack(() => {
      if (!here && live.received && !live.sample) awayFrom ||= live.received;
      else if (here && awayFrom) { const s = Math.round((Date.now() - awayFrom) / 1000); awayFrom = 0; void api('POST', '/api/cuts', { what: `${s}s` }).catch(() => {}); }
    });
  });

  async function measure() {
    if (pairing || !live.settings || document.hidden) return;
    const start = performance.now();
    latency = await api('GET', '/api/ping').then(() => Math.round(performance.now() - start), () => null);
  }

  // Keeps the screen on where the browser allows it.
  async function stayAwake() {
    if (document.hidden) return;
    now = Date.now();
    try { await navigator.wakeLock?.request('screen'); } catch { /* not allowed here */ }
  }

  /** Still the pages it came with: nobody has made them theirs. */
  const originals = (['', 'mac', 'linux'] as const).map((system) => JSON.stringify(basePages(system)));
  const fresh7 = $derived(originals.includes(JSON.stringify(live.kept)));

  // ---- The song ----
  let music = $state(false);
  const hero = $derived(live.snap ? heroOf(live.snap, live.calendar, now) : 'clock');
  /** The section of the music tells it large. */
  const told = $derived(!!current?.[form].some((w) => w.type === 'player' || w.type === 'media'));
  const mini = $derived(!!live.snap?.media?.title && (live.snap.media.playing || hero === 'music') && !told);
  function openMusic() {
    const plays = (p: Page) => inside(p[form]).some((w) => w.type === 'media'), i = pages.findIndex(plays);
    if (i >= 0 && !(current && plays(current))) goTo(i); else music = true;
  }
  // The theme that takes its colours from what plays. With nothing playing it is the one there was before, if it is known.
  const songTheme = $derived(!!live.settings && (trial.theme || themeNow(live.settings, new Date(now).getHours())) === 'cover');
  const songCover = $derived(songTheme ? live.snap?.media?.cover ?? '' : '');
  let songless = $state(true);
  $effect(() => {
    if (!songCover) { const over = setTimeout(() => { songless = true; dressAs(null); }, songTheme ? 5000 : 0); return () => clearTimeout(over); }
    let last = true;
    const img = new Image();
    img.src = `/api/cover?v=${songCover}`;
    void dressFrom(img).then((c) => { if (!last) return; songless = !c; dressAs(c); });
    return () => { last = false; };
  });
  /** The music taking a whole screen, without a colour chosen for it: what is behind is the song's then. */
  const fills = (s?: Slide) => s?.screen.length === 1 && s.screen[0].w.type === 'media' && !s.screen[0].w.background && s.screen[0].cols === layout.columns && s.screen[0].rows === s.rows;
  const sungCover = $derived(!songTheme && fills(slide) ? live.snap?.media?.cover ?? '' : '');
  let sung = $state.raw<{ cover: string; dress: Dress } | null>(null);
  $effect(() => {
    const cover = sungCover;
    if (!cover || untrack(() => sung?.cover) === cover) return;
    let last = true;
    const img = new Image();
    img.src = coverUrl(cover);
    void dressFrom(img).then((dress) => { if (last) sung = dress && { cover, dress }; });
    return () => { last = false; };
  });
  // While the next cover is read, the one before stays.
  const behind = $derived(sungCover && sung ? sung.dress : null), bare = $derived(!!behind || (songTheme && !songless));
  const inSong = $derived(behind ? `--bg:${behind.bg};--card:${behind.card};--glass:${behind.glass};--line:${behind.line};--text:${behind.text};--muted:${behind.muted};--accent:${behind.accents[0]};--on-accent:${behind.on};--ok:#3ecf8e;--warn:#f5a524;--danger:#ff8080;color-scheme:dark;color:${behind.text}` : undefined);
  const slowly = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600;
  $effect(() => { const s = live.settings; if (s && !trial.theme && !s.autoTheme && s.theme !== 'cover') try { localStorage.themeBefore = s.theme; } catch { /* private browsing */ } });
  // Only when they change, not with every reading of the PC: one just put is not undone while it is being saved.
  const gameArt = $derived(live.settings?.gameArt), settled = $derived(!!live.snap && !live.sample && !learning);
  $effect(() => { const art = gameArt, move = settled; untrack(() => useArt(art, move)); });
  const before = () => { try { return localStorage.themeBefore || ''; } catch { return ''; } };

  // ---- Rest: after a while without a touch, a large clock ----
  let touched = $state(Date.now()), configuring = $state(false);
  /** Any widget, held anywhere: also over its buttons and covers. Not where the finger drags or writes, nor what has a hold of its own (a button of a group, the group's own name, the cover of a game). */
  const holdToEdit = { fire: () => configure('editor'), on: (x: HTMLElement) => !x.closest('input, textarea, select, [role="slider"], .tab[aria-selected="true"]') };
  const wake = () => { touched = Date.now(); };
  const resting = $derived(!!live.settings?.rest && !following.full && !!live.snap && now - touched > live.settings.rest * 60_000 && !configuring && !dividing && !claude && !live.ai?.permissions.length && !live.notices.length);
  $effect(() => { if (live.ai?.permissions.length || live.notices.length) wake(); });
  // An alarm or a timer that is due is seen over anything.
  let clockTab = $state<ClockTab | ''>('');
  $effect(() => {
    clocks.tick(now);
    const soon = clocks.all.ringing.find((r) => r.kind === 'match');
    if (soon) untrack(() => { warn(soon.name, t('spSoon'), soon.id); clocks.answer(soon.id, false); });
    else if (clocks.all.ringing.length) untrack(wake);
  });
  // The matches of whoever is followed: read here once for the widgets, the calendar and the warnings.
  // ---- Not to be disturbed, and a call that comes in on the PC ----
  let housing = $state(false), quieting = $state(false), /** What was open before the one of not disturbing. */ quietFrom = $state(''), passed = $state('');
  const rules = $derived(fullQuiet(live.settings?.quiet));
  const calm = $derived(live.settings ? quietNow(rules, new Date(now), { game: live.snap?.game, call: live.snap?.call }) : '');
  $effect(() => { live.hush = !!calm; if (calm) untrack(() => { if (live.notices.length) live.notices = []; }); });
  // Its own window or notification tells more than the notice alone, and when it ends.
  $effect(() => { const app = live.snap?.ring?.app; if (app && live.calls?.app === app) untrack(() => (live.calls = null)); });
  $effect(() => { const n = live.calls; if (!n) return; const over = setTimeout(() => { if (live.calls?.id === n.id) live.calls = null; }, 40_000); return () => clearTimeout(over); });
  const ring = $derived.by(() => {
    if (calm && !rules.calls) return null;
    const r = live.snap?.ring ?? (live.calls ? { id: live.calls.id, app: live.calls.app, who: live.calls.who, video: /video|vídeo/i.test(live.calls.text), can: false } : null);
    return r?.id && r.id !== passed ? r : null;
  });
  $effect(() => { if (ring) untrack(wake); });
  const warn = (who: string, text: string, id: string, app = t('w_sports')) => { if (calm) return; live.notices = [{ id, app, who, text, time: Date.now(), reply: false }, ...live.notices.filter((n) => n.id !== id)].slice(0, 5); buzz(); };
  // A package that comes today is told once, wherever the panel is.
  const waits = $derived(live.pages.some((p) => inside(p[form]).some((w) => w.type === 'parcels')));
  const hour = $derived(Math.floor(now / 900_000));
  $effect(() => {
    void hour;
    if (!waits || live.sample || calm) return;
    void api<Parcel[]>('GET', '/api/parcels').then((list) => {
      const today = dayOf(Date.now()), told = (() => { try { return localStorage.parcelsTold ?? ''; } catch { return ''; } })() as string;
      const now = list.filter((p) => !p.arrived && p.due === today && !told.split(' ').includes(`${today}/${p.id}`));
      if (!now.length) return;
      try { localStorage.parcelsTold = [...told.split(' ').filter((x) => x.startsWith(today)), ...now.map((p) => `${today}/${p.id}`)].join(' '); } catch { return; }
      untrack(() => { for (const p of now) warn(p.name || carrierNames[p.carrier], t('parcelToday'), `parcel-${p.id}`, t('w_parcels')); });
    }, () => { /* the next time */ });
  });
  matches.tell = (kind, m) => warn(line(m), t(kind === 'goal' ? 'spGoal' : wordOf(m.league, 'spEnded')), `match-${m.id}`);
  // Whoever is followed and plays now, for the top bar.
  const scores = $derived(live.settings?.score === false ? [] : agenda((live.settings?.fans ?? []).map((f) => matches.of(f))).filter((m) => m.state === 'in' && scored(m) && !!m.home?.score));
  let match = $state<Match | null>(null);
  let sporting = $state.raw<SportsAt | null>(null);
  /** Those of every sports widget there is, for the whole window. */
  const sportsLeagues = $derived(chosenLeagues(live.pages.flatMap((p) => [...p.phone, ...p.tablet]).flatMap((w) => w.stack ?? [w]).filter((w) => w.type === 'sports').map((w) => w.source).join()));
  const beat = $derived(Math.floor(now / 5000));
  $effect(() => { void beat; const fans = live.settings?.fans; if (fans && !live.sample) untrack(() => matches.tick(fans, Date.now())); });
  $effect(() => { following.resting = resting; });
  $effect(() => { if (!following.full) untrack(wake); });

  onMount(() => {
    pcs.sync();
    live.connect();
    void stayAwake();
    addEventListener('phonedeck-pc', follow);
    // At rest the touch belongs to the clock: gone too soon, it would land on the button below.
    const touch = () => { if (!resting) wake(); };
    addEventListener('pointerdown', touch, true);
    const full = () => { music = true; };
    addEventListener('music-open', full);
    const openHours = (e: Event) => { clockTab = (e as CustomEvent<ClockTab | undefined>).detail ?? (clocks.all.watch.from !== null ? 'watch' : clocks.all.timers.some((x) => x.end) ? 'timers' : 'world'); };
    addEventListener('clock-open', openHours);
    const list = setInterval(() => { if (!document.hidden) follow(); }, 3000);
    const clock = setInterval(() => { now = Date.now(); if (!document.hidden) screenLock.sync(); }, 1000);
    const pings = setInterval(measure, 10_000);
    const first = setTimeout(measure, 1500);
    const cards = setTimeout(() => void leaveCards(pcs.options()?.linked === true), 4000);
    // A profile can ask for a page.
    const go = (e: Event) => { const i = pages.findIndex((p) => p.id === (e as CustomEvent).detail); if (i >= 0) goTo(i); };
    addEventListener('goto', go);
    const openClaude = (e: Event) => { claude = (e as CustomEvent<AiView>).detail; };
    addEventListener('ai-open', openClaude);
    const told = (e: Event) => say((e as CustomEvent<string>).detail);
    addEventListener('phonedeck-say', told);
    const moreOfThem = () => { pcs.sync(); addingPc = choosing = true; };
    addEventListener('phonedeck-pcs', moreOfThem);
    // Back from the settings to where they were opened.
    const window_ = (e: Event) => { if ((e as CustomEvent<string>).detail === 'pcs') { pcs.sync(); addingPc = false; choosing = true; } else overview = true; };
    addEventListener('panel-open', window_);
    // The app asks for it with its Back button.
    const menu = (e: Event) => { if (!pcs.options()) return; e.preventDefault(); wake(); pcs.sync(); addingPc = false; choosing = true; };
    addEventListener('phonedeck-menu', menu);
    const hushes = (e: Event) => { quietFrom = (e as CustomEvent<string>).detail ?? ''; quieting = true; };
    addEventListener('quiet-open', hushes);
    const games = (e: Event) => { sporting = (e as CustomEvent<SportsAt | undefined>).detail ?? {}; };
    addEventListener('sports-open', games);
    const homes = () => { housing = true; };
    addEventListener('house-open', homes);
    const again = () => learn('all');
    addEventListener('phonedeck-guide', again);
    const opened = onOpening(() => live.ai, openAi);
    return () => { removeEventListener('sports-open', games); removeEventListener('quiet-open', hushes); removeEventListener('house-open', homes); removeEventListener('pointerdown', touch, true); removeEventListener('phonedeck-menu', menu); removeEventListener('panel-open', window_); removeEventListener('music-open', full); removeEventListener('clock-open', openHours); clearInterval(clock); clearInterval(list); removeEventListener('phonedeck-pc', follow); clearInterval(pings); clearTimeout(first); clearTimeout(cards); live.close(); removeEventListener('goto', go); removeEventListener('ai-open', openClaude); removeEventListener('phonedeck-say', told); removeEventListener('phonedeck-pcs', moreOfThem); removeEventListener('phonedeck-guide', again); opened(); };
  });

  // What is explained when it first happens: the panel itself, the lock and the first notice.
  $effect(() => { feel.on = live.settings?.vibrate !== false; });
  $effect(() => { if (!live.sample) leaveEvents(live.calendar); });
  const minute = $derived(Math.floor(now / 60_000));
  $effect(() => { void minute; if (live.settings) applyTheme(trial.theme ? { ...live.settings, theme: trial.theme, autoTheme: false, accent: '' } : songTheme && songless && before() ? { ...live.settings, theme: before(), autoTheme: false } : live.settings); });
  // Readings arrive between two ticks of the clock.
  $effect(() => { now = Math.max(untrack(() => now), live.received); });
  // Turning the device changes the page width, and how many screens each page takes; stay on the same page.
  let held = { id: '', at: 0, wide: 0 };
  $effect(() => {
    void width; void slides.length;
    if (!pager || !slides.length) return;
    const first = slides.findIndex((x) => x.page.id === held.id);
    const to = first < 0 ? untrack(() => page) : first + Math.min(held.at, slides[first].of - 1);
    void put(to);
  });
  $effect(() => { if (asking) dialog?.showModal(); });

  // The panel is drawn for a finger, larger than the settings page that shares its widgets (widgets.css).
  $effect(() => { document.documentElement.classList.add('phone'); });
  // Profiles remember the page to come back to.
  $effect(() => { if (current) document.documentElement.dataset.page = current.id; });

  // ---- The sections go round like the menu below: after the last one comes the first ----
  /** How many times round there is room for, and the one where it starts. */
  const rounds = 20, middle = 10;
  /** Which screen is in view, with the part of the way to the next; it goes on counting past the last. */
  let spun = $state(0);
  const wide = () => pager!.getBoundingClientRect().width;
  /** Straight to one, wherever it was. */
  async function put(i: number) {
    const n = slides.length;
    clearTimeout(quiet);
    page = i; spun = n > 1 ? middle * n + i : 0; free = false;
    // Its place has to be there before going to it.
    await tick();
    if (!pager || slides.length !== n) return;
    held.wide = pager.clientWidth;
    pager.scrollTo({ left: spun * wide(), behavior: 'instant' });
  }
  const ease = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
  /** By the shorter way. */
  function goTo(i: number, screen = 0, now = false) {
    const to = firstOf(i) + screen;
    if (now) void put(to); else pager?.scrollTo({ left: nearest(to, Math.round(spun), slides.length) * wide(), behavior: ease() });
  }
  const gears = $derived(new Gears(pages.map((_, i) => firstOf(i)), Math.max(1, slides.length)));
  /** A finger on the menu turns the screens too. */
  let free = $state(false), from: { section: number; screen: number } | null = null, quiet: ReturnType<typeof setTimeout> | undefined;
  function spin(to: number, done: boolean) {
    if (!pager) return;
    from ??= { section: Math.round(gears.menu(spun)), screen: Math.round(spun) };
    free = true;
    pager.scrollTo({ left: gears.panel(to, from) * wide(), behavior: done ? ease() : 'instant' });
    if (done) { from = null; still(); }
  }
  /** Once nothing moves: they stop at each one again, and far round it goes back to the start. */
  function still() {
    clearTimeout(quiet);
    quiet = setTimeout(() => { if (from) return; free = false; if (Math.abs(spun - middle * slides.length) > 7 * slides.length) void put(page); }, 220);
  }
  /** Without this in the browser, how each screen looks on its way is worked out here. */
  const drawnHere = !CSS.supports('animation-timeline: view()') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const onWay = (d: number) => { const a = Math.min(1, Math.abs(d)); return a < .002 ? undefined : `transform:translateX(${-Math.sign(d) * a * 8}%) scale(${1 - a * .18});opacity:${1 - a * .55}`; };

  function scrolled() {
    // Its last movement can arrive once another PC took its place.
    if (!pager) return;
    // While it turns, the browser moves the pages by itself: that is nobody's swipe.
    if (held.wide && held.wide !== pager.clientWidth) return;
    const n = slides.length;
    if (!n) return;
    spun = pager.scrollLeft / wide();
    page = ((Math.round(spun) % n) + n) % n;
    still();
    if (slides[page]) held = { id: slides[page].page.id, at: slides[page].at, wide: pager.clientWidth };
  }

  // A game or an app can bring its own page, and leaving it brings back the one from before.
  const autoPager = new AutoPager();
  $effect(() => {
    const s = live.snap, settings = live.settings;
    if (!s || !settings) return;
    untrack(() => {
      if (!pages.length || arranging) return;
      const to = autoPager.next(wantedPage(settings.autoPages ?? defaultAutoPages(), s.watch?.front ?? '', !!s.game), current?.id ?? '', (id) => pages.some((p) => p.id === id));
      if (to) goTo(pages.findIndex((p) => p.id === to));
    });
  });

  const screenLock = new ScreenLock();
  $effect(() => screenLock.listen((key) => say(t(key))));
  let toastTimer: ReturnType<typeof setTimeout>;
  /** What a part of a widget has to say. */
  $effect(() => { const tell = (e: Event) => say((e as CustomEvent<string>).detail); addEventListener('tell', tell); return () => removeEventListener('tell', tell); });
  function say(text: string) {
    toast = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ''), 3500);
  }

  async function act<R = { ok: boolean }>(path: string, body: object): Promise<R | null> {
    try { return await api<R>('POST', path, body); } catch (e) {
      say(t(e instanceof ApiError ? 'actionFailed' : 'offline'));
      return null;
    }
  }

  let armedTimer: ReturnType<typeof setTimeout>;
  function sure(key: string): boolean {
    clearTimeout(armedTimer);
    if (armed === key) { armed = ''; return true; }
    armed = key;
    armedTimer = setTimeout(() => (armed = ''), 3500);
    say(t('tapAgain'));
    return false;
  }

  async function kill() {
    const p = asking!;
    dialog?.close();
    const result = await api<{ result: string }>('POST', '/api/kill', { pid: p.pid, started: p.started }).then((r) => r.result, () => 'failed');
    say(t(`kill_${result}` as Key, { name: p.name }));
  }

  const fullscreen = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />
<svelte:document onvisibilitychange={stayAwake} />

{#if pairing}
  <Pair {t} onpaired={() => { pairing = false; live.connect(); }} />
{:else if !live.settings || !live.snap}
  <main class="center full">{t('connecting')}</main>
{:else}
  <div class="panel screen" style={inSong}>
    {#each behind ? [behind.backdrop] : [] as b (b)}<i class="sung" style:background={b} in:fade={{ duration: slowly }} out:fade={{ duration: slowly, delay: behind ? slowly : 0 }}></i>{/each}
    <header>
      <!-- What is playing; with nothing, only the sign of the app. -->
      <span class="first">
        {#if live.ai?.permissions.length && agents >= 0 && pages[agents] !== current}
          <button class="alert" onclick={() => goTo(agents)}><Shield size="1.2em" /><span>{t('pendingPermission')}</span></button>
        {:else}{#if mini}<MiniPlayer m={live.snap.media!} {t} {act} open={openMusic} bare={!!scores.length} />
        {:else if !scores.length}<span class="app"><Gauge size="1.2em" /><b>Phone Deck</b></span>{/if}
          {#if scores.length}<ScoreStrip list={scores} {now} lang={live.settings!.lang} {t} open={(m) => (match = m)} hold={() => openSports()} />{/if}{/if}
      </span>
      <button class="where" aria-haspopup="dialog" title={t('allPages')} onclick={() => (overview = true)}><b>{current ? pageName(current, t) : t('pagesTitle')}</b><Down size="1em" /></button>
      <span class="label last">
        {#if pcs.now}
          <button class="label pcs" aria-haspopup="dialog" title={t('pcs')} aria-label="{t('pcs')}: {pcName || live.snap.host}{fresh ? '' : ` · ${t('pcOff')}`}" onclick={() => { pcs.sync(); addingPc = false; choosing = true; }}>
            <i class="status" class:off={!fresh}></i><span class="screen-of"><Screen size="1.25em" /></span>
            <span class="host">{pcName || live.snap.host}{fresh ? '' : ` · ${t('pcOff')}`}</span>{#if fresh && latency !== null}<span class="ms">· {latency} ms</span>{/if}
            {#if others}<span class="others" title={t('pcAsks')}><Shield size="1.2em" /></span>{/if}<Down size="1em" />
          </button>
        {:else}
          <i class="status" class:off={!fresh}></i>
          <span class="host">{fresh ? live.snap.host : t('offline')}</span>{#if fresh && latency !== null}<span class="ms">· {latency} ms</span>{/if}
        {/if}
        {#if live.settings.updates !== false && !live.sample && !learning}<UpdateStrip {t} lang={live.settings.lang} busy={!!configuring || choosing || searching || overview || dividing || screenLock.on} />{/if}
        {#if calm}<button class="lens moon" aria-haspopup="dialog" aria-label={t('quiet')} onclick={() => { quietFrom = ''; quieting = true; }}><Moon size="1.2em" /></button>{/if}
        <button class="lens" aria-haspopup="dialog" aria-label={t('searchPc')} onclick={() => (searching = true)}><Lens size="1.2em" /></button>
        {#if canLock}
          <button class="lock" class:locked={screenLock.on} aria-pressed={screenLock.on} aria-label={t(screenLock.on ? 'unlockScreen' : 'lockScreen')}
            onpointerdown={() => screenLock.down()} onpointerup={() => screenLock.up()} onpointerleave={() => screenLock.up()} onpointercancel={() => screenLock.up()}
            oncontextmenu={(e) => e.preventDefault()} onclick={(e) => screenLock.click(e, () => say(t('lockHold')))}>
            {#if screenLock.holding}<svg class="ring" viewBox="0 0 36 36" aria-hidden="true" style:animation-duration="{holdFor}ms"><circle cx="18" cy="18" r="16" pathLength="1" /></svg>{/if}
            {#if screenLock.on}<LockIcon size="1.2em" />{:else}<LockOpen size="1.2em" />{/if}
          </button>
        {/if}
        {#if document.fullscreenEnabled}<button class="fills" aria-label={t('fullscreen')} onclick={fullscreen}><Maximize size="1.2em" /></button>{/if}
      </span>
    </header>
    <div class="over">{#if !live.sample}<AlertStrip snap={live.snap} ai={live.ai} calendar={live.calendar} settings={live.settings} hush={!!calm && !rules.pc} {now} {t} {act} {say} />{/if}</div>
    <!-- Holding anything that does nothing by itself opens the editor. -->
    <div class="pager" class:stale={!fresh} class:free bind:this={pager} onscroll={scrolled} role="presentation" use:longPress={holdToEdit}>
      {#if slides.length > 1}<i class="track" style:width="{rounds * slides.length * 100}%"></i>{/if}
      {#each slides as s, i (s.page.id + s.at)}
        {@const p = s.page}
        {@const k = slides.length > 1 ? nearest(i, spun, slides.length) : 0}
          <i class="stop" style:left="{k * 100}%"></i>
          <section class="grid split" class:wheeled={slides.length > 1 && Math.abs(k - spun) < 1.5} style={drawnHere ? onWay(k - spun) : undefined} style:left="{k * 100}%" style:grid-template-columns="repeat({layout.columns}, minmax(0, 1fr))"
            style:grid-template-rows="repeat({s.rows}, minmax(0, 1fr))" aria-label="{pageName(p, t)}{s.of > 1 ? ` ${s.at + 1}/${s.of}` : ''}">
            {#each s.screen as { w, col, row, cols, rows: h } (w.id)}
              <article class="cell" data-type={w.type} class:plain={w.plain} class:bare={bare && fills(s)} style:grid-column="{col} / span {cols}" style:grid-row="{row} / span {h}" style={cardStyle(w)}>
                <Cell {w} shape={layout} {live} {t} {now} {armed} {sure} {act} {say} onkill={(p) => (asking = p)} />
              </article>
            {/each}
          </section>
      {:else}<div class="center none"><Setup text={t('emptyPanel')} section="layout" here="designs" {t} /></div>{/each}
    </div>
    <PageStrip {pages} {form} current={pages.indexOf(current!)} at={slide?.at ?? 0} of={slide?.of ?? 1} {t} named go={(i, k, now) => goTo(i, k, now)} turn={gears.menu(spun)} {spin} move={screenLock.on ? undefined : putPage} drop={screenLock.on || pages.length < 2 ? undefined : (id) => void binPage(id)} />
  </div>
{/if}

{#if overview && live.settings}
  <Overview {pages} {live} {now} shape={layout} cover={live.snap?.media?.cover ? coverUrl(live.snap.media.cover) : ''} current={current?.id ?? ''} {arranging} {t} pick={(i) => { overview = false; goTo(i, 0, true); }} move={movePage} drop={dropPage} change={changePage} add={(p) => { clearUndo(); order = [...(order ?? live.pages), p]; }} edit={editWidgets}
    arrange={() => (arranging = true)} done={finishPages} onclose={() => { overview = false; if (arranging) void finishPages(); }} setup={() => { overview = false; if (arranging) void finishPages(); configure('home:sections'); }} />
{/if}
{#if choosing && live.settings}<PcList {t} {now} {say} adding={addingPc} onclose={() => { choosing = addingPc = false; }} />{/if}
{#if live.settings && live.snap}
  <Configure {live} shape={layout} {rows} current={current?.id ?? ''} fresh={fresh7} {now} {t} {armed} {sure} {say} bind:open={configuring} />
  {#if music}<MusicFull s={live.snap} lyrics={lyricsOn(live.pages)} {now} {t} {act} enable={() => void setLyrics(live.kept, true)} onclose={() => (music = false)} />{/if}
  {#if resting}<Rest s={live.snap} view={live.calendar} lang={live.settings.lang} {t} {now} onclose={wake} />{/if}
{/if}
{#if clockTab && live.settings}<ClockApp start={clockTab} lang={live.settings.lang} {t} onclose={() => (clockTab = '')} />{/if}
{#if sporting && live.settings}<SportsApp at={sporting} settings={live.settings} leagues={sportsLeagues} {now} {t} {say} onclose={() => (sporting = null)} />{/if}
{#if clocks.all.ringing.some((r) => r.kind !== 'match') && live.settings}<ClockRing lang={live.settings.lang} {t} />{/if}
{#if dividing}<ScreenSheet {t} onclose={() => mine.choose(mine.size)} />{/if}
{#if searching && live.settings}<Search lang={live.settings.lang} fans={live.settings.fans ?? []} {t} {say} onclose={() => (searching = false)} />{/if}
{#if claude && live.settings}<AiDesk view={claude} ai={live.ai} settings={live.settings} {now} {t} {act} {say} go={(v) => (claude = v)} />{/if}
{#if asking}
  <dialog bind:this={dialog} onclose={() => (asking = null)}>
    <p>{t('closeAsk', { name: asking.name })}</p>
    <div><button onclick={() => dialog?.close()}>{t('cancel')}</button><button class="danger" onclick={kill}>{t('close')}</button></div>
  </dialog>
{/if}
{#if live.settings}
  <Notices list={live.notices} lang={live.settings.lang} {t} {act} {say} dismiss={(id) => (live.notices = live.notices.filter((n) => n.id !== id))} />
{/if}
{#if quieting && live.settings}<QuietSheet quiet={rules} why={calm} {now} lang={live.settings.lang} {t} {say} onclose={() => (quieting = false)} onback={quietFrom ? () => { quieting = false; dispatchEvent(new CustomEvent('config-open', { detail: quietFrom })); } : undefined} />{/if}
{#if match && live.settings}<MatchFull {match} lang={live.settings.lang} {now} {t} onclose={() => (match = null)} />{/if}
{#if housing && live.settings}<HouseSheet chosen={live.settings.house ?? []} pages={live.kept} {t} {say} onclose={() => (housing = false)} />{/if}
{#if ring}{#key ring.id}<CallScreen {ring} pc={live.snap?.host ?? ''} {t} {act} pass={(id) => { passed = id; if (live.calls?.id === id) live.calls = null; }} />{/key}{/if}
<div class="toast" role="status" class:show={toast} class:well={toast.startsWith('✓')}>{toast}</div>

<style>
  .center { flex: 1; min-height: 100%; display: grid; place-items: center; color: var(--muted); }
  .none { padding: 24px; }
  .full { min-height: 100vh; }
  .panel { height: 100vh; height: 100dvh; overflow: hidden; display: flex; flex-direction: column;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  /* The cover of the song, behind everything while the music takes the whole screen. */
  .sung { position: fixed; inset: 0; z-index: -1; pointer-events: none; }
  /* Darker than as a theme: here nothing has a card under it, and a cover may be light only in a corner. */
  .sung::after { content: ''; position: absolute; inset: 0; background: rgb(0 0 0 / .32); }
  header { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 12px; padding: 6px 14px 4px; min-height: 2rem; }
  header .locked { color: var(--accent); }
  /* 44 px to touch, without making the bar taller. */
  header .lock { position: relative; z-index: 1; width: 44px; height: 44px; margin: -12px -6px; align-items: center; justify-content: center; touch-action: none; }
  header .lens { position: relative; z-index: 1; width: 44px; height: 44px; margin: -12px -6px; align-items: center; justify-content: center; }
  header .moon { color: var(--accent); }
  .over { position: relative; height: 0; }
  header .label { white-space: nowrap; }
  header .first { min-width: 0; display: flex; align-items: center; }
  header .last { min-width: 0; justify-content: flex-end; }
  .host { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .ms { flex: none; margin-left: -.25em; }
  .screen-of { display: none; }
  /* Upright there is no room for its name beside the section's: a sign, and the colour of how it is. */
  @media (max-width: 480px) { .ms, .pcs .host, .pcs .screen-of ~ :global(svg) { display: none; } .screen-of { display: flex; } }
  /* And the moon of not being disturbed takes the place of the full screen. */
  @media (max-width: 480px) { header:has(.moon) .fills { display: none; } }
  /* So does it next to the button of a newer version. */
  @media (max-width: 1000px) { header:has(:global(.new)) .ms { display: none; } }
  .app { min-width: 0; display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: .85rem; }
  .app > :global(svg) { flex: none; }
  .app b { min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Upright, the score takes the place of the song. */
  @media (max-width: 480px) { header .first:has(:global(.score)) > :global(.mini) { display: none; } }
  /* Upright the sign is enough. */
  @media (max-width: 480px) { .app b, header .alert span { display: none; } }
  header .where { position: relative; z-index: 1; min-width: 0; max-width: 46vw; gap: 6px; padding: 10px 12px; margin: -10px 0; align-items: center; color: var(--text); font: inherit; font-size: 1.02rem; }
  .where b { min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .where > :global(svg) { flex: none; color: var(--muted); }
  header .pcs { position: relative; z-index: 1; min-width: 0; padding: 10px 8px; margin: -10px 0; align-items: center; font: inherit; font-size: .85rem; }
  .others { display: flex; color: var(--warn); }
  .ring { position: absolute; inset: 4px; transform: rotate(-90deg); }
  .ring circle { fill: none; stroke: var(--accent); stroke-width: 3; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1; animation: fill linear forwards; animation-duration: inherit; }
  @keyframes fill { to { stroke-dashoffset: 0; } }
  header { user-select: none; -webkit-user-select: none; }
  header button { background: none; border: 0; padding: 6px; margin: -6px; display: flex; color: inherit; }
  header .alert { gap: 6px; align-items: center; color: var(--warn); font-size: .85rem; white-space: nowrap; }
  .status { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); flex: none; }
  .status.off { background: var(--danger); }
  .pager { position: relative; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; flex: 1; min-height: 0; overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scrollbar-width: none; }
  .pager.free { scroll-snap-type: none; }
  .pager.stale { opacity: .45; }
  .track { position: absolute; left: 0; top: 0; height: 1px; pointer-events: none; }
  section { position: absolute; top: 0; bottom: 0; width: 100%; box-sizing: border-box; }
  /* Where the screens stop: apart from them, because a screen on its way is smaller and to a side, and would stop off its place. */
  .stop { position: absolute; top: 0; width: 100%; height: 1px; pointer-events: none; scroll-snap-align: start; scroll-snap-stop: always; }
  /* Leaving, a screen goes back and gets smaller, and the next one comes from the side. The browser itself moves them with the finger. */
  @supports (animation-timeline: view()) {
    @media (prefers-reduced-motion: no-preference) { section.wheeled { animation: wheeled linear both; animation-timeline: view(inline); } }
  }
  @keyframes wheeled { 0% { opacity: .45; transform: translateX(-8%) scale(.82); } 50% { opacity: 1; transform: none; } 100% { opacity: .45; transform: translateX(8%) scale(.82); } }
  dialog { background: var(--card); color: var(--text); border: 1px solid var(--line); border-radius: var(--radius); padding: 20px; max-width: min(24rem, 90vw); }
  dialog::backdrop { background: rgb(0 0 0 / .6); }
  dialog div { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
  dialog button { background: none; border: 1px solid var(--line); border-radius: calc(var(--radius) * .6); padding: 10px 16px; }
  dialog .danger { border-color: var(--danger); color: var(--danger); }
  .toast { z-index: 70; position: fixed; top: calc(env(safe-area-inset-top) + 5px); left: 50%; transform: translateX(-50%); background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--accent); box-shadow: 0 8px 24px rgb(0 0 0 / .3);
    border-radius: calc(20px * var(--round)); padding: 8px 18px; width: max-content; max-width: min(90vw, 34rem); box-sizing: border-box; font-size: .9rem; text-align: center; opacity: 0; pointer-events: none; transition: opacity .2s; }
  .toast.show { opacity: 1; }
  .toast.well { border-color: var(--ok); }
</style>

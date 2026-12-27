<script lang="ts">
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import ChartLine from '@tabler/icons-svelte/icons/chart-line';
  import AlertIcon from '@tabler/icons-svelte/icons/alert-triangle';
  import Switch from '@tabler/icons-svelte/icons/switch-horizontal';
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Redo from '@tabler/icons-svelte/icons/arrow-forward-up';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import Pin from '@tabler/icons-svelte/icons/map-pin';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Check from '@tabler/icons-svelte/icons/check';
  import { sure } from './sure.ts';
  import { library } from './library.ts';
  import { find, type Found, type Place } from './find.ts';
  import { Steps } from './steps.svelte.ts';
  import FansSheet from './FansSheet.svelte';
  import { saveArtWith, useArt } from './games.svelte.ts';
  import Popup from './Popup.svelte';
  import type { Spot } from './LayoutEditor.svelte';
  import AlertSettings from './AlertSettings.svelte';
  import AutoPages from './AutoPages.svelte';
  import UpdateRow from './UpdateRow.svelte';
  import BackupCard from './BackupCard.svelte';
  import Bell from '@tabler/icons-svelte/icons/bell';
  import House from '@tabler/icons-svelte/icons/smart-home';
  import Dashboard from '@tabler/icons-svelte/icons/layout-dashboard';
  import Sparkles from '@tabler/icons-svelte/icons/sparkles';
  import Grid from '@tabler/icons-svelte/icons/layout-grid';
  import Devices from '@tabler/icons-svelte/icons/devices';
  import Gauge from '@tabler/icons-svelte/icons/gauge';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Plug from '@tabler/icons-svelte/icons/plug-connected';
  import Phones from '@tabler/icons-svelte/icons/devices';
  import Sliders from '@tabler/icons-svelte/icons/adjustments';
  import Message from '@tabler/icons-svelte/icons/message';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import Wifi from '@tabler/icons-svelte/icons/wifi';
  import Phone from '@tabler/icons-svelte/icons/device-mobile';
  import Tablet from '@tabler/icons-svelte/icons/device-tablet';
  import Eye from '@tabler/icons-svelte/icons/eye';
  import { onMount, tick, untrack } from 'svelte';
  import { groupsOf, systems, type System } from '../../shared/systems.ts';
  import { systemName } from './systems.ts';
  import { restMinutes } from '../../shared/types.ts';
  import { nameOfTheme, shownThemes } from './themes.ts';
  import type { CustomTheme, AdminState, Connection, Control, PairInfo, Settings } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import AiSettings from './AiSettings.svelte';
  import ButtonEditor from './ButtonEditor.svelte';
  import './forms.css';
  import LayoutEditor from './LayoutEditor.svelte';
  import CalendarSettings from './CalendarSettings.svelte';
  import MarketSettings from './MarketSettings.svelte';
  import { pageName } from './layout.ts';
  import { finePages, type Page, type WidgetType } from '../../shared/layout.ts';
  import { houseReady } from '../../shared/house.ts';
  import HouseConnect from './HouseConnect.svelte';
  import NoticeSettings from './NoticeSettings.svelte';
  import DesignBar, { type Card as DesignCard } from './DesignBar.svelte';
  import Mini from './Mini.svelte';
  import { basePages } from '../../shared/designs.ts';
  import { All, pcIcon, systemIcon } from './systems.ts';
  import ProfileSettings from './ProfileSettings.svelte';
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Themes from './Themes.svelte';
  import { shapeOf } from './layout.ts';
  import { translator, type Key } from './i18n.ts';
  import { sideways } from './sideways.ts';
  import { oneEach } from './teams.ts';
  import { applyTheme } from './theme.ts';

  type City = NonNullable<Settings['city']>;
  /** Of the PC itself, all of it on one page, one under another. */
  const cards = ['connection', 'devices', 'general', 'notices', 'alerts', 'system', 'houseName'] as const;
  const cardIcons = { connection: Plug, devices: Phones, general: Sliders, notices: Message, alerts: Bell, system: Desktop, houseName: House } as const;
  type Card = (typeof cards)[number];
  /** Each opens in a window over the phone; `pc` is the one of the PC. */
  const sheets = ['pc', 'calendar', 'market', 'ai', 'buttons', 'themes', 'autoPages', 'profiles', 'city', 'fans'] as const;
  type Sheet = (typeof sheets)[number];
  const accents = ['#5b8cff', '#3ecf8e', '#f5a524', '#ff5d8a', '#a78bfa'];

  let data = $state.raw<AdminState | null>(null);
  /** Where it was left. */
  const last = (() => { try { return JSON.parse(localStorage.getItem('settingsAt') ?? '{}') as { page?: string }; } catch { return {}; } })();
  let atPage = $state(last.page ?? '');
  let sheet = $state<Sheet | ''>(''), sheetHow = $state<'' | 'new'>(''), said = $state('');
  let spot = $state<Spot>(''), lookFor = $state('');
  const keepPlace = () => { try { localStorage.setItem('settingsAt', JSON.stringify({ page: atPage })); } catch { /* it opens at the start */ } };
  /** Kept on a phone: pairing, devices and what only an installed Phone Deck does are left out. */
  const shown = $derived<readonly Card[]>(cards.filter((id) => (houseReady || id !== 'houseName') && (!data?.phone || !['connection', 'devices', ...(data.system === 'windows' ? [] : ['notices'])].includes(id))));
  const steps = new Steps();
  let working = $state(0), touched = $state(false);
  let unsaved = $state(false);
  let pairing = $state.raw<PairInfo | null>(null);
  let justPaired = $state(false);
  let error = $state<Key | ''>('');
  let port = $state('');
  let portError = $state<Key | ''>('');
  let query = $state('');
  let cities = $state.raw<City[] | null>(null);
  let cityError = $state<Key | ''>('');
  let now = $state(Date.now());

  const t = $derived(translator(data?.settings.lang ?? (navigator.language.startsWith('es') ? 'es' : 'en')));
  const left = $derived(pairing ? Math.max(0, Math.ceil((pairing.expiresAt - now) / 1000)) : 0);

  function update(next: AdminState) {
    if (pairing && data && next.devices.length > data.devices.length) { pairing = null; justPaired = true; }
    // On a phone the editor opens with the design this PC shows.
    if (!data && next.phone) design = next.designs?.find((d) => d.here)?.id ?? next.design ?? '';
    // A phone hands over the pages as they were saved, maybe with the first grid.
    const fine = <T extends { pages: Page[] | null }>(x: T): T => (x.pages ? { ...x, pages: finePages(x.pages) } : x);
    next = { ...fine(next), devices: next.devices.map(fine), ...(next.designs && { designs: next.designs.map(fine) }) };
    data = next;
    applyTheme(next.settings);
  }

  // Counts changes, so a slow refresh never puts an old value back.
  let changes = 0;
  async function refresh() {
    const started = changes;
    try {
      const next = await api<AdminState>('GET', '/api/admin/state');
      if (started !== changes) return;
      update(next);
      if (error === 'saveFailed') error = '';
    } catch { error = 'saveFailed'; }
  }
  async function change(method: string, path: string, body?: unknown) {
    changes++; working++; touched = true;
    try { update(await api<AdminState>(method, path, body)); error = ''; } finally { working--; }
  }
  /** The same, with a way back: `was` is what there was behind that door. */
  async function changeBack(method: string, path: string, body: unknown, was: unknown) {
    const put = (x: unknown) => { void change(method, path, x).catch(() => (error = 'saveFailed')); };
    const step = { of: 'options', undo: () => put(was), redo: () => put(body) };
    steps.did(step);
    try { await change(method, path, body); } catch (e) { steps.drop(step); throw e; }
  }

  onMount(() => {
    void refresh().then(() => { 
      port = String(data?.connection.port ?? '');
      if (data && !data.phone && !data.devices.length) sheet = 'pc';
      arrive();
    });
    addEventListener('hashchange', arrive);
    const clock = setInterval(() => { now = Date.now(); }, 1000);
    const poll = setInterval(() => { if (!document.hidden) void refresh(); }, 2000);
    return () => { removeEventListener('hashchange', arrive); clearInterval(clock); clearInterval(poll); };
  });

  async function set(patch: Partial<Settings>): Promise<boolean> {
    const now = data!.settings, was = Object.fromEntries((Object.keys(patch) as (keyof Settings)[]).map((k) => [k, now[k]]));
    try { await changeBack('PATCH', '/api/admin/settings', patch, $state.snapshot(was)); return true; } catch { error = 'saveFailed'; return false; }
  }
  saveArtWith(set);
  $effect(() => { const art = data?.settings.gameArt; untrack(() => useArt(art)); });
  /** Every connected panel wears a theme while it is being made. */
  const tryOn = (theme: CustomTheme | null) => { void api('POST', '/api/admin/theme-preview', { theme }).catch(() => {}); };

  async function connect(patch: Partial<Connection>) {
    portError = '';
    try {
      await change('PATCH', '/api/admin/connection', patch);
      pairing = null;
    } catch (e) {
      if (e instanceof ApiError && e.message === 'port-busy') portError = 'portBusy';
      else error = 'saveFailed';
    }
  }

  /** A widget of the panel opens the settings right where it is set up: /settings#calendar. */
  function arrive() {
    // The lyrics are turned on in their own widget: the editor opens with it chosen, in the pages this computer shows.
    seek = location.hash === '#lyrics' ? 'lyrics' : '';
    if (seek && !unsaved) design = data?.designs?.find((d) => d.here)?.shows ?? '';
    const to = seek ? 'pages' : location.hash.slice(1);
    if (!to) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (seek || to === 'layout') sheet = ''; else goTo(to as Place);
  }

  let seek = $state<'' | 'lyrics'>('');
  /** To an option, wherever it is; `key` is its name there, to point at it. */
  async function goTo(to: Place, key?: Key, how: typeof sheetHow = '') {
    sheet = ''; spot = ''; sheetHow = how; said = '';
    if ((shown as readonly string[]).includes(to)) { await tick(); sheet = 'pc'; if (!key) { await tick(); document.querySelector(`[data-part=${to}]`)?.scrollIntoView({ block: 'start' }); } }
    else if (to === 'design') { const bar = document.querySelector('.designs'); bar?.classList.add('here'); setTimeout(() => bar?.classList.remove('here'), 2400); return; }
    else if (to === 'pages' || to === 'add') { await tick(); spot = to; }
    else if ((sheets as readonly string[]).includes(to)) { await tick(); sheet = to as Sheet; }
    if (!key) return;
    const name = t(key);
    // What it shows may take a moment to come.
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 60));
      const at = [...document.querySelectorAll<HTMLElement>(`${sheet ? '.back' : '.app'} :is(b, h2, h3, button, label, span)`)].filter((x) => x.textContent?.trim() === name && !x.closest('[data-finder], .dots')).at(-1);
      if (!at) continue;
      const row = at.closest<HTMLElement>('.row, button, .card') ?? at;
      row.scrollIntoView({ block: 'center' }); row.classList.add('here');
      setTimeout(() => row.classList.remove('here'), 2400);
      return;
    }
  }

  // ---- The search ----
  const widgets = library.flatMap(([, list]) => list.map(([type, key]): [string, Key] => [type, key]));
  let asked = $state(''), finder = $state<HTMLInputElement>(), at = $state(0);
  const found = $derived(find(asked, t, (p) => !data?.phone || !['connection', 'devices', ...(data.system === 'windows' ? [] : ['notices'])].includes(p), widgets));
  async function take(f: Found | undefined) {
    if (!f) return;
    asked = ''; finder?.blur();
    lookFor = f.widget ? f.name : '';
    await goTo(f.to, f.widget ? undefined : f.key);
  }
  function findKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(found.length - 1, at + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); }
    if (e.key === 'Enter') { e.preventDefault(); void take(found[at]); }
    if (e.key === 'Escape') { asked = ''; finder?.blur(); }
  }
  function shortcut(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest?.('input:not([type=checkbox]), textarea, select')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); steps.undo(); }
    if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); steps.redo(); }
    if (k === 'k') { e.preventDefault(); finder?.focus(); }
  }

  /** Where what a widget shows is set up. */
  const aboutOf: Partial<Record<WidgetType, [Key, Sheet, typeof Wifi][]>> = {
    calendar: [['cal_title', 'calendar', CalendarIcon], ['cal_add', 'calendar', Plus]], meeting: [['cal_title', 'calendar', CalendarIcon]], glance: [['cal_title', 'calendar', CalendarIcon], ['city', 'city', Pin]], now: [['city', 'city', Pin]], weather: [['city', 'city', Pin]],
    market: [['mk_mine', 'market', ChartLine]], sports: [['spTeams', 'fans', Ball]], profiles: [['myProfiles', 'profiles', Bolt]],
    button: [['myButtons', 'buttons', Grid]], buttons: [['myButtons', 'buttons', Grid]], obs: [['myButtons', 'buttons', Grid]],
    ...Object.fromEntries((['claude', 'copilot', 'codex', 'github', 'agents', 'ask', 'usage', 'tasks'] as const).map((x) => [x, [['aiAccounts', 'ai', Sparkles]]])),
  };
  const nameOf = (id: Exclude<Sheet, 'pc'>): Key => ({ calendar: 'calendar', market: 'market', ai: 'ai', buttons: 'buttons', themes: 'themes', autoPages: 'autoPages', profiles: 'profiles', city: 'city', fans: 'spTeams' } as const)[id];

  /** Whose pages the editor shows: '' for everyone's, or a device's id. */
  let design = $state('');
  function pickDesign(id: string) {
    if (id !== design) design = id;
  }
  async function setDesign(id: string, pages: AdminState['pages'] | null) {
    if (pages === null && !(await sure(t, t('designDropAsk', { name: nameOfDesign(id), from: nameOfDesign(below(id)) })))) return;
    try { await change('PUT', `/api/admin/pages?device=${encodeURIComponent(id)}`, pages); } catch { error = 'saveFailed'; }
  }
  const give = (id: string, pages: Page[]) => setDesign(id, pages);
  /** Those with a design, or that could have one: the computers a phone knows, this one first, or the devices of a PC. */
  const kept_ = $derived<{ id: string; name: string; system: System | ''; pages: Page[] | null; here?: boolean; on?: boolean; at?: number }[]>(data?.designs?.filter((d) => d.id.startsWith('pc-') && d.system).sort((a, b) => Number(!!b.here) - Number(!!a.here)) ?? (data?.devices ?? []).map((d) => ({ id: d.id, name: d.name, system: data!.system, pages: d.pages })));
  const pagesFor = (id: string) => kept_.find((d) => d.id === id)?.pages ?? null;
  const nameOfDesign = (id: string): string => (id in systemName ? systemName[id as System] : kept_.find((d) => d.id === id)?.name ?? t('designAll'));
  const systemOf = (id: string): System | '' => kept_.find((d) => d.id === id)?.system ?? (data?.phone ? '' : data?.system ?? '');
  /** Whose design one without its own shows: its system's when there is one, or everyone's. */
  const below = (id: string): string => { const s = data?.designs && kept_.find((d) => d.id === id)?.system; return s && s !== id && pagesFor(s) ? s : ''; };
  /** Today, yesterday, or the day. */
  function whenIt(at: number) {
    const day = (x: number) => new Date(x).setHours(0, 0, 0, 0), days = Math.round((day(now) - day(at)) / 864e5);
    return days < 2 ? new Intl.RelativeTimeFormat(data!.settings.lang, { numeric: 'auto' }).format(-Math.max(0, days), 'day') : new Date(at).toLocaleDateString(data!.settings.lang, { day: 'numeric', month: 'short' });
  }
  async function renamePc(id: string, name: string) { try { await change('POST', '/api/admin/name', { id: id.slice(3), name }); } catch { error = 'saveFailed'; } }
  /** The designs of the other PCs, to copy one. */
  const others = $derived(data?.designs ? kept_.filter((d) => d.id !== design && d.pages).map((d) => ({ name: nameOfDesign(d.id), pages: d.pages! })) : []);
  const designs = $derived<DesignCard[]>([...(data?.designs ? [] : [{ id: '', name: t('designAll'), Icon: All, own: true, like: '' }]), ...kept_.map((d) => ({ id: d.id, name: nameOfDesign(d.id), own: !!d.pages, like: nameOfDesign(below(d.id)), here: d.here || d.on || data?.devices.some((x) => x.id === d.id && x.online), when: data?.designs ? (d.here || d.on ? t('connectedNow') : d.at ? t('dbLast', { when: whenIt(d.at) }) : '') : undefined,
    Icon: d.id in systemIcon ? systemIcon[d.id as System] : data?.designs ? pcIcon(d.system) : /tablet|ipad/i.test(d.name) ? Tablet : Phone }))]);
  /** What a result of the search belongs to. */
  const whereIs = (f: Found): string => f.widget ? t('addWidget') : (shown as readonly string[]).includes(f.to) ? t(f.to as Key) : f.to === 'pages' ? t('pagesTitle') : f.to === 'design' ? t('myPanel') : t(nameOf(f.to as Exclude<Sheet, 'pc'>));
  /** Where what is changed will be seen. */
  const reach = $derived.by(() => {
    const own = kept_.find((d) => d.id === design), like = kept_.filter((d) => !d.pages && below(d.id) === design && d.id !== design).map((d) => nameOfDesign(d.id));
    if (!own) return like.length ? t('dbSeenIn', { list: like.join(', ') }) : t(kept_.length ? 'dbSeenNone' : 'dbSeenAll');
    return like.length ? t('dbSeenIn', { list: [nameOfDesign(design), ...like].join(', ') }) : t('dbSeenOnly', { name: nameOfDesign(design) });
  });

  /** Every page there is, in any design: buttons and rules can go to one that only some PCs have. */
  const everyPage = $derived([...new Map([...(data?.designs ?? []).flatMap((d) => d.pages ?? []), ...(data?.pages ?? [])].map((p) => [p.id, p])).values()]);
  async function deviceTheme(id: string, theme: string) {
    try { await change('PATCH', `/api/admin/devices/${encodeURIComponent(id)}`, { theme }); } catch { error = 'saveFailed'; }
  }

  const pcTitle = $derived(t('pcTools', { name: data?.phone || data?.host || t('myPc') }));

  /** For the design: the buttons of the system it is for, or of this PC, and after them those only another system has. */
  const choices = $derived.by(() => {
    if (!data) return [];
    const { control } = data, system = data.designs?.find((d) => d.id === design)?.system || data.system, own = groupsOf(control, system) ?? [], seen = new Set(own.flatMap((g) => [g.id, ...g.buttons.map((b) => b.id)]));
    return [...own, ...systems.filter((x) => x !== system).flatMap((x) => (groupsOf(control, x) ?? []).map((g) => ({ ...g, name: `${systemName[x]} · ${g.name}`, buttons: g.buttons.filter((b) => !seen.has(b.id)) })).filter((g) => !seen.has(g.id) || g.buttons.length))];
  });
  const saveControl = (next: Control) => changeBack('PUT', '/api/admin/control', next, data!.control);
  const savePages = (whose: string, pages: Page[], more: boolean) => { const q = new URLSearchParams({ ...(whose && { device: whose }), ...(more && { more: '1' }) }).toString(); return change('PUT', `/api/admin/pages${q && `?${q}`}`, pages); };
  /** The calendars, that keep more than what is seen of them: going back asks for them as they were. */
  const calChange = (method: string, path: string, body?: unknown) => (method === 'PUT' ? changeBack(method, path, body, data!.calendar) : change(method, path, body));
  const targetName = $derived(nameOfDesign(design));

  function savePort() {
    const n = Number(port);
    if (!Number.isInteger(n) || n < 1024 || n > 65535) portError = 'portBad';
    else void connect({ port: n });
  }

  async function newCode() {
    justPaired = false;
    try {
      pairing = await api<PairInfo>('POST', '/api/admin/pair', {});
      now = Date.now();
      error = '';
    } catch (e) { error = e instanceof ApiError && e.message === 'no-address' ? 'noAddress' : 'saveFailed'; }
  }

  async function revoke(id: string, name: string) {
    if (!(await sure(t, t('revokeAsk', { name })))) return;
    try { await change('DELETE', `/api/admin/devices/${id}`); } catch { error = 'saveFailed'; }
  }

  async function search() {
    cityError = '';
    cities = null;
    if (query.trim().length < 2) return;
    try {
      const found = await api<City[]>('GET', `/api/admin/cities?q=${encodeURIComponent(query.trim())}`);
      if (found.length) cities = found;
      else cityError = 'noCity';
    } catch { cityError = 'cityFailed'; }
  }
</script>

<svelte:window onkeydown={shortcut} />

{#snippet toggle(label: Key, help: Key, on: boolean, save: (v: boolean) => void)}
  <label class="row"><span><b>{t(label)}</b><small>{t(help)}</small></span><input type="checkbox" role="switch" checked={on} onchange={(e) => save(e.currentTarget.checked)} /></label>
{/snippet}

{#snippet choice(label: Key, value: string, options: [string, string][], save: (v: any) => void)}
  <label class="row"><b>{t(label)}</b><select {value} onchange={(e) => save(e.currentTarget.value)}>{#each options as [v, text]}<option value={v}>{text}</option>{/each}</select></label>
{/snippet}

{#snippet cityRow(s: Settings)}
          <form class="row" onsubmit={(e) => { e.preventDefault(); void search(); }}>
            <span><b>{t('city')}</b><small>{t('cityHelp')}</small></span>
            {#if s.city}
              <span class="inline">{s.city.name}<button type="button" onclick={() => set({ city: null })}>{t('remove')}</button></span>
            {:else}
              <span class="inline"><input aria-label={t('citySearch')} placeholder={t('citySearch')} bind:value={query} /><button>{t('search')}</button></span>
            {/if}
          </form>
          {#if cityError}<p class="error" role="alert">{t(cityError)}</p>{/if}
          {#if cities && !s.city}<div class="cities">{#each cities as city}<button onclick={() => { cities = null; void set({ city }); }}>{city.name}</button>{/each}</div>{/if}
{/snippet}

{#snippet alone(data: AdminState, id: string)}
  {@const from = below(id)}{@const pages = pagesFor(from) ?? data.pages}{@const page = pages.find((p) => p.phone.length) ?? pages[0]}{@const system = systemOf(id)}
  <div class="card alone">
    <div class="seen"><Mini {page} shape={shapeOf('phone', false, data.screen?.cells)} {t} /></div>
    <div class="say"><h2>{t('dbSame', { name: targetName, from: nameOfDesign(from) })}</h2><p class="muted">{t('dbMake', { name: targetName })}</p>
      <div class="does">
        <button class="primary" onclick={() => give(id, pages)}>{t('dbFrom', { name: nameOfDesign(from) })}</button>
        <button onclick={() => give(id, basePages(system))}>{t('dbBase', { name: system ? systemName[system] : 'Phone Deck' })}</button>
        {#each designs.filter((c) => c.own && c.id !== id && c.id !== from) as c (c.id)}<button onclick={() => give(id, pagesFor(c.id)!)}>{t('designCopy', { name: c.name })}</button>{/each}
      </div></div>
  </div>
{/snippet}
{#snippet themeFor(d: AdminState['devices'][number], s: Settings)}
  <label class="inline">{t('designTheme')}
    <select value={d.theme} onchange={(e) => deviceTheme(d.id, e.currentTarget.value)}>
      <option value="">{t('designThemeAll')}</option>
      {#each shownThemes(s) as id (id)}<option value={id}>{nameOfTheme(id, s, t)}</option>{/each}
    </select>
  </label>
{/snippet}

{#snippet body(id: Card | Sheet, data: AdminState, s: Settings, c: Connection)}
  {#if id === 'connection'}
        <div class="card">
          <h2>{t('pairNew')}</h2>
          {#if !c.wifi && !c.remote}
            <p class="muted">{t('pairNeedsWifi')}</p>
          {:else if pairing && left > 0}
            <div class="pair">
              <img src={pairing.qr} alt="QR" width="180" height="180" />
              <div>
                <p class="muted">{t('orOpen')}</p>
                <p class="mono">{pairing.url}</p>
                <p class="code">{pairing.code.slice(0, 3)} {pairing.code.slice(3)}</p>
                <p class="muted">{t('expiresIn', { t: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}</p>
                <button onclick={newCode}>{t('anotherCode')}</button>
              </div>
            </div>
            <div class="tip"><b>{t('certTitle')}</b><p>{t('certHelp')}</p><p class="mono">{data.fingerprint}</p></div>
          {:else}
            <p class="muted" role="status">{justPaired ? `✓ ${t('paired')}` : pairing ? t('expired') : t('pairIntro')}</p>
            <button class="primary" onclick={newCode}>{t('newCode')}</button>
          {/if}
        </div>
        {#if data.androidApp && data.addresses[0]}
          <div class="card">
            <h2>{t('androidTitle')}</h2>
            <p class="muted">{t('androidHelp')}</p>
            <p class="mono">{data.addresses[0].url.replace(/\/$/, '')}/PhoneDeck.apk</p>
          </div>
        {/if}
        <div class="card">
          {@render toggle('wifi', 'wifiHelp', c.wifi, (wifi) => connect({ wifi }))}
          {@render toggle('remote', 'remoteHelp', c.remote, (remote) => connect({ remote }))}
          <form class="row" onsubmit={(e) => { e.preventDefault(); savePort(); }}>
            <label for="port"><b>{t('port')}</b><small class:error={portError}>{t(portError || 'portHelp')}</small></label>
            <span class="inline"><input id="port" inputmode="numeric" size="6" bind:value={port} /><button>{t('save')}</button></span>
          </form>
        </div>
  {:else if id === 'devices'}
        <div class="card">
          {#each data.devices as d (d.id)}
            <div class="row">
              <span><b>{d.name} · {d.browser}</b><small>{d.via === 'tailscale' ? 'Tailscale' : d.via === 'wifi' ? 'Wi-Fi' : 'Local'} · {d.online ? t('connectedNow') : t('lastSeen', { t: new Date(d.lastSeen).toLocaleString(s.lang, { dateStyle: 'medium', timeStyle: 'short' }) })}</small></span>
              <button class="danger" onclick={() => revoke(d.id, d.name)}>{t('revoke')}</button>
            </div>
          {:else}<p class="muted">{t('noDevices')}</p>{/each}
        </div>
        {#if data.devices.length}<p class="muted">{t('revokeHelp')}</p>{/if}
  {:else if id === 'houseName'}<div class="card"><HouseConnect admin {t} /></div>
  {:else if id === 'notices'}<NoticeSettings {s} {t} {set} />
  {:else if id === 'alerts'}<AlertSettings {s} {t} {set} />
  {:else if id === 'profiles'}<ProfileSettings {s} pages={everyPage} {t} />
  {:else if id === 'calendar'}<CalendarSettings cal={data.calendar} feeds={data.feeds} {t} {now} change={calChange} />
  {:else if id === 'market'}<MarketSettings {s} {t} {set} />
  {:else if id === 'ai'}<AiSettings ai={data.ai} {t} {change} phone={!!data.phone} /><AlertSettings {s} {t} {set} claude />
  {:else if id === 'buttons'}<ButtonEditor control={data.control} system={data.system} all={!!data.phone} lang={s.lang} {t} save={saveControl} pages={everyPage.map((p) => ({ id: p.id, name: pageName(p, t) || p.id }))} themes={s.themes.map((x) => ({ id: x.id, name: x.name }))} />
  {:else if id === 'autoPages'}<AutoPages {s} pages={everyPage} {t} {set} />
  {:else if id === 'city'}<div class="card">{@render cityRow(s)}</div>
  {:else if id === 'themes'}
        {@const at = data.screen}
        <Themes settings={s} page={data.pages.find((p) => p.id === atPage && p.phone.length) ?? data.pages.find((p) => p.phone.length) ?? data.pages[0]} shape={shapeOf('phone', false, at?.cells)} size={at ? [at.long, at.short] : [851, 393]} {t} {now} {set} say={(x) => (said = x)} pick={(theme) => void set({ theme, autoTheme: false, accent: '' })} show={tryOn} fresh={sheetHow === 'new'} />
        {#if said}<p class="muted" role="status">{said}</p>{/if}
        {#if s.hiddenThemes.length}<div><button onclick={() => set({ hiddenThemes: [] })}>{t('themesRecover', { n: String(s.hiddenThemes.length) })}</button></div>{/if}
        <div class="card">
          {#if !s.themes.some((x) => x.id === s.theme)}
          <div class="row"><b>{t('accent')}</b>
            <span class="inline">
              <button aria-pressed={s.accent === ''} onclick={() => set({ accent: '' })}>{t('accentDefault')}</button>
              {#each accents as a}<button class="dot" aria-label={a} aria-pressed={s.accent === a} style:background={a} onclick={() => set({ accent: a })}></button>{/each}
              <input type="color" aria-label={t('accent')} value={s.accent || '#5b8cff'} onchange={(e) => set({ accent: e.currentTarget.value })} />
            </span>
          </div>
            {@render choice('corners', s.corners, [['round', t('round')], ['square', t('square')]], (corners) => set({ corners }))}
            {@render choice('textSize', s.textSize, [['normal', t('normal')], ['large', t('large')]], (textSize) => set({ textSize }))}
          {/if}
          {@render toggle('autoTheme', 'autoThemeHelp', s.autoTheme, (autoTheme) => set({ autoTheme }))}
          {#if s.autoTheme}
            {#each [['dayThemeLabel', 'dayTheme'], ['nightThemeLabel', 'nightTheme']] as const as [label, key] (key)}
              <label class="row"><b>{t(label)}</b><select value={s[key]} onchange={(e) => set({ [key]: e.currentTarget.value })}>
                {#each shownThemes(s) as id (id)}<option value={id}>{nameOfTheme(id, s, t)}</option>{/each}
              </select></label>
            {/each}
          {/if}
        </div>
  {:else if id === 'system'}
        <div class="pairs three">
        <div class="card"><h3>{t('pcAllowed')}</h3>
          {#if data.autostart !== null}{@render toggle('autostart', 'autostartHelp', data.autostart, async (on) => { try { await change('POST', '/api/admin/autostart', { on }); } catch { error = 'saveFailed'; } })}{/if}
          {@render toggle('allowKill', 'allowKillHelp', s.allowKill, (allowKill) => set({ allowKill }))}
          {@render toggle('pingSetting', 'pingHelp', s.ping, (ping) => set({ ping }))}
        </div>
        <div class="card"><h3>{t('pcUpdates')}</h3>
          <UpdateRow {t} lang={s.lang} phone={!!data.phone} />
          {@render toggle('updatesSetting', 'updatesHelp', s.updates, (updates) => set({ updates }))}
        </div>
        <BackupCard {t} done={refresh} />
        </div>
  {:else}
        <div class="pairs">
        <div class="card"><h3>{t('pcRegion')}</h3>
          {@render choice('language', s.lang, [['es', 'Español'], ['en', 'English']], (lang) => set({ lang }))}
          {@render cityRow(s)}
          {@render choice('units', s.units, [['C', '°C'], ['F', '°F']], (units) => set({ units }))}
        </div>
        <div class="card"><h3>{t('pcPanel')}</h3>
          <label class="row"><span><b>{t('restScreen')}</b><small>{t('restHelp')}</small></span><select value={s.rest} onchange={(e) => set({ rest: Number(e.currentTarget.value) })}>{#each restMinutes as n (n)}<option value={n}>{n ? t('restAfter', { n: String(n) }) : t('restNever')}</option>{/each}</select></label>
          {@render toggle('scoreSetting', 'scoreHelp', s.score, (score) => set({ score }))}
          {@render toggle('vibrateSetting', 'vibrateHelp', s.vibrate, (vibrate) => set({ vibrate }))}
        </div>
        </div>
  {/if}
{/snippet}

{#if data}
  {@const s = data.settings}
  {@const c = data.connection}
  {@const target = data.devices.find((d) => d.id === design)}
  {@const kept = data.designs?.find((d) => d.id === design)}
  {@const own = kept ?? target}
  <div class="app">
    <header>
      <h1><Gauge size={22} color="var(--accent)" /><span class="name">Phone Deck</span></h1>
      <div class="finder" data-finder>
        <Lens size={17} /><input bind:this={finder} type="search" maxlength="60" placeholder={t('findSetting')} aria-label={t('findSetting')} title="Ctrl+K" bind:value={asked} oninput={() => (at = 0)} onkeydown={findKey} onblur={() => setTimeout(() => (asked = ''), 200)} />
        {#if asked.trim()}<div class="found" role="listbox">
          {#each found as f, i (f.name + f.to)}<button role="option" aria-selected={i === at} onpointerdown={(e) => { e.preventDefault(); void take(f); }}><b>{f.name}</b><small>{whereIs(f)}</small></button>
          {:else}<p class="muted">{t('findNone')}</p>{/each}
        </div>{/if}
      </div>
      <span class="state" role="status">{#if working || unsaved}{t('savingNow')}{:else if touched && !error}<Check size={16} />{t('savedNow')}{/if}</span>
      <button class="round" aria-label={t('undo')} title="{t('undo')} (Ctrl+Z)" disabled={!steps.past.length} onclick={steps.undo}><Undo size={19} /></button>
      <button class="round" aria-label={t('redo')} title="{t('redo')} (Ctrl+Y)" disabled={!steps.ahead.length} onclick={steps.redo}><Redo size={19} /></button>
      <button class="round" data-tool aria-label={pcTitle} title={pcTitle} onclick={() => goTo('pc')}><Gear size={19} /></button>
    </header>
    {#if error}<p class="error" role="alert">{t(error)}</p>{/if}

      {#snippet who()}<div class="reach"><span><Eye size={18} />{reach}</span>{#if own}<button onclick={() => setDesign(own.id, null)}>{t('designBackTo', { from: nameOfDesign(below(own.id)) })}</button>{/if}{#if target}{@render themeFor(target, s)}{/if}</div>{/snippet}
      {#if kept_.length}<DesignBar cards={designs} at={design} {t} pick={pickDesign} rename={data.phone ? renamePc : undefined} />{/if}
      {#if own && !own.pages}
        {@render alone(data, own.id)}{#if target}{@render themeFor(target, s)}{/if}
      {:else}
        {#key own?.id ?? ''}
          <LayoutEditor {others} system={systemOf(design)} {seek} {steps} bind:spot look={lookFor} start={atPage} onseek={() => (seek = '')} onpage={(id) => { atPage = id; keepPlace(); }} lead={data.phone || !own ? undefined : who} themes={() => goTo('themes')} profiles={() => goTo('profiles')}
            screens={data.screen ? [data.screen] : [...data.devices].filter((d) => d.screen && (target ? d.id === target.id : !d.pages)).sort((a, b) => Number(b.online) - Number(a.online) || b.lastSeen - a.lastSeen).map((d) => d.screen!)}
            saved={own?.pages ?? data.pages} device={own?.id ?? ''} groups={choices} online={data.devices.filter((d) => d.online).length} lang={s.lang} {t} save={savePages} bind:dirty={unsaved}>
            {#snippet about(type)}{@const list = aboutOf[type] ?? []}{#if list.length}<span class="links">{#each list as [key, to, Icon] (key)}<button data-about={to} onclick={() => goTo(to, key === 'cal_add' ? key : undefined)}><Icon size={17} />{t(key)}</button>{/each}</span>{/if}{/snippet}
            {#snippet whole()}<button onclick={() => goTo('autoPages')}><Switch size={17} />{t('autoPages')}</button>{/snippet}
          </LayoutEditor>
        {/key}
      {/if}
      <p class="under">{t(data.devices.some((d) => d.online) || data.phone ? 'liveAlways' : 'liveNobody')} <a href="/panel" target="_blank">{t('preview')}</a></p>
  </div>
  {#if sheet === 'fans'}<FansSheet fans={oneEach(s.fans)} lang={s.lang} {t} save={(fans) => set({ fans })} say={() => {}} onclose={() => (sheet = '')} />
  {:else if sheet === 'pc'}
    <Popup title={pcTitle} closeLabel={t('close')} wide huge onclose={() => (sheet = '')}>
      <div class="mine">
        {#each shown as id (id)}{@const Icon = cardIcons[id]}<section class="part" data-part={id}><h2><Icon size={19} />{t(id)}</h2>{@render body(id, data, s, c)}</section>{/each}
      </div>
      {#if data.phone}<p class="under">{t('phoneKept', { name: data.phone })}</p>{/if}
    </Popup>
  {:else if sheet}
    <Popup title={t(nameOf(sheet))} closeLabel={t('close')} wide huge={sheet === 'buttons' || sheet === 'ai' || sheet === 'themes'} tall={sheet === 'themes'} onclose={() => (sheet = '')}>
      <div class="sheet">{@render body(sheet, data, s, c)}</div>
    </Popup>
  {/if}
{:else if error}<p class="error" style="padding: 24px">{t(error)}</p>{/if}

<style>
  .app { max-width: 96rem; margin: 0 auto; padding: 14px 20px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  header { display: flex; align-items: center; gap: 12px; }
  h1 { font-size: 1.1rem; font-weight: 500; display: flex; align-items: center; gap: 8px; white-space: nowrap; }
  .finder { position: relative; flex: 1; max-width: 26rem; margin: 0 auto; display: flex; align-items: center; color: var(--muted); }
  .finder > :global(svg) { position: absolute; left: 13px; pointer-events: none; }
  .finder input { width: 100%; padding: 9px 12px 9px 38px; border-radius: var(--pill); background: var(--card); }
  .found { position: absolute; z-index: 20; top: calc(100% + 6px); left: 0; right: 0; min-width: 17rem; padding: 6px; display: flex; flex-direction: column; background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(14px * var(--round)); box-shadow: 0 10px 30px rgb(0 0 0 / .4); color: var(--text); }
  .found button { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; border: 0; background: none; text-align: left; padding: 9px 10px; }
  .found button:is([aria-selected='true'], :hover) { background: color-mix(in srgb, var(--accent) 20%, transparent); }
  .found small { color: var(--muted); white-space: nowrap; }
  .found p { padding: 8px 10px; }
  .state { display: flex; align-items: center; justify-content: flex-end; gap: 5px; min-width: 6.4rem; color: var(--muted); font-size: .88rem; white-space: nowrap; }
  .round { flex: none; display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border-radius: 50%; background: var(--card); }
  .round:disabled { opacity: .4; cursor: default; }
  .reach { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; color: var(--muted); font-size: .92rem; }
  .reach > span { display: flex; align-items: center; gap: 8px; } .reach button { padding: 6px 12px; font-size: .88rem; }
  .links { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
  .links { flex-basis: 100%; border-top: 1px solid var(--line); padding-top: 9px; }
  .links button { color: var(--accent); }
  .alone { width: 100%; max-width: 60rem; margin: 3vh auto 0; box-sizing: border-box; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 22px; }
  .seen { flex: 1 1 18rem; display: flex; } .seen > :global(.mini) { flex: 1; aspect-ratio: 16 / 8.4; border: 1px solid var(--line); }
  .say { flex: 1 1 18rem; display: flex; flex-direction: column; gap: 10px; } .does { display: flex; flex-wrap: wrap; gap: 8px; }
  .under { text-align: center; color: var(--muted); font-size: .88rem; }
  a { color: var(--accent); }
  .mine { display: flex; flex-direction: column; gap: 18px; padding: 2px; } .part { min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .pairs form .inline { flex-wrap: nowrap; min-width: 0; } .pairs form .inline button { flex: none; } .pairs form .inline input { width: 9rem; }
  .part > h2 { display: flex; align-items: center; gap: 8px; color: var(--accent); }
  .pairs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 12px; } .pairs.three { grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); }
  .pairs > .card { gap: 0; padding: 10px 16px; min-width: 0; } .pairs > .card > h3 { min-height: 30px; display: flex; align-items: center; }
  .pairs > .card > :global(.row) { min-height: 48px; padding: 7px 0; border: 0; border-top: 1px solid var(--line); border-radius: 0; background: none; }
  .sheet { display: flex; flex-direction: column; gap: 14px; padding: 2px; }
  .sheet > :global(.card:only-child) { border: 0; padding: 6px 2px; background: none; }
  :global(.here) { outline: 2px solid var(--accent) !important; outline-offset: 6px; border-radius: 8px; animation: here .6s ease-in-out 2; }
  /* The room of the scroll bar is always there: nothing moves aside when it shows. */
  :global(html) { scrollbar-gutter: stable; }
  @keyframes -global-here { 50% { outline-color: transparent; } }
  .inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  input[type='color'] { width: 32px; height: 32px; padding: 0; border: 0; background: none; }
  .dot { width: 26px; height: 26px; padding: 0; border-radius: 50%; }
  .pair { display: flex; gap: 20px; flex-wrap: wrap; }
  .pair > div { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
  .pair img { border-radius: calc(8px * var(--round)); }
  .code { font-size: 2rem; font-weight: 500; letter-spacing: .12em; }
  .tip { border-top: 1px solid var(--line); padding-top: 14px; font-size: .85rem; color: var(--muted); display: flex; flex-direction: column; gap: 6px; }
  .cities { display: flex; flex-direction: column; gap: 6px; }
  .cities button { text-align: left; }
  @media (max-width: 900px) {
    .app { padding: 10px 12px; }
    header { flex-wrap: wrap; gap: 8px; }
    .name, .state { display: none; }
    .finder { order: 5; flex-basis: 100%; max-width: none; }
    .row { flex-wrap: wrap; }
    label.row { flex-wrap: nowrap; }
  }
</style>

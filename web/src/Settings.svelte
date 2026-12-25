<script lang="ts">
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import ChartLine from '@tabler/icons-svelte/icons/chart-line';
  import AlertIcon from '@tabler/icons-svelte/icons/alert-triangle';
  import Switch from '@tabler/icons-svelte/icons/switch-horizontal';
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Redo from '@tabler/icons-svelte/icons/arrow-forward-up';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import Pin from '@tabler/icons-svelte/icons/map-pin';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Check from '@tabler/icons-svelte/icons/check';
  import { sure } from './sure.ts';
  import { library } from './library.ts';
  import { find, type Found, type Place } from './find.ts';
  import { Steps } from './steps.svelte.ts';
  import FansSheet from './FansSheet.svelte';
  import Popup from './Popup.svelte';
  import type { Spot } from './LayoutEditor.svelte';
  import AlertSettings from './AlertSettings.svelte';
  import AutoPages from './AutoPages.svelte';
  import UpdateRow from './UpdateRow.svelte';
  import BackupCard from './BackupCard.svelte';
  import Bell from '@tabler/icons-svelte/icons/bell';
  import Dashboard from '@tabler/icons-svelte/icons/layout-dashboard';
  import Sparkles from '@tabler/icons-svelte/icons/sparkles';
  import Grid from '@tabler/icons-svelte/icons/layout-grid';
  import Devices from '@tabler/icons-svelte/icons/devices';
  import Gauge from '@tabler/icons-svelte/icons/gauge';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Wifi from '@tabler/icons-svelte/icons/wifi';
  import Phone from '@tabler/icons-svelte/icons/device-mobile';
  import Tablet from '@tabler/icons-svelte/icons/device-tablet';
  import Users from '@tabler/icons-svelte/icons/devices';
  import { onMount, tick } from 'svelte';
  import { groupsOf, systems } from '../../shared/systems.ts';
  import { systemName } from './systems.ts';
  import { restMinutes } from '../../shared/types.ts';
  import { nameOfTheme, shownThemes } from './themes.ts';
  import type { CustomTheme, AdminState, Connection, Control, Design, PairInfo, Settings } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import AiSettings from './AiSettings.svelte';
  import ButtonEditor from './ButtonEditor.svelte';
  import './forms.css';
  import LayoutEditor from './LayoutEditor.svelte';
  import CalendarSettings from './CalendarSettings.svelte';
  import MarketSettings from './MarketSettings.svelte';
  import { pageName } from './layout.ts';
  import { finePages, type Page, type WidgetType } from '../../shared/layout.ts';
  import NoticeSettings from './NoticeSettings.svelte';
  import DesignPicker from './DesignPicker.svelte';
  import ProfileSettings from './ProfileSettings.svelte';
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Themes from './Themes.svelte';
  import { shapeOf } from './layout.ts';
  import { translator, type Key } from './i18n.ts';
  import { sideways } from './sideways.ts';
  import { applyTheme } from './theme.ts';

  type City = NonNullable<Settings['city']>;
  /** Of the PC itself: its cards. */
  const cards = [['connection', Wifi], ['devices', Devices], ['notices', Bell], ['alerts', AlertIcon], ['profiles', Bolt], ['general', Gear]] as const;
  type Card = (typeof cards)[number][0];
  /** Of the panel: each opens in a window over the phone, from the part it belongs to. */
  const sheets = ['calendar', 'market', 'ai', 'buttons', 'themes', 'autoPages', 'profiles', 'city', 'fans', 'design'] as const;
  type Sheet = (typeof sheets)[number];
  const accents = ['#5b8cff', '#3ecf8e', '#f5a524', '#ff5d8a', '#a78bfa'];

  let data = $state.raw<AdminState | null>(null);
  /** Where it was left, or connecting while there is nothing to connect to. */
  const last = (() => { try { return JSON.parse(localStorage.getItem('settingsAt') ?? '{}') as { tab?: string; card?: string; page?: string }; } catch { return {}; } })();
  let tab = $state<'panel' | 'pc'>(last.tab === 'pc' ? 'pc' : 'panel');
  let card = $state<Card>(cards.find(([id]) => id === last.card)?.[0] ?? 'connection');
  let atPage = $state(last.page ?? '');
  let sheet = $state<Sheet | ''>(''), sheetHow = $state<'' | 'new'>(''), said = $state('');
  let spot = $state<Spot>(''), lookFor = $state('');
  const keepPlace = () => { try { localStorage.setItem('settingsAt', JSON.stringify({ tab, card, page: atPage })); } catch { /* it opens at the start */ } };
  $effect(() => { void tab; void card; keepPlace(); });
  /** Kept on a phone: pairing, devices and what only an installed Phone Deck does are left out. */
  const shown = $derived(data?.phone ? cards.filter(([id]) => id === 'alerts' || id === 'profiles' || id === 'general') : cards);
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
    if (!data && next.design) design = next.design;
    // A phone hands over the pages as they were saved, maybe with the first grid.
    const fine = <T extends { pages: Page[] | null }>(x: T): T => (x.pages ? { ...x, pages: finePages(x.pages) } : x);
    next = { ...fine(next), devices: next.devices.map(fine), ...(next.designs && { designs: next.designs.map(fine) }) };
    data = next;
    if (!shown.some(([id]) => id === card)) card = shown[0][0];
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
      if (data && !data.phone && !data.devices.length) { tab = 'pc'; card = 'connection'; }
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
    if (seek || to === 'layout') { tab = 'panel'; sheet = ''; } else goTo(to as Place);
  }

  let seek = $state<'' | 'lyrics'>('');
  /** To an option, wherever it is; `key` is its name there, to point at it. */
  async function goTo(to: Place, key?: Key, how: typeof sheetHow = '') {
    sheet = ''; sheetHow = how; said = '';
    if (shown.some(([id]) => id === to)) { tab = 'pc'; card = to as Card; }
    else if (to === 'pages' || to === 'theme' || to === 'add') { tab = 'panel'; await tick(); spot = to; }
    else if ((sheets as readonly string[]).includes(to)) { if (to !== 'profiles') tab = 'panel'; await tick(); sheet = to as Sheet; }
    if (!key) return;
    const name = t(key);
    // What it shows may take a moment to come.
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 60));
      const at = [...document.querySelectorAll<HTMLElement>(`${sheet ? '.back' : '.app'} :is(b, h2, button, label, span)`)].filter((x) => x.textContent?.trim() === name && !x.closest('[data-finder], .dots')).at(-1);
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
  const found = $derived(find(asked, t, (p) => !data?.phone || !['connection', 'devices', 'notices'].includes(p), widgets));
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
  const nameOf = (id: Sheet): Key => ({ calendar: 'calendar', market: 'market', ai: 'ai', buttons: 'buttons', themes: 'themes', autoPages: 'autoPages', profiles: 'profiles', city: 'city', fans: 'spTeams', design: 'designWho' } as const)[id];

  /** Whose pages the editor shows: '' for everyone's, or a device's id. */
  let design = $state('');
  function pickDesign(id: string) {
    if (id !== design) design = id;
  }
  async function setDesign(id: string, pages: AdminState['pages'] | null) {
    if (pages === null && !(await sure(t, t('designBackAsk')))) return;
    try { await change('PUT', `/api/admin/pages?device=${encodeURIComponent(id)}`, pages); } catch { error = 'saveFailed'; }
  }
  async function putDesign(d: Design, pages: Page[] | null) {
    try { await change('PUT', `/api/admin/pages?device=${encodeURIComponent(d.id)}`, pages); } catch { error = 'saveFailed'; }
  }
  /** Every page there is, in any design: buttons and rules can go to one that only some PCs have. */
  const everyPage = $derived([...new Map([...(data?.designs ?? []).flatMap((d) => d.pages ?? []), ...(data?.pages ?? [])].map((p) => [p.id, p])).values()]);
  async function deviceTheme(id: string, theme: string) {
    try { await change('PATCH', `/api/admin/devices/${encodeURIComponent(id)}`, { theme }); } catch { error = 'saveFailed'; }
  }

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
  const targetName = $derived(data?.devices.find((d) => d.id === design)?.name ?? data?.designs?.find((d) => d.id === design)?.name ?? (design in systemName ? systemName[design as keyof typeof systemName] : t('designAll')));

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

{#snippet design_(data: AdminState, s: Settings)}
  {@const target = data.devices.find((d) => d.id === design)}
  {@const kept = data.designs?.find((d) => d.id === design)}
        {#if data.designs}<DesignPicker {data} design={kept?.id ?? ''} {t} shape={shapeOf('phone', false, data.screen?.cells)} pick={pickDesign} put={putDesign} go={sheet === 'design' ? () => (sheet = '') : undefined} />{:else}
        <div class="designs">
          <span class="muted">{t('designFor')}</span>
          <button aria-pressed={!target} onclick={() => pickDesign('')}><Users size={17} />{t('designAll')}</button>
          {#each data.devices as d (d.id)}
            <button aria-pressed={design === d.id} onclick={() => pickDesign(d.id)}>{#if /tablet|ipad/i.test(d.name)}<Tablet size={17} />{:else}<Phone size={17} />{/if}{d.name}{#if d.pages}<i class="own" title={t('designOwnMark')}></i>{/if}</button>
          {/each}
        </div>
        {#if target}
          <div class="card design-bar">
            {#if target.pages}
              <span>{t('designOwn', { name: target.name })}</span>
              <button onclick={() => setDesign(target.id, null)}>{t('designBack')}</button>
            {:else}
              <span>{t('designUsesAll', { name: target.name })}</span>
              <span class="inline">
                <button class="primary" onclick={() => setDesign(target.id, data!.pages)}>{t('designCreate')}</button>
                {#each data.devices.filter((x) => x.pages && x.id !== target.id) as x (x.id)}<button onclick={() => setDesign(target.id, x.pages)}>{t('designCopy', { name: x.name })}</button>{/each}
              </span>
            {/if}
            <label class="inline">{t('designTheme')}
              <select value={target.theme} onchange={(e) => deviceTheme(target.id, e.currentTarget.value)}>
                <option value="">{t('designThemeAll')}</option>
                {#each shownThemes(s) as id (id)}<option value={id}>{nameOfTheme(id, s, t)}</option>{/each}
              </select>
            </label>
          </div>
        {/if}
        {/if}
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
  {:else if id === 'notices'}<NoticeSettings {s} {t} {set} phone={!!data.phone} />
  {:else if id === 'alerts'}<AlertSettings {s} {t} {set} />
  {:else if id === 'profiles'}<ProfileSettings {s} pages={everyPage} {t} />
  {:else if id === 'calendar'}<CalendarSettings cal={data.calendar} feeds={data.feeds} {t} {now} change={calChange} />
  {:else if id === 'market'}<MarketSettings {s} {t} {set} />
  {:else if id === 'ai'}<AiSettings ai={data.ai} {t} {change} phone={!!data.phone} /><AlertSettings {s} {t} {set} claude />
  {:else if id === 'buttons'}<ButtonEditor control={data.control} system={data.system} all={!!data.phone} lang={s.lang} {t} save={saveControl} pages={everyPage.map((p) => ({ id: p.id, name: pageName(p, t) || p.id }))} themes={s.themes.map((x) => ({ id: x.id, name: x.name }))} />
  {:else if id === 'autoPages'}<AutoPages {s} pages={everyPage} {t} {set} />
  {:else if id === 'city'}<div class="card">{@render cityRow(s)}</div>
  {:else if id === 'design'}{@render design_(data, s)}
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
  {:else}
        <div class="card">
          {@render choice('language', s.lang, [['es', 'Español'], ['en', 'English']], (lang) => set({ lang }))}
          {@render cityRow(s)}
          {#if data.autostart !== null}{@render toggle('autostart', 'autostartHelp', data.autostart, async (on) => { try { await change('POST', '/api/admin/autostart', { on }); } catch { error = 'saveFailed'; } })}{/if}
          {@render choice('units', s.units, [['C', '°C'], ['F', '°F']], (units) => set({ units }))}
          <label class="row"><span><b>{t('restScreen')}</b><small>{t('restHelp')}</small></span><select value={s.rest} onchange={(e) => set({ rest: Number(e.currentTarget.value) })}>{#each restMinutes as n (n)}<option value={n}>{n ? t('restAfter', { n: String(n) }) : t('restNever')}</option>{/each}</select></label>
          {@render toggle('vibrateSetting', 'vibrateHelp', s.vibrate, (vibrate) => set({ vibrate }))}
          {@render toggle('updatesSetting', 'updatesHelp', s.updates, (updates) => set({ updates }))}
          {@render toggle('allowKill', 'allowKillHelp', s.allowKill, (allowKill) => set({ allowKill }))}
          {@render toggle('pingSetting', 'pingHelp', s.ping, (ping) => set({ ping }))}
        </div>
        <UpdateRow {t} lang={s.lang} phone={!!data.phone} />
        <BackupCard {t} done={refresh} />
  {/if}
{/snippet}

{#if data}
  {@const s = data.settings}
  {@const c = data.connection}
  <div class="app">
    <header>
      <h1><Gauge size={22} color="var(--accent)" /><span class="name">Phone Deck</span></h1>
      <div class="two" role="tablist">
        <button role="tab" aria-selected={tab === 'panel'} onclick={() => (tab = 'panel')}><Phone size={18} />{t('myPanel')}</button>
        <button role="tab" aria-selected={tab === 'pc'} onclick={() => (tab = 'pc')}><Desktop size={18} />{t('myPc')}</button>
      </div>
      <div class="finder" data-finder>
        <Lens size={17} /><input bind:this={finder} type="search" maxlength="60" placeholder={t('findSetting')} aria-label={t('findSetting')} title="Ctrl+K" bind:value={asked} oninput={() => (at = 0)} onkeydown={findKey} onblur={() => setTimeout(() => (asked = ''), 200)} />
        {#if asked.trim()}<div class="found" role="listbox">
          {#each found as f, i (f.name + f.to)}<button role="option" aria-selected={i === at} onpointerdown={(e) => { e.preventDefault(); void take(f); }}><b>{f.name}</b><small>{f.widget ? t('addWidget') : shown.some(([id]) => id === f.to) ? `${t('myPc')} · ${t(f.to as Key)}` : t('myPanel')}</small></button>
          {:else}<p class="muted">{t('findNone')}</p>{/each}
        </div>{/if}
      </div>
      <span class="state" role="status">{#if working || unsaved}{t('savingNow')}{:else if touched && !error}<Check size={16} />{t('savedNow')}{/if}</span>
      <button class="round" aria-label={t('undo')} title="{t('undo')} (Ctrl+Z)" disabled={!steps.past.length} onclick={steps.undo}><Undo size={19} /></button>
      <button class="round" aria-label={t('redo')} title="{t('redo')} (Ctrl+Y)" disabled={!steps.ahead.length} onclick={steps.redo}><Redo size={19} /></button>
    </header>
    {#if data.phone}<p class="phone" role="note"><Phone size={18} />{t('phoneKept', { name: data.phone })}</p>{/if}
    {#if error}<p class="error" role="alert">{t(error)}</p>{/if}

    {#if tab === 'panel'}
      {@const target = data.devices.find((d) => d.id === design)}
      {@const kept = data.designs?.find((d) => d.id === design)}
      {@const own = kept ?? target}
      {#snippet who()}{#if data?.designs || data?.devices.length}<button class="who" title={t('designWho')} onclick={() => { sheetHow = ''; sheet = 'design'; }}><Users size={17} /><span>{t('designFor')} <b>{targetName}</b></span><Down size={16} /></button>{:else}<span></span>{/if}{/snippet}
      {#if own && !own.pages}
        <div class="alone">{@render design_(data, s)}</div>
      {:else}
        {#key own?.id ?? ''}
          <LayoutEditor {seek} {steps} bind:spot look={lookFor} start={atPage} onseek={() => (seek = '')} onpage={(id) => { atPage = id; keepPlace(); }} lead={who}
            screens={data.screen ? [data.screen] : [...data.devices].filter((d) => d.screen && (target ? d.id === target.id : !d.pages)).sort((a, b) => Number(b.online) - Number(a.online) || b.lastSeen - a.lastSeen).map((d) => d.screen!)}
            saved={own?.pages ?? data.pages} device={own?.id ?? ''} groups={choices} online={data.devices.filter((d) => d.online).length} lang={s.lang} {t} save={savePages} bind:dirty={unsaved}>
            {#snippet about(type)}{@const list = aboutOf[type] ?? []}{#if list.length}<span class="links">{#each list as [key, to, Icon] (key)}<button data-about={to} onclick={() => goTo(to, key === 'cal_add' ? key : undefined)}><Icon size={17} />{t(key)}</button>{/each}</span>{/if}{/snippet}
            {#snippet dress()}
              <button class="go" onclick={() => goTo('themes')}><Palette size={17} />{t('allThemes')}</button>
              <button onclick={() => goTo('themes', undefined, 'new')}><Plus size={17} />{t('th_create')}</button>
              {#if !s.themes.some((x) => x.id === s.theme)}
                <span class="set"><span>{t('corners')}</span>{#each ['round', 'square'] as const as v (v)}<button aria-pressed={s.corners === v} onclick={() => set({ corners: v })}>{t(v)}</button>{/each}</span>
                <span class="set"><span>{t('textSize')}</span>{#each ['normal', 'large'] as const as v (v)}<button aria-pressed={s.textSize === v} onclick={() => set({ textSize: v })}>{t(v)}</button>{/each}</span>
                <span class="set"><span>{t('accent')}</span><button class="dot auto" aria-label={t('accentDefault')} title={t('accentDefault')} aria-pressed={s.accent === ''} onclick={() => set({ accent: '' })}>A</button>{#each accents as a (a)}<button class="dot" aria-label={a} aria-pressed={s.accent === a} style:background={a} onclick={() => set({ accent: a })}></button>{/each}</span>
              {/if}
            {/snippet}
            {#snippet whole()}<button onclick={() => goTo('autoPages')}><Switch size={17} />{t('autoPages')}</button>{/snippet}
          </LayoutEditor>
        {/key}
      {/if}
      <p class="under">{t(data.devices.some((d) => d.online) || data.phone ? 'liveAlways' : 'liveNobody')} <a href="/panel" target="_blank">{t('preview')}</a></p>
    {:else}
      <nav use:sideways={card}>
        {#each shown as [id, Icon] (id)}<button aria-current={card === id ? 'page' : undefined} onclick={() => (card = id)}><Icon size={20} />{t(id)}</button>{/each}
      </nav>
      <main>{@render body(card, data, s, c)}</main>
      <p class="under"><i></i>{t('running')} · v{data.version}</p>
    {/if}
  </div>
  {#if sheet === 'fans'}<FansSheet fans={s.fans} lang={s.lang} {t} save={(fans) => set({ fans })} say={() => {}} onclose={() => (sheet = '')} />
  {:else if sheet}
    <Popup title={t(nameOf(sheet))} closeLabel={t('close')} wide huge={sheet === 'buttons' || sheet === 'ai' || sheet === 'themes' || sheet === 'design'} onclose={() => (sheet = '')}>
      <div class="sheet" class:plain={sheet === 'design'}>{@render body(sheet, data, s, c)}</div>
    </Popup>
  {/if}
{:else if error}<p class="error" style="padding: 24px">{t(error)}</p>{/if}

<style>
  .app { max-width: 96rem; margin: 0 auto; padding: 14px 20px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  header { display: flex; align-items: center; gap: 12px; }
  h1 { font-size: 1.1rem; font-weight: 500; display: flex; align-items: center; gap: 8px; white-space: nowrap; }
  .two { display: flex; gap: 4px; padding: 4px; border-radius: var(--pill); background: var(--card); border: 1px solid var(--line); }
  .two button { display: flex; align-items: center; gap: 7px; border: 0; background: none; border-radius: var(--pill); padding: 8px 18px; color: var(--muted); white-space: nowrap; }
  .two [aria-selected='true'] { background: var(--accent); color: var(--on-accent); }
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
  .who { display: flex; align-items: center; gap: 8px; min-width: 0; background: var(--card); }
  .who span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .who b { color: var(--text); }
  .links, .set { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
  .links { flex-basis: 100%; border-top: 1px solid var(--line); padding-top: 9px; }
  .links button { color: var(--accent); }
  .set > span { color: var(--muted); font-size: .88rem; margin-left: 6px; }
  .set button:not(.dot) { padding: 6px 11px; font-size: .88rem; }
  .auto { font-size: .75rem; }
  .alone { width: 100%; max-width: 60rem; margin: 4vh auto 0; }
  .under { text-align: center; color: var(--muted); font-size: .88rem; }
  .under i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--ok); margin-right: 6px; }
  a { color: var(--accent); }
  nav { display: flex; justify-content: center; gap: 8px; }
  nav button { display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 0 1 9rem; padding: 12px 10px; background: var(--card); color: var(--muted); white-space: nowrap; }
  nav [aria-current] { border-color: var(--accent); color: var(--text); }
  nav [aria-current] :global(svg) { color: var(--accent); }
  main { display: flex; flex-direction: column; gap: 14px; min-width: 0; width: 100%; max-width: 60rem; margin: 0 auto; }
  .sheet { display: flex; flex-direction: column; gap: 14px; padding: 2px; }
  .sheet > :global(.card:only-child), .sheet.plain > :global(.card) { border: 0; padding: 6px 2px; background: none; }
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
  .phone { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; padding: 10px 14px; border-radius: calc(10px * var(--round)); background: color-mix(in srgb, var(--accent) 14%, transparent); font-size: .9rem; }
  .cities { display: flex; flex-direction: column; gap: 6px; }
  .cities button { text-align: left; }
  @media (max-width: 900px) {
    .app { padding: 10px 12px; }
    header { flex-wrap: wrap; gap: 8px; }
    .name, .state { display: none; }
    .finder { order: 5; flex-basis: 100%; max-width: none; }
    .two { flex: 1; } .two button { flex: 1; justify-content: center; padding: 8px 10px; }
    nav { justify-content: flex-start; overflow-x: auto; scrollbar-width: none; }
    nav button { flex: none; min-width: 6.4rem; }
    .row { flex-wrap: wrap; }
    label.row { flex-wrap: nowrap; }
  }
  .designs { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
  .designs button { display: flex; align-items: center; gap: 6px; }
  .designs button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .own { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
  .design-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
</style>

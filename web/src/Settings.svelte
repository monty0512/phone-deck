<script lang="ts">
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import ChartLine from '@tabler/icons-svelte/icons/chart-line';
  import AlertIcon from '@tabler/icons-svelte/icons/alert-triangle';
  import Switch from '@tabler/icons-svelte/icons/switch-horizontal';
  import AlertSettings from './AlertSettings.svelte';
  import AutoPages from './AutoPages.svelte';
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
  import { onMount } from 'svelte';
  import { groupsOf, systems } from '../../shared/systems.ts';
  import { systemName } from './systems.ts';
  import { restMinutes } from '../../shared/types.ts';
  import { nameOfTheme, shownThemes } from './themes.ts';
  import type { AdminState, Connection, Control, Design, PairInfo, Settings } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import AiSettings from './AiSettings.svelte';
  import ButtonEditor from './ButtonEditor.svelte';
  import './forms.css';
  import LayoutEditor from './LayoutEditor.svelte';
  import CalendarSettings from './CalendarSettings.svelte';
  import MarketSettings from './MarketSettings.svelte';
  import { pageName } from './layout.ts';
  import { finePages, type Page } from '../../shared/layout.ts';
  import NoticeSettings from './NoticeSettings.svelte';
  import DesignPicker from './DesignPicker.svelte';
  import ProfileSettings from './ProfileSettings.svelte';
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import ThemeEditor from './ThemeEditor.svelte';
  import { translator, type Key } from './i18n.ts';
  import { sideways } from './sideways.ts';
  import { applyTheme } from './theme.ts';

  type City = NonNullable<Settings['city']>;
  const sections = [['connection', Wifi], ['devices', Devices], ['layout', Dashboard], ['buttons', Grid], ['profiles', Bolt], ['ai', Sparkles], ['calendar', CalendarIcon], ['market', ChartLine], ['notices', Bell], ['alerts', AlertIcon], ['autoPages', Switch], ['themes', Palette], ['general', Gear]] as const;
  const accents = ['#5b8cff', '#3ecf8e', '#f5a524', '#ff5d8a', '#a78bfa'];

  let data = $state.raw<AdminState | null>(null);
  let section = $state<(typeof sections)[number][0]>('connection');
  /** Kept on a phone: pairing, devices and what only an installed Phone Deck does are left out. */
  const onPhone = ['layout', 'buttons', 'profiles', 'ai', 'calendar', 'market', 'alerts', 'autoPages', 'themes', 'general'];
  const shown = $derived(data?.phone ? sections.filter(([id]) => onPhone.includes(id)) : sections);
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
    if (next.phone && !onPhone.includes(section)) section = 'layout';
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
    changes++;
    update(await api<AdminState>(method, path, body));
    error = '';
  }

  onMount(() => {
    void refresh().then(() => { port = String(data?.connection.port ?? ''); arrive(); });
    addEventListener('hashchange', arrive);
    const clock = setInterval(() => { now = Date.now(); }, 1000);
    const poll = setInterval(() => { if (!document.hidden) void refresh(); }, 2000);
    return () => { removeEventListener('hashchange', arrive); clearInterval(clock); clearInterval(poll); };
  });

  async function set(patch: Partial<Settings>) {
    try { await change('PATCH', '/api/admin/settings', patch); } catch { error = 'saveFailed'; }
  }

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
    const to = seek ? 'layout' : shown.find(([id]) => id === location.hash.slice(1))?.[0];
    if (to) { go(to); history.replaceState(null, '', location.pathname + location.search); }
  }

  let seek = $state<'' | 'lyrics'>('');
  function go(next: typeof section) {
    if (next === section || (unsaved && !confirm(t('discardAsk')))) return;
    unsaved = false;
    if (next !== 'layout') seek = '';
    section = next;
  }

  /** Whose pages the editor shows: '' for everyone's, or a device's id. */
  let design = $state('');
  function pickDesign(id: string) {
    if (id === design || (unsaved && !confirm(t('discardAsk')))) return;
    unsaved = false;
    design = id;
  }
  async function setDesign(id: string, pages: AdminState['pages'] | null) {
    if (pages === null && !confirm(t('designBackAsk'))) return;
    try { await change('PUT', `/api/admin/pages?device=${encodeURIComponent(id)}`, pages); unsaved = false; } catch { error = 'saveFailed'; }
  }
  async function putDesign(d: Design, pages: Page[] | null) {
    try { await change('PUT', `/api/admin/pages?device=${encodeURIComponent(d.id)}`, pages); unsaved = false; } catch { error = 'saveFailed'; }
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
  const saveControl = (next: Control) => change('PUT', '/api/admin/control', next);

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
    if (!confirm(t('revokeAsk', { name }))) return;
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

{#snippet toggle(label: Key, help: Key, on: boolean, save: (v: boolean) => void)}
  <label class="row"><span><b>{t(label)}</b><small>{t(help)}</small></span><input type="checkbox" role="switch" checked={on} onchange={(e) => save(e.currentTarget.checked)} /></label>
{/snippet}

{#snippet choice(label: Key, value: string, options: [string, string][], save: (v: any) => void)}
  <label class="row"><b>{t(label)}</b><select {value} onchange={(e) => save(e.currentTarget.value)}>{#each options as [v, text]}<option value={v}>{text}</option>{/each}</select></label>
{/snippet}

{#if data}
  {@const s = data.settings}
  {@const c = data.connection}
  <div class="app" class:wide={section === 'layout'}>
    <header>
      <h1><Gauge size={22} color="var(--accent)" />Phone Deck <span>· {t('settings')}</span></h1>
      <span class="muted"><i></i>{t('running')} · v{data.version}</span>
      <a href="/panel" target="_blank">{t('preview')}</a>
    </header>
    <nav use:sideways={section}>
      {#each shown as [id, Icon]}
        <button aria-current={section === id ? 'page' : undefined} onclick={() => go(id)}><Icon size={18} />{t(id)}</button>
      {/each}
    </nav>
    <main>
      {#if data.phone}<p class="phone" role="note"><Phone size={18} />{t('phoneKept', { name: data.phone })}</p>{/if}
      {#if error}<p class="error" role="alert">{t(error)}</p>{/if}

      {#if section === 'connection'}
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
      {:else if section === 'devices'}
        <div class="card">
          {#each data.devices as d (d.id)}
            <div class="row">
              <span><b>{d.name} · {d.browser}</b><small>{d.via === 'tailscale' ? 'Tailscale' : d.via === 'wifi' ? 'Wi-Fi' : 'Local'} · {d.online ? t('connectedNow') : t('lastSeen', { t: new Date(d.lastSeen).toLocaleString(s.lang, { dateStyle: 'medium', timeStyle: 'short' }) })}</small></span>
              <button class="danger" onclick={() => revoke(d.id, d.name)}>{t('revoke')}</button>
            </div>
          {:else}<p class="muted">{t('noDevices')}</p>{/each}
        </div>
        {#if data.devices.length}<p class="muted">{t('revokeHelp')}</p>{/if}
      {:else if section === 'layout'}
        {@const target = data.devices.find((d) => d.id === design)}
        {@const kept = data.designs?.find((d) => d.id === design)}
        {#if data.designs}<DesignPicker {data} design={kept?.id ?? ''} {t} pick={pickDesign} put={putDesign} />{:else}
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
        {#if !(kept ?? target) || (kept ?? target)?.pages}
          {@const whose = (kept ?? target)?.id ?? ''}
          {#key whose}
            <LayoutEditor {seek} screens={data.screen ? [data.screen] : [...data.devices].filter((d) => d.screen && (target ? d.id === target.id : !d.pages)).sort((a, b) => Number(b.online) - Number(a.online) || b.lastSeen - a.lastSeen).map((d) => d.screen!)} saved={(kept ?? target)?.pages ?? data.pages} device={whose} groups={choices} online={data.designs ? data.designs.filter((d) => d.shows === whose).length : data.devices.filter((d) => d.online && (target ? d.id === target.id : !d.pages)).length} lang={data.settings.lang} {t}
              save={(pages) => change('PUT', `/api/admin/pages${whose ? `?device=${encodeURIComponent(whose)}` : ''}`, pages)} bind:dirty={unsaved} />
          {/key}
        {/if}
      {:else if section === 'buttons'}
        <ButtonEditor control={data.control} system={data.system} all={!!data.phone} lang={s.lang} {t} save={saveControl} pages={everyPage.map((p) => ({ id: p.id, name: pageName(p, t) || p.id }))} themes={s.themes.map((x) => ({ id: x.id, name: x.name }))} />
      {:else if section === 'profiles'}
        <ProfileSettings {s} pages={everyPage} {t} />
      {:else if section === 'ai'}
        <AiSettings ai={data.ai} {t} {change} phone={!!data.phone} />
        <AlertSettings {s} {t} {set} claude />
      {:else if section === 'market'}
        <MarketSettings {s} {t} {set} />
      {:else if section === 'notices'}
        <NoticeSettings {s} {t} {set} phone={!!data.phone} />
      {:else if section === 'alerts'}
        <AlertSettings {s} {t} {set} />
      {:else if section === 'autoPages'}
        <AutoPages {s} pages={everyPage} {t} {set} />
      {:else if section === 'calendar'}
        <CalendarSettings cal={data.calendar} feeds={data.feeds} {t} {now} {change} />
      {:else if section === 'themes'}
        <ThemeEditor {s} {t} {set} />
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
          {#if data.autostart !== null}{@render toggle('autostart', 'autostartHelp', data.autostart, async (on) => { try { await change('POST', '/api/admin/autostart', { on }); } catch { error = 'saveFailed'; } })}{/if}
          {@render choice('units', s.units, [['C', '°C'], ['F', '°F']], (units) => set({ units }))}
          <label class="row"><span><b>{t('restScreen')}</b><small>{t('restHelp')}</small></span><select value={s.rest} onchange={(e) => set({ rest: Number(e.currentTarget.value) })}>{#each restMinutes as n (n)}<option value={n}>{n ? t('restAfter', { n: String(n) }) : t('restNever')}</option>{/each}</select></label>
          {@render toggle('vibrateSetting', 'vibrateHelp', s.vibrate, (vibrate) => set({ vibrate }))}
          {@render toggle('updatesSetting', 'updatesHelp', s.updates, (updates) => set({ updates }))}
          {@render toggle('allowKill', 'allowKillHelp', s.allowKill, (allowKill) => set({ allowKill }))}
          {@render toggle('pingSetting', 'pingHelp', s.ping, (ping) => set({ ping }))}
        </div>
        <BackupCard {t} done={refresh} />
      {/if}
    </main>
  </div>
{:else if error}<p class="error" style="padding: 24px">{t(error)}</p>{/if}

<style>
  .app { max-width: 96rem; margin: 0 auto; padding: 20px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
  header { grid-column: 1 / -1; display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
  h1 { font-size: 1.2rem; font-weight: 500; display: flex; align-items: center; gap: 8px; flex: 1; white-space: nowrap; }
  h1 span { color: var(--muted); font-weight: 400; }
  header i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--ok); margin-right: 6px; }
  a { color: var(--accent); }
  nav { display: flex; flex-wrap: wrap; gap: 4px; }
  nav button { display: flex; align-items: center; gap: 7px; background: none; border: 1px solid transparent; padding: 9px 9px; white-space: nowrap; color: var(--muted); text-align: left; }
  nav [aria-current] { background: var(--card); border-color: var(--line); color: var(--text); }
  main { display: flex; flex-direction: column; gap: 14px; min-width: 0; width: 100%; max-width: 60rem; margin: 0 auto; }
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
  .wide main { max-width: none; }
  @media (max-width: 640px) {
    .app { padding: 14px; }
    nav button { flex: none; }
    nav { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
    nav button { flex: none; }
    .row { flex-wrap: wrap; }
    label.row { flex-wrap: nowrap; }
  }
  .designs { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
  .designs button { display: flex; align-items: center; gap: 6px; }
  .designs button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .own { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
  .design-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
</style>

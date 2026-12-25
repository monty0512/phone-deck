<script lang="ts">
  import Bell from '@tabler/icons-svelte/icons/shield-question';
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import Camera from '@tabler/icons-svelte/icons/camera';
  import Claude from '@tabler/icons-svelte/icons/sparkles';
  import ClockIcon from '@tabler/icons-svelte/icons/clock';
  import Cloud from '@tabler/icons-svelte/icons/cloud';
  import Cpu from '@tabler/icons-svelte/icons/cpu';
  import Fog from '@tabler/icons-svelte/icons/cloud-fog';
  import Rain from '@tabler/icons-svelte/icons/cloud-rain';
  import Snow from '@tabler/icons-svelte/icons/cloud-snow';
  import Storm from '@tabler/icons-svelte/icons/cloud-storm';
  import Sun from '@tabler/icons-svelte/icons/sun';
  import Bright from '@tabler/icons-svelte/icons/brightness-half';
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import Gauge from '@tabler/icons-svelte/icons/gauge';
  import Github from '@tabler/icons-svelte/icons/brand-github';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import Headphones from '@tabler/icons-svelte/icons/headphones';
  import Heartbeat from '@tabler/icons-svelte/icons/heartbeat';
  import Home from '@tabler/icons-svelte/icons/home';
  import Lock from '@tabler/icons-svelte/icons/lock';
  import Memory from '@tabler/icons-svelte/icons/database';
  import Mic from '@tabler/icons-svelte/icons/microphone';
  import MicOff from '@tabler/icons-svelte/icons/microphone-off';
  import Music from '@tabler/icons-svelte/icons/music';
  import Network from '@tabler/icons-svelte/icons/network';
  import Next from '@tabler/icons-svelte/icons/player-skip-forward-filled';
  import Package from '@tabler/icons-svelte/icons/package';
  import Pause from '@tabler/icons-svelte/icons/player-pause-filled';
  import Phone from '@tabler/icons-svelte/icons/phone';
  import Ping from '@tabler/icons-svelte/icons/activity';
  import Play from '@tabler/icons-svelte/icons/player-play-filled';
  import PowerClock from '@tabler/icons-svelte/icons/clock-stop';
  import Record from '@tabler/icons-svelte/icons/player-record';
  import Server from '@tabler/icons-svelte/icons/server';
  import Speaker from '@tabler/icons-svelte/icons/device-speaker';
  import Stop from '@tabler/icons-svelte/icons/player-stop';
  import Temp from '@tabler/icons-svelte/icons/temperature';
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import VolumeOn from '@tabler/icons-svelte/icons/volume';
  import VolumeOff from '@tabler/icons-svelte/icons/volume-off';
  import Timer from '@tabler/icons-svelte/icons/clock-play';
  import { onMount } from 'svelte';
  import type { Clipboard, PcView, ScreenInfo } from '../../shared/desk.ts';
  import type { Placed } from '../../shared/layout.ts';
  import type { Parcel } from '../../shared/packages.ts';
  import type { AiUsageRow, Proc, SpeedState, Tasks, Volume } from '../../shared/types.ts';
  import { api } from './api.ts';
  import WeatherScene from './WeatherScene.svelte';
  import FullView from './FullView.svelte';
  import { sky, type T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import type { Live } from './live.svelte.ts';
  import { nextEvents } from './meeting.ts';
  import { minis } from './minis.ts';
  import { widgetName } from './library.ts';
  import { loadSection, readNews, type Item } from './newsfeed.ts';
  import { ofWidget } from './pageicons.ts';
  import Visualizer from './Visualizer.svelte';
  import type { Market } from '../../shared/market.ts';
  import { every, fetchJson } from './net.ts';
  import { pomodoro } from './pomodoro.svelte.ts';
  import { chosenServices, healthOf } from './services.ts';
  import { tap } from './signal.ts';
  import { longPress } from './sortable.ts';
  import { chosenLeagues } from './sports.ts';
  import { agenda, chief, matches } from './matches.svelte.ts';

  /** A widget in one or two cells: one thing to see or to press. A tap does it, or opens the whole widget; holding it always opens it. */
  interface Props {
    w: Placed; cols: number; rows: number; live: Live; t: T; now: number; armed: string; /** Another thing to do when pressed. */ press?: () => void; busy?: boolean;
    sure: (key: string) => boolean; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; onkill: (p: Proc) => void;
  }
  let { w, cols, rows, live, t, now, armed, press, busy = false, sure, act, say, onkill }: Props = $props();

  interface Face { icon: typeof Lock; name: string; value?: string; /** 0 to 100. */ bar?: number; tone?: 'ok' | 'warn' | 'bad'; /** It stands out: something is on. */ on?: boolean; do?: () => void }
  const s = $derived(live.snap!), lang = $derived(live.settings!.lang);
  let open = $state(false);

  // ---- What does not come with the PC's readings ----
  let parcels = $state.raw<Parcel[]>([]), speed = $state.raw<SpeedState | null>(null), troubled = $state<number | null>(null), screens = $state.raw<ScreenInfo[]>([]);
  let news = $state.raw<Item[]>([]), quote = $state.raw<Market['quotes'][number] | null>(null), many = $state<number | null>(null);
  $effect(() => {
    const { type, source, text } = w;
    if (type === 'parcels') return every(async () => { parcels = await api<Parcel[]>('GET', '/api/parcels'); }, () => 60_000);
    if (type === 'speed') return every(async () => { speed = await api<SpeedState | null>('GET', '/api/speed'); }, () => 60_000);
    if (type === 'screens') return every(async () => { screens = (await api<{ list: ScreenInfo[] | null }>('GET', '/api/screens')).list ?? []; }, () => 30_000);
    if (type === 'status') return every(async () => { troubled = (await Promise.all(chosenServices(source).map(healthOf))).filter((h) => h === 'major' || h === 'minor').length; }, () => 3 * 60_000);
    if (type === 'news') { const c = readNews(w), mine = text.split(/\s+/).filter((x) => /^https:\/\//.test(x)).slice(0, 8); return every(async () => { news = await loadSection(c.sections[0] ?? 'top', lang, mine, c.off); }, () => 10 * 60_000); }
    if (type === 'market') return every(async () => { quote = (await api<Market>('GET', '/api/market')).quotes[0] ?? null; }, () => 60_000);
    if (type === 'windows' || type === 'tasks') return every(async () => { const { apps } = await api<Tasks>('GET', '/api/tasks'); many = type === 'tasks' ? apps.length : apps.reduce((n, a) => n + Math.max(1, a.windows), 0); }, () => 15_000);
    if (type === 'clipboard') return every(async () => { many = (await api<Clipboard>('GET', '/api/clipboard')).items.length; }, () => 10_000);
    if (type === 'games') return every(async () => { many = (await api<{ list: unknown[] | null }>('GET', '/api/games')).list?.length ?? null; }, () => 5 * 60_000);
    if (type === 'computers') return every(async () => { many = (await api<{ list: PcView[] }>('GET', '/api/pcs')).list.length; }, () => 10_000);
    if (type === 'usage') return every(async () => {
      const { rows } = await api<{ rows?: AiUsageRow[] }>('GET', '/api/ai/history'), d = new Date(), today = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
      if (rows) many = rows.filter((x) => x.day === today).reduce((n, x) => n + x.tokens, 0);
    }, () => (many === null ? 3000 : 5 * 60_000));
    if (type === 'sports' && !live.settings?.fans?.length) return matches.show(chosenLeagues(source).map((l) => l.id));
  });
  $effect(() => { if (w.type === 'pomodoro') pomodoro.tick(now); });
  onMount(() => { if (w.type !== 'pomodoro') return; const begin = () => pomodoro.begin(); addEventListener('pomodoro', begin); return () => removeEventListener('pomodoro', begin); });

  // ---- Something that slides: what the finger chose wins for a moment over an older reading ----
  let mine = $state<{ value?: number; muted?: boolean; until: number }>({ until: 0 });
  const fresh = $derived(mine.until > now);
  const volume = $derived<Volume | null>(s.audio?.master ? { volume: (fresh ? mine.value : undefined) ?? s.audio.master.volume, muted: (fresh ? mine.muted : undefined) ?? s.audio.master.muted } : null);
  const micMuted = $derived((fresh ? mine.muted : undefined) ?? s.levels?.micMuted ?? s.audio?.mic?.muted ?? null);
  const screen = $derived(screens.find((x) => x.primary && x.brightness >= 0) ?? screens.find((x) => x.brightness >= 0));
  const light = $derived((fresh ? mine.value : undefined) ?? screen?.brightness ?? null);
  const sound = $derived(w.type === 'volume' || w.type === 'mixer');
  const hold = (change: { value?: number; muted?: boolean }) => { mine = { ...(fresh ? mine : {}), ...change, until: Date.now() + 2500 }; };
  // One request at a time; while it travels only the newest value waits.
  let sending = false, next: number | null = null;
  async function slide(value: number) {
    next = value; hold({ value, ...(sound && volume?.muted && { muted: false }) });
    if (sending) return;
    sending = true;
    if (sound && s.audio?.master?.muted) await act('/api/audio', { target: 'master', muted: false });
    while (next !== null) { const v: number = next; next = null; await (sound ? act('/api/audio', { target: 'master', volume: v }) : act('/api/screens', { id: screen?.id, brightness: v })); }
    sending = false;
  }
  function mute() { if (!volume) return; const muted = !volume.muted; hold({ muted }); void act('/api/audio', { target: 'master', muted }); }
  async function mic() { if (micMuted === null) return; const muted = !micMuted; hold({ muted }); if ((await act('/api/audio', { target: 'mic', muted }))?.ok) say(t(muted ? 'micOff' : 'micOn')); }
  async function output() {
    const all = s.audio?.outputs ?? [];
    if (all.length > 2) { open = true; return; }
    const other = all.find((o) => !o.current);
    if (!other) { say(t('miniOne')); return; }
    if ((await act('/api/audio', { output: other.id }))?.ok) say(`✓ ${other.name}`);
  }
  async function simple(path: string, body: object, done: string) { const r = await act(path, body); if (r) say(r.ok ? `✓ ${done}` : t('actionFailed')); }

  // ---- The words ----
  const weatherIcons = { sun: Sun, cloud: Cloud, fog: Fog, rain: Rain, snow: Snow, storm: Storm };
  const pct = (n: number) => `${Math.round(n)}%`;
  const share = (d?: { used: number; total: number }) => (d?.total ? (d.used / d.total) * 100 : 0);
  const tone = (n: number, warn = 80, bad = 92): Face['tone'] => (n >= bad ? 'bad' : n >= warn ? 'warn' : undefined);
  const usage = (n: number | null | undefined): Partial<Face> => (n == null ? { value: '—' } : { value: pct(n), bar: n, tone: tone(n) });
  const two = (n: number) => String(n).padStart(2, '0');
  const span = (ms: number) => { const n = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(n / 3600); return h ? `${h}:${two(Math.floor(n / 60) % 60)}:${two(n % 60)}` : `${Math.floor(n / 60)}:${two(n % 60)}`; };
  /** Without "a. m.", which would not fit. */
  const hour = (at: number, hours: Placed['hours'] = '') => new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', hour12: hours ? hours === '12' : undefined }).formatToParts(at).filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
  const day = (options: Intl.DateTimeFormatOptions) => new Date(now).toLocaleDateString(lang, options).replaceAll('.', '');

  const quota = (list: { percent: number }[] | undefined): Partial<Face> => { const q = list?.length ? Math.max(...list.map((x) => x.percent)) : null; return { ...(q !== null && usage(q)), tone: q === null ? undefined : tone(q, 75, 90) }; };
  const count = (n: number | null) => (n ? n.toLocaleString(lang, { notation: n >= 1000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).replace(/\s/g, '') : undefined);
  const face = $derived.by((): Face => {
    const name = w.title || t(minis[w.type]!.name);
    switch (w.type) {
      case 'cpuChart': case 'cpu': return { icon: Cpu, name, ...usage(s.cpu.pct) };
      case 'gpuChart': case 'gpu': return { icon: Desktop, name, ...usage(s.gpu?.pct) };
      case 'memDetail': case 'mem': return { icon: Memory, name, ...usage(share(s.mem)) };
      case 'disks': case 'disk': { const d = s.disks.find((x) => x.name === w.source) ?? s.disks[0]; return { icon: Server, name: w.title || `${t('disk')} ${d?.name ?? ''}`.trim(), ...usage(d ? share(d) : null) }; }
      case 'temp': {
        const cpu = w.source === 'cpu' || (w.source !== 'gpu' && s.gpu?.temp == null), n = cpu ? s.cpu.temp : s.gpu?.temp;
        return { icon: Temp, name: w.title || t('miniTempOf', { of: cpu ? 'CPU' : 'GPU' }), value: n == null ? '—' : `${Math.round(n)}°`, bar: n ?? undefined, tone: n == null ? undefined : tone(n) };
      }
      case 'netChart': case 'net': { const down = s.net?.down ?? 0, mb = down >= 1048576, v = down / (mb ? 1048576 : 1024); return { icon: Network, name: `${name} ${mb ? 'MB/s' : 'KB/s'}`, value: s.net ? v.toLocaleString(lang, { maximumFractionDigits: v < 10 && mb ? 1 : 0 }) : '—' }; }
      case 'ping': return { icon: Ping, name: `${name} ms`, value: s.ping == null ? '—' : String(Math.round(s.ping)), tone: s.ping == null ? undefined : tone(s.ping, 80, 200) };
      case 'game': { const fps = s.fps?.value; return { icon: Gamepad, name: w.title || (s.game ? (fps == null ? s.game.name : 'FPS') : t('miniNoGame')), value: s.game && fps != null ? String(Math.round(fps)) : undefined, tone: fps == null || fps >= 30 ? undefined : 'warn', on: !!s.game && fps == null }; }
      case 'now': case 'clock': return { icon: ClockIcon, name: w.title || day({ weekday: 'short', day: 'numeric' }), value: hour(now, w.hours) };
      case 'calendar': return { icon: CalendarIcon, name: w.title || `${day({ weekday: 'short' })} · ${day({ month: 'short' })}`, value: String(new Date(now).getDate()) };
      case 'weather': { const f = s.weather; return { icon: weatherIcons[f ? sky(f.code, lang).icon : 'cloud'], name: w.title || (cols > 2 && f ? f.city : t('weather')), value: f ? `${Math.round(f.temp)}°` : '—' }; }
      case 'meeting': case 'glance': {
        const e = nextEvents(live.calendar?.events ?? [], now).find((x) => x.start > now - 10 * 60_000);
        if (!e) return { icon: CalendarIcon, name: w.title || t('miniNoEvent') };
        const m = Math.ceil((e.start - now) / 60_000), today = new Date(e.start).toDateString() === new Date(now).toDateString();
        return { icon: CalendarIcon, name: cols > 1 ? e.title || t('noTitle') : name, value: m <= 0 ? t('meetingNow') : m < 60 ? `${m} min` : today ? hour(e.start) : new Date(e.start).toLocaleDateString(lang, { weekday: 'short' }).replace('.', ''), tone: m <= 10 ? 'warn' : undefined };
      }
      case 'pomodoro': return { icon: pomodoro.going ? Pause : Timer, name: pomodoro.going ? t(pomodoro.mode) : name, value: pomodoro.clock(now), bar: pomodoro.going ? pomodoro.done(now) : undefined, on: pomodoro.going, do: () => pomodoro.toggle() };
      case 'timer': { const x = live.timer; return { icon: PowerClock, name: x ? t(`timer_${x.action}` as Parameters<T>[0]) : name, value: x ? (x.at ? span(x.at - now) : '♪') : undefined, on: !!x }; }
      case 'parcels': return { icon: Package, name: parcels.length === 1 && parcels[0].name ? parcels[0].name : parcels.length ? t('w_parcels') : name, value: parcels.length > 1 ? String(parcels.length) : undefined };
      case 'sports': {
        const fans = live.settings?.fans ?? [], m = chief(agenda(fans.length ? fans.map((f) => matches.of(f)) : chosenLeagues(w.source).map((l) => matches.board(l.id)?.list ?? [])), now);
        if (m?.title) return { icon: Ball, name: m.title, value: m.state === 'pre' ? hour(m.when) : undefined, on: m.state === 'in' };
        if (!m?.home || !m.away) return { icon: Ball, name };
        return { icon: Ball, name: `${m.home.short}-${m.away.short}`, value: m.state === 'pre' ? hour(m.when) : m.home.score ? `${m.home.score}-${m.away.score}` : undefined, on: m.state === 'in' };
      }
      case 'copilot': case 'codex': return { icon: ofWidget[w.type], name: w.title || widgetName(w.type, t), ...quota(live.ai?.[w.type]?.quotas) };
      case 'mixer': return { icon: volume?.muted ? VolumeOff : VolumeOn, name: w.title || t(volume?.muted ? 'muted' : 'volume'), value: volume && !volume.muted ? pct(volume.volume) : undefined, tone: volume?.muted ? 'bad' : undefined };
      case 'note': return { icon: ofWidget.note, name: w.title || w.text.split('\n').find((x) => x.trim())?.trim() || name };
      case 'machine': { const h = s.uptime / 3600; return { icon: Desktop, name: s.host || name, value: h >= 24 ? `${Math.floor(h / 24)} d` : h >= 1 ? `${Math.floor(h)} h` : `${Math.floor(h * 60)} min` }; }
      case 'procs': { const p = s.procs?.length ? s.procs.reduce((a, b) => (b.cpu > a.cpu ? b : a)) : null; return { icon: ofWidget.procs, name: p?.name ?? name, ...(p && usage(p.cpu)) }; }
      case 'market': return { icon: ofWidget.market, name: quote ? (cols > 2 ? quote.name : quote.symbol.replace(/[-=^].*$/, '') || quote.symbol) : name, value: quote ? `${quote.pct > 0 ? '+' : ''}${quote.pct.toLocaleString(lang, { maximumFractionDigits: 1 })}%` : undefined, tone: quote ? (quote.pct < 0 ? 'bad' : 'ok') : undefined };
      case 'buttons': { const g = live.groups.find((x) => x.id === w.source) ?? live.groups[0]; return { icon: ofWidget.buttons, name: w.title || g?.name || name }; }
      case 'notes': return { icon: ofWidget.notes, name, value: count(live.notes.filter((x) => !x.done).length) };
      case 'usage': return { icon: ofWidget.usage, name, value: count(many) };
      case 'games': return { icon: Gamepad, name: s.game?.name ?? name, value: s.game ? undefined : count(many), on: !!s.game };
      case 'windows': case 'tasks': case 'clipboard': case 'computers': return { icon: ofWidget[w.type], name, value: count(many) };
      case 'micMeter': return { icon: micMuted ? MicOff : Mic, name: t(micMuted ? 'muted' : 'mic'), tone: micMuted ? 'bad' : undefined, on: !!s.call };
      case 'chat': return { icon: ofWidget.chat, name: w.title || w.source || name };
      case 'news': return cols > 2 && news[0] ? { icon: ofWidget.news, name: news[0].title } : { icon: ofWidget.news, name, value: count(news.length) };
      case 'lyrics': return { icon: ofWidget.lyrics, name: s.media?.title || name };
      case 'vitals': { const [which, n] = ([['CPU', s.cpu.pct], ['GPU', s.gpu?.pct ?? 0], ['RAM', share(s.mem)]] as [string, number][]).reduce((a, b) => (b[1] > a[1] ? b : a)); return { icon: ofWidget.vitals, name: w.title || which, ...usage(n) }; }
      case 'claude': { const list = live.ai?.claude?.quotas ?? [], q = list.length ? list.reduce((a, b) => (b.percent > a.percent ? b : a)) : null; return { icon: Claude, name: w.title || (cols > 1 ? name : 'Claude'), ...(q && usage(q.percent)), tone: q ? tone(q.percent, 75, 90) : undefined }; }
      case 'agents': { const n = live.ai?.permissions.length ?? 0, going = live.ai?.sessions.filter((x) => x.state === 'working').length ?? 0; return { icon: Bell, name: n || !going ? name : t('ongoing'), value: n || going ? String(n || going) : undefined, on: n > 0 }; }
      case 'github': { const g = live.ai?.github; return { icon: Github, name: g?.failing ? t('failing') : g && !g.problem ? 'PR' : name, value: g && !g.problem ? String(g.failing || g.open) : undefined, tone: g?.failing ? 'bad' : undefined }; }
      case 'obs': {
        const o = s.obs?.connected ? s.obs : null;
        return { icon: o?.recording ? Stop : Record, name: t(o?.recording ? 'recording' : 'record'), value: o?.recording ? span(o.recordMs) : undefined, on: o?.recording, tone: o?.recording ? 'bad' : undefined, do: o ? () => void simple('/api/obs', {}, t(o.recording ? 'recordStopped' : 'recordStarted')) : undefined };
      }
      case 'discord': { const on = !!s.call || !!s.discord; return { icon: Phone, name: w.title || t(on ? 'inCall' : 'w_call'), value: s.call ? span(s.t - s.call.since) : undefined, on }; }
      case 'profiles': { const p = live.profiles.list.find((x) => x.id === live.profiles.active); return { icon: p ? iconOf(p.icon) : Home, name: w.title || p?.name || t('profileDefault'), on: !!p }; }
      case 'status': return { icon: Heartbeat, name: troubled && cols > 1 ? t('statusIssues', { n: '' }).trim() : name, value: troubled ? String(troubled) : undefined, tone: troubled ? 'warn' : troubled === 0 ? 'ok' : undefined };
      case 'speed': { const last = speed?.history.at(-1); return { icon: Gauge, name: last ? 'Mbps ↓' : name, value: last ? String(Math.round(last.down)) : undefined }; }
      case 'screens': return { icon: Bright, name, value: light == null ? undefined : pct(light), bar: light ?? undefined };
      case 'volume': return { icon: volume?.muted ? VolumeOff : VolumeOn, name: volume?.muted ? t('muted') : name, value: volume && !volume.muted ? String(volume.volume) : undefined, tone: volume?.muted ? 'bad' : undefined, on: volume?.muted, do: mute };
      case 'mic': return { icon: micMuted ? MicOff : Mic, name: micMuted ? t('muted') : name, tone: micMuted ? 'bad' : undefined, on: !!micMuted, do: mic };
      case 'output': { const o = s.audio?.outputs.find((x) => x.current); return { icon: o && /speak|altavoz|parlante|bocina/i.test(o.name) ? Speaker : Headphones, name: w.title || o?.name || name, do: output }; }
      case 'lock': return { icon: Lock, name, do: () => void simple('/api/system', { action: 'lock' }, t('locked')) };
      case 'capture': return { icon: Camera, name };
      default: return { icon: ofWidget[w.type], name };
    }
  });
  const wide = $derived(cols > 1 && rows < 2);
  const slides = $derived(cols > 1 && (sound && volume ? { value: volume.volume, label: t('volume') } : w.type === 'screens' && screen && light != null ? { value: light, label: t('brightness') } : null));
  // Pressing is only for what is always there; a number says itself. Small, the icon gives its place to what it says.
  const shows = $derived(face.value !== undefined && !(w.type === 'volume' || w.type === 'screens' || w.type === 'obs' && !face.on));
  const m = $derived(s.media);
  let broken = $state('');
  function pressed() { tap(); if (press) press(); else if (face.do) face.do(); else open = true; }
  const music = () => { if (m) dispatchEvent(new Event('music-open')); else open = true; };
  const Icon = $derived(face.icon);
</script>

{#snippet range(o: { value: number; label: string })}<input class="range" type="range" min="0" max="100" value={o.value} aria-label={o.label} style:--done="{o.value}%" oninput={(e) => slide(Number(e.currentTarget.value))} />{/snippet}

<div class="face {face.tone ?? ''}" class:scenic={w.type === 'weather' && !w.plain && s.weather} class:on={face.on} class:wide class:large={rows > 1 && cols > 1} class:busy data-mini={w.type} use:longPress={() => (open = true)}>
  {#if w.type === 'weather' && !w.plain && s.weather}<WeatherScene weather={s.weather} {now} />{/if}
  {#if w.type === 'visualizer'}
    <button class="in sound" aria-label={face.name} onclick={pressed}><Visualizer look={w.look} title="" s={s} {t} bare /></button>
  {:else if (w.type === 'media' || w.type === 'player') && cols < 2}
    <button class="in cover" aria-label={t('musicFull')} onclick={music}>
      {#if m?.cover && broken !== m.cover}<img src="/api/cover?v={m.cover}" alt="" draggable="false" onerror={() => (broken = m.cover!)} />{:else}<Music />{/if}
      <span class="name">{m?.title || t(m ? 'playing' : 'nothingPlaying')}</span>
    </button>
  {:else if w.type === 'media' || w.type === 'player'}
    <div class="in track">
      <button class="tune" aria-label={t('musicFull')} onclick={music}>
        <span class="art">{#if m?.cover && broken !== m.cover}<img src="/api/cover?v={m.cover}" alt="" draggable="false" onerror={() => (broken = m.cover!)} />{:else}<Music />{/if}</span>
        {#if cols > 2 || !m}<span class="words"><b>{m?.title || t(m ? 'playing' : 'nothingPlaying')}</b>{#if m?.artist}<small>{m.artist}</small>{/if}</span>{/if}
      </button>
      {#if m}
        <button class="key" aria-label={t('playPause')} onclick={() => { tap(); void act('/api/media', { action: 'toggle' }); }}>{#if m.playing}<Pause />{:else}<Play />{/if}</button>
        <button class="key" aria-label={t('next')} onclick={() => { tap(); void act('/api/media', { action: 'next' }); }}><Next /></button>
      {/if}
    </div>
  {:else if slides}
    <div class="in slides">
      <button class="key" aria-label={face.name} onclick={pressed}><Icon /></button>{@render range(slides)}<span class="n">{slides.value}</span>
    </div>
  {:else}
    <button class="in one" class:armed={armed === `mini-${w.id}`} onclick={pressed} disabled={busy}>
      {#if wide || rows > 1 && cols > 1}<Icon />{:else if !shows}<Icon />{/if}
      {#if shows}<b class="v">{face.value}</b>{/if}
      <span class="name">{face.name}</span>
      {#if face.bar !== undefined && cols > 1}<i class="bar"><i style:width="{Math.min(100, face.bar)}%"></i></i>{/if}
    </button>
  {/if}
</div>

{#if open}<FullView {w} {live} {t} {now} {armed} {sure} {act} {say} {onkill} onclose={() => (open = false)} />{/if}

<style>
  :global(.cell.cell.cell:has(> .face)), :global(.cell.cell.cell:has(> .inside > .face)) { padding: 0; min-height: 0; }
  :global(.inside:has(> .face)) { border-radius: inherit; }
  .face { flex: 1; min-height: 3.4rem; min-width: 0; display: flex; container: face / size; border-radius: inherit; overflow: hidden; --ink: var(--text); --mark: var(--accent); }
  :global(.phone) .face, :global(.grid.phone) .face, :global(.gallery) .face { min-height: 0; }
  .ok { --mark: var(--ok); } .warn { --ink: var(--warn); --mark: var(--warn); } .bad { --ink: var(--danger); --mark: var(--danger); }
  .on { background: color-mix(in srgb, var(--mark) 20%, transparent); }
  .busy { opacity: .6; }
  .scenic { position: relative; --ink: #fff; --mark: #fff; --text: #fff; --muted: #fff; text-shadow: 0 1px 3px rgb(0 0 0 / .5); }
  .scenic > .in { position: relative; }
  .in.in { flex: 1; min-width: 0; min-height: 0; border: 0; background: none; color: var(--text); font: inherit; }
  .one { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3cqmin; padding: 4px 6px; text-align: center; touch-action: manipulation; }
  .one > :global(svg) { flex: none; width: clamp(1.4rem, 38cqmin, 4rem); height: clamp(1.4rem, 38cqmin, 4rem); color: var(--mark); }
  .v { font-weight: 600; font-size: clamp(1.05rem, min(36cqh, 25cqw), 4rem); line-height: 1.05; white-space: nowrap; color: var(--ink); font-variant-numeric: tabular-nums; max-width: 100%; }
  .name { max-width: 100%; color: var(--muted); font-size: clamp(.68rem, 16cqmin, 1.1rem); line-height: 1.15; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .on .name { color: var(--mark); }
  .bar { flex: none; align-self: stretch; height: 6px; margin: 2px 6px 0; border-radius: 3px; background: var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 3px; background: var(--mark); transition: width .5s; }
  /* One row, several columns: side by side, with the bar along the bottom. */
  .wide .one { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-auto-rows: auto; align-content: center; align-items: center; gap: 4px 8px; padding: 4px 12px; text-align: left; }
  .wide .one > :global(svg) { width: clamp(1.3rem, 34cqh, 2.4rem); height: clamp(1.3rem, 34cqh, 2.4rem); }
  .wide .v { grid-column: 3; grid-row: 1; font-size: clamp(1.05rem, min(36cqh, 12.5cqw), 2.4rem); }
  .wide .name { grid-column: 2; grid-row: 1; font-size: clamp(.72rem, min(19cqh, 7.5cqw), 1.05rem); color: var(--text); white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .wide .bar { grid-column: 1 / -1; margin: 0; }
  .large .v { font-size: clamp(1.4rem, min(30cqh, 26cqw), 5rem); }
  .slides, .track { display: flex; align-items: center; gap: 8px; padding: 4px 12px 4px 6px; }
  .large .slides { padding-inline: 10px 16px; }
  .key { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; padding: 0; background: none; color: var(--mark); touch-action: manipulation; }
  .track .key { color: var(--text); }
  .key :global(svg) { width: clamp(1.35rem, 34cqmin, 2.2rem); height: clamp(1.35rem, 34cqmin, 2.2rem); }
  .slides .range { flex: 1; min-width: 0; width: 0; --text: var(--mark); }
  .n { flex: none; min-width: 1.7em; text-align: right; font-size: .9rem; color: var(--muted); font-variant-numeric: tabular-nums; }
  .track { padding: 5px 4px 5px 6px; gap: 0; }
  .tune { flex: 1; align-self: stretch; min-width: 0; display: flex; align-items: center; gap: 10px; border: 0; padding: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .art { flex: none; height: min(100%, 4rem); aspect-ratio: 1; display: grid; place-items: center; border-radius: calc(12px * var(--round)); overflow: hidden; background: color-mix(in srgb, var(--accent) 24%, transparent); color: var(--accent); }
  .art img { width: 100%; height: 100%; object-fit: cover; }
  .words { min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
  .words > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .words b { font-weight: 600; font-size: .92rem; } .words small { color: var(--muted); }
  .sound { display: flex; padding: 8px; }
  .cover { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 0 6px; overflow: hidden; border-radius: inherit; }
  .cover > :global(svg) { width: clamp(1.4rem, 38cqmin, 4rem); height: clamp(1.4rem, 38cqmin, 4rem); color: var(--mark); }
  .cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .cover img + .name { position: absolute; inset: auto 0 0; padding: 14px 6px 5px; box-sizing: border-box; color: #fff; background: linear-gradient(transparent, rgb(0 0 0 / .75)); }
  @container face (max-width: 9.5rem) { .n { display: none; } .slides .key { width: 38px; } .track .key { width: 36px; } }
</style>

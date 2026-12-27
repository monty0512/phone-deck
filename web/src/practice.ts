import { defaultAlerts } from '../../shared/alerts.ts';
import { defaultQuiet } from '../../shared/quiet.ts';
import { defaultAutoPages } from '../../shared/autopages.ts';
import { allPages, defaultPages, place, type Page, type Placed } from '../../shared/layout.ts';
import type { Permission, Lang, PanelGroup, Settings, Snapshot } from '../../shared/types.ts';
import { releaseApi } from '../../shared/update.ts';
import { houseReady } from '../../shared/house.ts';
import { sampleHouse } from './samplehouse.ts';
import { practiceFans, practiceSports } from './practicesports.ts';
import { invent } from './sample.ts';

declare const __VERSION__: string;

/**
 * The tutorial happens on the real panel, with an invented PC under it: everything the page asks for is answered here, and
 * everything it keeps lives only as long as the page. Nothing touched in it reaches a computer, the design or this device.
 * It has to be there before any other module of the panel.
 */
export interface Practice {
  lang: Lang; /** This device's app, if the page is inside it. */ app: RealApp | null; /** What this device really keeps. */ kept: Storage | null;
  /** What has happened in it, for the lessons. */ state: { viewing: string; pages: Page[]; settings: Settings; locked: boolean; playing: boolean; call: boolean; saved: boolean };
  /** The section a lesson needs is there, whatever the ones before did with them. */ have: (page: string) => void;
  ask: () => void; tell: () => void; /** Where its button is in the window, from 0 to 1. */ button: { x: number; y: number; w: number; h: number };
  /** Settings a lesson shows, only while it lasts; null puts back what there was. */ wear: (patch: Partial<Settings> | null) => void;
  /** Someone calls, on a chat app of the PC. */ ring: () => void;
  /** Every window again, none of them pinned. */ unpin: () => void;
  /** The lessons done on this device, also another day. */ seen: { list: () => string[]; add: (id: string) => void };
}
export interface RealApp { taught?: (version: string) => void; finder?: () => void; begin?: (to: string) => void; tick?: () => void; buzz?: () => void }

/** The panel's own pages, and those of the PC's desk, the meetings and the AI. */
function pagesOf(houseName: string, sportsName: string, parcelsName: string): Page[] {
  const all: Page[] = [...defaultPages(), ...allPages().filter((p) => ['desk', 'ai', 'liveApp'].includes(p.id)), { id: 'sports', name: sportsName, icon: 'ball', fine: true, phone: [{ ...place('sports', 'sports', 8, 4), h: 4 }], tablet: [{ ...place('sports', 'sports', 12, 8), h: 6 }] },
    { id: 'parcels', name: parcelsName, icon: 'plane', fine: true, phone: [{ ...place('parcels', 'parcels', 8, 4), h: 4 }], tablet: [{ ...place('parcels', 'parcels', 12, 8), h: 6 }] },
    ...(houseReady ? [{ id: 'house', name: houseName, icon: 'home' as const, fine: true, phone: [{ ...place('house', 'house', 8, 4), h: 4 }], tablet: [{ ...place('house', 'house', 12, 8), h: 6 }] }] : [])];
  const fill = (w: Placed): Placed => (w.type === 'news' ? { ...w, source: 'mine', text: 'https://example.com/rss' } : w);
  // The calendar with its dots, and the next meeting instead of the agenda.
  const meet = (list: Placed[]): Placed[] => list.map((w) => (w.id === 'month' ? { ...w, look: '' as const } : w.id === 'agenda' ? { ...w, id: 'meet', type: 'meeting' as const, look: '' as const } : w));
  return all.map((p) => (p.id === 'myday' ? { ...p, phone: meet(p.phone), tablet: meet(p.tablet) } : { ...p, phone: p.phone.map(fill), tablet: p.tablet.map(fill) }));
}

export function practice(params: URLSearchParams): Practice {
  const wanted = params.get('lang'), lang: Lang = wanted === 'es' || wanted === 'en' ? wanted : navigator.language.startsWith('es') ? 'es' : 'en';
  const s = (es: string, en: string) => (lang === 'es' ? es : en);
  const app = (globalThis as unknown as { PhoneDeckApp?: RealApp }).PhoneDeckApp ?? null;
  let kept: Storage | null = null;
  try { kept = localStorage; } catch { /* private browsing */ }

  // ---- What the page keeps ----
  const memory: Record<string, string> = { screen: '{"long":0,"short":0,"size":"normal","asked":true}', guide: '1' };
  const own: Record<string, unknown> = { getItem: (k: string) => memory[k] ?? null, setItem: (k: string, v: string) => { memory[k] = String(v); }, removeItem: (k: string) => { delete memory[k]; }, clear: () => { for (const k in memory) delete memory[k]; } };
  const store = new Proxy(memory, { get: (o, k) => own[k as string] ?? o[k as string], set: (o, k, v) => { o[k as string] = String(v); return true; } });
  Object.defineProperty(window, 'localStorage', { configurable: true, value: store });

  // ---- The invented PC ----
  const made = invent(lang);
  const settings: Settings = { lang, theme: 'midnight', themes: [], accent: '', corners: 'round', textSize: 'normal', autoTheme: false, dayTheme: 'light', nightTheme: 'midnight', hiddenThemes: [], rest: 0, units: 'C',
    city: { name: 'Madrid', lat: 40.4, lon: -3.7 }, ping: true, score: false, allowKill: false, market: ['DEMO'], notify: [], alerts: defaultAlerts(), quiet: defaultQuiet(), house: ['light.living', 'climate.living', 'cover.living', 'lock.front', 'light.kitchen', 'scene.movie', 'camera.front', 'sensor.kitchen'], autoPages: defaultAutoPages(), vibrate: true, updates: false, fans: practiceFans(lang === 'es'), gameArt: {} };
  let worn: Partial<Settings> | null = null;
  const windowName = s('Notas de ejemplo', 'Sample notes');
  const original = pagesOf(s('Casa', 'House'), s('Deportes', 'Sports'), s('Paquetes', 'Packages'));
  const state: Practice['state'] = { viewing: 'pc:a', pages: original, settings, locked: false, playing: true, call: false, saved: false };
  const b = (id: string, name: string, icon: string, color: string) => ({ id, name, icon, color, confirm: false, image: '' });
  let groups = [{ id: 'g1', name: 'Apps', buttons: [b('b1', s('Navegador', 'Browser'), 'world', 'orange'), b('b2', s('Correo', 'Mail'), 'mail', 'blue'), b('b3', s('Música', 'Music'), 'music', 'green'), b('b4', s('Notas', 'Notes'), 'note', 'yellow')] },
    { id: 'g2', name: s('Trabajo', 'Work'), buttons: [b('b5', s('Editor', 'Editor'), 'code', 'purple'), b('b6', s('Captura', 'Screenshot'), 'camera', 'teal'), b('b7', s('Calculadora', 'Calculator'), 'calculator', 'red')] }] as PanelGroup[];
  const computers = [{ id: 'pc:a', name: s('MI-PC', 'MY-PC'), state: 'on', asks: false, kept: true, system: 'windows' }, { id: 'pc:b', name: s('PORTATIL', 'LAPTOP'), state: 'on', asks: false, kept: true, system: 'windows' }];
  const tracks = [[s('Luces de la costa', 'Lights on the Shore'), s('Los Faroles', 'The Lanterns')], [s('Tren de medianoche', 'Midnight Train'), s('Vía Norte', 'North Line')], [s('Café a las seis', 'Coffee at Six'), s('La Terraza', 'The Terrace')]];
  let track = 0, volumes: Record<string, { volume?: number; muted?: boolean }> = {}, device: { input?: string; output?: string } = {}, scene = '', until = 0, ring: Snapshot['ring'] = null, notes = made.notes, timer: unknown = null;
  const snapshot = (): Snapshot => {
    const x = made.snapshot(), a = x.audio!, set = <V extends { volume: number; muted: boolean }>(v: V | null, id: string) => (v ? { ...v, ...volumes[id] } : v);
    const pick = <D extends { id: string; current: boolean }>(l: D[] | undefined, id?: string) => (id ? l?.map((d) => ({ ...d, current: d.id === id })) : l);
    return { ...x, host: computers.find((p) => p.id === state.viewing)!.name, media: { ...x.media!, title: tracks[track][0], artist: tracks[track][1], playing: state.playing },
      audio: { ...a, master: set(a.master, 'master'), mic: set(a.mic, 'mic'), apps: a.apps.map((p) => set(p, `app:${p.id}`)!), outputs: pick(a.outputs, device.output)!, mics: pick(a.mics, device.input) },
      obs: x.obs && { ...x.obs, scene: scene || x.obs.scene }, ring, call: state.call ? { app: 'meet', live: true, since: Date.now() - 60_000, cam: true } : null, ...(state.call ? { game: null } : {}) };
  };

  const house = sampleHouse(lang === 'es');
  let keptPages: Page[] = [], parcels = [{ id: 'k1', name: s('Zapatillas', 'Trainers'), carrier: 'dhl', number: '000000000019', added: Date.now() - 3 * 86_400_000 }, { id: 'k2', name: s('Lámpara', 'Lamp'), carrier: 'other', number: '000000000027', added: Date.now() - 86_400_000 }];
  const open = new Set<EventTarget>();
  const say = (event: string, data: unknown, to: Iterable<EventTarget> = open) => { for (const e of to) e.dispatchEvent(new MessageEvent(event, { data: JSON.stringify(data) })); };
  class Stream extends EventTarget {
    onerror: (() => void) | null = null;
    constructor() {
      super();
      setTimeout(() => {
        open.add(this);
        const first = { settings, buttons: groups, ai: made.ai, calendar: made.calendar, profiles: made.profiles, notes, timer };
        for (const [event, data] of Object.entries(first)) say(event, data, [this]);
        for (let i = 0; i < 40; i++) say('snapshot', snapshot(), [this]);
        say('pages', state.pages, [this]);
      });
    }
    close() { open.delete(this); }
  }
  setInterval(() => say('snapshot', snapshot()), 1000);

  // ---- Its window, drawn here ----
  const windows = [{ id: 'w1', pid: 501, app: windowName, exe: 'practice.exe', title: s('Lista de la compra', 'Shopping list'), icon: '', min: false, max: false, front: true, screen: '0' },
    ...['Música|Music', 'Correo|Mail', 'Mapas|Maps'].map((n, i) => ({ id: `w${i + 2}`, pid: 502 + i, app: s(...n.split('|') as [string, string]), exe: '', title: s('Ventana de ejemplo', 'Sample window'), icon: '', min: false, max: false, front: false, screen: '0' }))];
  const button = { x: .36, y: .62, w: .28, h: .2 };
  const mark = () => `v${state.saved ? 1 : 0}`;
  async function picture(q: URLSearchParams): Promise<Response> {
    if (q.get('seen') === mark()) return new Response(null, { status: 204 });
    const n = (k: string) => Number(q.get(k)), W = Math.max(16, Math.min(1200, n('px'))), H = Math.max(1, Math.round(W * (n('h') * 900) / (n('w') * 1600)));
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = W; c.height = H;
    g.scale(W / (n('w') * 1600), H / (n('h') * 900)); g.translate(-n('x') * 1600, -n('y') * 900);
    const box = (color: string, x: number, y: number, w: number, h: number, r = 0) => { g.fillStyle = color; g.beginPath(); g.roundRect?.(x, y, w, h, r); if (!g.roundRect) g.rect(x, y, w, h); g.fill(); };
    const write = (text: string, x: number, y: number, size: number, color: string, center = false) => { g.fillStyle = color; g.font = `600 ${size}px system-ui, sans-serif`; g.textAlign = center ? 'center' : 'left'; g.textBaseline = 'middle'; g.fillText(text, x, y); };
    box('#f4f6fb', 0, 0, 1600, 900); box('#dfe5f2', 0, 0, 1600, 90); write(windowName, 40, 47, 40, '#26304a');
    [s('Pan y leche', 'Bread and milk'), s('Fruta', 'Fruit'), s('Pilas para el mando', 'Batteries for the remote')].forEach((x, i) => { box('#c6d0e6', 90, 165 + i * 115, 50, 50, 10); write(x, 175, 192 + i * 115, 48, '#26304a'); });
    box(state.saved ? '#2f9e6b' : '#3f6fe8', button.x * 1600, button.y * 900, button.w * 1600, button.h * 900, 24);
    write(state.saved ? s('¡Guardado!', 'Saved!') : s('Guardar', 'Save'), (button.x + button.w / 2) * 1600, (button.y + button.h / 2) * 900, 62, '#ffffff', true);
    const data = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/png'));
    return new Response(data, { headers: { 'Content-Type': 'image/png', 'X-Window': `1600,900,${mark()}` } });
  }
  const news = () => `<?xml version="1.0"?><rss><channel><title>${s('Diario de ejemplo', 'Sample daily')}</title>${[s('Abre el nuevo parque junto al río', 'New park opens by the river'), s('El festival de cine reúne a miles de personas', 'Film festival draws thousands'), s('Una receta de pan que cabe en una taza', 'A bread recipe that fits in a cup'), s('Cinco paseos para el fin de semana', 'Five walks for the weekend'), s('Así se cuida un huerto pequeño', 'How to look after a small garden')]
    .map((x, i) => `<item><title>${x}</title><link>https://example.com/${i}</link><pubDate>${new Date(Date.now() - (i + 1) * 1500_000).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
  const games = [['epic', s('Juego de ejemplo', 'Sample game')], ['steam', s('Carreras', 'Racing')], ['steam', s('Castillos', 'Castles')], ['riot', s('Arena', 'Arena')], ['epic', s('Naves', 'Spaceships')], ['steam', s('Granja', 'Farm')]].map(([store, name], i) => ({ id: `${store}:${i + 1}`, store, app: String(i + 1), name, played: Date.now() - i * 86_400_000, minutes: 600 - i * 80 }));
  const apps = ['Calculadora|Calculator', 'Calendario|Calendar', 'Cámara|Camera', 'Fotos|Photos', 'Música|Music', 'Notas|Notes', 'Mapas|Maps', 'Dibujo|Drawing'].map((n) => ({ name: s(...n.split('|') as [string, string]), target: `practice-${n}` }));

  // ---- What it is asked ----
  const permission = { id: 'learn', project: s('proyecto-de-ejemplo', 'sample-project'), tool: 'Edit', text: '', cut: false, always: '', since: Date.now(), session: 's1', file: s('notas.txt', 'notes.txt'), old: s('Reunión a las 10', 'Meeting at 10'), new: s('Reunión a las 11', 'Meeting at 11') } as Permission;
  const setAi = (list: Permission[]) => { made.ai.permissions = list; say('ai', { ...made.ai, permissions: list }); };
  function order(body: any) {
    if (Array.isArray(body.pages)) { const at = (p: Page) => body.pages.indexOf(p.id); state.pages = [...state.pages].sort((x, y) => at(x) - at(y)); say('pages', state.pages); }
    if (!Array.isArray(body.groups)) return;
    const was = new Map(groups.flatMap((g) => g.buttons).map((x) => [x.id, x])), looks = body.set ?? {};
    groups = body.groups.map((g: any) => ({ id: g.id, name: g.name ?? groups.find((x) => x.id === g.id)?.name ?? '', buttons: g.buttons.map((id: string) => ({ icon: 'app', confirm: false, image: '', ...was.get(id), ...looks[id], from: undefined, id })) }));
    say('buttons', groups);
  }
  function posted(path: string, body: any): unknown {
    switch (path) {
      case '/api/media':
        if (body.action === 'toggle') state.playing = !state.playing;
        if (body.action === 'next' || body.action === 'previous') track = (track + (body.action === 'next' ? 1 : tracks.length - 1)) % tracks.length;
        break;
      case '/api/audio':
        if (body.input) device.input = body.input; else if (body.output) device.output = body.output;
        else if (body.target) volumes = { ...volumes, [body.target]: { ...volumes[body.target], ...(body.volume === undefined ? {} : { volume: body.volume, muted: false }), ...(body.muted === undefined ? {} : { muted: body.muted }) } };
        break;
      case '/api/obs': if (body.scene) scene = body.scene; break;
      case '/api/ring': if (body.action !== 'silence') ring = null; return { ok: true, result: 'ok' };
      case '/api/calendar/join': state.call = true; break;
      case '/api/call': if (body.action === 'leave') state.call = false; return { ok: true, result: 'ok' };
      case '/api/order': order(body); break;
      case '/api/notes': notes = body.op === 'add' ? [{ id: String(Date.now()), text: body.text, done: false, at: Date.now() }, ...notes] : body.op === 'remove' ? notes.filter((n) => n.id !== body.id) : notes.map((n) => (n.id === body.id ? { ...n, done: !n.done } : n)); say('notes', notes); break;
      case '/api/timer': timer = body.cancel ? null : { action: body.action, at: body.minutes ? Date.now() + body.minutes * 60_000 : null, afterMedia: !!body.afterMedia }; say('timer', timer); return { ok: true, timer };
      case '/api/profiles/run': made.profiles.active = body.active; made.profiles.before = body.before; say('profiles', { ...made.profiles }); return { ok: true, failed: [] };
      case '/api/permission': setAi([]); break;
      case '/api/windows': for (const w of windows) if (w.id === body.id) w.min = body.action === 'min'; if (body.action === 'focus') for (const w of windows) w.front = w.id === body.id; break;
      case '/api/windows/touch':
        if (body.kind === 'click' && body.x > button.x && body.x < button.x + button.w && body.y > button.y && body.y < button.y + button.h) state.saved = true;
        return { state: 'ok' };
      case '/api/ai/chat': return { ok: true };
    }
    say('snapshot', snapshot());
    return { ok: true };
  }
  function got(u: URL): unknown {
    switch (u.pathname) {
      case '/api/windows': return { list: windows, noPictures: true };
      case '/api/games': return { list: games };
      case '/api/search/apps': return { list: apps };
      case '/api/pc-system': return { system: 'windows' };
      case '/api/edit/before': return { list: [] };
      case '/api/edit/kept': return { list: keptPages };
      case '/api/parcels': return parcels;
      case '/api/cuts': return { list: [] };
      case '/api/search/files': return { list: [] };
      default: return made.answers[u.pathname]?.(u.searchParams);
    }
  }
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const outside = window.fetch.bind(window);
  window.fetch = async (what, init) => {
    const u = new URL(what instanceof Request ? what.url : String(what), location.href), method = (init?.method ?? 'GET').toUpperCase();
    if (!u.pathname.startsWith('/api/')) return u.origin === location.origin ? outside(what, init) : new Response(null, { status: 503 });
    if (u.pathname === '/api/windows/live') return picture(u.searchParams);
    // Whoever looks for a newer version in the tutorial already has the last one.
    if (u.pathname === '/api/fetch' && u.searchParams.get('url') === releaseApi) return new Response(JSON.stringify({ tag_name: `v${__VERSION__}` }), { headers: { 'X-Status': '200' } });
    const played = u.pathname === '/api/fetch' ? practiceSports(u.searchParams.get('url') ?? '', lang === 'es') : undefined;
    if (played) return new Response(JSON.stringify(played), { headers: { 'Content-Type': 'application/json', 'X-Status': '200' } });
    if (u.pathname === '/api/fetch') return u.searchParams.get('url') === 'https://example.com/rss' ? new Response(news(), { headers: { 'Content-Type': 'text/xml', 'X-Status': '200' } }) : new Response('', { status: 502 });
    if (u.pathname === '/api/house/camera') return outside('/sample.svg');
    if (method === 'GET') { const r = house(method, u.pathname) ?? got(u); return r === undefined ? json({ error: 'practice' }, 404) : json(r); }
    let body: any = {};
    try { body = JSON.parse(String(init?.body ?? '{}')); } catch { /* a file */ }
    if (u.pathname.startsWith('/api/house')) return json(house(method, u.pathname, body) ?? { error: 'practice' });
    if (u.pathname === '/api/parcels') { parcels = body; return json(parcels); }
    if (u.pathname === '/api/edit/kept') { keptPages = body; return json({ ok: true }); }
    if (u.pathname === '/api/edit/pages') { state.pages = body; say('pages', body); return json({ ok: true }); }
    if (u.pathname === '/api/edit/settings') { Object.assign(settings, body); say('settings', { ...settings }); return json({ ok: true }); }
    return json(posted(u.pathname, body));
  };
  // Pictures ask by themselves: the song's cover is the page's own, and there are no others.
  const drawn = (src: string) => (src.startsWith('/api/cover?') ? '/sample.svg' : /^(\/api\/|https?:)/.test(src) ? 'data:,' : src);
  const image = HTMLImageElement.prototype, src = Object.getOwnPropertyDescriptor(image, 'src')!, attribute = Element.prototype.setAttribute;
  Object.defineProperty(image, 'src', { ...src, set(v: string) { src.set!.call(this, drawn(String(v))); } });
  image.setAttribute = function (name, value) { attribute.call(this, name, name === 'src' ? drawn(String(value)) : value); };
  Object.defineProperty(window, 'EventSource', { configurable: true, value: Stream });

  // Nothing is written in the tutorial: without this the keyboard would take half of the screen. And a finger may be shown by the page itself, which cannot be captured.
  const focus = HTMLElement.prototype.focus, capture = Element.prototype.setPointerCapture;
  HTMLElement.prototype.focus = function (o) { if (!/^(INPUT|TEXTAREA)$/.test(this.tagName)) focus.call(this, o); };
  Element.prototype.setPointerCapture = function (id) { try { capture.call(this, id); } catch { /* not a real finger */ } };

  // ---- The app around it ----
  if (app) {
    const phone: Record<string, unknown> = { keepOn: true, dim: true, autoLock: false, notices: true, rotation: 'auto', linked: true };
    const code = '192.168.1.20:8800/k7m2qd';
    const fake = {
      pcs: () => JSON.stringify({ viewing: state.viewing, list: computers, command: until ? `irm ${code}|iex` : '', shell: until ? `curl ${code}|sh` : '', until }),
      openPc: (id: string) => { state.viewing = id; dispatchEvent(new Event('phonedeck-pc')); }, callPc() {}, keepPc() {}, forgetPc() {}, openSettings() {}, leavePc() {}, finder() {},
      wakePc() {}, joinPc() {}, stopPc() {}, dropPc() {}, quit() {}, namePc() {}, picking() {},
      addPc: () => { until = Date.now() + 300_000; return ''; }, addEnd: () => { until = 0; },
      options: () => JSON.stringify(phone), setOption: (k: string, v: string) => { phone[k] = v === 'true' ? true : v === 'false' ? false : v; },
      locked: () => state.locked, lock: (on: boolean) => { state.locked = on; dispatchEvent(new CustomEvent('phonedeck-lock', { detail: { on, asked: on } })); },
      tick: () => app.tick?.(), buzz: () => app.buzz?.(), copy() {}, paste: () => '', speak() {}, listen() {}, browse: () => true, openHome: () => false,
    };
    try { Object.defineProperty(globalThis, 'PhoneDeckApp', { configurable: true, writable: true, value: fake }); } catch { (globalThis as Record<string, unknown>).PhoneDeckApp = fake; }
  }
  return {
    lang, app, kept, state, button,
    have: (page) => { if (!state.pages.some((x) => x.id === page)) { state.pages = original; say('pages', state.pages); } },
    ask: () => setAi([permission]),
    ring: () => { ring = { id: `r${Date.now()}`, app: 'WhatsApp', who: s('Ana', 'Ann'), video: false, can: true }; say('snapshot', snapshot()); },
    // Whoever has just learnt not to be disturbed would not see it.
    unpin: () => { const free = (l: Placed[]) => l.map((w) => (w.type === 'windows' ? { ...w, source: '' } : w)); state.pages = state.pages.map((x) => ({ ...x, phone: free(x.phone), tablet: free(x.tablet) })); say('pages', state.pages); },
    seen: {
      list: () => { try { const l = JSON.parse(kept?.getItem('learned') ?? '[]'); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch { return []; } },
      add(id) { const l = this.list(); if (!l.includes(id)) try { kept?.setItem('learned', JSON.stringify([...l, id].slice(-200))); } catch { /* private browsing */ } },
    },
    wear: (patch) => {
      if (!patch && !worn) return;
      const next = patch ?? worn!;
      worn = patch ? Object.fromEntries(Object.keys(patch).map((k) => [k, settings[k as keyof Settings]])) : null;
      Object.assign(settings, next); say('settings', { ...settings });
    },
    tell: () => { settings.quiet = defaultQuiet(); say('settings', { ...settings }); setTimeout(() => say('notice', { id: `n${Date.now()}`, app: 'Chat', who: s('Ana', 'Ann'), text: s('¿Nos vemos a las cinco?', 'See you at five?'), time: Date.now(), reply: false }), 300); },
  };
}

/** An invented computer that serves the built panel, for looking at it without any real one: everything in it is made up. */
import fs from 'node:fs';
import http, { type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { defaultAlerts } from '../shared/alerts.ts';
import { defaultAutoPages } from '../shared/autopages.ts';
import { homePage, type Page } from '../shared/layout.ts';
import { readyGroup } from '../shared/readygroups.ts';

const web = path.resolve(import.meta.dirname, '..', 'web', 'dist');
export const built = fs.existsSync(path.join(web, 'index.html'));
const H = 3600e3, M = 60e3, G = 1024 ** 3;
const at = (d: number, h: number, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.getTime(); };
const day = (d: number) => { const x = new Date(Date.now() + d * 24 * H); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

const settings = { lang: 'es', dayTheme: 'light', nightTheme: 'midnight', rest: 0, theme: 'midnight', themes: [], accent: '', corners: 'round', textSize: 'normal', autoTheme: false, units: 'C', city: { name: 'Madrid', lat: 40.4, lon: -3.7 },
  ping: true, allowKill: true, vibrate: false, updates: false, market: ['DEMO'], notify: [], alerts: defaultAlerts(), autoPages: defaultAutoPages() };
const b = (id: string, name: string, icon: string, color: string) => ({ id, name, icon, color, confirm: false, image: '' });
const groups: object[] = [{ id: 'g1', name: 'Trabajo', buttons: [b('b1', 'Editor', 'brand-vscode', 'blue'), b('b2', 'Navegador', 'brand-chrome', 'orange'), b('b3', 'GitHub', 'brand-github', 'purple'), b('b4', 'Música', 'brand-spotify', 'green'),
  b('b5', 'Vídeos', 'brand-youtube', 'red'), b('b6', 'Juegos', 'device-gamepad-2', 'teal'), b('b7', 'Viajes', 'plane', 'pink'), b('b8', 'Lectura', 'book', 'yellow')] }];
{
  let n = 0;
  for (const kind of ['browser', 'calls'] as const) {
    const g = readyGroup(kind, 'windows', 'es', () => `r${++n}`);
    if (g) groups.push({ id: g.id, name: g.name, apps: (g.apps ?? []).map((a) => a.app), buttons: g.buttons.map(({ steps: _, ...x }) => ({ ...x, image: '' })) });
  }
}
const quotas = [{ label: '5h', percent: 42, resetsAt: Date.now() + 2.6 * H, perHour: 12, fullAt: null }, { label: '7d', percent: 27, resetsAt: Date.now() + 80 * H, perHour: 1, fullAt: null }];
const ai = {
  on: { claude: true, codex: true, copilot: true, github: true, chat: true, tasks: true },
  chat: { busy: false, problem: '', messages: [{ me: true, text: '¿Cómo renombro muchas fotos a la vez?' }, { me: false, text: 'Selecciónalas en el Explorador, pulsa **F2**, escribe un nombre y pulsa Enter.' }] },
  claude: { plan: 'Pro', problem: null, quotas }, codex: { plan: 'Plus', problem: null, quotas }, copilot: { plan: 'Pro', problem: null, quotas: [{ label: 'premium', percent: 31, resetsAt: Date.now() + 200 * H, perHour: null, fullAt: null, used: 93, total: 300 }] },
  github: { login: 'demo', problem: null, open: 3, review: 1, failing: 1, pulls: [{ kind: 'mine', title: 'Arregla el inicio de sesión', url: 'https://example.com', repo: 'demo/tienda-web', ci: 'failed' }, { kind: 'review', title: 'Nueva portada', url: 'https://example.com', repo: 'demo/recetas', ci: 'ok' }] },
  sessions: [{ id: 's1', tool: 'claude', project: 'tienda-web', state: 'working', since: Date.now() - 6 * M, own: true }, { id: 's2', tool: 'codex', project: 'app-recetas', state: 'working', since: Date.now() - 2 * M }], permissions: [], hooks: true,
};
const ev = (id: string, cal: string, title: string, start: number, mins: number, join = false) => ({ id, cal, title, start, end: start + mins * M, allDay: false, join });
const calendar = { weekStart: 1, calendars: [{ id: 'c1', name: 'Trabajo', color: '#5b8cff' }, { id: 'c2', name: 'Personal', color: '#3ecf8e' }], events: [ev('e1', 'c1', 'Revisión de diseño', Date.now() + 16 * M, 30, true), ev('e2', 'c1', 'Demo con el equipo', at(1, 12, 30), 45, true),
  ev('e3', 'c2', 'Gimnasio', at(1, 18), 60), ev('e4', 'c2', 'Cena', at(2, 21), 90), ev('e5', 'c1', 'Planificación', at(3, 9), 60)] };
const prof = (id: string, name: string, icon: string, color: string) => ({ id, name, icon, color, brightness: 60, volume: 30, mic: null, output: null, display: null, theme: null, page: null, open: [], close: [], closeOnOff: false });
const profiles = { list: [prof('p1', 'Trabajo', 'briefcase', 'blue'), prof('p2', 'Juego', 'device-gamepad-2', 'purple'), prof('p3', 'Lectura', 'book', 'green'), prof('p4', 'Viaje', 'plane', 'orange')], active: 'p1', before: null };
const notes = ['Comprar pan', 'Llamar al taller por la revisión del coche', 'Preparar la presentación'].map((text, i) => ({ id: `n${i}`, text, done: i === 2, time: Date.now() - i * H }));
let n = 0;
const wave = (base: number, amp: number, k: number) => Math.max(1, Math.min(99, base + Math.sin(n / k) * amp));
const snapshot = () => {
  n++;
  const t = Date.now();
  return { t, host: 'MI-PC', os: 'Windows 11', uptime: 11_000, cpu: { name: 'CPU de 8 núcleos', pct: wave(34, 14, 4), cores: Array.from({ length: 16 }, (_, i) => wave(30, 25, 3 + i)), temp: 54 }, mem: { used: 14.2 * G, total: 32 * G },
    gpu: { name: 'Tarjeta gráfica', pct: wave(46, 18, 5), temp: 61, power: 112, fan: 38, vramUsed: 4.1 * G, vramTotal: 12 * G }, disks: [{ name: 'C:', used: 412 * G, total: 931 * G }, { name: 'D:', used: 1200 * G, total: 1862 * G }],
    net: { down: 8_000_000, up: 1_200_000 }, ping: 14, procs: ['editor', 'navegador', 'música', 'correo', 'juego'].map((name, i) => ({ pid: 100 + i, name, cpu: 9 - i, mem: (5 - i) * 2e8, started: t - H })), battery: null,
    media: { title: 'Luces de la costa', artist: 'Los Faroles', album: 'Verano lento', playing: true, length: 214_000, at: 79_000, seek: true, shuffle: true, repeat: 'all', cover: 'demo', source: 'Spotify.exe' },
    weather: { city: 'Madrid', temp: 21, code: 2, day: true, days: [0, 1, 2, 3, 4].map((i) => ({ date: day(i), code: [2, 0, 1, 61, 3][i], max: 24 - i, min: 13 - i })), hours: [10, 11, 12, 13, 14, 15].map((h, i) => ({ time: `${day(0)}T${h}:00`, temp: 21 + (i % 4), code: 2, day: true })) },
    audio: { master: { volume: 64, muted: false }, mic: { volume: 80, muted: true }, apps: [['spotify', 'Spotify', 55], ['chrome', 'Google Chrome', 72], ['discord', 'Discord', 88], ['game', 'Juego', 40]].map(([id, name, volume]) => ({ id, name, volume, muted: false })),
      outputs: [{ id: 'o1', name: 'Auriculares inalámbricos', current: true }, { id: 'o2', name: 'Altavoces', current: false }] },
    obs: { recording: false, streaming: false, connected: true, scenes: ['Escritorio', 'Cámara'], scene: 'Cámara' }, game: { id: 'steam:1', store: 'steam', app: '1', name: 'Juego de ejemplo', minutes: 1240, since: t - 40 * M }, discord: null, call: null,
    levels: { micMuted: false, bandCount: 24, out: Array.from({ length: 10 }, (_, i) => 0.5 + 0.3 * Math.sin(n + i)), mic: Array.from({ length: 10 }, () => 0.3), bands: Array.from({ length: 240 }, (_, i) => 0.4 + 0.3 * Math.sin(n + i)) }, fps: { value: 118, denied: false }, watch: null };
};
const quote = (symbol: string, name: string, price: number, pct: number) => ({ symbol, name, type: 'EQUITY', currency: 'USD', price, pct, change: (price * pct) / 100, open: true, series: Array.from({ length: 40 }, (_, i) => price * (1 + Math.sin(i / 4) * 0.003)) });
const pcs = [{ id: 'a', name: 'MI-PC', system: 'windows' }, { id: 'b', name: 'MacBook', system: 'mac' }];
const windows = ['Notas', 'Música', 'Hojas de cálculo', 'Correo', 'Mapas'].map((app, i) => ({ id: String(i + 1), pid: 500 + i, app, title: `${app} — documento de ejemplo`, icon: '', min: i === 3, max: false, front: i === 1, screen: 0 }));
const api: Record<string, ((q: URLSearchParams) => unknown) | undefined> = {
  '/api/ping': () => ({}), '/api/profiles': () => profiles, '/api/windows': () => ({ list: windows, noPictures: true }), '/api/windows/tabs': () => ({ list: null }),
  '/api/pcs': () => ({ list: [{ ...pcs[0], viewing: true, cpu: 34, mem: 44, temp: 54, battery: null }, { ...pcs[1], viewing: false, cpu: 12, mem: 61, temp: null, battery: { pct: 82, charging: true } }] }),
  '/api/files': (q) => ({ folder: '', outbox: (q.get('pc') === 'b' ? [['Presentación.pdf', 2.4e6]] : [['Fotos del viaje.zip', 48e6], ['Contrato firmado versión final.docx', 9e4]]).map(([name, size], i) => ({ name, size, time: Date.now() - i * H })) }),
  '/api/files/pass': () => ({ at: 640_000, size: 1_000_000, done: true }), '/api/allow': () => ({ ok: true }),
  '/api/clipboard': () => ({ hidden: false, pcs, items: [{ id: '1', text: 'https://example.com/receta-de-pan', time: 2, from: 'pc', pc: pcs[1] }, { id: '2', text: 'Reunión el jueves a las 10:30', time: 1, from: 'pc', pc: pcs[0] }] }),
  '/api/screens': () => ({ mode: 'extend', list: [{ id: 'a', primary: true, width: 2560, height: 1440, brightness: 70 }, { id: 'b', primary: false, width: 1920, height: 1080, brightness: 45 }] }),
  '/api/market': () => ({ at: Date.now(), failed: [], quotes: [quote('DEMO', 'Empresa de ejemplo', 184.2, 1.4), quote('NUBE', 'Nube y Compañía', 92.75, -0.8), quote('FONDO', 'Fondo mundial', 431.1, 0.5)] }),
  '/api/ai/history': () => ({ days: [], rows: Array.from({ length: 28 }, (_, i) => ({ day: day(i - 27), project: i % 2 ? 'tienda-web' : 'app-recetas', tokens: (i % 7) * 60_000 })) }), '/api/ai/projects': () => ({ list: [{ path: 'x', name: 'tienda-web', time: Date.now() }] }),
  '/api/tasks': () => ({ canClose: true, apps: windows.map((w) => ({ pid: w.pid, started: 1, name: w.app, title: w.title, windows: 1, hung: false, icon: '' })), procs: windows.map((w, i) => ({ pid: w.pid, name: w.app, cpu: 8 - i, mem: (5 - i) * 2e8, started: 1 })) }),
  '/api/games': () => ({ list: ['Juego de ejemplo', 'Carreras', 'Castillos', 'Naves'].map((name, i) => ({ id: `steam:${i + 1}`, store: 'steam', app: String(i + 1), name, played: Date.now() - i * 24 * H, minutes: 600 - i * 100 })) }),
  '/api/speed': () => ({ running: false, problem: null, history: [{ at: Date.now() - H, down: 312, up: 48, ping: 12 }, { at: Date.now() - 30 * H, down: 298, up: 45, ping: 13 }] }),
  '/api/parcels': () => [{ id: 'k1', name: 'Zapatillas', carrier: 'dhl', number: '000000000019' }], '/api/photos': () => ({ problem: 'none' }),
};
const cover = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#e2557f"/><circle cx="200" cy="215" r="70" fill="#ffe3a8"/><path d="M0 270h400v130H0z" fill="#2b2156"/></svg>';
const types: Record<string, string> = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', html: 'text/html', webmanifest: 'application/json', woff2: 'font/woff2' };

export async function demo(port = 0) {
  let pages: Page[] = [homePage()];
  const open = new Set<ServerResponse>(), missing = new Set<string>();
  let patch: Record<string, unknown> = {};
  const say = (res: ServerResponse, event: string, data: unknown) => void res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url!, 'http://demo');
    if (url.pathname === '/api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      for (const [event, data] of Object.entries({ settings, buttons: groups, ai, calendar, profiles, notes, timer: null })) say(res, event, data);
      for (let i = 0; i < 40; i++) say(res, 'snapshot', { ...snapshot(), ...patch });
      say(res, 'pages', pages);
      open.add(res);
      req.on('close', () => open.delete(res));
      return;
    }
    if (url.pathname === '/api/cover') { res.writeHead(200, { 'Content-Type': types.svg }).end(cover); return; }
    if (url.pathname.startsWith('/api/')) {
      const f = api[url.pathname];
      if (!f) missing.add(url.pathname);
      res.writeHead(f ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(f ? f(url.searchParams) : { error: 'demo' }));
      return;
    }
    const file = path.join(web, url.pathname === '/' || url.pathname === '/panel' ? 'index.html' : url.pathname);
    if (!file.startsWith(web) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': types[file.split('.').pop()!] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
  });
  const beat = setInterval(() => { for (const r of open) say(r, 'snapshot', { ...snapshot(), ...patch }); }, 1000);
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/panel`, missing,
    show(next: Page[]) { pages = next; for (const r of open) say(r, 'pages', pages); },
    /** Changes what the PC says. */
    says(next: Record<string, unknown>) { patch = next; },
    stop() { clearInterval(beat); server.closeAllConnections(); server.close(); },
  };
}

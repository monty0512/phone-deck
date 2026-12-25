import type { Profile, Profiles } from '../../shared/profiles.ts';
import type { AiState, CalendarView, Lang, Snapshot } from '../../shared/types.ts';
import type { Note } from '../../shared/desk.ts';

const H = 3600e3, M = 60e3, G = 1024 ** 3;
const at = (d: number, h: number, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.getTime(); };
const day = (d: number) => { const x = new Date(Date.now() + d * 24 * H); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

/** An invented computer, to look at the panel without any real one: everything in it is made up. */
export function invent(lang: Lang) {
  const s = (es: string, en: string) => (lang === 'es' ? es : en);
  const host = s('MI-PC', 'MY-PC');
  const quotas = [{ label: '5h', percent: 42, resetsAt: Date.now() + 2.6 * H, perHour: 12, fullAt: null }, { label: '7d', percent: 27, resetsAt: Date.now() + 80 * H, perHour: 1, fullAt: null }];
  const shop = s('tienda-web', 'web-shop'), food = s('app-recetas', 'recipe-app');
  const ai = {
    on: { claude: true, codex: true, copilot: true, github: true, chat: true, tasks: true },
    chat: { busy: false, problem: '', messages: [{ me: true, text: s('¿Cómo renombro muchas fotos a la vez?', 'How do I rename many photos at once?') }, { me: false, text: s('Selecciónalas en el Explorador, pulsa **F2**, escribe un nombre y pulsa Enter.', 'Select them in Explorer, press **F2**, type a name and press Enter.') }] },
    claude: { plan: 'Pro', problem: null, quotas }, codex: { plan: 'Plus', problem: null, quotas }, copilot: { plan: 'Pro', problem: null, quotas: [{ label: 'premium', percent: 31, resetsAt: Date.now() + 200 * H, perHour: null, fullAt: null, used: 93, total: 300 }] },
    github: { login: 'demo', problem: null, open: 3, review: 1, failing: 1, pulls: [{ kind: 'mine', title: s('Arregla el inicio de sesión', 'Fix the sign-in'), url: 'https://example.com', repo: `demo/${shop}`, ci: 'failed' }, { kind: 'review', title: s('Nueva portada', 'New home page'), url: 'https://example.com', repo: 'demo/recetas', ci: 'ok' }] },
    sessions: [{ id: 's1', tool: 'claude', project: shop, state: 'working', since: Date.now() - 6 * M, own: true }, { id: 's2', tool: 'codex', project: food, state: 'working', since: Date.now() - 2 * M }], permissions: [], hooks: true,
  } as unknown as AiState;
  const ev = (id: string, cal: string, title: string, start: number, mins: number, join = false) => ({ id, cal, title, start, end: start + mins * M, allDay: false, join });
  const calendar = { weekStart: 1, calendars: [{ id: 'c1', name: s('Trabajo', 'Work'), color: '#5b8cff' }, { id: 'c2', name: 'Personal', color: '#3ecf8e' }], events: [ev('e1', 'c1', s('Revisión de diseño', 'Design review'), Date.now() + 16 * M, 30, true), ev('e2', 'c1', s('Demo con el equipo', 'Team demo'), at(1, 12, 30), 45, true),
    ev('e3', 'c2', s('Gimnasio', 'Gym'), at(1, 18), 60), ev('e4', 'c2', s('Cena', 'Dinner'), at(2, 21), 90), ev('e5', 'c1', s('Planificación', 'Planning'), at(3, 9), 60)] } as unknown as CalendarView;
  const prof = (id: string, name: string, icon: string, color: string) => ({ id, name, icon, color, brightness: 60, volume: 30, mic: null, output: null, display: null, theme: null, page: null, open: [], close: [], closeOnOff: false }) as unknown as Profile;
  const profiles: Profiles = { list: [prof('p1', s('Trabajo', 'Work'), 'briefcase', 'blue'), prof('p2', s('Juego', 'Gaming'), 'device-gamepad-2', 'purple'), prof('p3', s('Lectura', 'Reading'), 'book', 'green'), prof('p4', s('Viaje', 'Travel'), 'plane', 'orange')], active: 'p1', before: null };
  const notes: Note[] = [s('Comprar pan', 'Buy bread'), s('Llamar al taller por la revisión del coche', 'Call the garage about the car service'), s('Preparar la presentación', 'Prepare the presentation')].map((text, i) => ({ id: `n${i}`, text, done: i === 2, at: Date.now() - i * H }));
  let n = 0;
  const wave = (base: number, amp: number, k: number) => Math.max(1, Math.min(99, base + Math.sin(n / k) * amp));
  const snapshot = () => {
    n++;
    const t = Date.now();
    return { t, host, os: 'Windows 11', uptime: 11_000, cpu: { name: s('CPU de 8 núcleos', '8-core CPU'), pct: wave(34, 14, 4), cores: Array.from({ length: 16 }, (_, i) => wave(30, 25, 3 + i)), temp: 54 }, mem: { used: 14.2 * G, total: 32 * G },
      gpu: { name: s('Tarjeta gráfica', 'Graphics card'), pct: wave(46, 18, 5), temp: 61, power: 112, fan: 38, vramUsed: 4.1 * G, vramTotal: 12 * G }, disks: [{ name: 'C:', used: 412 * G, total: 931 * G }, { name: 'D:', used: 1200 * G, total: 1862 * G }],
      net: { down: 8_000_000, up: 1_200_000 }, ping: 14, procs: [s('editor', 'editor'), s('navegador', 'browser'), s('música', 'music'), s('correo', 'mail'), s('juego', 'game')].map((name, i) => ({ pid: 100 + i, name, cpu: 9 - i, mem: (5 - i) * 2e8, started: t - H })), battery: null,
      media: { title: s('Luces de la costa', 'Lights on the Shore'), artist: s('Los Faroles', 'The Lanterns'), album: s('Verano lento', 'Slow Summer'), playing: true, length: 214_000, at: 79_000, seek: true, shuffle: true, repeat: 'all', cover: 'demo', source: 'Spotify.exe' },
      weather: { city: 'Madrid', temp: 21, code: 2, day: true, days: [0, 1, 2, 3, 4].map((i) => ({ date: day(i), code: [2, 0, 1, 61, 3][i], max: 24 - i, min: 13 - i, rain: [10, 0, 5, 80, 30][i], sunrise: `${day(i)}T07:12`, sunset: `${day(i)}T19:46` })),
        hours: [10, 11, 12, 13, 14, 15, 16, 17, 18].map((h, i) => ({ time: `${day(0)}T${h}:00`, temp: 21 + (i % 4), code: i > 5 ? 61 : 2, day: true, rain: [0, 0, 5, 10, 20, 35, 65, 70, 40][i] })), feels: 20, humidity: 58, wind: 12, uv: 5 },
      audio: { master: { volume: 64, muted: false }, mic: { volume: 80, muted: true }, apps: ([['spotify', 'Spotify', 55], ['chrome', 'Google Chrome', 72], ['discord', 'Discord', 88], ['game', s('Juego', 'Game'), 40]] as const).map(([id, name, volume]) => ({ id, name, volume, muted: false })),
        outputs: [{ id: 'o1', name: s('Auriculares inalámbricos', 'Wireless headphones'), current: true }, { id: 'o2', name: s('Altavoces', 'Speakers'), current: false }],
        mics: [{ id: 'm1', name: s('Auriculares inalámbricos', 'Wireless headphones'), current: true }, { id: 'm2', name: s('Micrófono USB', 'USB microphone'), current: false }, { id: 'm3', name: s('Cámara web', 'Webcam'), current: false }] },
      obs: { recording: false, streaming: false, connected: true, scenes: [s('Escritorio', 'Desktop'), s('Cámara', 'Camera')], scene: s('Cámara', 'Camera') }, game: { id: 'epic:1', store: 'epic', app: '1', name: s('Juego de ejemplo', 'Sample game'), minutes: 1240, since: t - 40 * M }, discord: null, call: null,
      levels: { micMuted: false, bandCount: 24, out: Array.from({ length: 10 }, (_, i) => 0.5 + 0.3 * Math.sin(n + i)), mic: Array.from({ length: 10 }, () => 0.3), bands: Array.from({ length: 240 }, (_, i) => 0.4 + 0.3 * Math.sin(n + i)) }, fps: { value: 118, denied: false }, watch: null } as unknown as Snapshot;
  };
  const quote = (symbol: string, name: string, price: number, pct: number) => ({ symbol, name, type: 'EQUITY', currency: 'USD', price, pct, change: (price * pct) / 100, open: true, series: Array.from({ length: 40 }, (_, i) => price * (1 + Math.sin(i / 4) * 0.003)) });
  const pcs = [{ id: 'a', name: host, system: 'windows' }, { id: 'b', name: 'MacBook', system: 'mac' }];
  const windows = [s('Notas', 'Notes'), s('Música', 'Music'), s('Hojas de cálculo', 'Spreadsheets'), s('Correo', 'Mail'), s('Mapas', 'Maps')].map((app, i) => ({ id: String(i + 1), pid: 500 + i, app, title: `${app} — ${s('documento de ejemplo', 'sample document')}`, icon: '', min: i === 3, max: false, front: i === 1, screen: 0 }));
  const answers: Record<string, ((q: URLSearchParams) => unknown) | undefined> = {
    '/api/ping': () => ({}), '/api/profiles': () => profiles, '/api/windows': () => ({ list: windows, noPictures: true }), '/api/windows/tabs': () => ({ list: null }),
    '/api/pcs': () => ({ list: [{ ...pcs[0], viewing: true, cpu: 34, mem: 44, temp: 54, battery: null }, { ...pcs[1], viewing: false, cpu: 12, mem: 61, temp: null, battery: { pct: 82, charging: true } }] }),
    '/api/files': (q) => ({ folder: '', outbox: (q.get('pc') === 'b' ? [[s('Presentación.pdf', 'Presentation.pdf'), 2.4e6]] : [[s('Fotos del viaje.zip', 'Trip photos.zip'), 48e6], [s('Contrato firmado versión final.docx', 'Signed contract final version.docx'), 9e4]]).map(([name, size], i) => ({ name, size, time: Date.now() - i * H })) }),
    '/api/files/pass': () => ({ at: 640_000, size: 1_000_000, done: true }), '/api/allow': () => ({ ok: true }),
    '/api/clipboard': () => ({ hidden: false, pcs, items: [{ id: '1', text: s('https://example.com/receta-de-pan', 'https://example.com/bread-recipe'), time: 2, from: 'pc', pc: pcs[1] }, { id: '2', text: s('Reunión el jueves a las 10:30', 'Meeting on Thursday at 10:30'), time: 1, from: 'pc', pc: pcs[0] }] }),
    '/api/screens': () => ({ mode: 'extend', list: [{ id: 'a', primary: true, width: 2560, height: 1440, brightness: 70 }, { id: 'b', primary: false, width: 1920, height: 1080, brightness: 45 }] }),
    '/api/market': () => ({ at: Date.now(), failed: [], quotes: [quote('DEMO', s('Empresa de ejemplo', 'Sample Company'), 184.2, 1.4), quote('NUBE', s('Nube y Compañía', 'Cloud & Company'), 92.75, -0.8), quote('FONDO', s('Fondo mundial', 'World fund'), 431.1, 0.5)] }),
    '/api/ai/history': () => ({ days: [], rows: Array.from({ length: 28 }, (_, i) => ({ day: day(i - 27), project: i % 2 ? shop : food, tokens: (i % 7) * 60_000 })) }), '/api/ai/projects': () => ({ list: [{ path: 'x', name: shop, time: Date.now() }] }),
    '/api/tasks': () => ({ canClose: true, apps: windows.map((w) => ({ pid: w.pid, started: 1, name: w.app, title: w.title, windows: 1, hung: false, icon: '' })), procs: windows.map((w, i) => ({ pid: w.pid, name: w.app, cpu: 8 - i, mem: (5 - i) * 2e8, started: 1 })) }),
    '/api/games': () => ({ list: [s('Juego de ejemplo', 'Sample game'), s('Carreras', 'Racing'), s('Castillos', 'Castles'), s('Naves', 'Spaceships')].map((name, i) => ({ id: `epic:${i + 1}`, store: 'epic', app: String(i + 1), name, played: Date.now() - i * 24 * H, minutes: 600 - i * 100 })) }),
    '/api/speed': () => ({ running: false, problem: null, history: [{ at: Date.now() - H, down: 312, up: 48, ping: 12 }, { at: Date.now() - 30 * H, down: 298, up: 45, ping: 13 }] }),
    '/api/parcels': () => [{ id: 'k1', name: s('Zapatillas', 'Trainers'), carrier: 'dhl', number: '000000000019' }], '/api/photos': () => ({ problem: 'none' }),
  };
  /** What the panel would hear from that PC. Changes to the design and what comes from the internet are the phone's: undefined. */
  const answer = (method: string, path: string): unknown => {
    const u = new URL(path, 'http://sample');
    if (/^\/api\/(edit|search|fetch|pictures)\b/.test(u.pathname)) return undefined;
    return method === 'GET' ? answers[u.pathname]?.(u.searchParams) : { ok: true };
  };
  return { ai, calendar, profiles, notes, snapshot, answers, answer };
}

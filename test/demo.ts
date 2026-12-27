/** An invented computer that serves the built panel, for looking at it without any real one: everything in it is made up. */
import { createHash } from 'node:crypto';
import { ownSettings, remember, type Before } from '../shared/designs.ts';
import { areFans } from '../shared/fans.ts';
import fs from 'node:fs';
import http, { type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';
import { defaultAlerts } from '../shared/alerts.ts';
import { defaultAutoPages } from '../shared/autopages.ts';
import { homePage, type Page } from '../shared/layout.ts';
import { readyGroup } from '../shared/readygroups.ts';
import { readParcels, type Parcel } from '../shared/packages.ts';
import { isGameArt } from '../shared/pictures.ts';
import { defaultQuiet } from '../shared/quiet.ts';
import { invent } from '../web/src/sample.ts';
import { sampleHouse } from '../web/src/samplehouse.ts';

const web = path.resolve(import.meta.dirname, '..', 'web', 'dist');
export const built = fs.existsSync(path.join(web, 'index.html'));
/** What the real page may show and reach, so that a picture it would refuse is refused here too. */
const policy = /'Content-Security-Policy': "(default-src 'self'[^"]*)"/.exec(fs.readFileSync(path.resolve(import.meta.dirname, '..', 'agent', 'server.ts'), 'utf8'))![1];
const usual = { lang: 'es', dayTheme: 'light', nightTheme: 'midnight', hiddenThemes: [], rest: 0, theme: 'midnight', themes: [], accent: '', corners: 'round', textSize: 'normal', autoTheme: false, units: 'C', city: { name: 'Madrid', lat: 40.4, lon: -3.7 },
  ping: true, allowKill: true, vibrate: false, score: true, updates: false, market: ['DEMO'], notify: [], alerts: defaultAlerts(), autoPages: defaultAutoPages(), fans: [], quiet: defaultQuiet(), house: [], gameArt: {} };
const b = (id: string, name: string, icon: string, color: string) => ({ id, name, icon, color, confirm: false, image: '' });
const groupsIn = (lang: 'es' | 'en') => {
  const s = (es: string, en: string) => (lang === 'es' ? es : en);
  const groups: object[] = [{ id: 'g1', name: s('Trabajo', 'Work'), buttons: [b('b1', 'Editor', 'brand-vscode', 'blue'), b('b2', s('Navegador', 'Browser'), 'brand-chrome', 'orange'), b('b3', 'GitHub', 'brand-github', 'purple'), b('b4', s('Música', 'Music'), 'brand-spotify', 'green'),
  b('b5', s('Vídeos', 'Videos'), 'brand-youtube', 'red'), b('b6', s('Juegos', 'Games'), 'device-gamepad-2', 'teal'), b('b7', s('Viajes', 'Travel'), 'plane', 'pink'), b('b8', s('Lectura', 'Reading'), 'book', 'yellow')] }];
  let n = 0;
  for (const kind of ['browser', 'calls'] as const) {
    const g = readyGroup(kind, 'windows', lang, () => `r${++n}`);
    if (g) groups.push({ id: g.id, name: g.name, apps: (g.apps ?? []).map((a) => a.app), buttons: g.buttons.map(({ steps: _, ...x }) => ({ ...x, image: '' })) });
  }
  return groups;
};
/** Invented covers of other colours, by the name `media.cover` gives. */
const covers: Record<string, [string, string, string]> = { white: ['#ffffff', '#f1efe8', '#e8eef2'], grey: ['#151515', '#8a8a8a', '#dedede'], loud: ['#ff3b1f', '#ffe14a', '#13a8ff'] };
const cover = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'web', 'public', 'sample.svg'));
const types: Record<string, string> = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', html: 'text/html', webmanifest: 'application/json', woff2: 'font/woff2' };

/** A made-up window of 1600 x 900: red says how far right it is, green how far down. */
const crc = (b: Buffer) => { const n = Buffer.alloc(4); n.writeUInt32BE(zlib.crc32(b)); return n; };
const chunk = (type: string, data: Buffer) => { const n = Buffer.alloc(4), t = Buffer.concat([Buffer.from(type), data]); n.writeUInt32BE(data.length); return Buffer.concat([n, t, crc(t)]); };
export function drawn(p: { x: number; y: number; w: number; h: number; px: number }): Buffer {
  const W = Math.min(300, p.px), H = Math.max(1, Math.round(W * (p.h * 900) / (p.w * 1600))), raw = Buffer.alloc(H * (W * 3 + 1));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = p.x + p.w * (i + .5) / W, y = p.y + p.h * (j + .5) / H, line = (x * 10) % 1 < .02 || (y * 6) % 1 < .02;
    raw.set([Math.round(x * 255), Math.round(y * 255), line ? 255 : 90], j * (W * 3 + 1) + 1 + i * 3);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export async function demo(port = 0, lang: 'es' | 'en' = 'es') {
  const house = sampleHouse(lang === 'es');
  const { ai, calendar, profiles, notes, snapshot, answers: api } = invent(lang), groups = groupsIn(lang), settings = { ...usual, lang };
  let shown = groups;
  let pages: Page[] = [homePage()];
  const open = new Set<ServerResponse>(), missing = new Set<string>();
  let patch: Record<string, unknown> = {};
  let without: { design: string; designs: unknown[]; pc: string; pcs: { id: string; name: string; system: string; at: number }[] } | null = null;
  const asked: string[] = [];
  let before: Before[] = [];
  let parcels = api['/api/parcels']!(new URLSearchParams()) as Parcel[];
  /** Pages kept to add them again. */
  let kept: Page[] = [];
  /** What a public page or picture answers; without `body`, the invented cover. */
  let internet: ((url: string, image: boolean) => { body?: string | Buffer; head?: Record<string, string> } | undefined | Promise<{ body: Buffer; head: Record<string, string> }>) | null = null;
  /** The PC's games and the picture of each. */
  let games: { list: unknown[]; cover: (id: string) => { type: string; body: string | Buffer } | null } | null = null;
  /** The windows open on the PC, and how a piece of one looks; a number is the answer's status. */
  let touched = 'ok', windows: unknown[] = [], follows: ((part: { id: string; x: number; y: number; w: number; h: number; px: number; seen: string }) => number | { body: Buffer; about: string }) | null = null;
  /** What the PC does when its sound is changed: whether it could. */
  let sounds: ((change: Record<string, unknown>) => boolean) | null = null;
  /** The settings page, as a PC or a phone serves it. */
  const pictures = new Map<string, string>();
  let admin: { settings: object; pages: Page[]; designs?: { id: string; pages: Page[] | null }[] } & Record<string, unknown> | null = null;
  const say = (res: ServerResponse, event: string, data: unknown) => void res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url!, 'http://demo');
    if (url.pathname === '/api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      open.add(res);
      req.on('close', () => open.delete(res));
      if (without) { for (const [event, data] of Object.entries({ settings, sample: without, pages, buttons: shown })) say(res, event, data); return; }
      for (const [event, data] of Object.entries({ settings, buttons: shown, ai, calendar, profiles, notes, timer: null })) say(res, event, data);
      for (let i = 0; i < 40; i++) say(res, 'snapshot', { ...snapshot(), ...patch });
      say(res, 'pages', pages);
      return;
    }
    if (url.pathname === '/api/fetch' && internet) {
      const image = url.searchParams.get('kind') === 'image';
      void Promise.resolve().then(() => internet!(url.searchParams.get('url')!, image)).then((r) => res.writeHead(200, { 'Content-Type': image ? types.svg : 'text/xml', ...r?.head }).end(r?.body ?? cover), () => res.writeHead(502).end());
      return;
    }
    if (games && url.pathname === '/api/games/cover') { const c = games.cover(url.searchParams.get('id')!); if (c) res.writeHead(200, { 'Content-Type': c.type }).end(c.body); else res.writeHead(404).end(); return; }
    if (games && url.pathname === '/api/games') {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => { if (req.method === 'POST') asked.push(`POST ${url.pathname} ${text}`); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, list: games!.list })); });
      return;
    }
    // Its screen, which the panel measures by itself.
    if (url.pathname === '/api/edit/before') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ list: before })); return; }
    if (url.pathname === '/api/edit/screen') { req.resume(); res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}'); return; }
    if (url.pathname === '/api/cover') { const own = covers[url.searchParams.get('v') ?? '']; res.writeHead(200, { 'Content-Type': types.svg }).end(own ? `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${own[0]}"/><circle cx="90" cy="110" r="80" fill="${own[1]}"/><rect x="150" y="170" width="150" height="130" fill="${own[2]}"/></svg>` : cover); return; }
    if (without && url.pathname.startsWith('/api/')) {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => {
        if (req.method !== 'GET') {
          asked.push(`${req.method} ${url.pathname} ${text}`);
          const { id } = JSON.parse(text);
          without = { ...without!, ...(url.pathname.endsWith('pc') ? { pc: id } : { design: id }) };
          for (const r of open) say(r, 'sample', without);
        } else if (url.pathname !== '/api/search/apps' && url.pathname !== '/api/pc-system' && url.pathname !== '/api/ping' && url.pathname !== '/api/fetch' && url.pathname !== '/api/search/icon') asked.push(`GET ${url.pathname}`);
        const list = without!.pcs.find((p) => p.id === without!.pc)?.at ? [{ name: 'Editor', target: 'editor' }] : [];
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, list, system: 'windows' }));
      });
      return;
    }
    if (admin && url.pathname.startsWith('/api/admin/') && !url.pathname.startsWith('/api/admin/house')) {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => {
        const a = admin!, body = text ? JSON.parse(text) : null, door = url.pathname.slice(11);
        if (req.method !== 'GET' && door !== 'preview') asked.push(`${req.method} ${url.pathname}${url.search} ${text}`);
        if (req.method === 'PATCH' && door === 'settings') a.settings = { ...a.settings, ...body };
        if (req.method === 'PUT' && door === 'pages') { const whose = url.searchParams.get('device') ?? '', now = whose ? a.designs?.find((d) => d.id === whose)?.pages : a.pages; if (now && body && !url.searchParams.has('more')) before = remember(before, whose, now, body, Date.now()); if (whose) a.designs = a.designs?.map((d) => (d.id === whose ? { ...d, pages: body } : d)); else a.pages = body; }
        if (door === 'name') a.designs = a.designs?.map((d) => (d.id === `pc-${body.id}` ? { ...d, name: body.name } : d));
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(door === 'kept' ? { list: [] } : door === 'before' ? { list: before.filter((b) => b.whose === (url.searchParams.get('device') ?? '')) } : door === 'pair' ? {} : a));
      });
      return;
    }
    if (url.pathname === '/api/ring' || url.pathname === '/api/order' || url.pathname === '/api/calendar/join' || (req.method === 'PUT' && url.pathname === '/api/edit/pages') || (req.method === 'PATCH' && url.pathname === '/api/edit/settings')) {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => { // As strict as a real one: only what a panel may change, and favourites as they must be.
        const patch = url.pathname === '/api/edit/settings' ? JSON.parse(text) : {}, ok = Object.keys(patch).every((k) => ownSettings.includes(k as never)) && (!('fans' in patch) || areFans(patch.fans)) && (!('gameArt' in patch) || isGameArt(patch.gameArt));
        if (ok) asked.push(`${req.method} ${url.pathname}${url.search} ${text}`);
        res.writeHead(ok ? 200 : 400, { 'Content-Type': 'application/json' }).end(ok ? '{"ok":true}' : '{"error":"bad-value"}'); });
      return;
    }
    if (url.pathname === '/api/house/camera') { res.writeHead(200, { 'Content-Type': types.svg }).end(cover); return; }
    if (url.pathname.startsWith('/api/house') || (admin && url.pathname.startsWith('/api/admin/house'))) {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => {
        if (req.method !== 'GET') asked.push(`${req.method} ${url.pathname} ${text}`);
        const said = house(req.method!, url.pathname.replace('/admin/', '/'), text ? JSON.parse(text) : undefined);
        res.writeHead(said === undefined ? 404 : 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(said ?? { error: 'demo' }));
      });
      return;
    }
    // The pictures behind themes, as agent/pictures.ts keeps them.
    if (url.pathname === '/api/pictures') {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => {
        const id = url.searchParams.get('id') ?? '', data = text && JSON.parse(text).data;
        if (data) { const name = createHash('sha256').update(data).digest('hex').slice(0, 32); pictures.set(name, data); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id: name })); return; }
        res.writeHead(pictures.has(id) ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(pictures.has(id) ? { data: pictures.get(id) } : { error: 'no-picture' }));
      });
      return;
    }
    if (url.pathname === '/api/edit/kept') {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => { if (req.method === 'PUT') kept = JSON.parse(text); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, list: kept })); });
      return;
    }
    if (url.pathname === '/api/pc-system' || url.pathname === '/api/search/apps') {
      const list = ['Calculadora', 'Google Chrome', 'Spotify', 'Visual Studio Code', 'Steam', 'Paint', 'Explorador de archivos', 'Audacity', 'Blender', 'Notas'].map((name) => ({ name, target: `t-${name}` }));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ list, system: 'windows' }));
      return;
    }
    if (follows && url.pathname === '/api/windows/touch') {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => { asked.push(`touch ${text}`); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ state: touched })); });
      return;
    }
    if (follows && url.pathname === '/api/windows/live') {
      const q = url.searchParams, n = (k: string) => Number(q.get(k)), r = follows({ id: q.get('id')!, x: n('x'), y: n('y'), w: n('w'), h: n('h'), px: n('px'), seen: q.get('seen')! });
      if (typeof r === 'number') { res.writeHead(r).end(); return; }
      res.writeHead(200, { 'Content-Type': 'image/png', 'X-Window': r.about }).end(r.body);
      return;
    }
    if (follows && url.pathname === '/api/windows') {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => { if (req.method === 'POST') asked.push(`POST ${url.pathname} ${text}`); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, list: windows })); });
      return;
    }
    if (sounds && url.pathname === '/api/audio') {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => { asked.push(`POST ${url.pathname} ${text}`); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: sounds!(JSON.parse(text)) })); });
      return;
    }
    if (url.pathname === '/api/parcels') {
      let text = '';
      req.on('data', (d) => (text += d)).on('end', () => { if (req.method === 'PUT') { const next = readParcels(JSON.parse(text)); if (!next) { res.writeHead(400).end('{}'); return; } parcels = next; } res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(parcels)); });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const f = api[url.pathname];
      if (!f) missing.add(url.pathname);
      res.writeHead(f ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(f ? f(url.searchParams) : { error: 'demo' }));
      return;
    }
    const file = path.join(web, url.pathname === '/' || url.pathname === '/panel' ? 'index.html' : url.pathname === '/settings' ? 'settings.html' : url.pathname);
    if (!file.startsWith(web) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': types[file.split('.').pop()!] ?? 'application/octet-stream', 'Content-Security-Policy': policy }).end(fs.readFileSync(file));
  });
  const beat = setInterval(() => { if (!without) for (const r of open) say(r, 'snapshot', { ...snapshot(), ...patch }); }, 1000);
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/panel`, missing,
    show(next: Page[]) { pages = next; for (const r of open) say(r, 'pages', pages); },
    /** Turns on the settings page, at /settings, with this state over an ordinary one. */
    /** The designs there were before, for the panel. */
    had(list: Page[][]) { before = list.map((pages, i) => ({ at: Date.UTC(2026, 11, 20 - i, 15, 30), whose: '', pages })); },
    admin(over: Record<string, unknown>, control: object) {
      admin = { version: '0', autostart: false, settings, connection: { port: 8766, wifi: true, remote: false }, control, pages, ai: { claude: false, codex: false, answers: true, chat: false, tasks: false, github: false, copilotCredits: 0, hasToken: false, hooks: false }, kept: [],
        devices: [], addresses: [], fingerprint: 'AB:CD', androidApp: false, calendar: { feeds: [], weekStart: 1, join: true }, feeds: {}, system: 'windows', ...over } as typeof admin;
      return admin!;
    },
    /** As a phone serves it when no PC is connected, and what the page asked it. */
    alone(state: NonNullable<typeof without>) { without = state; }, asked,
    /** Changes the settings, as the phone's own do. */
    /** Only so many groups of buttons. */
    groups(n: number) { shown = groups.slice(0, n); for (const r of open) say(r, 'buttons', shown); },
    sets(next: Record<string, unknown>) { Object.assign(settings, next); for (const r of open) say(r, 'settings', settings); },
    /** The internet the widgets see. */
    online(next: NonNullable<typeof internet>) { internet = next; },
    plays(list: unknown[], cover: NonNullable<typeof games>['cover'] = () => null) { games = { list, cover }; },
    shows(list: unknown[], look: NonNullable<typeof follows>) { windows = list; follows = look; },
    /** What the next touches on it end in. */
    answers(state: string) { touched = state; },
    hears(does: NonNullable<typeof sounds>) { sounds = does; },
    /** Any other news. */
    tells(event: string, data: unknown) { for (const r of open) say(r, event, data); },
    /** Changes what the PC says. */
    says(next: Record<string, unknown>) { patch = next; },
    stop() { clearInterval(beat); server.closeAllConnections(); server.close(); },
  };
}

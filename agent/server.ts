import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import type net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';
import { hears, inside, type Page } from '../shared/layout.ts';
import type { AdminState, CustomTheme, DiscordAction, Group, OpenApp, PairInfo, Settings, Step, Tasks } from '../shared/types.ts';
import { table } from '../shared/actions.ts';
import type { ReadyId } from '../shared/readygroups.ts';
import { appButton, appsGroup, groupsOf, withGroups } from '../shared/systems.ts';
import { AutoBackup } from './autobackup.ts';
import { Pictures } from './pictures.ts';
import { pictureMost } from '../shared/pictures.ts';
import { ownSettings, keptBefore, remember } from '../shared/designs.ts';
import { callActions, ringActions, discordActions, discordKeys, gameId, repeats } from '../shared/types.ts';
import type { InstalledApp } from './desktop.ts';
import { parseKeys } from './keys.ts';
import { fetchPublic, type Fetched } from './fetcher.ts';
import { readParcels } from '../shared/packages.ts';
import type { Certificate } from './certificate.ts';
import { setAutostart } from './background.ts';
import { hooksInstalled, setHooks } from './claude.ts';
import { isCustomTheme, isTheme, mergeAi, mergeConnection, mergeSettings, type Store, type StoredDevice } from './config.ts';
import { Ai } from './ai.ts';
import { Crew } from './crew.ts';
import { Calendars, readCalendar } from './calendar.ts';
import { forPanel, isMediaAction, isSystemAction, isTarget, isVolume, isWeb, readControl, readSteps, runAll, runSteps, thisSystem, type Tools } from './control.ts';
import { profileSteps, readBefore, readProfiles } from '../shared/profiles.ts';
import { AppIcons, iconTarget } from './icons.ts';
import { canAnswer, isCells, readKept, readPages, reorder, arrange } from './pages.ts';
import { isAllowed, localAddresses, originOf, wakeAddresses } from './network.ts';
import { describeAgent, findDevice, newDeviceKey, PairingCode } from './pairing.ts';
import { programName } from './desktop.ts';
import { protectedNames, sameStart, Sampler } from './sampler.ts';
import { searchCity } from './weather.ts';
import { MarketWatch, searchSymbols } from './market.ts';
import { HouseLink } from './house.ts';
import { Notices } from './notices.ts';
import { changeNotes, ClipBook, FileBox, ShutdownTimer } from './desk.ts';
import { displayModes, readTouch, timerActions, windowActions, type DisplayMode, type TimerAction, type WindowAction, type WindowInfo } from '../shared/desk.ts';
import { thingId } from '../shared/house.ts';
import { defaultNotify } from '../shared/notices.ts';
import { marketRanges, type MarketRange } from '../shared/market.ts';

const COOKIE = '__Host-deskpilot';
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  '.apk': 'application/vnd.android.package-archive',
};

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, code: string) { super(code); this.status = status; }
}

type Req = http.IncomingMessage;
type Res = http.ServerResponse;

async function readJson(req: Req, limit = 16_384): Promise<any> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'json-only');
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new HttpError(413, 'too-large');
  }
  try { return JSON.parse(body); } catch { throw new HttpError(400, 'bad-json'); }
}

function send(res: Res, status: number, body: unknown, headers: http.OutgoingHttpHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

export interface AppOptions {
  store: Store; cert: Certificate; webDir: string; version: string; adminPort: number;
  /** Whether it starts with the system; null where it cannot. */
  autostart?: boolean | null;
  quit?: () => void;
}

/**
 * Two servers over the same data:
 * - admin: plain HTTP on 127.0.0.1 only. Settings, pairing and a preview of the panel.
 * - panel: HTTPS for phones and tablets. Every request needs a paired device's key.
 */
export class App {
  private readonly o: AppOptions;
  private readonly code = new PairingCode();
  private readonly streams = new Map<Res, string | null>();
  /** The editor watches the readings too, but nobody can answer anything there. */
  private readonly editors = new WeakSet<Res>();
  /** What the editors are trying out, by design: '' is everyone's, otherwise a device's id. Panels show it, but it is not saved. */
  private readonly drafts = new Map<string, Page[]>();
  /** A theme being made, shown on every panel until it is saved or left. */
  private themeDraft: CustomTheme | null = null;
  private draftTimer: NodeJS.Timeout | undefined;
  private readonly sampler: Sampler;
  private readonly ai: Ai;
  private readonly crew: Crew;
  private readonly calendars: Calendars;
  private readonly admin: http.Server;
  private panel: https.Server | null = null;
  private readonly running = new Set<string>();
  private readonly icons: AppIcons;
  /** Pictures of the open apps, by program file: '' while one is being read or when there is none. */
  private readonly taskIcons = new Map<string, { name: string; data: Buffer | null }>();
  private readonly market = new MarketWatch();
  private readonly notices: Notices;
  private readonly home: HouseLink;
  private readonly timer: ShutdownTimer;
  private readonly clip: ClipBook;
  private readonly files: FileBox;
  private readonly backup: AutoBackup;
  private readonly pictures: Pictures;
  autostart: boolean | null;
  /** Called when the language or the start with the system changes. */
  onchange: () => void = () => {};

  constructor(o: AppOptions) {
    this.o = o;
    this.autostart = o.autostart ?? null;
    this.sampler = new Sampler(() => o.store.config.settings, () => o.store.config.control.obs, (s) => this.broadcast('snapshot', s), () => this.streams.size > 0 && this.everyPage.some((p) => inside([...p.phone, ...p.tablet]).some((w) => hears(w))));
    this.calendars = new Calendars(() => o.store.config.calendar, () => this.streams.size > 0, () => this.broadcast('calendar', this.calendars.view()));
    this.crew = new Crew(() => this.ai.tell());
    this.ai = new Ai(() => o.store.config.ai, o.store.dir, () => [...this.streams.keys()].some((r) => !this.editors.has(r)) && canAnswer(this.everyPage), () => this.broadcast('ai', this.ai.state()), this.crew);
    this.home = new HouseLink(() => o.store.config.houseKey, (k) => { o.store.config.houseKey = k; o.store.save(); });
    this.notices = new Notices(this.sampler.desktop, () => o.store.config.settings.notify, () => this.streams.size > 0, (n) => this.broadcast('notice', n));
    this.timer = new ShutdownTimer((a) => this.sampler.desktop.system(a), async () => (await this.sampler.platform.media())?.playing ?? null, () => this.broadcast('timer', this.timer.state));
    this.clip = new ClipBook(this.sampler.desktop);
    this.files = new FileBox(() => o.store.config.settings.lang);
    this.pictures = new Pictures(o.store.dir);
    this.pictures.tidy(JSON.stringify(o.store.config));
    this.backup = new AutoBackup(o.store, undefined, undefined, this.pictures);
    this.admin = http.createServer((req, res) => this.handle(req, res, true));
    this.icons = new AppIcons(o.store.dir, (target) => this.idle(() => this.sampler.desktop.icon(target)));
  }

  /** The buttons of this PC's system. */
  private get groups(): Group[] { return groupsOf(this.o.store.config.control, thisSystem) ?? []; }
  private get buttons() { return forPanel(this.groups, (b) => this.icons.get(iconTarget(b))?.name ?? ''); }

  /** Icons take a moment to read, so the buttons go out first and again once they are ready. */
  private loadIcons(fresh: boolean) {
    this.icons.load(this.groups, fresh)
      .then((changed) => { if (changed) this.broadcast('buttons', this.buttons); })
      .catch((e) => console.error('icons:', e));
  }

  async start(): Promise<void> {
    await listen(this.admin, this.o.adminPort, '127.0.0.1');
    // Claude Code's hook finds Phone Deck through this file, not through its own settings.
    fs.writeFileSync(this.hookFile, JSON.stringify({ port: this.o.adminPort, key: this.o.store.config.ai.hookKey }), { mode: 0o600 });
    await this.openPanel();
    this.loadIcons(false);
    this.notices.start();
    this.calendars.start();
  }

  /** Once: a group with the usual apps this PC has, before the others. */
  async addApps(): Promise<void> {
    const { config } = this.o.store;
    if (config.added.includes('apps')) return;
    const apps = await this.idle(() => this.sampler.desktop.apps());
    if (!apps.length || config.added.includes('apps')) return;
    const group = appsGroup(thisSystem, apps, config.settings.lang), taken = new Set(this.groups.flatMap((g) => [g.id, ...g.buttons.map((b) => b.id)]));
    group.buttons = group.buttons.filter((b) => !taken.has(b.id));
    if (group.buttons.length && !taken.has(group.id) && this.groups.length < 20) config.control = withGroups(config.control, thisSystem, [group, ...this.groups]);
    config.added.push('apps');
    this.o.store.save();
    this.broadcast('buttons', this.buttons);
    this.loadIcons(false);
  }

  private deviceOf(id: string | null) { return id ? this.o.store.config.devices.find((d) => d.id === id) : undefined; }

  /** The pages a device shows: its own design if it has one, otherwise everyone's. */
  private pagesFor(id: string | null): Page[] {
    const d = this.deviceOf(id);
    if (d?.pages) return this.drafts.get(d.id) ?? d.pages;
    return this.drafts.get('') ?? this.o.store.config.pages;
  }

  private settingsFor(id: string | null): Settings {
    const s = this.o.store.config.settings, t = this.themeDraft;
    if (t) return { ...s, themes: [...s.themes.filter((x) => x.id !== t.id), t], theme: t.id };
    const own = this.deviceOf(id)?.theme;
    return own ? { ...s, theme: own } : s;
  }

  private get everyPage(): Page[] {
    const { pages, devices } = this.o.store.config;
    return [pages, ...devices.map((d) => d.pages ?? []), ...this.drafts.values()].flat();
  }

  private tryOut(target: string, pages: Page[] | null) {
    if (pages) this.drafts.set(target, pages);
    else this.drafts.delete(target);
    this.keepDrafts();
    this.broadcast('pages', (id: string | null) => this.pagesFor(id));
  }

  private tryTheme(theme: CustomTheme | null) {
    this.themeDraft = theme;
    this.keepDrafts();
    this.broadcast('settings', (id: string | null) => this.settingsFor(id));
  }

  /** An editor that was closed by force must not leave the panels on its draft for ever. */
  private keepDrafts() {
    clearTimeout(this.draftTimer);
    if (this.drafts.size || this.themeDraft) {
      this.draftTimer = setTimeout(() => { this.drafts.clear(); this.tryTheme(null); this.broadcast('pages', (id: string | null) => this.pagesFor(id)); }, 5 * 60_000).unref();
    }
  }

  private get hookFile() { return path.join(this.o.store.dir, 'hook.json'); }

  async stop(): Promise<void> {
    clearTimeout(this.draftTimer);
    this.backup.stop();
    this.ai.stop();
    this.crew.stop();
    this.calendars.stop();
    this.sampler.stop();
    this.notices.stop();
    this.timer.stop();
    await Promise.all([close(this.admin), this.panel && close(this.panel)]);
  }

  private async openPanel(): Promise<void> {
    const c = this.o.store.config.connection;
    const server = https.createServer({ key: this.o.cert.key, cert: this.o.cert.cert }, (req, res) => this.handle(req, res, false));
    // Dropped before TLS: an address that is not allowed learns nothing.
    server.on('connection', (socket: net.Socket) => { if (!isAllowed(socket.remoteAddress, this.o.store.config.connection)) socket.destroy(); });
    await listen(server, c.port, c.wifi || c.remote ? '0.0.0.0' : '127.0.0.1');
    this.panel = server;
  }

  /** `data` can depend on the device, for what each one shows differently. */
  private broadcast(event: string, data: unknown) {
    const texts = new Map<string | null, string>();
    const text = (id: string | null) => {
      if (!texts.has(id)) texts.set(id, `event: ${event}\ndata: ${JSON.stringify(typeof data === 'function' ? data(id) : data)}\n\n`);
      return texts.get(id)!;
    };
    for (const [res, id] of this.streams) {
      // A sleeping phone stops reading; drop it instead of queueing readings for hours.
      if (res.writableLength > 262_144) res.destroy();
      else if (id === null || this.deviceOf(id)) res.write(text(id));
      else res.destroy();
    }
  }

  private async handle(req: Req, res: Res, admin: boolean) {
    try {
      const host = req.headers.host ?? '';
      // A hostile web page can point its own domain at 127.0.0.1; its Host header gives it away.
      if (admin && host !== `127.0.0.1:${this.o.adminPort}` && host !== `localhost:${this.o.adminPort}`) throw new HttpError(403, 'bad-host');
      const origin = `${admin ? 'http' : 'https'}://${host}`;
      if (admin && req.method === 'POST' && req.url === '/api/hook') return await this.hook(req, res);
      if (admin && req.method === 'POST' && req.url?.startsWith('/api/agent/')) {
        this.prove(req);
        send(res, 200, {});
        if (req.url === '/api/agent/quit') setTimeout(() => this.o.quit?.(), 50);
        return;
      }
      if (req.method !== 'GET' && req.headers.origin !== origin) throw new HttpError(403, 'bad-origin');

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      const url = new URL(req.url ?? '/', origin);
      if (url.pathname.startsWith('/api/')) await this.api(req, res, url, admin);
      else this.file(req, res, url.pathname, admin);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      if (res.headersSent) res.destroy();
      else send(res, status, { error: e instanceof HttpError ? e.message : 'internal' });
    }
  }

  async changeAutostart(on: boolean): Promise<void> {
    await setAutostart(on);
    this.autostart = on;
    this.onchange();
  }

  /** Changes made on the phone itself: its pages, how it looks, and buttons for the apps this PC has. Never commands. */
  private async edit(route: string, url: URL, req: Req, res: Res, device: StoredDevice | null) {
    const { store } = this.o, { desktop } = this.sampler;
    const whose = device?.pages ? device.id : '';
    if (route === 'PUT /api/edit/pages') {
      this.keepPages(whose, checked(readPages)(await readJson(req, 4_000_000)));
      return send(res, 200, { ok: true });
    }
    if (route === 'GET /api/edit/kept') return send(res, 200, { list: store.config.kept });
    if (route === 'PUT /api/edit/kept') return this.keep(await readJson(req, 4_000_000), res);
    if (route === 'PUT /api/edit/screen') {
      const { long, short, cells } = (await readJson(req, 1000)) ?? {}, side = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) < 20_000;
      if (!side(long) || !side(short) || !isCells(cells)) throw new HttpError(400, 'bad-value');
      if (device && JSON.stringify(device.screen) !== JSON.stringify({ long, short, cells })) { device.screen = { long, short, cells }; store.save(); }
      return send(res, 200, { ok: true });
    }
    if (route === 'GET /api/edit/before') return send(res, 200, { list: store.config.before.filter((b) => b.whose === whose).slice(0, keptBefore).map(({ at, pages }) => ({ at, pages })) });
    if (route === 'PATCH /api/edit/settings') {
      const patch = await readJson(req, 100_000);
      if (typeof patch !== 'object' || patch === null || Object.keys(patch).some((k) => !ownSettings.includes(k as never))) throw new HttpError(400, 'bad-value');
      this.changeSettings(patch);
      // A device with a theme of its own takes the one chosen on it.
      if (device?.theme && patch.theme) { device.theme = patch.theme; store.save(); this.broadcast('settings', (id: string | null) => this.settingsFor(id)); }
      return send(res, 200, { ok: true });
    }
    if (route === 'GET /api/edit/cities') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
      try { return send(res, 200, q.length < 2 ? [] : await searchCity(q, store.config.settings.lang)); } catch { throw new HttpError(502, 'weather-service'); }
    }
    throw new HttpError(404, 'not-found');
  }

  private keep(list: unknown, res: Res) {
    this.o.store.config.kept = checked(readKept)(list);
    this.o.store.save();
    send(res, 200, { ok: true });
  }

  /** Saves the pages of a device, or everyone's (''), and keeps the ones they replace. */
  private keepPages(whose: string, next: Page[] | null, /** It goes on from the change before: that one kept how it was. */ more = false) {
    const { config } = this.o.store, d = whose ? this.deviceOf(whose) : null;
    const now = d ? d.pages : config.pages;
    if (now && next && !more) config.before = remember(config.before, whose, now, next, Date.now());
    if (d) d.pages = next; else if (next) config.pages = next;
    this.o.store.save();
    this.tryOut(whose, null);
  }

  /** The bad key, or null when all was well and every panel has been told. */
  private changeSettings(patch: unknown) {
    const { store } = this.o, before = { ...store.config.settings };
    const bad = mergeSettings(store.config.settings, patch);
    if (bad) throw new HttpError(400, `bad-value:${bad}`);
    store.save();
    const now = store.config.settings;
    // Choosing a theme ends one left on trial by an editor that was closed without leaving it.
    if (before.theme !== now.theme && this.themeDraft) this.tryTheme(null);
    if (before.city !== now.city || before.units !== now.units) this.sampler.resetWeather();
    if (before.lang !== now.lang) this.onchange();
    this.broadcast('settings', (id: string | null) => this.settingsFor(id));
  }

  /** Claude Code used from the panel: the conversation, tasks, and what its sessions did. */
  private async claude(route: string, url: URL, req: Req, res: Res) {
    const { chat, tasks } = this.o.store.config.ai, crew = this.crew;
    const allowed = (on: boolean) => { if (!on) throw new HttpError(403, 'disabled'); };
    const text = (v: unknown) => { if (typeof v !== 'string' || !v.trim() || v.length > 8000) throw new HttpError(400, 'bad-text'); return v; };
    const name = (v: unknown) => { if (typeof v !== 'string' || !v || v.length > 1000) throw new HttpError(400, 'bad-id'); return v; };
    const answer = async (order: { act: string; [key: string]: unknown }) => { const r = await crew.ask(order); if (!r) throw new HttpError(504, 'no-answer'); send(res, 200, r); };
    if (route === 'GET /api/ai/session') return answer({ act: 'detail', id: name(url.searchParams.get('id')) });
    if (route === 'GET /api/ai/history') return answer({ act: 'history' });
    if (route === 'GET /api/ai/projects') { allowed(tasks); return answer({ act: 'projects' }); }
    const body = req.method === 'POST' ? await readJson(req) : null;
    if (route === 'POST /api/ai/chat') { allowed(chat); return answer(body.fresh === true ? { act: 'chat-new' } : { act: 'chat', text: text(body.text) }); }
    if (route === 'POST /api/ai/task') { allowed(tasks); return answer(body.id ? { act: 'more', id: name(body.id), text: text(body.text) } : { act: 'task', path: name(body.path), text: text(body.text) }); }
    if (route === 'POST /api/ai/stop') return answer({ act: 'stop', id: name(body.id) });
    throw new HttpError(404, 'not-found');
  }

  /** Not a browser, so it proves itself with a key instead of an origin. */
  private prove(req: Req) {
    const sent = Buffer.from(req.headers.authorization ?? ''), expected = Buffer.from(`Bearer ${this.o.store.config.ai.hookKey}`);
    if (sent.length !== expected.length || !timingSafeEqual(sent, expected)) throw new HttpError(401, 'bad-key');
  }

  private async hook(req: Req, res: Res) {
    this.prove(req);
    const event = await readJson(req, 20_000_000);
    this.ai.hook(event, (body) => { if (!res.destroyed) send(res, 200, body); }, (f) => res.on('close', f));
  }

  private file(req: Req, res: Res, pathname: string, admin: boolean) {
    if (req.method !== 'GET') throw new HttpError(405, 'method');
    const page = pathname === '/' ? (admin ? 'settings.html' : 'index.html') : pathname === '/panel' ? 'index.html' : pathname.slice(1);
    if (!admin && page === 'settings.html') throw new HttpError(404, 'not-found');
    const full = path.resolve(this.o.webDir, page);
    const type = types[path.extname(full)];
    if (!full.startsWith(this.o.webDir + path.sep) || !type) throw new HttpError(404, 'not-found');
    let body: Buffer;
    try { body = fs.readFileSync(full); } catch { throw new HttpError(404, 'not-found'); }
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://cdn.cloudflare.steamstatic.com https://shared.cloudflare.steamstatic.com; connect-src 'self' wss://irc-ws.chat.twitch.tv; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    res.end(body);
  }

  private device(req: Req): StoredDevice | null {
    const token = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    return findDevice(this.o.store.config.devices, token);
  }

  private async api(req: Req, res: Res, url: URL, admin: boolean) {
    const route = `${req.method} ${url.pathname}`;
    const { store } = this.o;

    if (route === 'POST /api/pair' && !admin) return this.pair(req, res);
    // Lets the phone app find this computer on the network. It tells nothing a paired device does not see anyway.
    if (route === 'GET /api/hello' && !admin) return send(res, 200, { app: 'deskpilot', name: os.hostname(), version: this.o.version });

    const device = admin ? null : this.device(req);
    if (!admin && !device) throw new HttpError(401, 'not-paired');

    if (route === 'GET /api/stream') return this.stream(req, res, device, admin && url.searchParams.has('editor'));
    if (route === 'GET /api/ping') return send(res, 200, {});
    if (route === 'POST /api/media') {
      const { action, at, on, mode } = await readJson(req);
      if (action === 'shuffle' && typeof on === 'boolean') return send(res, 200, { ok: await this.sampler.platform.mediaMode('shuffle', on ? 'on' : 'off') });
      if (action === 'repeat' && repeats.includes(mode)) return send(res, 200, { ok: await this.sampler.platform.mediaMode('repeat', mode) });
      if (action === 'seek') {
        if (!Number.isFinite(at) || at < 0 || at > 86_400_000) throw new HttpError(400, 'bad-position');
        return send(res, 200, { ok: await this.sampler.platform.seek(at) });
      }
      if (!isMediaAction(action)) throw new HttpError(400, 'bad-action');
      return send(res, 200, { ok: await this.sampler.platform.mediaAction(action) });
    }
    if (route === 'GET /api/icon') {
      const button = this.groups.flatMap((g) => g.buttons).find((b) => b.id === url.searchParams.get('b'));
      const icon = button && this.icons.get(iconTarget(button));
      if (!icon) throw new HttpError(404, 'no-icon');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Length': icon.data.length });
      return res.end(icon.data);
    }
    if (route === 'GET /api/cover') {
      const { cover } = this.sampler;
      if (!cover || url.searchParams.get('v') !== cover.name) throw new HttpError(404, 'no-cover');
      res.writeHead(200, { 'Content-Type': cover.type, 'Cache-Control': 'private, max-age=86400', 'Content-Length': cover.data.length });
      return res.end(cover.data);
    }
    if (route === 'POST /api/button') {
      const { id } = await readJson(req);
      const button = this.groups.flatMap((g) => g.buttons).find((b) => b.id === id);
      if (!button) throw new HttpError(404, 'no-button');
      if (this.running.has(button.id)) throw new HttpError(409, 'running');
      this.running.add(button.id);
      try { return send(res, 200, await this.run(button.steps)); } finally { this.running.delete(button.id); }
    }
    if (route === 'POST /api/audio') {
      const { target, volume, muted, output, input, settings } = await readJson(req);
      if (typeof output === 'string') return send(res, 200, { ok: await this.sampler.desktop.setOutput(output) });
      if (typeof input === 'string') return send(res, 200, { ok: await this.sampler.desktop.setInput(input) });
      if (settings === true) return send(res, 200, { ok: (await this.sampler.desktop.soundSettings?.()) === true });
      if ((target !== 'player' && !isTarget(target)) || (volume !== undefined && !isVolume(volume)) || (muted !== undefined && typeof muted !== 'boolean')) throw new HttpError(400, 'bad-audio');
      return send(res, 200, { ok: await this.sampler.desktop.setVolume(target, { volume, muted }) });
    }
    if (route === 'POST /api/obs') {
      const { scene } = await readJson(req);
      return send(res, 200, { ok: await (typeof scene === 'string' ? this.sampler.obs.setScene(scene) : this.sampler.obs.toggleRecord()) });
    }
    if (route === 'POST /api/permission') {
      const { id, answer, answers, text } = await readJson(req);
      const own = typeof id === 'string' && id.startsWith('own-');
      if (own ? !store.config.ai.tasks : !store.config.ai.answers) throw new HttpError(403, 'disabled');
      if (typeof id !== 'string' || !['allow', 'always', 'deny'].includes(answer)) throw new HttpError(400, 'bad-answer');
      if (text !== undefined && (typeof text !== 'string' || text.length > 8000)) throw new HttpError(400, 'bad-text');
      if (own) return send(res, 200, { ok: (await this.crew.ask({ act: 'answer', id, answer, answers, text }))?.ok === true });
      return send(res, 200, { ok: this.ai.answer(id, answer, answers, text) });
    }
    if (url.pathname.startsWith('/api/ai/')) return this.claude(route, url, req, res);
    if (route === 'POST /api/calendar/join') {
      // The panel names the event; the link comes from the calendar on this PC, never from the panel.
      const { id } = await readJson(req);
      const link = typeof id === 'string' ? this.calendars.link(id) : '';
      if (!link) throw new HttpError(404, 'no-link');
      const { desktop, platform } = this.sampler;
      if ((await platform.media())?.playing) await platform.mediaAction('toggle');
      const ready = (await desktop.beginCall?.(link)) ?? false;
      const ok = await desktop.open(link);
      if (!ok && ready) await desktop.endCall?.();
      return send(res, 200, { ok });
    }
    if (route === 'POST /api/call') {
      const { action } = await readJson(req);
      if (!callActions.includes(action)) throw new HttpError(400, 'bad-action');
      const result = (await this.sampler.desktop.callAct?.(action)) ?? 'no-call';
      return send(res, 200, { ok: result === 'ok' || result === 'confirm', result });
    }
    if (route === 'POST /api/ring') {
      const { id, action } = await readJson(req);
      if (typeof id !== 'string' || id.length > 200 || !ringActions.includes(action)) throw new HttpError(400, 'bad-action');
      const result = action === 'open' ? ((await this.notices.open(id)) ? 'ok' : 'failed') : (await this.sampler.desktop.ringAct?.(id, action)) ?? 'gone';
      return send(res, 200, { ok: result === 'ok', result });
    }
    if (route === 'POST /api/system') {
      const { action } = await readJson(req);
      if (!isSystemAction(action)) throw new HttpError(400, 'bad-action');
      return send(res, 200, { ok: await this.sampler.desktop.system(action) });
    }
    if (route === 'GET /api/tasks') return send(res, 200, await this.tasks());
    if (route === 'GET /api/market') return send(res, 200, await this.market.get(store.config.settings.market));
    if (route === 'GET /api/market/chart') {
      // Only the symbols on the list: a panel cannot make the PC ask for anything else.
      const symbol = url.searchParams.get('symbol') ?? '', range = url.searchParams.get('range') as MarketRange;
      if (!store.config.settings.market.includes(symbol) || !marketRanges.includes(range)) throw new HttpError(400, 'bad-symbol');
      try { return send(res, 200, await this.market.chart(symbol, range)); } catch { throw new HttpError(502, 'market-service'); }
    }
    if (route === 'GET /api/task-icon') {
      const v = url.searchParams.get('v');
      const found = [...this.taskIcons.values()].find((x) => x.name === v && x.data);
      if (!found) throw new HttpError(404, 'no-icon');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400', 'Content-Length': found.data!.length });
      return res.end(found.data);
    }
    // ---- Batch 2: screens, windows, the shutdown timer, the clipboard, files and notes ----
    const { desktop } = this.sampler;
    if (route === 'GET /api/screens') return send(res, 200, { list: (await desktop.screens?.()) ?? null, mode: (await desktop.currentMode?.()) ?? null });
    if (route === 'POST /api/screens') {
      const { id, brightness, mode, off } = await readJson(req);
      if (off === true) return send(res, 200, { ok: (await desktop.screensOff?.()) ?? false });
      if (displayModes.includes(mode)) return send(res, 200, { ok: (await desktop.displayMode?.(mode as DisplayMode)) ?? false });
      if (typeof id === 'string' && id.length < 100 && isVolume(brightness)) return send(res, 200, { ok: (await desktop.setBrightness?.(id, brightness)) ?? false });
      throw new HttpError(400, 'bad-screen');
    }
    // The pictures behind themes: reduced by whoever chose them, and never sent anywhere else.
    if (route === 'GET /api/pictures') {
      const data = this.pictures.get(url.searchParams.get('id') ?? '');
      if (!data) throw new HttpError(404, 'no-picture');
      return send(res, 200, { data });
    }
    if (route === 'POST /api/pictures') {
      const id = this.pictures.put((await readJson(req, pictureMost + 1000))?.data);
      if (!id) throw new HttpError(400, 'bad-picture');
      return send(res, 200, { id });
    }
    if (route === 'GET /api/games') return send(res, 200, { list: (await desktop.games?.()) ?? null });
    if (route === 'GET /api/games/cover') {
      const id = url.searchParams.get('id') ?? '';
      if (!gameId.test(id)) throw new HttpError(400, 'bad-game');
      const data = await desktop.gameCover?.(id);
      if (!data) throw new HttpError(404, 'no-cover');
      res.writeHead(200, { 'Content-Type': data[0] === 0x89 ? 'image/png' : 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'Content-Length': data.length });
      return res.end(data);
    }
    // ---- Batch 4: the internet for widgets, the speed test, photos and packages ----
    if (route === 'GET /api/fetch') {
      const target = url.searchParams.get('url') ?? '', kind = url.searchParams.get('kind') === 'image' ? 'image' : 'text';
      let got: Fetched;
      try { got = await fetchPublic(target, kind); } catch (e) { throw new HttpError(502, (e as Error).message === 'bad-url' ? 'bad-url' : 'fetch-failed'); }
      res.writeHead(200, { 'Content-Type': got.type, 'Content-Length': got.body.length, 'X-Status': String(got.status), 'Cache-Control': kind === 'image' ? 'private, max-age=3600' : 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
      return res.end(got.body);
    }
    // A news link opened in the PC's browser: https only, nothing else.
    // The widgets of several computers belong to the phone; here there is only this one.
    if (route === 'GET /api/pcs') return send(res, 200, { list: [] });
    if (route === 'POST /api/open-settings') {
      const { section } = await readJson(req);
      if (typeof section !== 'string' || !/^[a-zA-Z]{1,20}$/.test(section)) throw new HttpError(400, 'bad-section');
      return send(res, 200, { ok: await desktop.open(`http://127.0.0.1:${this.o.adminPort}/#${section}`) });
    }
    if (route === 'POST /api/open-link') {
      const { url: link } = await readJson(req);
      let ok = false;
      try { ok = typeof link === 'string' && link.length <= 2000 && new URL(link).protocol === 'https:'; } catch { }
      if (!ok) throw new HttpError(400, 'bad-link');
      return send(res, 200, { ok: await desktop.open(link) });
    }
    if (route === 'GET /api/speed') return send(res, 200, (await desktop.speed?.()) ?? null);
    if (route === 'POST /api/speed') return send(res, 200, { ok: (await desktop.startSpeed?.()) ?? false });
    if (route === 'GET /api/photos') {
      const folder = url.searchParams.get('folder') ?? '';
      if (folder.length > 400) throw new HttpError(400, 'bad-folder');
      return send(res, 200, (await desktop.photos?.(folder)) ?? null);
    }
    if (route === 'GET /api/photos/get') {
      const file = url.searchParams.get('path') ?? '', max = Number(url.searchParams.get('max') ?? 1600);
      if (!file || file.length > 600 || !/\.(jpe?g|png|heic|heif|webp|bmp|gif)$/i.test(file)) throw new HttpError(400, 'bad-photo');
      const photo = await desktop.photo?.(file, Number.isFinite(max) ? max : 1600);
      if (!photo) throw new HttpError(404, 'no-photo');
      return send(res, 200, photo);
    }
    if (url.pathname.startsWith('/api/house')) return this.house(route, req, res, url);
    if (route === 'GET /api/parcels') return send(res, 200, store.config.parcels);
    if (route === 'PUT /api/parcels') {
      const next = readParcels(await readJson(req));
      if (!next) throw new HttpError(400, 'bad-parcels');
      store.config.parcels = next;
      store.save();
      return send(res, 200, next);
    }
    // ---- Batch 5: the PC's search and pictures of its screens ----
    if (route === 'GET /api/pc-system') return send(res, 200, { system: thisSystem });
    if (route === 'GET /api/search/apps') return send(res, 200, { list: await this.installed() });
    if (route === 'GET /api/search/icon') {
      const target = url.searchParams.get('target') ?? '';
      const data = (await this.installed()).some((a) => a.target === target) ? await desktop.icon(target) : null;
      if (!data) throw new HttpError(404, 'no-icon');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400', 'Content-Length': data.length });
      return res.end(data);
    }
    if (route === 'GET /api/search/files') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
      return send(res, 200, { list: q ? (await desktop.findFiles?.(q)) ?? null : [] });
    }
    if (route === 'POST /api/search/open') {
      const { target, path: file, folder } = await readJson(req);
      if (typeof target === 'string') {
        // Only an app Windows lists as installed, never any program by its path.
        if (!(await this.installed()).some((a) => a.target === target)) throw new HttpError(400, 'bad-app');
        return send(res, 200, { ok: await desktop.open(target) });
      }
      if (typeof file !== 'string' || !file || file.length > 1000) throw new HttpError(400, 'bad-file');
      return send(res, 200, { ok: (await desktop.openFound?.(file, folder === true)) ?? false });
    }
    if (route === 'POST /api/capture') {
      const { screen } = await readJson(req);
      if (typeof screen !== 'string' || screen.length > 100) throw new HttpError(400, 'bad-screen');
      const shot = await desktop.capture?.(screen);
      if (!shot) throw new HttpError(502, 'no-capture');
      return send(res, 200, shot);
    }
    if (route === 'POST /api/capture/copy') {
      const { id } = await readJson(req);
      if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) throw new HttpError(400, 'bad-capture');
      return send(res, 200, { ok: (await desktop.copyCapture?.(id)) ?? false });
    }
    if (route === 'POST /api/fps/allow') {
      return send(res, 200, { ok: (await desktop.allowFrames?.()) ?? false });
    }
    if (route === 'POST /api/games') {
      const { id } = await readJson(req);
      if (typeof id !== 'string' || !gameId.test(id)) throw new HttpError(400, 'bad-game');
      return send(res, 200, { ok: (await desktop.launchGame?.(id)) ?? false });
    }
    if (route === 'POST /api/discord') {
      const { action } = await readJson(req);
      if (!discordActions.includes(action)) throw new HttpError(400, 'bad-action');
      const keys = parseKeys(discordKeys[action as DiscordAction]);
      return send(res, 200, { ok: keys ? await desktop.press(keys) : false });
    }
    if (route === 'GET /api/windows') {
      if (!desktop.windows) return send(res, 200, { list: null });
      const list: WindowInfo[] = (await desktop.windows())
        .filter((w) => w.pid !== process.pid && w.pid !== process.ppid && !protectedNames.test(path.basename(w.file || w.app)))
        .map(({ file, ...w }) => ({ ...w, icon: this.taskIcon(file) }));
      return send(res, 200, { list, problem: desktop.why ?? null, noPictures: desktop.noPictures === true });
    }
    if (route === 'POST /api/allow') {
      const { what } = await readJson(req);
      if (what !== 'access' && what !== 'screen') throw new HttpError(400, 'bad-permission');
      return send(res, 200, { ok: (await desktop.allow?.(what)) ?? false });
    }
    if (route === 'POST /api/windows') {
      const { id, action } = await readJson(req);
      if (typeof id !== 'string' || !/^\d{1,20}$/.test(id) || !windowActions.includes(action)) throw new HttpError(400, 'bad-window');
      return send(res, 200, { ok: (await desktop.windowAct?.(id, action as WindowAction)) ?? false });
    }
    if (route === 'GET /api/windows/thumb') {
      const id = url.searchParams.get('id') ?? '', width = Number(url.searchParams.get('w') ?? 480);
      if (!/^\d{1,20}$/.test(id) || !Number.isInteger(width)) throw new HttpError(400, 'bad-window');
      const data = await desktop.thumb?.(id, width);
      if (!data) throw new HttpError(404, 'no-thumb');
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'Content-Length': data.length });
      return res.end(data);
    }
    if (route === 'GET /api/windows/live') {
      const q = (k: string) => url.searchParams.get(k) ?? '', id = q('id'), seen = q('seen'), px = Number(q('px'));
      const [x, y, w, h] = ['x', 'y', 'w', 'h'].map((k) => (q(k) ? Number(q(k)) : NaN));
      if (!/^\d{1,20}$/.test(id) || !/^([0-9a-f]{32})?$/.test(seen) || !Number.isInteger(px) || px < 16 || px > 2000 || [x, y, w, h].some((n) => !(n >= 0 && n <= 1))) throw new HttpError(400, 'bad-window');
      if (!desktop.live) throw new HttpError(501, 'only-windows');
      const p = await desktop.live(id, { x, y, w, h, px, seen });
      if (!p || (p.state !== 'ok' && p.state !== 'same')) throw new HttpError(p?.state === 'gone' ? 404 : p?.state === 'min' ? 409 : 502, p?.state ?? 'failed');
      const head = { 'Cache-Control': 'no-store', 'X-Window': `${p.width},${p.height},${p.mark}` };
      if (p.state === 'same') { res.writeHead(204, head); return res.end(); }
      const data = Buffer.from(p.data ?? '', 'base64');
      res.writeHead(200, { ...head, 'Content-Type': 'image/jpeg', 'Content-Length': data.length });
      return res.end(data);
    }
    if (route === 'POST /api/windows/touch') {
      const touch = readTouch(await readJson(req, 16_000));
      if (!touch) throw new HttpError(400, 'bad-touch');
      if (!desktop.touch) throw new HttpError(501, 'only-windows');
      return send(res, 200, { state: (await desktop.touch(touch)) ?? 'failed' });
    }
    if (route === 'GET /api/wake') return send(res, 200, { list: await wakeAddresses() });
    if (route === 'GET /api/windows/tabs') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^\d{1,20}$/.test(id)) throw new HttpError(400, 'bad-window');
      return send(res, 200, { list: (await desktop.tabs?.(id)) ?? null });
    }
    if (route === 'POST /api/windows/tabs') {
      const { id, i, name, action } = await readJson(req);
      if (typeof id !== 'string' || !/^\d{1,20}$/.test(id) || !Number.isInteger(i) || i < 0 || i > 100 || typeof name !== 'string' || name.length > 500 || !['select', 'close'].includes(action)) throw new HttpError(400, 'bad-tab');
      return send(res, 200, { ok: (await desktop.tabAct?.(id, i, name, action)) ?? false });
    }
    if (route === 'POST /api/timer') {
      const { action, minutes, afterMedia, cancel } = await readJson(req);
      if (cancel === true) { this.timer.cancel(); return send(res, 200, { timer: null }); }
      const mins = minutes === null || minutes === undefined ? null : Number(minutes);
      if (!timerActions.includes(action) || (mins !== null && !(Number.isFinite(mins) && mins >= 1 && mins <= 24 * 60)) || (mins === null && afterMedia !== true)) throw new HttpError(400, 'bad-timer');
      return send(res, 200, { timer: this.timer.set(action as TimerAction, mins, afterMedia === true) });
    }
    if (route === 'GET /api/clipboard') return send(res, 200, await this.clip.read());
    if (route === 'POST /api/clipboard') {
      const { text } = await readJson(req, 64_000);
      if (typeof text !== 'string' || !text || text.length > 20_000) throw new HttpError(400, 'bad-text');
      return send(res, 200, { ok: await this.clip.write(text) });
    }
    if (route === 'GET /api/files') return send(res, 200, this.files.list());
    if (route === 'POST /api/files/part') {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const c of req) { size += c.length; if (size > 2_200_000) throw new HttpError(413, 'too-large'); chunks.push(c); }
      const q = url.searchParams;
      try { return send(res, 200, { name: this.files.part(q.get('id') ?? '', q.get('name') ?? '', Number(q.get('at')), q.get('last') === '1', Buffer.concat(chunks)) }); }
      catch { throw new HttpError(400, 'bad-part'); }
    }
    if (route === 'GET /api/files/get') {
      const file = this.files.find(url.searchParams.get('name') ?? '');
      if (!file) throw new HttpError(404, 'no-file');
      const size = fs.statSync(file).size;
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size, 'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(file))}` });
      fs.createReadStream(file).pipe(res);
      return;
    }
    if (route === 'POST /api/files/open') {
      const { which } = await readJson(req);
      const folder = which === 'outbox' ? this.files.list().folder : (fs.mkdirSync(this.files.inbox, { recursive: true }), this.files.inbox);
      return send(res, 200, { ok: await desktop.open(folder) });
    }
    if (route === 'GET /api/profiles') return send(res, 200, store.config.profiles);
    if (route === 'POST /api/profiles') {
      const list = readProfiles((await readJson(req, 100_000)).list);
      if (!list) throw new HttpError(400, 'bad-profiles');
      const p = store.config.profiles;
      const active = list.some((x) => x.id === p.active) ? p.active : null;
      store.config.profiles = { list, active, before: active ? p.before : null };
      store.save();
      this.broadcast('profiles', store.config.profiles);
      return send(res, 200, store.config.profiles);
    }
    if (route === 'GET /api/profiles/options') {
      return send(res, 200, await this.idle(async () => ({
        apps: await desktop.apps().catch(() => []),
        procs: [...new Set((await desktop.openApps().catch(() => [])).map((a) => programName(a)))].sort(),
        outputs: (await desktop.audio().catch(() => null))?.outputs ?? [],
      })));
    }
    // The panel works out the steps (shared/profiles.ts); only the harmless kinds are taken, and apps only from the PC's own list.
    if (route === 'POST /api/profiles/run') {
      const body = await readJson(req, 100_000);
      let steps: Step[];
      try { steps = readSteps(body.steps, 'steps'); } catch { throw new HttpError(400, 'bad-steps'); }
      if (steps.length > 40 || steps.some((s) => !profileSteps.has(s.type))) throw new HttpError(400, 'bad-steps');
      const apps = steps.some((s) => s.type === 'app') ? new Set((await desktop.apps().catch(() => [])).map((a) => a.target)) : new Set<string>();
      if (steps.some((s) => s.type === 'app' && !apps.has(s.target))) throw new HttpError(400, 'bad-app');
      const p = store.config.profiles;
      const active = body.active === null ? null : p.list.some((x) => x.id === body.active) ? body.active as string : undefined;
      const before = body.before === null ? null : readBefore(body.before);
      if (active === undefined || (active && !before)) throw new HttpError(400, 'bad-state');
      if (this.running.has('profiles')) throw new HttpError(409, 'running');
      this.running.add('profiles');
      try {
        const failed = await this.idle(() => runAll(steps, this.tools()));
        store.config.profiles = { ...store.config.profiles, active, before: active ? before : null };
        store.save();
        this.broadcast('profiles', store.config.profiles);
        return send(res, 200, { ok: !failed.length, failed });
      } finally { this.running.delete('profiles'); }
    }
    if (route === 'GET /api/notes') return send(res, 200, store.config.notes);
    if (route === 'POST /api/notes') {
      const next = changeNotes(store.config.notes, await readJson(req), () => randomUUID().slice(0, 12));
      if (!next) throw new HttpError(400, 'bad-note');
      store.config.notes = next;
      store.save();
      this.broadcast('notes', next);
      return send(res, 200, next);
    }
    if (route === 'POST /api/reply') {
      const { id, text } = await readJson(req);
      if (typeof id !== 'string' || typeof text !== 'string' || !text.trim() || text.length > 2000) throw new HttpError(400, 'bad-reply');
      return send(res, 200, await this.notices.reply(id, text.trim()));
    }
    if (route === 'POST /api/tasks/close') {
      if (!store.config.settings.allowKill) throw new HttpError(403, 'disabled');
      const { pid, started } = await readJson(req);
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isFinite(started)) throw new HttpError(400, 'bad-process');
      const app = (await this.windowed()).find((a) => a.pid === pid);
      if (!app || !sameStart(app.started, started)) return send(res, 200, { result: 'gone' });
      return send(res, 200, { result: (await this.sampler.desktop.closeApp(pid)) ? 'ok' : 'failed' });
    }
    // A panel can put the pages and the buttons in another order; it can take some out too, but never sees or changes what they do.
    if (route === 'POST /api/order') {
      const { pages, group, buttons, groups, gone, set } = await readJson(req, 200_000);
      if (pages !== undefined) {
        const own = device?.pages;
        const next = reorder(own ?? store.config.pages, pages, (p) => p.id);
        if (!next) throw new HttpError(400, 'bad-order');
        if (own) device!.pages = next;
        else store.config.pages = next;
        store.save();
        this.broadcast('pages', (id: string | null) => this.pagesFor(id));
        return send(res, 200, { ok: true });
      }
      if (groups !== undefined) {
        const known = table(thisSystem), apps = Object.values(set ?? {}).some((x: any) => x?.from?.target !== undefined) ? await this.installed() : [];
        const next = arrange(this.groups, groups, gone, set, (from: any) => {
          if (typeof from.action === 'string') return Object.hasOwn(known.steps, from.action) ? [known.steps[from.action]] : null;
          if (from.url !== undefined) return isWeb(from.url) ? [{ type: 'url', url: from.url }] : null;
          // Only an app from this PC's own list.
          const app = apps.find((a) => a.target === from.target);
          return app ? [{ type: 'app', target: app.target, name: app.name.slice(0, 200) }] : null;
        }, (which) => (Object.hasOwn(known.ready, which) ? known.ready[which as ReadyId]! : null));
        if (!next) throw new HttpError(400, 'bad-order');
        this.groups.splice(0, this.groups.length, ...next);
        store.save();
        this.broadcast('buttons', this.buttons);
        if (set) this.loadIcons(true);
        return send(res, 200, { ok: true });
      }
      const g = this.groups.find((x) => x.id === group);
      if (!g) throw new HttpError(404, 'no-group');
      const next = reorder(g.buttons, buttons, (b) => b.id);
      if (!next) throw new HttpError(400, 'bad-order');
      g.buttons = next;
      store.save();
      this.broadcast('buttons', this.buttons);
      return send(res, 200, { ok: true });
    }
    if (url.pathname.startsWith('/api/edit/')) return this.edit(route, url, req, res, device);
    if (route === 'POST /api/kill') {
      if (!store.config.settings.allowKill) throw new HttpError(403, 'disabled');
      const { pid, started } = await readJson(req);
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isFinite(started)) throw new HttpError(400, 'bad-process');
      return send(res, 200, { result: await this.sampler.kill(pid, started) });
    }

    if (!admin) throw new HttpError(404, 'not-found');
    if (route === 'GET /api/admin/state') return send(res, 200, await this.state());
    if (url.pathname.startsWith('/api/admin/house')) return this.house(route.replace('/admin/', '/'), req, res, url);
    if (route === 'GET /api/admin/kept') return send(res, 200, { list: store.config.kept });
    if (route === 'PUT /api/admin/kept') return this.keep(await readJson(req, 4_000_000), res);
    if (route === 'GET /api/admin/backup') return send(res, 200, this.backup.state);
    if (route === 'POST /api/admin/backup') {
      const { on } = await readJson(req);
      if (typeof on !== 'boolean') throw new HttpError(400, 'bad-value');
      this.backup.set(on);
      return send(res, 200, this.backup.state);
    }
    if (route === 'GET /api/admin/notices') {
      await this.notices.peek().catch(() => {});
      return send(res, 200, { access: process.platform === 'win32' ? this.notices.access || 'unknown' : 'unsupported', apps: [...new Set([...defaultNotify, ...this.notices.apps])] });
    }
    if (route === 'GET /api/admin/market/search') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
      try { return send(res, 200, q.length < 1 ? [] : await searchSymbols(q)); } catch { throw new HttpError(502, 'market-service'); }
    }
    if (route === 'GET /api/admin/cities') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
      try { return send(res, 200, q.length < 2 ? [] : await searchCity(q, store.config.settings.lang)); } catch { throw new HttpError(502, 'weather-service'); }
    }
    if (route === 'PATCH /api/admin/settings') {
      this.changeSettings(await readJson(req, 100_000));
      return send(res, 200, await this.state());
    }
    if (route === 'PUT /api/admin/calendar') {
      const next = readCalendar(await readJson(req, 200_000));
      if (!next) throw new HttpError(400, 'bad-calendar');
      store.config.calendar = next;
      store.save();
      this.calendars.reload();
      this.broadcast('calendar', this.calendars.view());
      return send(res, 200, await this.state());
    }
    if (route === 'POST /api/admin/calendar/refresh') {
      await this.calendars.tick(true);
      return send(res, 200, await this.state());
    }
    if (route === 'PUT /api/admin/control') {
      const before = store.config.control.obs;
      // A list that was not sent (an older backup has only the Windows one) stays as it is.
      const { mac, linux } = store.config.control;
      store.config.control = { ...(mac && { mac }), ...(linux && { linux }), ...checked(readControl)(await readJson(req, 1_000_000)) };
      store.save();
      if (JSON.stringify(before) !== JSON.stringify(store.config.control.obs)) this.sampler.obs.restart();
      this.broadcast('buttons', this.buttons);
      this.loadIcons(true);
      return send(res, 200, await this.state());
    }
    if (route === 'GET /api/admin/before') { const whose = url.searchParams.get('device') ?? ''; return send(res, 200, { list: store.config.before.filter((b) => b.whose === whose).slice(0, keptBefore).map(({ at, pages }) => ({ at, pages })) }); }
    if (route === 'PUT /api/admin/pages') {
      const target = url.searchParams.get('device') ?? '';
      const body = await readJson(req, 10_000_000);
      if (target && !this.deviceOf(target)) throw new HttpError(404, 'no-device');
      // null: a device goes back to everyone's design.
      this.keepPages(target, target && body === null ? null : checked(readPages)(body), url.searchParams.has('more'));
      return send(res, 200, await this.state());
    }
    if (route === 'POST /api/admin/preview') {
      const { pages, device = '' } = await readJson(req, 10_000_000);
      if (device !== '' && !this.deviceOf(device)?.pages) throw new HttpError(404, 'no-device');
      this.tryOut(device, pages === null ? null : checked(readPages)(pages));
      return send(res, 200, {});
    }
    if (route === 'POST /api/admin/theme-preview') {
      const { theme } = await readJson(req);
      if (theme !== null && !isCustomTheme(theme)) throw new HttpError(400, 'bad-theme');
      this.tryTheme(theme);
      return send(res, 200, {});
    }
    if (req.method === 'PATCH' && url.pathname.startsWith('/api/admin/devices/')) {
      const d = this.deviceOf(url.pathname.slice('/api/admin/devices/'.length));
      if (!d) throw new HttpError(404, 'no-device');
      const { theme } = await readJson(req);
      if (theme !== '' && !isTheme(theme)) throw new HttpError(400, 'bad-value:theme');
      d.theme = theme;
      store.save();
      this.broadcast('settings', (id: string | null) => this.settingsFor(id));
      return send(res, 200, await this.state());
    }
    if (route === 'PATCH /api/admin/ai') {
      const patch = await readJson(req);
      const bad = patch?.hookKey !== undefined ? 'hookKey' : mergeAi(store.config.ai, patch);
      if (bad) throw new HttpError(400, `bad-value:${bad}`);
      store.save();
      if (patch.tasks === false) void this.crew.ask({ act: 'stop-all' });
      if (patch.chat === false) void this.crew.ask({ act: 'chat-new' });
      this.ai.refresh();
      return send(res, 200, await this.state());
    }
    if (route === 'POST /api/admin/autostart') {
      const { on } = await readJson(req);
      if (typeof on !== 'boolean' || this.autostart === null) throw new HttpError(400, 'bad-value:on');
      await this.changeAutostart(on);
      return send(res, 200, await this.state());
    }
    if (route === 'POST /api/admin/hooks') {
      const { on } = await readJson(req);
      if (typeof on !== 'boolean') throw new HttpError(400, 'bad-value:on');
      try { setHooks(on, this.hookFile); } catch (e) { console.error(e); throw new HttpError(409, 'claude-settings'); }
      return send(res, 200, await this.state());
    }
    if (route === 'GET /api/admin/options') {
      const { desktop } = this.sampler;
      // Program names for "close an app": the ones with a window now.
      return send(res, 200, await this.idle(async () => ({
        apps: await desktop.apps(), audio: await desktop.audio(),
        procs: [...new Set((await desktop.openApps().catch(() => [])).map((a) => programName(a)))].sort(),
      })));
    }
    if (route === 'GET /api/admin/icon') {
      const target = url.searchParams.get('target') ?? '';
      const data = target && (await this.idle(() => this.sampler.desktop.icon(target)));
      if (!data) throw new HttpError(404, 'no-icon');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=600', 'Content-Length': data.length });
      return res.end(data);
    }
    if (route === 'POST /api/admin/obs') return send(res, 200, await this.idle(() => this.sampler.obs.probe()));
    if (route === 'POST /api/admin/try') {
      const steps = checked((v) => readSteps(v))((await readJson(req, 100_000)).steps);
      return send(res, 200, await this.idle(() => this.run(steps)));
    }
    if (route === 'PATCH /api/admin/connection') return this.changeConnection(await readJson(req), res);
    if (route === 'POST /api/admin/pair') return send(res, 200, await this.newCode());
    if (req.method === 'DELETE' && url.pathname.startsWith('/api/admin/devices/')) {
      const id = url.pathname.slice('/api/admin/devices/'.length);
      store.config.devices = store.config.devices.filter((d) => d.id !== id);
      this.drafts.delete(id);
      store.save();
      for (const [stream, owner] of this.streams) if (owner === id) stream.destroy();
      return send(res, 200, await this.state());
    }
    throw new HttpError(404, 'not-found');
  }

  /** The installed apps, asked again after a few minutes: listing them takes a moment. */
  /** Home Assistant, the same routes HouseLink.java serves: its key is never told back. */
  private async house(route: string, req: Req, res: Res, url: URL) {
    const h = this.home;
    if (route === 'PUT /api/house') { const { url: to, token } = await readJson(req); const result = await h.connect(to, token); return send(res, 200, { ...h.state(), result }); }
    if (route === 'DELETE /api/house') { h.forget(); return send(res, 200, h.state()); }
    if (route === 'GET /api/house') return send(res, 200, h.state());
    if (!h.state().connected) throw new HttpError(409, 'not-connected');
    const said = await (route === 'GET /api/house/states' ? h.states() : route === 'GET /api/house/rooms' ? h.rooms() : null)?.catch(() => { throw new HttpError(502, 'no-answer'); });
    if (route === 'POST /api/house/do') {
      const v = await readJson(req), ok = await h.act(v).catch(() => { throw new HttpError(502, 'no-answer'); });
      if (ok === null) throw new HttpError(400, 'bad-action');
      return send(res, 200, { ok });
    }
    const id = url.searchParams.get('id') ?? '';
    const got = said ?? (route === 'GET /api/house/camera' && thingId.test(id) && id.startsWith('camera.') ? await h.camera(id).catch(() => { throw new HttpError(502, 'no-answer'); }) : null);
    if (!got) throw new HttpError(404, 'not-found');
    if (got.status === 401) throw new HttpError(409, 'bad-token');
    if (got.status !== 200 || (!said && !/^image\/(jpeg|png|webp)/.test(got.type))) throw new HttpError(502, 'house');
    res.writeHead(200, { 'Content-Type': said ? 'application/json' : got.type, 'Content-Length': got.body.length, 'Cache-Control': 'no-store' });
    return res.end(got.body);
  }

  private appsKept: { at: number; list: InstalledApp[] } = { at: 0, list: [] };
  private async installed(): Promise<InstalledApp[]> {
    if (!this.appsKept.list.length || Date.now() - this.appsKept.at > 5 * 60_000) this.appsKept = { at: Date.now(), list: await this.sampler.desktop.apps().catch(() => []) };
    return this.appsKept.list;
  }

  private run(steps: Step[]) { return runSteps(steps, this.tools()); }

  private tools(): Tools {
    const { desktop, obs, platform } = this.sampler;
    return {
      desktop, obs, media: (a) => platform.mediaAction(a), pomodoro: () => this.broadcast('pomodoro', {}),
      // A profile's theme shows at once: it ends a theme left on trial, and 'auto' is the day/night one.
      theme: (theme) => {
        const s = this.o.store.config.settings;
        if (theme === 'auto') s.autoTheme = true; else { s.theme = theme; s.autoTheme = false; }
        this.o.store.save();
        if (this.themeDraft) this.tryTheme(null);
        else this.broadcast('settings', (id: string | null) => this.settingsFor(id));
      },
    };
  }

  /** Settings can work without any panel open; then nothing else would close the helpers. */
  private async idle<T>(work: () => Promise<T>): Promise<T> {
    this.helping++;
    try { return await work(); } finally { if (!--this.helping && !this.streams.size) this.sampler.stop(); }
  }
  private helping = 0;

  private async changeConnection(patch: unknown, res: Res) {
    const { store } = this.o;
    const before = { ...store.config.connection };
    const bad = mergeConnection(store.config.connection, patch);
    if (bad) throw new HttpError(400, `bad-value:${bad}`);
    if (store.config.connection.port === this.o.adminPort) {
      store.config.connection = before;
      throw new HttpError(409, 'port-busy');
    }
    if (this.panel) await close(this.panel);
    this.panel = null;
    try {
      await this.openPanel();
    } catch {
      store.config.connection = before;
      await this.openPanel();
      throw new HttpError(409, 'port-busy');
    }
    store.save();
    send(res, 200, await this.state());
  }

  private async addresses(): Promise<AdminState['addresses']> {
    const c = this.o.store.config.connection;
    return (await localAddresses())
      .filter((a) => (a.via === 'wifi' ? c.wifi : c.remote))
      .map((a) => ({ url: `https://${a.ip}:${c.port}`, via: a.via }));
  }

  /** Open apps that may be closed: not Phone Deck itself, not the system's own. */
  private async windowed() {
    return (await this.sampler.desktop.openApps())
      .filter((a) => a.pid !== process.pid && a.pid !== process.ppid && !protectedNames.test(path.basename(a.file || a.name)));
  }

  private async tasks(): Promise<Tasks> {
    const apps: OpenApp[] = (await this.windowed()).map(({ file, ...a }) => ({ ...a, icon: this.taskIcon(file) }));
    return { apps, procs: this.sampler.allProcs, canClose: this.o.store.config.settings.allowKill };
  }

  /** The app's picture name, reading it the first time in the background. */
  private taskIcon(file: string): string {
    if (!file) return '';
    const known = this.taskIcons.get(file);
    if (known) return known.data ? known.name : '';
    if (this.taskIcons.size > 300) this.taskIcons.clear();
    this.taskIcons.set(file, { name: '', data: null });
    this.sampler.desktop.icon(file).then((data) => {
      if (data) this.taskIcons.set(file, { name: createHash('sha1').update(data).digest('hex').slice(0, 12), data });
    }).catch(() => {});
    return '';
  }

  private async state(): Promise<AdminState> {
    const { settings, connection, control, pages, ai, devices, kept } = this.o.store.config;
    const online = new Set(this.streams.values());
    return {
      system: thisSystem, host: os.hostname(), version: this.o.version, autostart: this.autostart, settings, connection, control, pages, kept,
      ai: { claude: ai.claude, codex: ai.codex, answers: ai.answers, chat: ai.chat, tasks: ai.tasks, github: ai.github, copilotCredits: ai.copilotCredits, hasToken: ai.githubToken !== '', hooks: hooksInstalled() },
      fingerprint: this.o.cert.fingerprint,
      addresses: await this.addresses(),
      androidApp: fs.existsSync(path.join(this.o.webDir, 'PhoneDeck.apk')),
      calendar: this.o.store.config.calendar,
      feeds: this.calendars.feeds(),
      devices: devices.map(({ keyHash: _, ...d }) => ({ ...d, online: online.has(d.id) })),
    };
  }

  private async newCode(): Promise<PairInfo> {
    const [address] = await this.addresses();
    if (!address) throw new HttpError(409, 'no-address');
    const { code, expiresAt } = this.code.create();
    // After "#", so the code stays in the browser and never travels as part of the address.
    const qr = await QRCode.toDataURL(`${address.url}/#${code}`, { margin: 2, width: 320, errorCorrectionLevel: 'M' });
    return { code, expiresAt, url: address.url, qr };
  }

  private async pair(req: Req, res: Res) {
    const { code } = await readJson(req);
    const result = this.code.redeem(code);
    if (result !== 'ok') throw new HttpError(403, result);
    const { id, token, keyHash } = newDeviceKey();
    const now = Date.now();
    this.o.store.config.devices.push({ id, keyHash, ...describeAgent(req.headers['user-agent']), pairedAt: now, lastSeen: now, via: via(req), pages: null, theme: '' });
    this.o.store.save();
    send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=${token}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Strict` });
  }

  private stream(req: Req, res: Res, device: StoredDevice | null, editor: boolean) {
    if (editor) this.editors.add(res);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.write(`retry: 2000\nevent: settings\ndata: ${JSON.stringify(this.settingsFor(device?.id ?? null))}\n\nevent: pages\ndata: ${JSON.stringify(this.pagesFor(device?.id ?? null))}\n\nevent: buttons\ndata: ${JSON.stringify(this.buttons)}\n\nevent: ai\ndata: ${JSON.stringify(this.ai.state())}\n\nevent: calendar\ndata: ${JSON.stringify(this.calendars.view())}\n\nevent: timer\ndata: ${JSON.stringify(this.timer.state)}\n\nevent: notes\ndata: ${JSON.stringify(this.o.store.config.notes)}\n\nevent: profiles\ndata: ${JSON.stringify(this.o.store.config.profiles)}\n\n`);
    const seen = () => {
      if (!device) return;
      device.lastSeen = Date.now();
      device.via = via(req);
      this.o.store.save();
    };
    seen();
    this.streams.set(res, device?.id ?? null);
    this.sampler.start();
    this.ai.start();
    void this.calendars.tick();
    res.on('close', () => {
      this.streams.delete(res);
      seen();
      if (!this.streams.size) this.ai.stop();
      if (!this.streams.size && !this.helping) this.sampler.stop();
    });
    res.on('error', () => {});
  }
}

/** Turns a reader's complaint into an answer that names the bad field. */
function checked<T>(read: (v: unknown) => T): (v: unknown) => T {
  return (v) => { try { return read(v); } catch (e) { throw new HttpError(400, `bad-value:${(e as Error).message}`); } };
}

function via(req: Req): StoredDevice['via'] {
  const o = originOf(req.socket.remoteAddress);
  return o === 'public' ? 'wifi' : o;
}

function listen(server: http.Server | https.Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => { server.off('error', reject); resolve(); });
  });
}

function close(server: http.Server | https.Server): Promise<void> {
  return new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });
}

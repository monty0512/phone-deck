import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AlertWatch, defaultAlerts, fullAlerts, isAlerts, watchNeeds } from '../shared/alerts.ts';
import { anyGame, AutoPager, isAutoPages, wantedPage } from '../shared/autopages.ts';
import { findApps } from '../shared/search.ts';
import { defaults } from '../agent/config.ts';
import type { AiState, Snapshot } from '../shared/types.ts';

const GB = 1024 ** 3;
const at = (seconds: number, change: Partial<Snapshot> & { temp?: number } = {}): Snapshot => ({
  t: 1_000_000 + seconds * 1000, host: '', os: '', uptime: 0, cpu: { name: '', pct: 0, cores: [], temp: null }, mem: { used: 1, total: 10 },
  gpu: { name: '', pct: 0, temp: change.temp ?? 50, power: null, fan: null, vramUsed: null, vramTotal: null }, disks: [], net: null, ping: null, procs: [], media: null, weather: null, audio: null, obs: null, ...change,
});
const kinds = (r: { fresh: { kind: string }[] }) => r.fresh.map((a) => a.kind);

test('heat is told only after a minute, once, and ends a little under the limit', () => {
  const w = new AlertWatch(), rules = defaultAlerts();
  let told = 0;
  for (let s = 0; s < 59; s++) assert.deepEqual(kinds(w.read(at(s, { temp: 86 }), rules)), []);
  for (let s = 59; s < 120; s++) told += w.read(at(s, { temp: 86 }), rules).fresh.length;
  assert.equal(told, 1);
  assert.equal(w.read(at(121, { temp: 81 }), rules).all.length, 1, 'just under the limit it goes on');
  assert.equal(w.read(at(122, { temp: 79 }), rules).all.length, 0);
});

test('a peak, or a phone that slept, is not a minute of heat', () => {
  const w = new AlertWatch(), rules = defaultAlerts();
  w.read(at(0, { temp: 90 }), rules);
  assert.deepEqual(kinds(w.read(at(70, { temp: 90 }), rules)), []);
});

test('disks: nearly full is told at once, small drives never are, and a drive that leaves takes its alert', () => {
  const w = new AlertWatch(), rules = defaultAlerts();
  const c = { name: 'C:', used: 490 * GB, total: 500 * GB }, usb = { name: 'E:', used: 15 * GB, total: 16 * GB };
  const r = w.read(at(0, { disks: [c, usb] }), rules);
  assert.deepEqual(r.fresh.map((a) => a.text), ['C:']);
  assert.equal(w.read(at(1, { disks: [usb] }), rules).all.length, 0);
});

test('internet: falling and coming back are told, how it was at first is not', () => {
  const w = new AlertWatch(), rules = defaultAlerts(), net = (online: boolean | null) => ({ watch: { online, front: '', files: [] } });
  assert.deepEqual(kinds(w.read(at(0, net(false)), rules)), []);
  assert.deepEqual(w.read(at(1, net(true)), rules).fresh.map((a) => a.back), [true]);
  assert.deepEqual(w.read(at(2, net(false)), rules).fresh.map((a) => a.back), [false]);
  assert.equal(w.read(at(60, net(false)), rules).all.length, 1, 'stays while it is down');
  assert.equal(w.read(at(61, net(null)), rules).all.length, 0);
});

test('downloads: only new ones, once, and gone by themselves', () => {
  const w = new AlertWatch(), rules = defaultAlerts(), files = (...names: string[]) => ({ watch: { online: null, front: '', files: names.map((name) => ({ name, size: 5, at: 1 })) } });
  assert.deepEqual(kinds(w.read(at(0, files('old.zip')), rules)), []);
  assert.deepEqual(w.read(at(1, files('old.zip', 'new.zip')), rules).fresh.map((a) => a.text), ['new.zip']);
  assert.deepEqual(kinds(w.read(at(2, files('old.zip', 'new.zip')), rules)), []);
  assert.equal(w.read(at(22, files('old.zip', 'new.zip')), rules).all.length, 0);
});

test('an alert that is off says nothing and is not watched', () => {
  const rules = defaultAlerts(), off = { limit: 0, banner: false, vibrate: false, sound: false };
  rules.net = off; rules.gpuTemp = { ...off, limit: 60 };
  const w = new AlertWatch();
  for (let s = 0; s < 90; s++) assert.equal(w.read(at(s, { temp: 99, watch: { online: s % 2 === 0, front: '', files: [] } }), rules).all.length, 0);
  assert.deepEqual(watchNeeds({ ...defaults().settings, alerts: rules }), { net: false, downloads: true });
  assert.ok(isAlerts(rules));
  assert.ok(!isAlerts({ ...rules, mem: { ...rules.mem, limit: 5 } }));
});

test('automatic pages go and come back, unless someone changed page', () => {
  const p = new AutoPager(), any = () => true;
  assert.equal(p.next('game', 'home', any), null, 'one reading is not enough');
  assert.equal(p.next('game', 'home', any), 'game');
  assert.equal(p.next('game', 'game', any), null);
  p.next(null, 'game', any);
  assert.equal(p.next(null, 'game', any), 'home');
  p.next('game', 'home', any); assert.equal(p.next('game', 'home', any), 'game');
  // By hand to another page: it neither pulls back nor returns.
  assert.equal(p.next('game', 'market', any), null);
  p.next(null, 'market', any); assert.equal(p.next(null, 'market', any), null);
  // A page that no longer exists is not asked for.
  p.next('gone', 'home', (x) => x !== 'gone'); assert.equal(p.next('gone', 'home', (x) => x !== 'gone'), null);
});

test('from one app to another it still returns to where it began', () => {
  const p = new AutoPager(), any = () => true;
  p.next('a', 'home', any); assert.equal(p.next('a', 'home', any), 'a');
  p.next('b', 'a', any); assert.equal(p.next('b', 'a', any), 'b');
  p.next(null, 'b', any); assert.equal(p.next(null, 'b', any), 'home');
});

test('the app in front goes before any game', () => {
  const a = { on: true, rules: [{ app: anyGame, name: '', page: 'g' }, { app: 'obs64', name: 'OBS', page: 'o' }] };
  assert.equal(wantedPage(a, 'OBS64', true), 'o');
  assert.equal(wantedPage(a, 'chrome', true), 'g');
  assert.equal(wantedPage(a, 'chrome', false), null);
  assert.equal(wantedPage({ ...a, on: false }, 'obs64', true), null);
  assert.ok(isAutoPages(a));
  assert.ok(!isAutoPages({ on: true, rules: [a.rules[0], a.rules[0]] }));
});

test('apps are found by their words, without minding accents', () => {
  const apps = ['Configuración', 'Visual Studio Code', 'Visual Studio Installer', 'Discord'].map((name) => ({ name, target: name }));
  assert.deepEqual(findApps(apps, 'configuracion').map((a) => a.name), ['Configuración']);
  assert.deepEqual(findApps(apps, 'studio code').map((a) => a.name), ['Visual Studio Code']);
  assert.deepEqual(findApps(apps, ' '), []);
});

const ai = (change: Partial<AiState>) => ({ on: { claude: true, codex: false, copilot: false, github: false, chat: true, tasks: true }, claude: null, sessions: [], permissions: [], ...change }) as AiState;
const session = (state: 'working' | 'waiting' | 'done') => ({ id: 'claude:1', tool: 'claude' as const, project: 'web', state, since: 5 });

test('Claude finishing is told when it happens, not when the panel opens', () => {
  const w = new AlertWatch(), rules = defaultAlerts();
  assert.deepEqual(kinds(w.read(at(0), rules, ai({ sessions: [session('done')] }))), []);
  w.read(at(1), rules, ai({ sessions: [session('working')] }));
  const r = w.read(at(2), rules, ai({ sessions: [session('done')] }));
  assert.deepEqual(r.fresh.map((a) => [a.kind, a.ref]), [['aiDone', 'claude:1']]);
  assert.deepEqual(kinds(w.read(at(3), rules, ai({ sessions: [session('done')] }))), []);
});

test('a permission is told once and goes away when it is answered anywhere', () => {
  const w = new AlertWatch(), rules = defaultAlerts();
  const p = { id: 'own-1', session: 'claude:1', project: 'web', tool: 'Bash', text: 'x', cut: false, always: '', since: 5 };
  const waiting = ai({ sessions: [session('waiting')], permissions: [p] });
  assert.deepEqual(kinds(w.read(at(0), rules, waiting)), ['aiAsk'], 'the session waiting for it is not a second alert');
  assert.deepEqual(kinds(w.read(at(1), rules, waiting)), []);
  assert.equal(w.read(at(2), rules, ai({ sessions: [session('working')] })).all.length, 0);
});

test('limits: near the end, and starting over', () => {
  const w = new AlertWatch(), rules = defaultAlerts();
  const used = (percent: number) => ai({ claude: { quotas: [{ label: 'session', percent }] } as unknown as AiState['claude'] });
  assert.deepEqual(kinds(w.read(at(0), rules, used(79))), []);
  assert.deepEqual(kinds(w.read(at(1), rules, used(81))), ['aiLimit']);
  assert.deepEqual(kinds(w.read(at(2), rules, ai({}))), [], 'a reading that failed changes nothing');
  assert.deepEqual(kinds(w.read(at(3), rules, used(82))), []);
  const r = w.read(at(4), rules, used(1));
  assert.deepEqual([kinds(r), r.all.map((a) => a.kind)], [['aiReset'], ['aiReset']]);
});

test('alerts chosen before Claude had its own are kept', () => {
  const { aiDone, aiAsk, aiLimit, aiReset, ...old } = defaultAlerts();
  old.disk = { ...old.disk, limit: 77 };
  assert.equal(isAlerts(old), false);
  const full = fullAlerts(old);
  assert.ok(isAlerts(full));
  assert.equal(full.disk.limit, 77);
  assert.deepEqual([full.aiDone, full.aiAsk, full.aiLimit, full.aiReset], [aiDone, aiAsk, aiLimit, aiReset]);
});

test('a meeting is told some minutes before, once, and not from inside a call', () => {
  const w = new AlertWatch(), rules = defaultAlerts(), min = 60_000, t0 = at(0).t;
  const event = (id: string, start: number, more = {}) => ({ id, cal: 'c', title: id, start: t0 + start * min, end: t0 + (start + 30) * min, allDay: false, join: true, ...more });
  const events = [event('todo el dia', -600, { allDay: true, end: t0 + 600 * min }), event('pronto', 7), event('sin enlace', 8, { join: false })];
  const read = (m: number, change = {}, list = events) => w.read(at(m * 60, change), rules, null, list);
  assert.deepEqual(read(1).all, []);
  const r = read(2);
  assert.deepEqual(r.fresh.map((a) => [a.kind, a.text, a.value, a.join]), [['meeting', 'pronto', 5, 'pronto']]);
  assert.deepEqual(read(3).fresh.map((a) => [a.text, a.join]), [['sin enlace', undefined]]);
  assert.equal(read(4).all.find((a) => a.text === 'pronto')!.value, 3);
  assert.deepEqual(read(5, { call: { app: 'meet', live: true, since: 0, cam: false } }).all, []);
  assert.deepEqual(read(6).all, [], 'leaving the call does not bring it back');
  const v = new AlertWatch(), late = (m: number, list = events) => v.read(at(m * 60), rules, null, list).all.map((a) => a.text);
  assert.deepEqual(late(9.5), ['sin enlace'], 'over once it has begun');
  assert.deepEqual(late(9.6, []), [], 'and gone with its event');
  const { meeting, ...old } = defaultAlerts();
  assert.ok(isAlerts(fullAlerts(old)));
});

test('notes keep the meeting they were written in', async () => {
  const { changeNotes, readNotes } = await import('../agent/desk.ts');
  const notes = changeNotes([], { op: 'add', text: 'Entregar', from: ' Semanal ' }, () => 'a')!;
  assert.equal(readNotes(JSON.parse(JSON.stringify(notes)))[0].from, 'Semanal');
  assert.equal('from' in changeNotes([], { op: 'add', text: 'x' }, () => 'a')![0], false);
});

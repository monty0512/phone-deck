import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createHash } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { loadCertificate } from '../agent/certificate.ts';
import { Store } from '../agent/config.ts';
import { thisSystem } from '../agent/control.ts';
import { groupsOf, listOf, withGroups } from '../shared/systems.ts';
import type { Button } from '../shared/types.ts';
import { App } from '../agent/server.ts';
import { compose } from '../shared/designs.ts';
import { oldPages } from '../shared/layout.ts';

const ADMIN = 18765, PANEL = 18766;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-test-'));
let app: App;
let cookie = '';

before(async () => {
  const store = new Store(dir);
  store.config.connection.port = PANEL;
  store.config.pages = oldPages();   // with the AI page, for the Claude Code tests
  const webDir = path.join(dir, 'web');
  fs.mkdirSync(webDir);
  fs.writeFileSync(path.join(webDir, 'index.html'), 'panel');
  fs.writeFileSync(path.join(webDir, 'settings.html'), 'settings');
  app = new App({ store, cert: await loadCertificate(dir), webDir, version: 't', adminPort: ADMIN });
  await app.start();
});
after(async () => { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); });

interface Answer { status: number; body: any; cookie?: string }
function call(where: 'admin' | 'panel', method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<Answer> {
  const admin = where === 'admin';
  const port = admin ? ADMIN : PANEL;
  const origin = `${admin ? 'http' : 'https'}://127.0.0.1:${port}`;
  return new Promise((resolve, reject) => {
    const req = (admin ? http : https).request({
      host: '127.0.0.1', port, method, path: url, rejectUnauthorized: false, agent: false,
      headers: { origin, 'content-type': 'application/json', ...headers },
    } as https.RequestOptions, (res) => {
      let text = '';
      res.on('data', (d) => (text += d)).on('end', () => {
        let parsed: any = text;
        try { parsed = JSON.parse(text); } catch { /* a page */ }
        resolve({ status: res.statusCode!, body: parsed, cookie: res.headers['set-cookie']?.[0] });
      });
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

/** First snapshot that satisfies `ready`, read from the live stream. */
function watch(ready: (s: any) => boolean): Promise<{ snapshot: any; closed: Promise<void>; stop: () => void }> {
  return new Promise((resolve, reject) => {
    const req = https.get({ host: '127.0.0.1', port: PANEL, path: '/api/stream', rejectUnauthorized: false, agent: false, headers: { cookie } }, (res) => {
      const closed = new Promise<void>((done) => res.on('close', () => done()));
      res.on('error', () => {});
      let text = '';
      res.on('data', (d) => {
        text += d;
        const parts = text.split('\n\n');
        text = parts.pop()!;
        for (const p of parts) {
          if (!p.startsWith('event: snapshot')) continue;
          const snapshot = JSON.parse(p.slice(p.indexOf('data: ') + 6));
          if (ready(snapshot)) resolve({ snapshot, closed, stop: () => req.destroy() });
        }
      });
    });
    req.on('error', reject);
  });
}

test('the settings server refuses other hosts, other origins and path tricks', async () => {
  assert.equal((await call('admin', 'GET', '/api/admin/state', undefined, { host: 'evil.example' })).status, 403);
  assert.equal((await call('admin', 'PATCH', '/api/admin/settings', { theme: 'light' }, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await call('admin', 'PATCH', '/api/admin/settings', { theme: 'light' }, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await call('admin', 'GET', '/..%5cconfig.json')).status, 404);
  assert.equal((await call('admin', 'GET', '/../config.json')).status, 404);
});

test('an unpaired device gets the page and nothing else', async () => {
  assert.equal((await call('panel', 'GET', '/')).body, 'panel');
  assert.equal((await call('panel', 'GET', '/settings.html')).status, 404);
  for (const [m, u] of [['GET', '/api/stream'], ['GET', '/api/ping'], ['POST', '/api/kill'], ['POST', '/api/media'], ['POST', '/api/button'], ['POST', '/api/audio'], ['POST', '/api/obs'], ['POST', '/api/system'], ['POST', '/api/permission'], ['POST', '/api/calendar/join'], ['GET', '/api/admin/state']]) {
    assert.equal((await call('panel', m, u, m === 'POST' ? {} : undefined)).status, 401, u);
  }
  // The phone app finds the PC with this; it says only that Phone Deck is there and the PC's name.
  const hello = await call('panel', 'GET', '/api/hello');
  assert.equal(hello.status, 200);
  assert.deepEqual(Object.keys(hello.body as object).sort(), ['app', 'name', 'version']);
  assert.equal((hello.body as { app: string }).app, 'deskpilot');
});

test('pairing hands over a key that works, but never for settings', async () => {
  const { code } = (app as any).code.create();
  assert.equal((await call('panel', 'POST', '/api/pair', { code: 'x' })).status, 403);
  const paired = await call('panel', 'POST', '/api/pair', { code });
  assert.equal(paired.status, 200);
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=Strict']) assert.ok(paired.cookie!.includes(flag));
  cookie = paired.cookie!.split(';')[0];
  assert.equal((await call('panel', 'GET', '/api/ping', undefined, { cookie })).status, 200);
  assert.equal((await call('panel', 'GET', '/api/admin/state', undefined, { cookie })).status, 404);
  assert.equal((await call('panel', 'POST', '/api/kill', { pid: 1, started: 1 }, { cookie, origin: 'https://evil.example' })).status, 403);
  const saved = fs.readFileSync(path.join(dir, 'config.json'), 'utf8');
  assert.ok(!saved.includes(cookie.split('.')[1]), 'the key itself must not be stored');
  const state = await call('admin', 'GET', '/api/admin/state');
  assert.ok(!JSON.stringify(state.body).includes('keyHash'));
});

const button = (id: string, ...steps: object[]) => ({ id, name: id, icon: 'bolt', confirm: false, steps });
const control = (buttons: object[], obs = { enabled: false, port: 4455, password: '' }) => withGroups({ groups: [], obs }, thisSystem, [{ id: 'g', name: 'G', buttons: buttons as Button[] }]);
const listening = (s: { once(e: 'listening', f: () => void): unknown }) => new Promise<void>((done) => s.once('listening', done));

test('a phone can press buttons, but not write them', { timeout: 30_000 }, async () => {
  const calls: string[] = [];
  const home = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => { calls.push(`${req.method} ${req.url} ${req.headers.authorization} ${req.headers['content-type']} ${body}`); res.writeHead(req.url === '/bad' ? 500 : 200).end(); });
  }).listen(18768, '127.0.0.1');
  await listening(home);
  home.unref();   // a failure here must not keep the tests from ending
  const hook = (url: string) => ({ type: 'webhook', method: 'POST', url: `http://127.0.0.1:18768${url}`, body: '{"a":1}', auth: 'Bearer t' });
  const buttons = [button('two', { type: 'command', command: 'exit 0' }, hook('/on')), button('fails', { type: 'command', command: 'exit 3' }, hook('/never')), button('refused', { type: 'wait', seconds: 0.1 }, hook('/bad'))];

  assert.equal((await call('panel', 'PUT', '/api/admin/control', control(buttons), { cookie })).status, 404);
  assert.equal((await call('panel', 'POST', '/api/admin/try', { steps: [] }, { cookie })).status, 404);
  assert.equal((await call('admin', 'PUT', '/api/admin/control', control([button('x', { type: 'command' })]))).body.error, `bad-value:${listOf[thisSystem]}.0.buttons.0.steps.0.command`);
  assert.equal((await call('admin', 'PUT', '/api/admin/control', control(buttons))).status, 200);

  const press = async (id: string) => (await call('panel', 'POST', '/api/button', { id }, { cookie })).body;
  assert.deepEqual(await press('two'), { ok: true, step: 2 });
  assert.deepEqual(await press('fails'), { ok: false, step: 1 });
  assert.deepEqual(await press('refused'), { ok: false, step: 2 });
  assert.equal((await press('missing')).error, 'no-button');
  assert.deepEqual(calls, ['POST /on Bearer t application/json {"a":1}', 'POST /bad Bearer t application/json {"a":1}']);

  for (const bad of [{ target: 'x', volume: 5 }, { target: 'master', volume: 101 }, { target: 'master', muted: 'toggle' }]) assert.equal((await call('panel', 'POST', '/api/audio', bad, { cookie })).status, 400);
  assert.equal((await call('panel', 'POST', '/api/system', { action: 'format' }, { cookie })).status, 400);
  assert.equal((await call('panel', 'POST', '/api/audio', { target: 'app:no-such-app', muted: true }, { cookie })).body.ok, false);

  // A phone can put its buttons and pages in another order, but cannot add, drop or repeat any.
  const order = (body: object) => call('panel', 'POST', '/api/order', body, { cookie });
  for (const bad of [['two', 'fails'], ['two', 'fails', 'fails'], ['two', 'fails', 'new'], 'two']) assert.equal((await order({ group: 'g', buttons: bad })).status, 400);
  assert.equal((await order({ group: 'nope', buttons: [] })).status, 404);
  assert.equal((await order({ group: 'g', buttons: ['refused', 'two', 'fails'] })).status, 200);
  const st = (await call('admin', 'GET', '/api/admin/state')).body;
  assert.deepEqual(groupsOf(st.control, thisSystem)![0].buttons.map((b: { id: string }) => b.id), ['refused', 'two', 'fails']);
  assert.equal(groupsOf(st.control, thisSystem)![0].buttons[0].steps.length, 2);
  // Whole groups too: in another order, with buttons moved and taken out, but nothing left unnamed.
  const { store } = (app as unknown as { o: { store: Store } }).o;
  const mine = groupsOf(store.config.control, thisSystem)!, first = structuredClone(mine), b = (id: string, name: string) => ({ ...structuredClone(first[0].buttons[1]), id, name });
  mine.push({ id: 'h', name: 'H', buttons: [b('h1', 'one'), b('h2', 'two')] }, { id: 'i', name: 'I', buttons: [b('i1', 'three')] });
  const g = { id: 'g', buttons: ['fails', 'h1', 'refused'] };
  for (const bad of [{ groups: [] }, { groups: [g] }, { groups: [g, { id: 'h', buttons: ['h2'] }], gone: { groups: ['i'] } }, { groups: [g, { id: 'h', buttons: ['h2', 'h2'] }], gone: { groups: ['i'], buttons: ['two'] } }, { groups: [g, { id: 'x', buttons: [] }], gone: { groups: ['h', 'i'], buttons: ['two'] } }]) assert.equal((await order(bad)).status, 400);
  assert.equal((await order({ groups: [{ id: 'h', buttons: ['h2'] }, g], gone: { groups: ['i'], buttons: ['two'] } })).status, 200);
  assert.deepEqual(groupsOf(store.config.control, thisSystem)!.map((x) => [x.id, ...x.buttons.map((y) => y.id)]), [['h', 'h2'], ['g', 'fails', 'h1', 'refused']]);
  mine.splice(0, mine.length, ...first);
  store.save();
  const ids = st.pages.map((p: { id: string }) => p.id);
  assert.equal((await order({ pages: ids.slice(1) })).status, 400);
  assert.equal((await order({ pages: [...ids].reverse() })).status, 200);
  assert.deepEqual((await call('admin', 'GET', '/api/admin/state')).body.pages.map((p: { id: string }) => p.id), [...ids].reverse());
  await order({ pages: ids });
  home.close();
});

test('a phone changes pages, looks and app buttons, and nothing else', async () => {
  const as = { cookie };
  const { store } = (app as unknown as { o: { store: Store } }).o;
  const was = structuredClone(store.config.pages);
  assert.equal((await call('panel', 'PUT', '/api/edit/pages', compose(['music']))).status, 401);
  // Its design changes, and the one before is kept and can come back.
  assert.equal((await call('panel', 'PUT', '/api/edit/pages', compose(['music']), as)).status, 200);
  assert.deepEqual(store.config.pages.map((p) => p.id), ['home', 'music', 'control', 'config']);
  const kept = (await call('panel', 'GET', '/api/edit/before', undefined, as)).body.list;
  assert.deepEqual(kept[0].pages, was);
  assert.equal((await call('panel', 'PUT', '/api/edit/pages', kept[0].pages, as)).status, 200);
  assert.deepEqual(store.config.pages, was);
  assert.equal((await call('panel', 'PUT', '/api/edit/pages', [{ id: 'x' }], as)).status, 400);
  // How it looks, yes; what it is allowed to do, no.
  const { theme } = store.config.settings;
  assert.equal((await call('panel', 'PATCH', '/api/edit/settings', { theme: 'neon', rest: 10 }, as)).status, 200);
  assert.equal(store.config.settings.theme, 'neon');
  assert.equal((await call('panel', 'PATCH', '/api/edit/settings', { theme, confirm: false }, as)).status, 400);
  assert.equal((await call('panel', 'PATCH', '/api/edit/settings', { rest: 7 }, as)).status, 400);
  await call('panel', 'PATCH', '/api/edit/settings', { theme, rest: 5 }, as);
  // A button is one of the apps of this PC: never something written on the phone, and never one that does more.
  const buttonsBefore = store.config.control;
  const mine: Button = { id: 'danger', name: 'x', icon: 'bolt', steps: [{ type: 'command', command: 'echo 1' }] } as never;
  store.config.control = withGroups(buttonsBefore, thisSystem, [{ id: 'own', name: 'Own', buttons: [mine] }]);
  const group = 'own';
  const add = (from: object) => call('panel', 'POST', '/api/order', { groups: [{ id: group, buttons: ['danger', 'new'] }], set: { new: { name: 'N', icon: 'star', confirm: false, from } } }, as);
  for (const bad of [{ target: 'cmd /c calc' }, { command: 'calc' }, { action: 'command' }, { url: 'file:///C:/Windows' }, { url: 'ms-settings:' }, { url: 'javascript:1' }]) assert.equal((await add(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await call('panel', 'POST', '/api/edit/button', { group, button: mine }, as)).status, 404);
  assert.equal(groupsOf(store.config.control, thisSystem)![0].buttons.length, 1);
  // One of the known actions, and a page of the web.
  assert.equal((await add({ action: 'lock' })).status, 200);
  assert.deepEqual(groupsOf(store.config.control, thisSystem)![0].buttons[1].steps, [{ type: 'system', action: 'lock' }]);
  store.config.control = withGroups(buttonsBefore, thisSystem, [{ id: 'own', name: 'Own', buttons: [mine] }]);
  assert.equal((await add({ url: 'https://example.com/a' })).status, 200);
  assert.deepEqual(groupsOf(store.config.control, thisSystem)![0].buttons.map((b) => b.steps), [mine.steps, [{ type: 'url', url: 'https://example.com/a' }]]);
  assert.equal((await call('panel', 'GET', '/api/pc-system', undefined, as)).body.system, thisSystem);
  store.config.control = buttonsBefore;
});

test('OBS: signs in, shows the scenes, switches and records', { timeout: 30_000 }, async () => {
  const sha = (x: string) => createHash('sha256').update(x).digest('base64');
  let scene = 'Screen', recording = false;
  const fake = new WebSocketServer({ port: 18769, host: '127.0.0.1' });
  await listening(fake);
  fake.on('connection', (ws) => {
    const say = (op: number, d: object) => ws.send(JSON.stringify({ op, d }));
    say(0, { rpcVersion: 1, authentication: { salt: 'salt', challenge: 'dare' } });
    ws.on('message', (raw) => {
      const { op, d } = JSON.parse(String(raw));
      if (op === 1) return d.authentication === sha(sha('pass' + 'salt') + 'dare') ? say(2, {}) : ws.close(4009);
      const answers: Record<string, () => object> = {
        GetSceneList: () => ({ currentProgramSceneName: scene, scenes: [{ sceneName: 'Camera' }, { sceneName: 'Screen' }] }),
        GetRecordStatus: () => ({ outputActive: recording, outputDuration: 61_000 }), GetStreamStatus: () => ({ outputActive: false }),
        SetCurrentProgramScene: () => { scene = d.requestData.sceneName; return {}; }, ToggleRecord: () => { recording = !recording; return {}; },
      };
      const exists = d.requestData?.sceneName !== 'Missing';
      say(7, { requestId: d.requestId, requestStatus: { result: exists }, responseData: exists ? answers[d.requestType]() : undefined });
      if (d.requestData || d.requestType === 'ToggleRecord') say(5, {});
    });
  });
  const use = (password: string) => call('admin', 'PUT', '/api/admin/control', control([], { enabled: true, port: 18769, password }));
  await use('wrong');
  assert.equal((await call('admin', 'POST', '/api/admin/obs', {})).body.problem, 'password');
  await use('pass');
  const found = (await call('admin', 'POST', '/api/admin/obs', {})).body;
  assert.deepEqual([found.connected, found.scenes, found.scene], [true, ['Screen', 'Camera'], 'Screen']);

  const { stop } = await watch((s) => s.obs?.connected);
  assert.equal((await call('panel', 'POST', '/api/obs', { scene: 'Missing' }, { cookie })).body.ok, false);
  assert.equal((await call('panel', 'POST', '/api/obs', { scene: 'Camera' }, { cookie })).body.ok, true);
  assert.equal((await call('panel', 'POST', '/api/obs', {}, { cookie })).body.ok, true);
  const second = await watch((s) => s.obs?.scene === 'Camera' && s.obs.recording);
  assert.ok(second.snapshot.obs.recordMs >= 61_000);
  stop(); second.stop();
  for (const ws of fake.clients) ws.terminate();
  fake.close();
  await call('admin', 'PUT', '/api/admin/control', control([]));
});

/** Runs the real hook script the way Claude Code does, and gives back what it printed. */
function hook(event: object, file = path.join(dir, 'hook.json')) {
  const child = spawn(process.execPath, [path.resolve('agent/claude-hook.mjs'), file]);
  child.stdin.end(JSON.stringify({ session_id: 's1', cwd: 'C:\\work\\thesis', ...event }));
  let text = '';
  child.stdout.on('data', (d) => (text += d));
  return { child, printed: new Promise<string>((done) => child.on('close', () => done(text))) };
}
const ai = () => (app as any).ai.state();
async function until(ready: () => any): Promise<any> {
  for (let i = 0; i < 100; i++) { const v = ready(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error('waited too long');
}

test('Claude Code permissions are answered from the panel', { timeout: 40_000 }, async () => {
  const rules = [{ type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'npm install *' }] }];
  const ask = { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm install x', description: 'd' }, permission_suggestions: [...rules, { type: 'setMode', mode: 'bypassPermissions', destination: 'session' }] };
  const answer = (id: string, a: string) => call('panel', 'POST', '/api/permission', { id, answer: a }, { cookie });

  // With nobody watching, Claude Code is not kept waiting.
  assert.equal(await hook(ask).printed, '');
  assert.equal((await call('admin', 'POST', '/api/hook', ask)).status, 401);
  assert.equal(await hook(ask, path.join(dir, 'missing.json')).printed, '');

  const { stop } = await watch(() => true);
  await hook({ hook_event_name: 'UserPromptSubmit' }).printed;
  assert.deepEqual([ai().sessions[0].project, ai().sessions[0].state], ['thesis', 'working']);

  const first = hook(ask);
  const p = await until(() => ai().permissions[0]);
  assert.deepEqual([p.text, p.always, ai().sessions[0].state], ['npm install x', 'Bash(npm install *)', 'waiting']);
  assert.equal((await answer('nope', 'allow')).body.ok, false);
  assert.equal((await answer(p.id, 'maybe')).status, 400);
  assert.equal((await answer(p.id, 'always')).body.ok, true);
  assert.deepEqual(JSON.parse(await first.printed).hookSpecificOutput.decision, { behavior: 'allow', updatedPermissions: rules });
  assert.equal((await answer(p.id, 'allow')).body.ok, false);

  const second = hook(ask);
  await answer((await until(() => ai().permissions[0])).id, 'deny');
  assert.equal(JSON.parse(await second.printed).hookSpecificOutput.decision.behavior, 'deny');

  // What does not fit on screen cannot be allowed.
  const long = hook({ ...ask, tool_input: { command: 'x'.repeat(7000) } });
  const cut = await until(() => ai().permissions[0]);
  assert.deepEqual([cut.cut, cut.always, (await answer(cut.id, 'allow')).body.ok], [true, '', false]);
  // Answered on the computer: Claude Code ends the hook.
  long.child.kill();
  await until(() => !ai().permissions.length);

  const question = hook({ ...ask, tool_name: 'AskUserQuestion' });
  assert.equal(await question.printed, '');
  // Claude's own questions: every one needs its answer, and only those are taken.
  const input = { questions: [{ question: 'Color?', header: 'C', multiSelect: false, options: [{ label: 'Red', description: 'r' }] }, { question: 'Fruit?', header: 'F', multiSelect: true, options: [] }] };
  const asked = hook({ ...ask, tool_name: 'AskUserQuestion', tool_input: input });
  const about = await until(() => ai().permissions[0]);
  assert.deepEqual([about.questions.length, about.questions[1].multi, about.always], [2, true, '']);
  const reply = (id: string, body: object) => call('panel', 'POST', '/api/permission', { id, ...body }, { cookie });
  assert.equal((await reply(about.id, { answer: 'allow' })).body.ok, false);
  assert.equal((await reply(about.id, { answer: 'allow', answers: { 'Color?': 'Red' } })).body.ok, false);
  const answers = { 'Color?': 'Red', 'Fruit?': 'Pear, piña' };
  assert.equal((await reply(about.id, { answer: 'allow', answers })).body.ok, true);
  assert.deepEqual(JSON.parse(await asked.printed).hookSpecificOutput.decision, { behavior: 'allow', updatedInput: { ...input, answers } });
  const plan = hook({ ...ask, tool_name: 'ExitPlanMode', tool_input: { plan: '# One step' } });
  const shown = await until(() => ai().permissions[0]);
  assert.equal(shown.plan, '# One step');
  await reply(shown.id, { answer: 'deny', text: 'two steps' });
  assert.match(JSON.parse(await plan.printed).hookSpecificOutput.decision.message, /changes to the plan: two steps/);
  const left = hook(ask);
  await until(() => ai().permissions[0]);
  stop();
  assert.equal(await left.printed, '');
  await hook({ hook_event_name: 'SessionEnd' }).printed;
  assert.equal(ai().sessions.filter((s: any) => s.tool === 'claude').length, 0);
});

test('the editor shows a draft on the panels, and only saving keeps it', async () => {
  const { pages } = (await call('admin', 'GET', '/api/admin/state')).body;
  const shown = () => (app as any).pagesFor(null).length;
  const draft = pages.slice(0, 2);
  assert.equal((await call('panel', 'PUT', '/api/admin/pages', draft, { cookie })).status, 404);
  assert.equal((await call('admin', 'POST', '/api/admin/preview', { pages: draft })).status, 200);
  assert.equal(shown(), 2);
  assert.equal((await call('admin', 'GET', '/api/admin/state')).body.pages.length, 8);
  assert.equal((await call('admin', 'POST', '/api/admin/preview', { pages: [{}] })).status, 400);
  await call('admin', 'POST', '/api/admin/preview', { pages: null });
  assert.equal(shown(), 8);
  assert.equal((await call('admin', 'PUT', '/api/admin/pages', draft)).body.pages.length, 2);
  // Without the sessions widget nobody could answer, so Claude Code must not wait.
  const { stop } = await watch(() => true);
  assert.equal((app as any).ai.watched(), false);
  await call('admin', 'PUT', '/api/admin/pages', pages);
  assert.equal((app as any).ai.watched(), true);
  stop();
});

test('a device can have its own design and theme, and themes can be tried out', async () => {
  const st = (await call('admin', 'GET', '/api/admin/state')).body;
  const id = st.devices[0].id;
  const pagesOf = (who: string | null) => (app as any).pagesFor(who).length;
  const themeOf = (who: string | null) => (app as any).settingsFor(who).theme;
  // Nothing to try out before it has a design of its own.
  assert.equal((await call('admin', 'POST', '/api/admin/preview', { pages: st.pages.slice(0, 1), device: id })).status, 404);
  assert.equal((await call('admin', 'PUT', `/api/admin/pages?device=${id}`, st.pages.slice(0, 1))).body.devices[0].pages.length, 1);
  assert.equal(pagesOf(id), 1);
  assert.equal(pagesOf(null), st.pages.length);
  await call('admin', 'POST', '/api/admin/preview', { pages: st.pages.slice(0, 2), device: id });
  assert.equal(pagesOf(id), 2);
  assert.equal(pagesOf(null), st.pages.length);
  await call('admin', 'POST', '/api/admin/preview', { pages: null, device: id });
  assert.equal(pagesOf(id), 1);

  assert.equal((await call('admin', 'PATCH', `/api/admin/devices/${id}`, { theme: 'light' })).body.devices[0].theme, 'light');
  assert.equal(themeOf(id), 'light');
  assert.equal(themeOf(null), st.settings.theme);
  assert.equal((await call('admin', 'PATCH', `/api/admin/devices/${id}`, { theme: 'bad one' })).status, 400);

  const theme = { id: 'c-test', name: 'Test', bg: '#101010', card: '#202020', accent: '#ff0000', text: '#ffffff', radius: 8, scale: 100 };
  assert.equal((await call('admin', 'POST', '/api/admin/theme-preview', { theme: { ...theme, radius: 99 } })).status, 400);
  await call('admin', 'POST', '/api/admin/theme-preview', { theme });
  assert.equal(themeOf(id), 'c-test');
  await call('admin', 'POST', '/api/admin/theme-preview', { theme: null });
  assert.equal(themeOf(id), 'light');
  assert.equal((await call('admin', 'PATCH', '/api/admin/settings', { themes: [theme], theme: 'c-test' })).status, 200);
  assert.equal((await call('admin', 'PATCH', '/api/admin/settings', { themes: [{ ...theme, scale: 300 }] })).status, 400);
  assert.equal((await call('admin', 'PATCH', '/api/admin/settings', { themes: [theme, theme] })).status, 400);

  await call('admin', 'PATCH', `/api/admin/devices/${id}`, { theme: '' });
  await call('admin', 'PATCH', '/api/admin/settings', { themes: [], theme: st.settings.theme });
  assert.equal((await call('admin', 'PUT', `/api/admin/pages?device=${id}`, null)).body.devices[0].pages, null);
  assert.equal(pagesOf(id), st.pages.length);
});

test('only someone with the key can close Phone Deck', async () => {
  let closed = 0;
  (app as any).o.quit = () => closed++;
  const { key } = JSON.parse(fs.readFileSync(path.join(dir, 'hook.json'), 'utf8'));
  assert.equal((await call('admin', 'POST', '/api/agent/quit')).status, 401);
  assert.equal((await call('panel', 'POST', '/api/agent/quit', {}, { cookie, authorization: `Bearer ${key}` })).status, 404);
  assert.equal((await call('admin', 'POST', '/api/agent/alive', undefined, { authorization: `Bearer ${key}` })).status, 200);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(closed, 0);
  await call('admin', 'POST', '/api/agent/quit', undefined, { authorization: `Bearer ${key}` });
  await until(() => closed);
});

test('a window is only touched by a paired phone and with what a finger can do', async () => {
  const good = { id: '1', kind: 'click', x: .5, y: .5 };
  assert.equal((await call('panel', 'POST', '/api/windows/touch', good)).status, 401);
  assert.equal((await call('panel', 'GET', '/api/wake')).status, 401);
  assert.equal((await call('panel', 'POST', '/api/windows/touch', { ...good, kind: 'keys' }, { cookie })).status, 400);
  const r = await call('panel', 'POST', '/api/windows/touch', good, { cookie });
  // No window has that number.
  if (process.platform === 'win32') assert.deepEqual([r.status, r.body.state], [200, 'gone']); else assert.equal(r.status, 501);
  for (const c of (await call('panel', 'GET', '/api/wake', undefined, { cookie })).body.list) assert.match(c, /^[0-9a-f]{12}$/);
});

test('the GitHub token goes in and never comes out', async () => {
  const set = (patch: object) => call('admin', 'PATCH', '/api/admin/ai', patch);
  assert.equal((await set({ githubToken: 'a b' })).status, 400);
  assert.equal((await set({ hookKey: 'x'.repeat(30) })).status, 400);
  const { body } = await set({ githubToken: 'ghp_secret' });
  assert.equal(body.ai.hasToken, true);
  assert.ok(!JSON.stringify(body).includes('ghp_secret') && !JSON.stringify(body).includes('hookKey'));
  await set({ githubToken: '' });
});

test('live readings arrive, a process can be closed, and removing the device cuts it off', { timeout: 40_000 }, async () => {
  const { snapshot, closed } = await watch((s) => s.procs.length > 0 && s.net && s.disks.length > 0);
  assert.ok(snapshot.mem.used > 0 && snapshot.mem.used < snapshot.mem.total);
  assert.equal(snapshot.cpu.cores.length, os.cpus().length);

  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']);
  const ended = new Promise<void>((done) => child.on('exit', () => done()));
  const started = (await (app as any).sampler.platform.procs()).find((p: any) => p.pid === child.pid).started;
  const kill = (body: unknown) => call('panel', 'POST', '/api/kill', body, { cookie });
  assert.equal((await kill({ pid: child.pid, started: started - 1 })).body.result, 'gone');
  assert.equal((await kill({ pid: process.pid, started: 0 })).body.result, 'gone');
  assert.equal((await kill({ pid: -1, started })).status, 400);
  await call('admin', 'PATCH', '/api/admin/settings', { allowKill: false });
  assert.equal((await kill({ pid: child.pid, started })).status, 403);
  await call('admin', 'PATCH', '/api/admin/settings', { allowKill: true });
  assert.equal((await kill({ pid: child.pid, started })).body.result, 'ok');
  await ended;

  const { devices } = (await call('admin', 'GET', '/api/admin/state')).body;
  assert.equal(devices[0].online, true);
  await call('admin', 'DELETE', `/api/admin/devices/${devices[0].id}`);
  await closed;
  assert.equal((await call('panel', 'GET', '/api/ping', undefined, { cookie })).status, 401);
});

test('a busy port is refused and the panel keeps working', async () => {
  assert.equal((await call('admin', 'PATCH', '/api/admin/connection', { port: ADMIN })).status, 409);
  const blocker = http.createServer().listen(18767, '127.0.0.1');
  await new Promise((r) => blocker.once('listening', r));
  assert.equal((await call('admin', 'PATCH', '/api/admin/connection', { port: 18767 })).status, 409);
  blocker.close();
  assert.equal((await call('panel', 'GET', '/')).status, 200);
  assert.equal((await call('admin', 'GET', '/api/admin/state')).body.connection.port, PANEL);
});

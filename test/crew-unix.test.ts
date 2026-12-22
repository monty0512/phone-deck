/** Claude Code from the panel on Mac and Linux (agent/crew.pl), with a pretend `claude` that speaks its protocol. */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { after, before, test } from 'node:test';

const sh = process.env.DESKPILOT_SH ?? (process.platform === 'win32' ? '' : '/bin/sh');
const skip = !sh && 'only on Mac and Linux';
// Claude does not work in the temporary folder, which on Linux is where every test's things are.
const home = fs.realpathSync(fs.mkdtempSync(path.join(process.platform === 'linux' ? os.homedir() : os.tmpdir(), 'phonedeck-crew-')));
/** As the shell writes it: on Windows, Git's own way. */
const posix = (p: string) => (process.platform === 'win32' ? p.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`).replaceAll('\\', '/') : p);
const config = path.join(home, 'claude home'), project = path.join(home, 'work', 'Mi proyecto ñ');
const sid = '11111111-2222-4333-8444-555555555555';
let child: ChildProcess, lines: AsyncIterator<string>;
const ask = async (o: object) => { child.stdin!.write(JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '\n'); return JSON.parse((await lines.next()).value!); };
const state = async () => { child.stdin!.write('"state"\n'); return JSON.parse((await lines.next()).value!); };
const until = async <T>(what: string, look: () => Promise<T | undefined | false>): Promise<T> => {
  for (let i = 0; i < 150; i++) { const v = await look(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(`waited for ${what}: ${JSON.stringify(await state())}`);
};

/** What it is told decides what it does. It writes its arguments down for the test to look at. */
const pretend = `#!/usr/bin/env node
const fs = require('fs'), args = process.argv.slice(2);
if (args[0] === '--version') { console.log('2.1.300 (Claude Code)'); process.exit(0); }
fs.appendFileSync(${JSON.stringify(path.join(home, 'args.txt'))}, JSON.stringify({ args, cwd: process.cwd(), inside: process.env.CLAUDECODE ?? null }) + '\\n');
const say = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const use = { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 9000, output_tokens: 20 };
const text = (t) => say({ type: 'assistant', message: { id: 'msg_1', content: [{ type: 'text', text: t }], usage: use } });
const end = (t) => { say({ type: 'result', subtype: 'success', is_error: false, result: t }); };
say({ type: 'system', subtype: 'init', session_id: '${sid}' });
let buf = '';
process.stdin.on('data', (d) => { buf += d; const l = buf.split('\\n'); buf = l.pop(); for (const x of l) hear(JSON.parse(x)); }).on('end', () => process.exit(0));
function hear(m) {
  if (m.type === 'user') {
    const p = m.message.content;
    if (p.includes('forever')) { text('working'); return; }
    if (p.includes('change')) { say({ type: 'assistant', message: { id: 'msg_1', content: [{ type: 'tool_use', id: 't1', name: 'Edit', input: { file_path: '/a/b/uno.txt' } }], usage: use } }); say({ type: 'control_request', request_id: 'r1', request: { subtype: 'can_use_tool', tool_name: 'Edit', input: { file_path: '/a/b/uno.txt', old_string: 'viejo ñ', new_string: 'nuevo' } } }); return; }
    if (p.includes('question')) { say({ type: 'control_request', request_id: 'r2', request: { subtype: 'can_use_tool', tool_name: 'AskUserQuestion', input: { questions: [{ question: '¿Cuál?', header: 'Color', multiSelect: false, options: [{ label: 'Rojo', description: '' }, { label: 'Azul', description: '' }] }] } } }); return; }
    if (p.includes('limit')) { say({ type: 'result', subtype: 'success', is_error: true, result: 'You have hit your limit' }); return; }
    say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Ho' } } });
    setTimeout(() => { text('Hola ñ: ' + p); end('Hola ñ: ' + p); }, 400);
  } else if (m.type === 'control_response') { const r = m.response.response; say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: r.behavior !== 'allow' }] } }); end(r.behavior + ' ' + JSON.stringify(r.updatedInput?.answers ?? r.message ?? '')); }
}
`;

before(() => {
  if (skip) return;
  fs.mkdirSync(path.join(home, '.local', 'bin'), { recursive: true });
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(path.join(home, 'tmp'));
  fs.writeFileSync(path.join(home, '.local', 'bin', 'claude'), pretend, { mode: 0o755 });
  // A session of before: two answers, one of them written twice, and a third line still half written.
  const dir = path.join(config, 'projects', '-x');
  fs.mkdirSync(dir, { recursive: true });
  const start = Date.now() - 3600_000, at = (s: number) => new Date(start + s * 1000).toISOString();
  const said = (id: string, out: number, s: number, content: object[]) => ({ type: 'assistant', cwd: posix(project), message: { id, content, usage: { input_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 5, output_tokens: out } }, timestamp: at(s) });
  fs.writeFileSync(path.join(dir, `${sid}.jsonl`), [
    { type: 'user', cwd: posix(project), message: { role: 'user', content: 'hola "usage":{"input_tokens":999999}' }, timestamp: at(0) },
    said('msg_a', 10, 5, [{ type: 'text', text: 'Primero' }]),
    said('msg_a', 10, 6, [{ type: 'tool_use', id: 'x', name: 'Write', input: { file_path: '/p/dos.txt', content: 'a' } }]),
    said('msg_b', 50, 10, [{ type: 'text', text: 'Al final ñ' }]),
  ].map((l) => JSON.stringify(l)).join('\n') + '\n{"type":"assi');
  fs.writeFileSync(path.join(config, 'settings.json'), '{\n  "zeta": 1,\n  "model": "opus",\n  "hooks": {\n    "Stop": [{ "hooks": [{ "type": "command", "command": "echo mine" }] }]\n  },\n  "alfa": true\n}\n');
  child = spawn(sh, ['-c', 'exec perl "$1" --crew', 'sh', path.resolve(import.meta.dirname, '..', 'agent', 'unix.pl').replaceAll('\\', '/')], { env: { ...process.env, PATH: path.join(home, '.local', 'bin') + path.delimiter + process.env.PATH, HOME: home, TMPDIR: path.join(home, 'tmp'), CLAUDE_CONFIG_DIR: config, CLAUDECODE: '1' } });
  child.stderr!.pipe(process.stderr);
  lines = readline.createInterface({ input: child.stdout! })[Symbol.asyncIterator]();
});
after(async () => { child?.kill(); await new Promise((r) => setTimeout(r, 300)); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });
const calls = () => fs.readFileSync(path.join(home, 'args.txt'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('talks with Claude, and goes on in the same conversation', { skip, timeout: 60_000 }, async () => {
  assert.equal((await state()).chat.busy, false);
  assert.deepEqual(await ask({ act: 'chat', text: 'buenas ñ' }), { ok: true });
  assert.equal((await ask({ act: 'chat', text: 'otra' })).error, 'busy');
  const s = await until('the answer', async () => { const x = await state(); return !x.chat.busy && x; });
  assert.deepEqual(s.chat.messages, [{ me: true, text: 'buenas ñ' }, { me: false, text: 'Hola ñ: buenas ñ' }]);
  await until('the end', async () => (await ask({ act: 'chat', text: 'limit' })).ok);
  assert.equal((await until('the limit', async () => { const x = await state(); return !x.chat.busy && x; })).chat.problem, 'limit');
  const [one, two] = calls();
  assert.ok(!one.args.includes('--resume') && one.args.includes('--tools=') && one.inside === null);
  assert.equal(two.args[two.args.indexOf('--resume') + 1], sid);
  assert.deepEqual(await ask({ act: 'chat-new' }), { ok: true });
  assert.deepEqual((await state()).chat.messages, []);
});

test('works in a project and asks before changing anything', { skip, timeout: 60_000 }, async () => {
  const [p] = (await ask({ act: 'projects' })).list;
  assert.equal(p.name, 'Mi proyecto ñ');
  assert.equal((await ask({ act: 'task', path: posix(home), text: 'change' })).error, 'bad-project');
  const { id } = await ask({ act: 'task', path: p.path, text: 'change this' });
  const asked = (await until('the question', async () => { const x = await state(); return x.permissions.length && x; })).permissions[0];
  assert.deepEqual([asked.tool, asked.file, asked.old, asked.new, asked.cut, asked.project], ['Edit', '/a/b/uno.txt', 'viejo ñ', 'nuevo', false, 'Mi proyecto ñ']);
  assert.match(asked.id, /^own-/);
  assert.equal((await ask({ act: 'answer', id: asked.id, answer: 'always' })).ok, false);
  assert.equal((await ask({ act: 'answer', id: asked.id, answer: 'allow' })).ok, true);
  const d = await until('the end', async () => { const x = await ask({ act: 'detail', id }); return x.state === 'done' && x; });
  assert.deepEqual([d.text, d.files, d.tokens, d.steps[0].state, d.problem], ['allow ""', ['uno.txt'], 35, 'ok', '']);

  await until('ready for more', async () => (await ask({ act: 'more', id, text: 'question' })).ok);
  const q = (await until('its question', async () => { const x = await state(); return x.permissions.length && x; })).permissions[0];
  assert.equal(q.questions[0].question, '¿Cuál?');
  assert.equal((await ask({ act: 'answer', id: q.id, answer: 'allow', answers: { otra: 'x' } })).ok, false);
  assert.equal((await ask({ act: 'answer', id: q.id, answer: 'allow', answers: { '¿Cuál?': 'Azul' } })).ok, true);
  assert.equal((await until('the end', async () => { const x = await ask({ act: 'detail', id }); return x.state === 'done' && x; })).text, 'allow {"¿Cuál?":"Azul"}');
  assert.equal(calls().at(-1).args.at(-1), sid);

  await until('ready again', async () => (await ask({ act: 'more', id, text: 'forever' })).ok);
  await until('some work', async () => (await ask({ act: 'detail', id })).text === 'working');
  assert.equal((await ask({ act: 'stop', id })).ok, true);
  assert.equal((await until('the stop', async () => { const x = await ask({ act: 'detail', id }); return x.state === 'done' && x; })).problem, 'stopped');
});

test('tells what was done, from the files Claude Code keeps', { skip, timeout: 60_000 }, async () => {
  const h = await until('the history', async () => { const x = await ask({ act: 'history' }); return x.rows && x; });
  assert.deepEqual(h.rows.map((r: any) => [r.project, r.tokens]), [['Mi proyecto ñ', 260]]);
  const d = await until('one session', async () => { const x = await ask({ act: 'detail', id: `claude:${sid}` }); return !x.busy && x; });
  assert.deepEqual([d.text, d.files, d.tokens, d.worked, d.own, d.more], ['Al final ñ', ['dos.txt'], 260, 10_000, false, true]);
  assert.equal((await ask({ act: 'detail', id: 'claude:../../x' })).error, 'gone');
});

test('answers the sessions of the computer, and leaves the settings as they were', { skip, timeout: 60_000 }, async () => {
  const file = path.join(config, 'settings.json'), was = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(await ask({ act: 'hooks', on: true }), { ok: true });
  const text = fs.readFileSync(file, 'utf8'), now = JSON.parse(text);
  assert.ok(text.indexOf('"zeta"') < text.indexOf('"model"') && text.indexOf('"hooks"') < text.indexOf('"alfa"'), 'in the order it had');
  assert.equal(now.hooks.Stop.length, 2);
  // The command as Claude Code runs it: in a shell, with the event as its input.
  const command = now.hooks.PermissionRequest[0].hooks[0].command;
  const hook = (e: object) => { const c = spawn(sh, ['-c', command]); children.push(c); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stdin.end(JSON.stringify({ session_id: 's1', cwd: '/x/Casa', transcript_path: '/no', ...e })); return { child: c, done: new Promise<string>((r) => c.once('close', () => r(out))) }; };
  assert.equal(await hook({ hook_event_name: 'UserPromptSubmit' }).done, '');
  assert.deepEqual((await state()).sessions.filter((s: any) => !s.own).map((s: any) => [s.project, s.state]), [['Casa', 'working']]);
  const rules = [{ type: 'addRules', behavior: 'allow', rules: [{ toolName: 'Bash', ruleContent: 'ls:*' }] }];
  const one = hook({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls ñ', description: 'd' }, permission_suggestions: [...rules, { type: 'setMode', mode: 'x' }] });
  const asked = (await until('the question', async () => { const x = await state(); return x.permissions.length && x; })).permissions[0];
  assert.deepEqual([asked.text, asked.always], ['ls ñ', 'Bash(ls:*)']);
  assert.equal((await ask({ act: 'answer', id: asked.id, answer: 'always' })).ok, true);
  assert.deepEqual(JSON.parse(await one.done).hookSpecificOutput.decision, { behavior: 'allow', updatedPermissions: rules });
  // Answered on the computer: Claude Code ends the command, and the question goes away here.
  const two = hook({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'pwd' } });
  await until('another', async () => (await state()).permissions.length === 1);
  await hook({ hook_event_name: 'Stop' }).done;
  assert.equal(await two.done, '');
  assert.deepEqual((await state()).permissions, []);
  assert.deepEqual(await ask({ act: 'hooks', on: false }), { ok: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), was);
  assert.ok(!fs.existsSync(path.join(config, 'phonedeck-hook.txt')));
});
const children: ChildProcess[] = [];
after(() => { for (const c of children) c.kill(); });

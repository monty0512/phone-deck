import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { allowRules, describe } from '../agent/ai.ts';
import { hooksInstalled, isOld, parseUsage, quota, setHooks } from '../agent/claude.ts';
import { readCodex } from '../agent/codex.ts';
import { copilotUsage, parsePulls } from '../agent/github.ts';

const HOUR = 3_600_000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-ai-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('a limit warns only when it runs out before the reset', () => {
  // Two of five hours gone.
  const fast = quota('session', 60, 3 * HOUR, 5 * HOUR, 0), slow = quota('session', 20, 3 * HOUR, 5 * HOUR, 0);
  assert.equal(Math.round(fast.perHour!), 30);
  assert.equal(Math.round(fast.fullAt! / 60_000), 80);
  assert.deepEqual([Math.round(slow.perHour!), slow.fullAt], [10, null]);
  assert.equal(quota('session', 5, 4.9 * HOUR, 5 * HOUR, 0).perHour, null);
  assert.deepEqual(quota('session', 80, -1, 5 * HOUR, 0).percent, 0);
  assert.equal(quota('session', 120, 3 * HOUR, 5 * HOUR, 0).fullAt, null);
});

test('Claude usage report', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  const limits = [
    { kind: 'session', group: 'session', percent: 68, resets_at: '2026-12-18T14:00:00Z' }, { kind: 'weekly_all', group: 'weekly', percent: 41, resets_at: '2026-12-21T12:00:00Z' },
    { kind: 'weekly_scoped', group: 'weekly', percent: 3, resets_at: null, scope: { model: { display_name: 'Opus' } } },
  ];
  const good = parseUsage(`noise\n${JSON.stringify({ type: 'assistant', usage_report: { rate_limits: { limits } } })}`, now);
  assert.deepEqual(good.quotas.map((q) => [q.label, q.percent]), [['session', 68], ['week', 41], ['Opus', 3]]);
  assert.equal(parseUsage('{"type":"assistant"}').problem, 'login');
  assert.deepEqual(['2.1.63', '2.1.272', '1.9.999', '2.1.273', '2.2.0', '3.0.0'].map(isOld), [true, true, true, false, false, false]);
  assert.equal(parseUsage('').problem, 'failed');
});

test('connecting Claude Code keeps everything else in its settings', () => {
  const file = path.join(dir, 'settings.json');
  const before = { theme: 'dark', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'mine' }] }] } };
  fs.writeFileSync(file, JSON.stringify(before));
  setHooks(true, 'C:\\data\\hook.json', file);
  setHooks(true, 'C:\\data\\hook.json', file);
  const on = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(hooksInstalled(file), true);
  assert.equal(on.theme, 'dark');
  assert.equal(on.hooks.Stop.length, 2);
  assert.equal(on.hooks.PermissionRequest[0].hooks[0].async, undefined);
  setHooks(false, '', file);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), before);
  fs.writeFileSync(file, '{ broken');
  assert.throws(() => setHooks(true, 'x', file));
  assert.equal(fs.readFileSync(file, 'utf8'), '{ broken');
});

test('permissions show everything, and "always" only adds rules', () => {
  assert.deepEqual(describe({ command: 'ls', description: 'List' }), { text: 'ls', cut: false });
  assert.equal(describe({ file_path: 'a', content: 'b' }).text, 'file_path: a\ncontent: b');
  assert.deepEqual(allowRules([{ type: 'setMode', mode: 'acceptEdits' }, { type: 'addRules', behavior: 'deny', rules: [{}] }]), []);
});

test('Codex limits and sessions come from its logs', () => {
  const now = Date.now(), day = path.join(dir, 'codex', 'sessions', '2026', '12', '18');
  assert.equal(readCodex(path.join(dir, 'none')).tool.problem, 'missing');
  fs.mkdirSync(day, { recursive: true });
  const event = (payload: object) => JSON.stringify({ timestamp: new Date(now).toISOString(), type: 'event_msg', payload });
  fs.writeFileSync(path.join(day, 'rollout-1.jsonl'), [
    JSON.stringify({ type: 'session_meta', payload: { cwd: path.join(dir, 'api-server') } }), event({ type: 'task_started' }),
    event({ type: 'token_count', rate_limits: { plan_type: 'plus', primary: { used_percent: 22, window_minutes: 300, resets_at: now / 1000 + 3600 }, secondary: { used_percent: 35, window_minutes: 10080, resets_at: now / 1000 + 86400 } } }), '{"cut',
  ].join('\n'));
  const { tool, sessions } = readCodex(path.join(dir, 'codex'), now);
  assert.deepEqual([tool.plan, tool.quotas.map((q) => [q.label, q.percent])], ['plus', [['session', 22], ['week', 35]]]);
  assert.deepEqual(sessions.map((s) => [s.project, s.state]), [['api-server', 'working']]);
});

test('GitHub pull requests and Copilot credits', () => {
  const pull = (title: string, state?: string, url = 'https://github.com/a/b/pull/1') => ({ title, url, repository: { name: 'b' }, commits: { nodes: [{ commit: { statusCheckRollup: state ? { state } : null } }] } });
  const g = parsePulls({ viewer: { login: 'me' }, mine: { issueCount: 3, nodes: [pull('good', 'SUCCESS'), pull('bad', 'FAILURE'), pull('odd', 'SUCCESS', 'javascript:alert(1)'), {}] }, review: { issueCount: 1, nodes: [pull('look')] } });
  assert.deepEqual([g.open, g.review, g.failing, g.pulls.map((p) => p.title)], [3, 1, 1, ['bad', 'look', 'good']]);
  const items = [{ product: 'Copilot', sku: 'x', grossQuantity: 600 }, { product: 'Actions', sku: 'y', grossQuantity: 999 }];
  const [q] = copilotUsage({ usageItems: items }, 1000, Date.UTC(2026, 11, 11)).quotas;
  assert.deepEqual([q.used, q.total, q.percent, q.resetsAt], [600, 1000, 60, Date.UTC(2027, 0, 1)]);
  assert.ok(q.fullAt);
});

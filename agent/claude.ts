import { exec } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AiTool, Quota } from '../shared/types.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR;

/** Says how fast a limit is being used, and when it runs out if that is before it resets. */
export function quota(label: string, percent: number, resetsAt: number | null, window: number, now = Date.now()): Quota {
  if (resetsAt !== null && resetsAt <= now) return { label, percent: 0, resetsAt: null, perHour: null, fullAt: null };
  const elapsed = resetsAt === null ? 0 : window - (resetsAt - now);
  // Right after a reset a single request would look like a huge pace.
  if (elapsed < window / 20 || percent <= 0) return { label, percent, resetsAt, perHour: null, fullAt: null };
  const pace = percent / elapsed, fullAt = now + (100 - percent) / pace;
  return { label, percent, resetsAt, perHour: pace * HOUR, fullAt: percent < 100 && fullAt < resetsAt! ? fullAt : null };
}

/** The report exists since 2.1.273. */
export function isOld(version: string): boolean {
  const [a, b, c] = version.split('.').map(Number);
  return a < 2 || (a === 2 && (b < 1 || (b === 1 && c < 273)));
}

/** Reads what `claude -p /usage --output-format stream-json` prints. */
export function parseUsage(output: string, now = Date.now()): AiTool {
  let answered = false;
  for (const line of output.split('\n')) {
    let m: any;
    try { m = JSON.parse(line); } catch { continue; }
    answered ||= m?.type === 'assistant';
    if (m?.usage_report === undefined) continue;
    const rows = m.usage_report?.rate_limits?.limits;
    if (!Array.isArray(rows)) continue;
    return {
      plan: '', problem: rows.length ? null : 'empty',
      quotas: rows.map((r: any) => quota(
        r.kind === 'session' ? 'session' : r.kind === 'weekly_all' ? 'week' : String(r.scope?.model?.display_name ?? r.scope?.surface?.display_name ?? r.kind),
        Number(r.percent) || 0, r.resets_at ? Date.parse(r.resets_at) : null, r.group === 'session' ? 5 * HOUR : 7 * DAY, now,
      )),
    };
  }
  return { plan: '', quotas: [], problem: answered ? 'login' : 'failed' };
}

const run = (command: string, cwd: string) => new Promise<{ out: string; missing: boolean }>((resolve) => {
  const child = exec(command, { cwd, timeout: 60_000, windowsHide: true, maxBuffer: 8 << 20 }, (error, stdout, stderr) =>
    resolve({ out: stdout, missing: !!error && !stdout && (error.code === 127 || /not recognized|no se reconoce|not found/i.test(stderr)) }));
  child.stdin?.on('error', () => {});
  child.stdin?.end();
});

/** Claude Code's own report. It uses the account signed in on this computer and spends no tokens. */
export async function readClaude(dir: string): Promise<AiTool> {
  const none = (problem: AiTool['problem']): AiTool => ({ plan: '', quotas: [], problem });
  // Checked first: an older version could take "/usage" for a question and spend tokens on it.
  const version = await run('claude --version', dir);
  if (version.missing) return none('missing');
  const number = /\d+\.\d+\.\d+/.exec(version.out)?.[0];
  if (!number) return none('failed');
  if (isOld(number)) return none('old');
  // No hooks: this run must not show up as one more session.
  const settings = path.join(dir, 'claude-usage.json');
  fs.writeFileSync(settings, '{"disableAllHooks":true}');
  return parseUsage((await run(`claude -p "/usage" --output-format stream-json --verbose --no-session-persistence --strict-mcp-config --settings "${settings}"`, dir)).out);
}

// ---- Hooks: Claude Code tells Phone Deck what its sessions are doing ----

export const claudeSettings = () => path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude'), 'settings.json');
const script = path.join(import.meta.dirname, 'claude-hook.mjs');
const events = ['UserPromptSubmit', 'PermissionRequest', 'PostToolUse', 'Notification', 'Stop', 'SessionEnd'];
const ours = (hook: any) => typeof hook?.command === 'string' && hook.command.includes('claude-hook.mjs');

function load(file: string): any {
  let raw: string;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e: any) { if (e.code === 'ENOENT') return {}; throw e; }
  const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('not an object');
  return parsed;
}

export function hooksInstalled(file = claudeSettings()): boolean {
  try { return Object.values<any>(load(file).hooks ?? {}).some((groups) => groups?.some?.((g: any) => g.hooks?.some(ours))); } catch { return false; }
}

/** The Node that runs Phone Deck, written so that both bash and PowerShell understand it. */
export function nodeCommand(node = process.execPath, paths = process.env.PATH ?? ''): string {
  const plain = node.replaceAll('\\', '/');
  if (!/\s/.test(plain)) return plain;
  return paths.split(path.delimiter).some((p) => p && path.resolve(p) === path.dirname(node)) ? 'node' : `"${plain}"`;
}

/** Adds or removes only Phone Deck's own entries. Keeps a copy of the file as it was. */
export function setHooks(on: boolean, connection: string, file = claudeSettings()): void {
  const settings = load(file);
  const hooks: Record<string, any[]> = {};
  for (const [event, groups] of Object.entries<any>(settings.hooks ?? {})) {
    if (!Array.isArray(groups)) { hooks[event] = groups; continue; }
    const kept = groups.map((g) => (g.hooks?.some(ours) ? { ...g, hooks: g.hooks.filter((h: any) => !ours(h)) } : g)).filter((g) => !Array.isArray(g.hooks) || g.hooks.length);
    if (kept.length) hooks[event] = kept;
  }
  if (on) {
    const command = `${nodeCommand()} "${script.replaceAll('\\', '/')}" "${connection.replaceAll('\\', '/')}"`;
    for (const event of events) {
      // Only a permission waits for an answer; the rest must not slow Claude down.
      const hook = event === 'PermissionRequest' ? { type: 'command', command, timeout: 1810 } : event === 'SessionEnd' ? { type: 'command', command } : { type: 'command', command, async: true };
      (hooks[event] ??= []).push({ hooks: [hook] });
    }
  }
  if (Object.keys(hooks).length) settings.hooks = hooks;
  else delete settings.hooks;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.deskpilot-backup`);
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
}

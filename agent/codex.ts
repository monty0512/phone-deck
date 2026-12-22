import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AiSession, AiTool } from '../shared/types.ts';
import { quota } from './claude.ts';

export const codexDir = () => process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex');
const RECENT = 2 * 3_600_000;

/** The end of a file, or its start: these logs can be very large. */
function slice(file: string, size: number, fromEnd: boolean): string {
  const fd = fs.openSync(file, 'r');
  try {
    const total = fs.fstatSync(fd).size, length = Math.min(size, total), buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, fromEnd ? total - length : 0);
    return buffer.toString('utf8');
  } finally { fs.closeSync(fd); }
}
const entries = (text: string): any[] => text.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

/** Newest session logs first. Folders are named year/month/day, so the last ones are enough. */
function logs(dir: string): { file: string; at: number }[] {
  const down = (d: string) => { try { return fs.readdirSync(d).sort().reverse(); } catch { return []; } };
  const found: { file: string; at: number }[] = [];
  for (const y of down(dir)) for (const m of down(path.join(dir, y))) for (const d of down(path.join(dir, y, m))) {
    for (const f of down(path.join(dir, y, m, d))) if (f.endsWith('.jsonl')) { const file = path.join(dir, y, m, d, f); found.push({ file, at: fs.statSync(file).mtimeMs }); }
    if (found.length >= 20) return found.sort((a, b) => b.at - a.at);
  }
  return found.sort((a, b) => b.at - a.at);
}

/** Codex writes its limits and its progress into its own session logs. Nothing is sent anywhere. */
export function readCodex(dir = codexDir(), now = Date.now()): { tool: AiTool; sessions: AiSession[] } {
  if (!fs.existsSync(dir)) return { tool: { plan: '', quotas: [], problem: 'missing' }, sessions: [] };
  const files = logs(path.join(dir, 'sessions'));
  let tool: AiTool = { plan: '', quotas: [], problem: 'empty' };
  const sessions: AiSession[] = [];
  for (const { file, at } of files) {
    const recent = now - at < RECENT;
    if (!recent && !tool.problem) break;
    const events = entries(slice(file, 400_000, true)).filter((e) => e.type === 'event_msg');
    const limits = tool.problem ? events.findLast((e) => e.payload?.type === 'token_count' && (e.payload.rate_limits?.primary || e.payload.rate_limits?.secondary))?.payload.rate_limits : null;
    if (limits) {
      const rows = [limits.primary, limits.secondary].filter(Boolean).map((w: any) => {
        const minutes = w.window_minutes ?? 300;
        const label = minutes <= 300 ? 'session' : minutes >= 40_000 ? 'month' : 'week';
        return quota(label, Number(w.used_percent) || 0, w.resets_at ? w.resets_at * 1000 : null, minutes * 60_000, now);
      });
      tool = { plan: typeof limits.plan_type === 'string' ? limits.plan_type : '', quotas: rows, problem: null };
    }
    if (!recent) continue;
    const last = events.findLast((e) => /^(task|turn)_(started|complete)$|^turn_aborted$/.test(e.payload?.type));
    if (!last) continue;
    const meta = entries(slice(file, 64_000, false)).find((e) => e.type === 'session_meta')?.payload;
    sessions.push({
      id: `codex:${path.basename(file)}`, tool: 'codex', project: path.basename(meta?.cwd ?? '') || 'Codex',
      state: last.payload.type.endsWith('started') ? 'working' : 'done', since: Date.parse(last.timestamp) || at,
    });
  }
  return { tool, sessions };
}

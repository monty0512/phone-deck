import { randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import type { AiQuestion, AiSession, AiSettings, AiState, AiTool, Permission } from '../shared/types.ts';
import { readClaude } from './claude.ts';
import type { Crew } from './crew.ts';
import { readCodex } from './codex.ts';
import { githubToken, readCopilot, readGitHub } from './github.ts';

export type Answer = 'allow' | 'always' | 'deny';
interface Pending { input: any; permission: Permission; session: string; rules: any[]; reply: (body: object) => void }

/** Meanwhile it can be answered on the computer too, so waiting this long costs nothing. */
const HOLD = 30 * 60_000, LONGEST = 6000, LONGEST_PLAN = 40_000;

/** Claude's own questions and plans. Null when one cannot be shown whole: then it is answered on the computer. */
export function consult(tool: string, input: any): { questions: AiQuestion[] } | { plan: string } | null {
  if (tool === 'ExitPlanMode') return typeof input?.plan === 'string' && input.plan.trim() && input.plan.length <= LONGEST_PLAN ? { plan: input.plan } : null;
  const list = input?.questions;
  if (!Array.isArray(list) || !list.length || JSON.stringify(list).length > LONGEST_PLAN) return null;
  const questions = list.map((q: any) => ({
    question: String(q?.question ?? ''), header: String(q?.header ?? ''), multi: q?.multiSelect === true,
    options: (Array.isArray(q?.options) ? q.options : []).map((o: any) => ({ label: String(o?.label ?? ''), description: String(o?.description ?? '') })),
  }));
  return questions.every((q) => q.question) ? { questions } : null;
}
/** One answer for each question, and nothing else. */
const answersFit = (questions: AiQuestion[], answers: any): answers is Record<string, string> =>
  typeof answers === 'object' && answers !== null && Object.keys(answers).length === new Set(questions.map((q) => q.question)).size
  && questions.every((q) => Object.hasOwn(answers, q.question) && typeof answers[q.question] === 'string' && answers[q.question].trim() && answers[q.question].length <= 8000);

export const defaultAi = (): AiSettings => ({ claude: false, codex: true, answers: true, chat: true, tasks: false, github: false, githubToken: '', copilotCredits: 0, hookKey: randomBytes(24).toString('base64url') });

/** Everything Claude is asking for. Anything cut is said, because nobody should approve what they cannot see. */
export function describe(input: any, tool = ''): { text: string; cut: boolean; file?: string; old?: string; new?: string } {
  const change = tool === 'Edit' && typeof input?.old_string === 'string' && typeof input.new_string === 'string' ? { old: input.old_string, new: input.new_string, text: input.replace_all ? 'replace_all' : '' }
    : tool === 'Write' && typeof input?.content === 'string' ? { old: '', new: input.content, text: '' } : null;
  if (change && typeof input.file_path === 'string') {
    return { file: input.file_path, text: change.text, old: change.old.slice(0, LONGEST), new: change.new.slice(0, LONGEST), cut: change.old.length + change.new.length > LONGEST };
  }
  const { description: _, ...rest } = input ?? {};
  const keys = Object.keys(rest);
  const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
  const text = keys.length === 1 ? show(rest[keys[0]]) : keys.map((k) => `${k}: ${show(rest[k])}`).join('\n');
  return { text: text.slice(0, LONGEST), cut: text.length > LONGEST };
}

/** Only "allow this from now on" rules: never a change of mode or of folders. */
export const allowRules = (suggestions: unknown): any[] =>
  (Array.isArray(suggestions) ? suggestions : []).filter((s) => s?.type === 'addRules' && s.behavior === 'allow' && Array.isArray(s.rules) && s.rules.length);
const ruleText = (rules: any[]) => rules.flatMap((s) => s.rules).map((r) => (r.ruleContent ? `${r.toolName}(${r.ruleContent})` : r.toolName)).join(', ');

export class Ai {
  private readonly settings: () => AiSettings;
  private readonly dir: string;
  private readonly changed: () => void;
  private readonly watched: () => boolean;
  private readonly crew: Crew | null;
  private claude: AiTool | null = null;
  private codex: AiTool | null = null;
  private copilot: AiTool | null = null;
  private github: AiState['github'] = null;
  private readonly sessions = new Map<string, AiSession>();
  private codexSessions: AiSession[] = [];
  private readonly pending = new Map<string, Pending>();
  private timer: NodeJS.Timeout | undefined;
  private away: NodeJS.Timeout | undefined;
  private readonly due: Record<string, number> = {};
  private readonly busy = new Set<string>();
  private last = '';

  constructor(settings: () => AiSettings, dir: string, watched: () => boolean, changed: () => void, crew: Crew | null = null) {
    this.crew = crew;
    this.settings = settings;
    this.dir = dir;
    this.watched = watched;
    this.changed = changed;
  }

  state(now = Date.now()): AiState {
    // A window closed by force never says goodbye, so old news expires.
    for (const [id, s] of this.sessions) if (now - s.since > (s.state === 'done' ? 30 : 120) * 60_000) this.sessions.delete(id);
    const order = { waiting: 0, working: 1, done: 2 };
    const s = this.settings();
    return {
      claude: s.claude ? this.claude : null, codex: s.codex ? this.codex : null, copilot: s.github && s.copilotCredits ? this.copilot : null, github: s.github ? this.github : null,
      on: { claude: s.claude, codex: s.codex, copilot: s.github && s.copilotCredits > 0, github: s.github, chat: s.chat, tasks: s.tasks },
      ...(this.crew && { chat: s.chat ? this.crew.state.chat : null }),
      sessions: [...this.sessions.values(), ...(this.crew?.state.sessions ?? []), ...(s.codex ? this.codexSessions : [])].sort((a, b) => order[a.state] - order[b.state] || b.since - a.since).slice(0, 8),
      permissions: [...this.pending.values()].map((p) => p.permission).concat(this.crew?.state.permissions ?? []),
    };
  }

  /** Something changed on its own: the conversation or a task. */
  tell() {
    const now = JSON.stringify(this.state());
    if (now === this.last) return;
    this.last = now;
    this.changed();
  }

  start(): void {
    clearTimeout(this.away);
    if (this.timer) return;
    const tick = () => {
      const s = this.settings();
      if (s.claude) this.every('claude', 5 * 60_000, async () => { this.claude = await readClaude(this.dir); });
      if (s.codex) this.every('codex', 5000, async () => { const r = readCodex(); this.codex = r.tool; this.codexSessions = r.sessions; });
      if (s.github) this.every('github', 60_000, async () => { this.github = await readGitHub(await githubToken(s.githubToken)); });
      const { login } = this.github ?? {};
      if (s.github && s.copilotCredits && this.github) this.every('copilot', 10 * 60_000, async () => { this.copilot = await readCopilot(await githubToken(s.githubToken), login ?? '', s.copilotCredits); });
      this.tell();
    };
    this.timer = setInterval(tick, 1000);
    tick();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    // A phone that loses the Wi-Fi comes back in seconds. If nobody does, the question goes back to the computer.
    clearTimeout(this.away);
    this.away = setTimeout(() => { for (const p of this.pending.values()) p.reply({}); }, 8000);
    this.away.unref();
  }

  /** Reads again now, because the settings changed. */
  refresh(): void {
    for (const k of Object.keys(this.due)) delete this.due[k];
    this.claude = this.codex = this.copilot = this.github = null;
    this.tell();
  }

  private every(name: string, ms: number, read: () => Promise<void>) {
    if (this.busy.has(name) || Date.now() < (this.due[name] ?? 0)) return;
    this.busy.add(name);
    this.due[name] = Date.now() + ms;
    read().catch((e) => console.error(`${name}: ${e.message}`)).finally(() => { this.busy.delete(name); this.tell(); });
  }

  /** An event from Claude Code. `reply` may come much later, when someone answers on the panel. */
  hook(event: any, reply: (body: object) => void, gone: (f: () => void) => void): void {
    const id = `claude:${event?.session_id}`;
    if (typeof event?.session_id !== 'string' || event.session_id.length > 100) return reply({});
    const project = path.basename(String(event.cwd ?? '').replaceAll('\\', '/')) || 'Claude Code';
    const set = (state: AiSession['state']) => {
      const before = this.sessions.get(id);
      this.sessions.set(id, { id, tool: 'claude', project, state, since: before?.state === state ? before.since : Date.now() });
    };
    const name = event.hook_event_name;
    // Any news from the session itself means its question was settled on the computer.
    const settle = () => { for (const p of this.pending.values()) if (p.session === id) p.reply({}); };
    if (name === 'SessionEnd') { settle(); this.sessions.delete(id); }
    else if (name === 'Stop') { settle(); set('done'); }
    else if (name === 'Notification') { if (event.notification_type === 'permission_prompt') set('waiting'); }
    else if (name === 'UserPromptSubmit') { settle(); set('working'); }
    // A subagent can go on working while the main session waits.
    else if (name === 'PostToolUse') { if (![...this.pending.values()].some((p) => p.session === id)) set('working'); }
    else if (name === 'PermissionRequest') {
      set('waiting');
      const asks = event.tool_name === 'AskUserQuestion' || event.tool_name === 'ExitPlanMode';
      const about = asks ? consult(event.tool_name, event.tool_input) : null;
      if (this.settings().answers && this.watched() && (!asks || about)) {
        this.hold(event, id, project, about, reply, gone);
        return this.tell();
      }
    }
    reply({});
    this.tell();
  }

  private hold(event: any, session: string, project: string, about: ReturnType<typeof consult>, reply: (body: object) => void, gone: (f: () => void) => void) {
    const id = randomUUID();
    const rules = about ? [] : allowRules(event.permission_suggestions);
    const { text, cut, ...change } = about ? { text: '', cut: false, ...about } : describe(event.tool_input, event.tool_name);
    const finish = (body: object | null) => {
      clearTimeout(timer);
      if (!this.pending.delete(id)) return;
      if (body) reply(body);
      this.tell();
    };
    const timer = setTimeout(() => finish({}), HOLD);
    this.pending.set(id, { input: event.tool_input, session, rules, reply: finish, permission: { id, session, project, ...change, tool: String(event.tool_name), text, cut, always: cut ? '' : ruleText(rules), since: Date.now() } });
    // Claude Code closes the connection when the question is answered on the computer.
    gone(() => finish(null));
  }

  /** The panel's answer. False when the question is no longer waiting. `answers` go by question; `words`, what to change in a plan. */
  answer(id: string, answer: Answer, answers?: unknown, words = ''): boolean {
    const p = this.pending.get(id);
    if (!p || (answer !== 'deny' && p.permission.cut) || (answer === 'always' && !p.permission.always)) return false;
    const { questions, plan } = p.permission;
    if (questions && answer === 'allow' && !answersFit(questions, answers)) return false;
    const s = this.sessions.get(p.session);
    if (s) this.sessions.set(p.session, { ...s, state: 'working', since: Date.now() });
    const decision = answer === 'deny' ? { behavior: 'deny', message: plan !== undefined && words.trim() ? `The user wants changes to the plan: ${words.trim()}` : 'The user denied this from the Phone Deck panel.' }
      // These two need their input back, with the answers in it.
      : questions ? { behavior: 'allow', updatedInput: { ...p.input, answers } } : plan !== undefined ? { behavior: 'allow', updatedInput: p.input }
      : { behavior: 'allow', ...(answer === 'always' && { updatedPermissions: p.rules }) };
    p.reply({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } });
    return true;
  }
}

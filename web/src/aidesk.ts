import type { AiStep } from '../../shared/types.ts';
import { api } from './api.ts';
import type { Key, T } from './i18n.ts';

/** The windows for Claude, opened from a widget or an alert. The panel holds the only copy of them. */
export type AiView = { view: 'chat' } | { view: 'task' } | { view: 'usage' } | { view: 'session'; id: string } | { view: 'ask'; id: string };
/** The last view opened from outside its own window, for who arrives after the event. */
export const lastOpened: { view?: AiView } = {};
export const openAi = (v: AiView) => { lastOpened.view = v; dispatchEvent(new CustomEvent('ai-open', { detail: v })); };

const known = ['missing', 'old', 'login', 'limit', 'busy', 'too-many', 'bad-project', 'gone', 'disabled', 'only-windows'];
export const problemKey = (error: string): Key => `aiProblem_${known.includes(error) ? error.replace('-', '_') : 'failed'}` as Key;

/** Sends something to Claude; '' when it went well, otherwise what to say. */
export async function tellAi(path: string, body: object, t: T): Promise<{ error: string; id?: string }> {
  try {
    const r = await api<{ ok: boolean; error?: string; id?: string }>('POST', path, body);
    return { error: r.ok ? '' : t(problemKey(r.error ?? '')), id: r.id };
  } catch (e) { return { error: t(problemKey((e as Error).message)) }; }
}

const verbs: Record<string, Key> = { Read: 'stepRead', Glob: 'stepSearch', Grep: 'stepSearch', Edit: 'stepEdit', Write: 'stepWrite', NotebookEdit: 'stepEdit', Bash: 'stepRun', PowerShell: 'stepRun', WebSearch: 'stepWeb', WebFetch: 'stepWeb' };
export const stepText = (s: AiStep, t: T) => `${verbs[s.tool] ? t(verbs[s.tool]) : s.tool}${s.what ? ` ${s.what}` : ''}`;
/** What Claude writes may carry a little Markdown; here it is read as plain text. */
export const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,4} +/gm, '').replace(/`([^`\n]+)`/g, '$1');
export const short = (n: number, lang: string) => n.toLocaleString(lang, { notation: 'compact', maximumFractionDigits: n >= 10_000 && n < 1e6 ? 0 : 1 });

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AiTool, GitHubState, PullRequest } from '../shared/types.ts';
import { quota } from './claude.ts';

const API = 'https://api.github.com';

/** The token from settings or, without one, the account of GitHub's own tool. */
export async function githubToken(saved: string): Promise<string> {
  if (saved) return saved;
  try { return (await promisify(execFile)('gh', ['auth', 'token'], { timeout: 5000, windowsHide: true })).stdout.trim(); } catch { return ''; }
}

async function ask(token: string, path: string, body?: object): Promise<any> {
  const r = await fetch(API + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Phone Deck' },
  });
  if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status}`), { status: r.status });
  return r.json();
}

const query = `query {
  viewer { login }
  mine: search(query: "is:open is:pr author:@me archived:false sort:updated-desc", type: ISSUE, first: 30) {
    issueCount nodes { ... on PullRequest { title url repository { name } commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } } }
  }
  review: search(query: "is:open is:pr review-requested:@me archived:false sort:updated-desc", type: ISSUE, first: 10) {
    issueCount nodes { ... on PullRequest { title url repository { name } } }
  }
}`;

export function parsePulls(data: any): GitHubState {
  const read = (n: any, kind: PullRequest['kind']): PullRequest[] => {
    if (typeof n?.title !== 'string' || !String(n.url).startsWith('https://github.com/')) return [];
    const state = n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state;
    return [{ kind, title: n.title, url: n.url, repo: n.repository?.name ?? '', ci: state === 'SUCCESS' ? 'ok' : state === 'FAILURE' || state === 'ERROR' ? 'failed' : state ? 'running' : null }];
  };
  const mine: PullRequest[] = (data.mine?.nodes ?? []).flatMap((n: any) => read(n, 'mine'));
  const review: PullRequest[] = (data.review?.nodes ?? []).flatMap((n: any) => read(n, 'review'));
  const rank = (p: PullRequest) => (p.ci === 'failed' ? 0 : p.kind === 'review' ? 1 : 2);
  return {
    login: data.viewer?.login ?? '', problem: null, open: data.mine?.issueCount ?? 0, review: data.review?.issueCount ?? 0,
    failing: mine.filter((p) => p.ci === 'failed').length, pulls: [...mine, ...review].sort((a, b) => rank(a) - rank(b)).slice(0, 6),
  };
}

const problemOf = (e: any) => (e.status === 401 || e.status === 403 || e.status === 404 ? 'login' : 'failed') as 'login' | 'failed';

export async function readGitHub(token: string): Promise<GitHubState> {
  const none = { login: '', open: 0, review: 0, failing: 0, pulls: [] };
  if (!token) return { ...none, problem: 'login' };
  try {
    const { data } = await ask(token, '/graphql', { query });
    return data?.viewer ? parsePulls(data) : { ...none, problem: 'failed' };
  } catch (e) { return { ...none, problem: problemOf(e) }; }
}

export function copilotUsage(report: any, credits: number, now = Date.now()): AiTool {
  const used = (report.usageItems ?? []).filter((i: any) => /copilot/i.test(`${i.product} ${i.sku}`)).reduce((n: number, i: any) => n + (Number(i.grossQuantity) || 0), 0);
  const d = new Date(now), start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return { plan: '', problem: null, quotas: [{ ...quota('month', (used / credits) * 100, end, end - start, now), used: Math.round(used), total: credits }] };
}

/** Copilot bills in AI credits. GitHub says how many were used; the plan's allowance comes from settings. */
export async function readCopilot(token: string, login: string, credits: number): Promise<AiTool> {
  if (!token || !login) return { plan: '', quotas: [], problem: 'login' };
  try { return copilotUsage(await ask(token, `/users/${encodeURIComponent(login)}/settings/billing/ai_credit/usage`), credits); } catch (e) { return { plan: '', quotas: [], problem: problemOf(e) }; }
}

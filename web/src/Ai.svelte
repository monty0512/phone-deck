<script lang="ts">
  import Setup from './Setup.svelte';
  import Warning from '@tabler/icons-svelte/icons/alert-triangle';
  import Copilot from '@tabler/icons-svelte/icons/brand-github-copilot';
  import Github from '@tabler/icons-svelte/icons/brand-github';
  import Codex from '@tabler/icons-svelte/icons/brand-openai';
  import Check from '@tabler/icons-svelte/icons/check';
  import Eye from '@tabler/icons-svelte/icons/eye';
  import Pull from '@tabler/icons-svelte/icons/git-pull-request';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Right from '@tabler/icons-svelte/icons/chevron-right';
  import Claude from '@tabler/icons-svelte/icons/sparkles';
  import Terminal from '@tabler/icons-svelte/icons/terminal-2';
  import Cross from '@tabler/icons-svelte/icons/x';
  import { openAi } from './aidesk.ts';
  import PermissionCard from './Permission.svelte';
  import type { AiState, Quota, Settings } from '../../shared/types.ts';
  import type { Look } from '../../shared/layout.ts';
  import { duration } from './format.ts';
  import Gauge from './Gauge.svelte';
  import { limitTrend, noteLimits } from './trends.ts';
  import type { Key, T } from './i18n.ts';

  interface Props {
    type: 'claude' | 'copilot' | 'codex' | 'github' | 'agents'; title: string; look: Look; wide: boolean; ai: AiState | null; settings: Settings; t: T; now: number;
    act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void;
  }
  let { type, title, look, wide, ai, settings, t, now, act, say }: Props = $props();

  const names = { claude: 'Claude', copilot: 'Copilot', codex: 'Codex' };
  const logos = { claude: Claude, copilot: Copilot, codex: Codex };
  const windows: Record<string, Key> = { session: 'sessionLimit', week: 'weekLimit', month: 'monthLimit' };
  const label = (q: Quota) => (windows[q.label] ? t(windows[q.label]) : q.label);
  const color = (q: Quota) => (q.percent >= 90 ? 'var(--danger)' : q.percent >= 75 || q.fullAt ? 'var(--warn)' : 'var(--accent)');
  const number = (n: number, digits = 0) => n.toLocaleString(settings.lang, { maximumFractionDigits: digits });
  const until = (at: number) => duration(Math.max(60, (at - now) / 1000));
  const ago = (at: number) => duration(Math.max(0, (now - at) / 1000));
  const colors = { working: 'var(--accent)', waiting: 'var(--warn)', done: 'var(--ok)' };
  $effect(() => { const quotas = type === 'claude' || type === 'copilot' || type === 'codex' ? ai?.[type]?.quotas : null; if (quotas?.length) noteLimits(type, quotas, Date.now()); });
</script>

{#snippet gauge(q: Quota)}
  {@const trend = look === 'line' || look === 'ringLine' || look === 'area' ? limitTrend(type, q, now) : null}
  <Gauge p={q.percent} {look} values={trend?.values} xs={trend?.xs} color={color(q)} />
{/snippet}

{#snippet problem(tool: 'claude' | 'codex' | 'copilot' | 'github', kind: string)}
  <span class="note">{t(`${tool}_${kind}` as Key)}</span>
{/snippet}

{#if type === 'claude' || type === 'copilot' || type === 'codex'}
  {@const Logo = logos[type]}
  {@const tool = ai?.[type]}
  <span class="label split"><span class="label"><Logo size="1.1em" />{title || names[type]}</span>{#if tool?.plan}<span class="plan">{tool.plan}</span>{/if}</span>
  {#if !ai?.on[type]}<Setup text={t('turnOnAi')} section="ai" {t} />
  {:else if !tool}<span class="note">{t('loading')}</span>
  {:else if tool.problem}{@render problem(type, tool.problem)}
  {:else if wide}
    {@const main = tool.quotas.find((q) => q.fullAt) ?? tool.quotas[0]}
    {#if look}
      <div class="several">{#each tool.quotas.slice(0, 3) as q (q.label)}<div><span class="label"><span class="cut">{label(q)}</span></span>{@render gauge(q)}</div>{/each}</div>
    {:else}<div class="stack">
      {#each tool.quotas.slice(0, 3) as q}
        <span class="label split"><span>{label(q)}</span><b>{q.total ? `${number(q.used!)} / ${number(q.total)}` : `${number(q.percent)} %`}</b></span>
        <div class="bar"><i style:width="{Math.min(100, q.percent)}%" style:background={color(q)}></i></div>
      {/each}
    </div>{/if}
    {#if main.fullAt}<span class="label warn"><Warning size="1.1em" />{t('runsOut', { name: label(main), t: until(main.fullAt) })}</span>{/if}
    <span class="label split"><span>{main.resetsAt ? t('resetsIn', { t: until(main.resetsAt) }) : t('notStarted')}</span>{#if main.perHour && main.label === 'session'}<span>{number(main.perHour, 1)} %/h</span>{/if}</span>
  {:else}
    {@const q = tool.quotas.reduce((a, b) => (b.percent > a.percent ? b : a))}
    {@render gauge(q)}
    <span class="label" class:warn={q.fullAt}>{label(q)}{q.resetsAt ? ` · ${until(q.resetsAt)}` : ''}</span>
  {/if}
{:else if type === 'github'}
  {@const g = ai?.github}
  <span class="label split"><span class="label"><Github size="1.1em" />{title || 'GitHub'}</span>{#if wide && g?.login}<span>{g.login}</span>{/if}</span>
  {#if !ai?.on.github}<Setup text={t('turnOnAi')} section="ai" {t} />
  {:else if !g}<span class="note">{t('loading')}</span>
  {:else if g.problem}{@render problem('github', g.problem)}
  {:else if wide}
    <div class="trio">
      <div><span class="label">{t('openPulls')}</span><span class="value">{g.open}</span></div>
      <div><span class="label">{t('toReview')}</span><span class="value" class:warn={g.review}>{g.review}</span></div>
      <div><span class="label">{t('failing')}</span><span class="value" class:bad={g.failing}>{g.failing}</span></div>
    </div>
    <div class="list">
      {#each g.pulls as p (p.kind + p.url)}
        <a href={p.url} target="_blank" rel="noreferrer">
          {#if p.kind === 'review'}<Eye size="1.1em" />{:else}<Pull size="1.1em" />{/if}<span>{p.title}<small>{p.repo}</small></span>
          {#if p.kind === 'review'}<em style:color="var(--warn)">{t('reviewAsked')}</em>
          {:else if p.ci}<em style:color={p.ci === 'ok' ? 'var(--ok)' : p.ci === 'failed' ? 'var(--danger)' : 'var(--muted)'}>{#if p.ci === 'ok'}<Check size="1em" />{:else if p.ci === 'failed'}<Cross size="1em" />{/if}{t(`ci_${p.ci}`)}</em>{/if}
        </a>
      {:else}<span class="note">{t('noPulls')}</span>{/each}
    </div>
  {:else}
    <span class="value">{g.open} PR</span>
    <span class="label" class:bad={g.failing} class:warn={!g.failing && g.review}>{g.failing ? `${g.failing} ${t('failing')}` : `${g.review} ${t('toReview').toLowerCase()}`}</span>
  {/if}
{:else}
  {@const working = ai?.sessions.filter((s) => s.state !== 'done').length ?? 0}
  <span class="label split"><span class="label"><Terminal size="1.1em" />{title || t('agents')}</span><span class="label">{#if working}<span class="going">{working} {t('ongoing')}</span>{/if}{#if ai?.chat !== undefined}<button class="add" onclick={() => openAi({ view: 'task' })}><Plus size="1.1em" /><span class="word">{t('task')}</span></button>{/if}</span></span>
  {#each ai?.permissions ?? [] as p (p.id)}
    <PermissionCard {p} {t} {act} {say} />
  {/each}
  <div class="list">
    {#each ai?.sessions ?? [] as s (s.id)}
      {@const Logo = logos[s.tool]}
      {#if s.tool === 'claude' && ai?.chat !== undefined}
        <button class="session" onclick={() => openAi({ view: 'session', id: s.id })}><Logo size="1.1em" /><span>{s.project}<small>{t(s.own ? 'fromPanel' : 'fromPc')}</small></span><em style:color={colors[s.state]}>{t(`state_${s.state}`)} · {ago(s.since)}</em><Right size="1.1em" /></button>
      {:else}<div><Logo size="1.1em" /><span>{s.project}<small>{s.tool === 'claude' ? 'Claude Code' : 'Codex'}</small></span><em style:color={colors[s.state]}>{t(`state_${s.state}`)} · {ago(s.since)}</em></div>{/if}
    {:else}{#if ai?.hooks}<span class="note">{t('noSessions')}</span>{:else}<Setup text={t('noSessions')} section="ai" {t} />{/if}{/each}
  </div>
{/if}

<style>
  /* Short: whole lines only; the rest are there when it is opened. */
  @container cell (max-height: 9.5rem) { .list.list { flex-wrap: wrap; overflow: hidden; } .list.list > * { width: 100%; box-sizing: border-box; } }
  /* One column: the state goes under the project, and the button is its sign alone. */
  @container cell (max-width: 13rem) { .going, .word { display: none; } .add.add { flex: none; padding: 0; width: 44px; justify-content: center; } .list.list > div, .session.session { flex-wrap: wrap; row-gap: 0; } .list.list em { order: 3; flex: 1 0 100%; box-sizing: border-box; border: 0 !important; padding: 0 !important; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .session > :global(svg:last-child) { display: none; } }
  .plan { text-transform: capitalize; }
  b { font-weight: 500; color: var(--text); }
  .cut { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .warn { color: var(--warn); }
  .bad { color: var(--danger); }
  .list { flex: 1; display: flex; flex-direction: column; }
  .add { display: flex; align-items: center; gap: 4px; border: 1px solid var(--accent); color: var(--accent); background: none; border-radius: var(--pill); padding: 4px 12px; font: inherit; font-size: .85rem; }
  .session { width: 100%; border: 0; border-top: 1px solid var(--line); background: none; font: inherit; text-align: left; padding: 0; }
  .list > a, .list > div, .list > .session { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); min-height: 2.5rem; color: inherit; text-decoration: none; }
  .list > * > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .list :global(svg) { flex: none; }
  small { color: var(--muted); margin-left: 8px; font-size: .85em; }
  em { font-style: normal; font-size: .8rem; display: inline-flex; align-items: center; gap: 3px; border: 1px solid currentColor; border-radius: calc(7px * var(--round)); padding: 1px 7px; white-space: nowrap; }
</style>

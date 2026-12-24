<script lang="ts">
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Check from '@tabler/icons-svelte/icons/check';
  import Clock from '@tabler/icons-svelte/icons/clock';
  import Eye from '@tabler/icons-svelte/icons/eye';
  import Microphone from '@tabler/icons-svelte/icons/microphone';
  import Stop from '@tabler/icons-svelte/icons/player-stop';
  import Volume from '@tabler/icons-svelte/icons/volume';
  import Cross from '@tabler/icons-svelte/icons/x';
  import { untrack } from 'svelte';
  import type { AiDetail, AiProject, AiState, Settings } from '../../shared/types.ts';
  import { plain, problemKey, short, stepText, tellAi, type AiView } from './aidesk.ts';
  import { api } from './api.ts';
  import { canListen, listen, speak } from './dictation.ts';
  import { duration } from './format.ts';
  import type { Key, T } from './i18n.ts';
  import { copyOnPc } from './net.ts';
  import Permission from './Permission.svelte';
  import Popup from './Popup.svelte';
  import Question from './Question.svelte';
  import Say from './Say.svelte';
  import Usage from './Usage.svelte';

  /** Claude's windows: the conversation, a new task, one session, and what was used. */
  interface Props { view: AiView; ai: AiState | null; settings: Settings; now: number; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; go: (v: AiView | null) => void }
  let { view, ai, settings, now, t, act, say, go }: Props = $props();
  const close = () => go(null);
  const lang = $derived(settings.lang);
  const locale = $derived(lang === 'es' ? 'es-CO' : 'en-US');

  // ---- The conversation ----
  const chat = $derived(ai?.chat ?? null);
  const last = $derived(chat ? chat.messages.map((m) => m.me).lastIndexOf(false) : -1);
  let foot = $state<HTMLElement>();
  $effect(() => { void chat?.messages.length; void chat?.messages.at(-1)?.text.length; if (view.view === 'chat') foot?.closest('.body')?.scrollTo({ top: 1e9 }); });
  async function ask(text: string) {
    const r = await tellAi('/api/ai/chat', { text }, t);
    if (r.error) say(r.error);
    return !r.error;
  }
  async function copy(text: string) { say(t((await copyOnPc(plain(text))) ? 'copiedOnPc' : 'actionFailed')); }

  // ---- A new task ----
  let projects = $state.raw<AiProject[] | null>(null);
  let project = $state('');
  let text = $state('');
  let hearing = $state(false);
  let starting = $state(false);
  let error = $state('');
  $effect(() => {
    if (view.view !== 'task' || !ai?.on.tasks) return;
    void api<{ list: AiProject[] }>('GET', '/api/ai/projects').then((r) => { projects = r.list; untrack(() => { project ||= r.list[0]?.path ?? ''; }); }, () => { projects = []; });
  });
  async function begin() {
    if (starting || !text.trim() || !project) return;
    starting = true; error = '';
    const r = await tellAi('/api/ai/task', { path: project, text }, t);
    starting = false;
    if (r.error) error = r.error;
    else if (r.id) { text = ''; go({ view: 'session', id: r.id }); }
  }
  function talk() {
    hearing = true;
    listen(lang, (words) => { hearing = false; if (words) text = text.trim() ? `${text.trim()} ${words}` : words; }, () => { hearing = false; say(t('dictationFailed')); });
  }

  // ---- One session ----
  const id = $derived(view.view === 'session' ? view.id : '');
  let detail = $state.raw<AiDetail | null>(null);
  let gone = $state(false);
  const live = $derived(ai?.sessions.find((s) => s.id === id));
  const phase = $derived(live?.state ?? detail?.state ?? 'done');
  const asked = $derived(ai?.permissions.filter((p) => p.session === id) ?? []);
  $effect(() => {
    if (!id) return;
    const wanted = id;
    detail = null; gone = false;
    let on = true, timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      let wait = 2000;
      try {
        const r = await api<AiDetail & { error?: string }>('GET', `/api/ai/session?id=${encodeURIComponent(wanted)}`);
        if (!on) return;
        if (r.error) gone = true; else if (!r.busy) detail = r; else wait = 1000;
        // What is finished only changes when someone goes on with it.
        if (!r.busy && untrack(() => phase) === 'done') wait = 6000;
      } catch { /* tries again */ }
      if (on && !gone) timer = setTimeout(load, wait);
    };
    void load();
    return () => { on = false; clearTimeout(timer); };
  });
  $effect(() => { if (id && phase === 'done') untrack(() => { if (detail && detail.state && detail.state !== 'done') void refresh(); }); });
  async function refresh() { const r = await api<AiDetail & { error?: string }>('GET', `/api/ai/session?id=${encodeURIComponent(id)}`).catch(() => null); if (r && !r.error && !r.busy) detail = r; }
  async function more(words: string) {
    const r = await tellAi('/api/ai/task', { id, text: words }, t);
    if (r.error) { say(r.error); return false; }
    if (r.id && r.id !== id) go({ view: 'session', id: r.id }); else setTimeout(refresh, 700);
    return true;
  }
  const stop = async (which: string) => { await tellAi('/api/ai/stop', { id: which }, t); if (which !== 'chat') setTimeout(refresh, 700); };
  // ---- Something Claude asks ----
  const question = $derived(view.view === 'ask' ? ai?.permissions.find((p) => p.id === (view as { id: string }).id) : undefined);
  let answered = false;
  // Answered on the computer meanwhile: there is nothing left to say here.
  $effect(() => { if (view.view === 'ask' && ai && !question) untrack(() => { if (!answered) say(t('questionGone')); close(); }); });
  const colors = { working: 'var(--accent)', waiting: 'var(--warn)', done: 'var(--ok)' };
  const ago = (at: number) => duration(Math.max(0, (now - at) / 1000));
</script>

{#if view.view === 'chat'}
  <Popup wide title="Claude" closeLabel={t('close')} onclose={close}>
    {#snippet tools()}
      <span class="hint">{t('chatNoFiles')}</span>
      {#if chat?.messages.length}<button class="tool" onclick={() => tellAi('/api/ai/chat', { fresh: true }, t)}>{t('chatNew')}</button>{/if}
    {/snippet}
    {#if !ai?.on.chat}<p class="note">{t(ai && ai.chat === undefined ? 'aiProblem_only_windows' : 'chatOff')}</p>
    {:else}
      <div class="talk">
        {#each chat?.messages ?? [] as m, i (i)}
          <div class="said" class:me={m.me}>{m.me ? m.text : plain(m.text)}</div>
          {#if i === last && !chat?.busy}
            <div class="acts"><button onclick={() => speak(plain(m.text), locale)}><Volume size="1.15em" />{t('aiRead')}</button><button onclick={() => copy(m.text)}><Copy size="1.15em" />{t('aiCopyPc')}</button></div>
          {/if}
        {:else}<p class="note">{t('chatStart')}</p>{/each}
        {#if chat?.busy}<div class="acts"><span class="note" role="status">{t('chatThinking')}</span><button onclick={() => stop('chat')}><Stop size="1.15em" />{t('aiStop')}</button></div>{/if}
        {#if chat?.problem}<p class="bad" role="alert">{t(problemKey(chat.problem))}</p>{/if}
        <i bind:this={foot}></i>
      </div>
      <div class="foot"><Say {lang} hint={t('chatHint')} {t} {say} busy={chat?.busy} focus={!chat?.messages.length} send={ask} /></div>
    {/if}
  </Popup>
{:else if view.view === 'task'}
  <Popup wide title={t('taskNew')} closeLabel={t('close')} onclose={close}>
    {#if !ai?.on.tasks}<p class="note">{t(ai && ai.chat === undefined ? 'aiProblem_only_windows' : 'tasksOff')}</p>
    {:else}
      <div class="two">
        <div class="col">
          <span class="note">{t('taskProject')}</span>
          <div class="projects">
            {#each projects ?? [] as p (p.path)}<button class="project" aria-pressed={p.path === project} title={p.path} onclick={() => (project = p.path)}><b>{p.name}</b><small>{p.path}</small></button>
            {:else}<p class="note">{t(projects ? 'taskNoProjects' : 'loading')}</p>{/each}
          </div>
        </div>
        <form class="col" onsubmit={(e) => { e.preventDefault(); void begin(); }}>
          <label class="note" for="task-text">{t('taskWhat')}</label>
          <textarea id="task-text" rows="3" maxlength="8000" bind:value={text} placeholder={hearing ? t('listening') : t('taskHint')}></textarea>
          <span class="note row"><Eye size="1.3em" />{t('taskRules')}</span>
          {#if error}<p class="bad" role="alert">{error}</p>{/if}
          <div class="acts wide">
            {#if canListen}<button type="button" class:on={hearing} onclick={talk}><Microphone size="1.15em" />{t('dictate')}</button>{/if}
            <button class="main" disabled={starting || !text.trim() || !project}>{t('taskStart')}</button>
          </div>
        </form>
      </div>
    {/if}
  </Popup>
{:else if view.view === 'session'}
  <Popup wide title={detail?.project ?? live?.project ?? 'Claude Code'} closeLabel={t('close')} onclose={close}>
    {#snippet tools()}
      <span class="state" style:color={detail?.problem ? 'var(--warn)' : colors[phase]}>{t(detail?.problem && phase === 'done' ? (detail.problem === 'stopped' ? 'taskStopped' : 'taskFailed') : `state_${phase}` as Key)}{live ? ` · ${ago(live.since)}` : ''}</span>
      {#if detail?.own && phase !== 'done'}<button class="tool no" onclick={() => stop(id)}>{t('aiStop')}</button>{/if}
    {/snippet}
    {#if gone}<p class="note">{t('aiProblem_gone')}</p>
    {:else}
      {#each asked as p (p.id)}<Permission {p} {t} {act} {say} />{/each}
      {#if !detail}<p class="note" role="status">{t('loading')}</p>
      {:else}
        <div class="two session">
          <div class="col">
            {#if detail.prompt}<span class="note">{t('taskAsked')}</span><div class="said me">{detail.prompt}</div>{/if}
            {#if detail.text}<span class="note">{t('lastMessage')}</span><div class="said">{plain(detail.text)}</div>{/if}
            {#if detail.problem && detail.problem !== 'stopped'}<p class="bad" role="alert">{t(problemKey(detail.problem))}</p>{/if}
          </div>
          <div class="col facts">
            <div><span>{t('taskWorked')}</span><b>{detail.worked < 60_000 ? `${Math.max(1, Math.round(detail.worked / 1000))} s` : duration(detail.worked / 1000)}</b></div>
            <div><span>Tokens</span><b>{short(detail.tokens, lang)}</b></div>
            {#if detail.files.length}<div class="files"><span>{t('taskFiles')}</span>{#each detail.files as f}<b>{f}</b>{/each}</div>{/if}
            {#if detail.steps.length}
              <div class="files"><span>{t('taskSteps')}</span>
                {#each detail.steps.slice(-8) as s (s.id)}<small class={s.state}>{#if s.state === 'ok'}<Check size="1.1em" />{:else if s.state === 'failed'}<Cross size="1.1em" />{:else}<Clock size="1.1em" />{/if}<span>{stepText(s, t)}</span></small>{/each}
              </div>
            {/if}
          </div>
        </div>
        {#if phase === 'done' && ai?.on.tasks && (detail.own || detail.more)}
          <div class="foot">{#if !detail.own}<span class="note">{t('taskFork')}</span>{/if}<Say {lang} hint={t('taskMore')} {t} {say} send={more} /></div>
        {/if}
      {/if}
    {/if}
  </Popup>
{:else if view.view === 'ask'}
  {#if question}
    {#key question.id}
      <Popup wide title="{t(question.questions ? 'alertAiQuestion' : question.plan !== undefined ? 'alertAiPlan' : 'alertAiAsk')} · {question.project}" closeLabel={t('close')} onclose={close}>
        {#if question.questions || question.plan !== undefined}<Question p={question} {lang} {t} {act} {say} onanswered={() => { answered = true; close(); }} />
        {:else}<Permission p={question} {t} act={(path, body) => { answered = true; return act(path, body); }} {say} />{/if}
      </Popup>
    {/key}
  {/if}
{:else}
  <Popup wide title={t('usageTitle')} closeLabel={t('close')} onclose={close}><Usage big {ai} {lang} {now} {t} /></Popup>
{/if}

<style>
  .hint { color: var(--muted); font-size: .82rem; }
  .tool { border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .88rem; padding: 0 16px; min-height: 38px; }
  .tool.no { color: var(--danger); background: color-mix(in srgb, var(--danger) 16%, transparent); }
  .state { font-size: .88rem; font-weight: 600; white-space: nowrap; }
  .note { color: var(--muted); font-size: .85rem; margin: 0; }
  .row { display: flex; gap: 8px; align-items: center; }
  .row > :global(svg) { flex: none; color: var(--accent); }
  .bad { color: var(--warn); font-size: .9rem; margin: 0; }
  /* As tall as what was said: were it to shrink, long answers would run on under the writing bar. */
  .talk { display: flex; flex-direction: column; gap: 10px; flex: 1 0 auto; min-height: 5rem; }
  .said { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; user-select: text; -webkit-user-select: text; }
  .said.me { align-self: flex-end; max-width: 85%; background: color-mix(in srgb, var(--accent) 20%, transparent); border-radius: calc(16px * var(--round)); padding: 8px 14px; }
  .col .said.me { align-self: flex-start; max-width: 100%; }
  .foot { position: sticky; bottom: 0; z-index: 1; margin-top: auto; background: linear-gradient(var(--card), var(--card)), var(--bg); padding-top: 6px; display: flex; flex-direction: column; gap: 6px; flex: none; }
  .acts { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .acts button { border: 0; border-radius: var(--pill); min-height: 40px; padding: 0 14px; font: inherit; font-size: .88rem; display: flex; align-items: center; gap: 7px; color: var(--accent); background: color-mix(in srgb, var(--text) 7%, transparent); }
  .acts .on { background: var(--danger); color: #fff; }
  .acts.wide { justify-content: space-between; }
  .acts .main { margin-left: auto; min-height: 44px; padding: 0 24px; font-weight: 600; background: var(--accent); color: var(--on-accent, #fff); }
  .acts button:disabled { opacity: .45; }
  .two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: 16px; }
  .two.session { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .projects { display: flex; flex-direction: column; gap: 6px; max-height: 14rem; overflow-y: auto; }
  .project { text-align: left; border: 1px solid transparent; border-radius: calc(10px * var(--round)); padding: 7px 12px; min-height: 48px; background: color-mix(in srgb, var(--text) 7%, transparent); color: var(--text); font: inherit; min-width: 0; flex: none; }
  .project[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .project b, .project small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  .project small { color: var(--muted); font-weight: 400; font-size: .74rem; direction: rtl; text-align: left; }
  textarea { resize: none; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--bg); color: var(--text); font: inherit; font-size: 1rem; line-height: 1.4; padding: 10px 14px; outline: 0; }
  textarea:focus { border-color: var(--accent); }
  .facts > div { display: flex; justify-content: space-between; gap: 10px; border-top: 1px solid var(--line); padding-top: 7px; font-size: .9rem; }
  .facts > div > span { color: var(--muted); }
  .facts b { font-weight: 600; overflow-wrap: anywhere; }
  .facts .files { flex-direction: column; gap: 4px; }
  .facts small { display: flex; gap: 6px; align-items: baseline; font-size: .82rem; min-width: 0; color: var(--ok); }
  .facts small :global(svg) { flex: none; align-self: center; }
  .facts small span { color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .facts .failed { color: var(--danger); }
  .facts .working { color: var(--warn); }
  @media (max-width: 480px) { .two, .two.session { grid-template-columns: minmax(0, 1fr); } .hint { display: none; } .projects { max-height: 11rem; } }
</style>

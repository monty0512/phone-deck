<script lang="ts">
  import Back from '@tabler/icons-svelte/icons/chevron-left';
  import Check from '@tabler/icons-svelte/icons/check';
  import Microphone from '@tabler/icons-svelte/icons/microphone';
  import type { Permission } from '../../shared/types.ts';
  import { plain } from './aidesk.ts';
  import { canListen, listen } from './dictation.ts';
  import type { T } from './i18n.ts';

  /** Claude's questions, one at a time, or a plan to approve. The answer goes when the last one is said. */
  interface Props { p: Permission; lang: string; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; onanswered: () => void }
  let { p, lang, t, act, say, onanswered }: Props = $props();

  const questions = $derived(p.questions ?? []);
  let at = $state(0);
  let chosen = $state<string[][]>([]);
  let typed = $state<string[]>([]);
  let hearing = $state(false);
  let sending = $state(false);
  const q = $derived(questions[at]);
  const picked = $derived(chosen[at] ?? []);
  const words = $derived(typed[at] ?? '');
  const ready = $derived(picked.length > 0 || words.trim() !== '');
  const last = $derived(at >= questions.length - 1);

  function pick(label: string) {
    if (q.multi) { chosen[at] = picked.includes(label) ? picked.filter((x) => x !== label) : [...picked, label]; return; }
    chosen[at] = picked.includes(label) ? [] : [label];
    typed[at] = '';
  }
  function write(text: string) {
    typed[at] = text;
    // One answer only: what is written takes the place of the option.
    if (q && !q.multi && text.trim()) chosen[at] = [];
  }
  function talk() {
    hearing = true;
    listen(lang, (heard) => { hearing = false; if (heard) write(words.trim() ? `${words.trim()} ${heard}` : heard); }, () => { hearing = false; say(t('dictationFailed')); });
  }
  async function send(body: object, done: string) {
    if (sending) return;
    sending = true;
    const r = await act('/api/permission', { id: p.id, ...body });
    sending = false;
    if (!r) return;
    say(r.ok ? done : t('alreadyAnswered'));
    onanswered();
  }
  function next() {
    if (!ready) return;
    if (!last) { at++; return; }
    const answers = Object.fromEntries(questions.map((x, i) => [x.question, [...x.options.map((o) => o.label).filter((l) => chosen[i]?.includes(l)), typed[i]?.trim()].filter(Boolean).join(', ')]));
    void send({ answer: 'allow', answers }, t('questionSent'));
  }
</script>

{#snippet box(hint: string)}
  <textarea rows="1" maxlength="7000" value={words} oninput={(e) => write(e.currentTarget.value)} placeholder={hearing ? t('listening') : hint} aria-label={hint}></textarea>
  {#if canListen}<button class="mic" class:on={hearing} aria-label={t('dictate')} onclick={talk}><Microphone size="1.25em" /></button>{/if}
{/snippet}

{#if q}
  <p class="ask">{q.question}</p>
  {#if q.multi}<span class="note">{t('questionMany')}</span>{/if}
  <div class="options">
    {#each q.options as o (o.label)}
      <button class="option" aria-pressed={picked.includes(o.label)} onclick={() => pick(o.label)}>
        <b>{#if picked.includes(o.label)}<Check size="1.1em" />{/if}{o.label}</b>{#if o.description}<small>{o.description}</small>{/if}
      </button>
    {/each}
  </div>
  <div class="foot">
    {#if at > 0}<button class="mic" aria-label={t('questionBack')} onclick={() => at--}><Back size="1.25em" /></button>{/if}
    {@render box(t('questionOther'))}
    <button class="go" disabled={!ready || sending} onclick={next}>{t(last ? 'aiSend' : 'questionNext')}</button>
  </div>
{:else if p.plan !== undefined}
  <div class="plan">{plain(p.plan)}</div>
  <div class="foot">
    {@render box(t('planHint'))}
    {#if words.trim()}<button class="go" disabled={sending} onclick={() => send({ answer: 'deny', text: words }, t('planChanges'))}>{t('planChange')}</button>
    {:else}<button class="no" disabled={sending} onclick={() => send({ answer: 'deny' }, t('denied'))}>{t('planReject')}</button><button class="go" disabled={sending} onclick={() => send({ answer: 'allow' }, t('planApproved'))}>{t('planApprove')}</button>{/if}
  </div>
{/if}

<style>
  .ask { margin: 0; font-size: 1.12rem; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .note { color: var(--muted); font-size: .85rem; }
  .options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 8px; flex: none; }
  .option { text-align: left; border: 2px solid var(--line); border-radius: calc(14px * var(--round)); padding: 10px 14px; min-height: 52px; background: color-mix(in srgb, var(--text) 5%, transparent); color: var(--text); font: inherit; touch-action: manipulation; }
  .option[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .option b { display: flex; align-items: center; gap: 6px; font-weight: 600; overflow-wrap: anywhere; }
  .option b > :global(svg) { flex: none; color: var(--accent); }
  .option small { display: block; color: var(--muted); font-size: .8rem; line-height: 1.35; margin-top: 2px; }
  .plan { flex: 1 0 auto; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; user-select: text; -webkit-user-select: text; }
  .foot { position: sticky; bottom: 0; z-index: 1; margin-top: auto; flex: none; display: flex; align-items: flex-end; gap: 8px; padding-top: 8px; background: linear-gradient(var(--card), var(--card)), var(--bg); }
  textarea { flex: 1; min-width: 0; resize: none; field-sizing: content; max-height: 6rem; border: 1px solid var(--line); border-radius: calc(22px * var(--round)); background: var(--bg); color: var(--text); font: inherit; font-size: 1rem; line-height: 1.35; padding: 10px 16px; outline: 0; }
  textarea:focus { border-color: var(--accent); }
  .mic, .go, .no { flex: none; height: 44px; border: 0; border-radius: var(--pill); font: inherit; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--accent); }
  .mic { width: 44px; display: grid; place-items: center; padding: 0; }
  .on { background: var(--danger); color: #fff; }
  .go, .no { padding: 0 20px; font-weight: 600; }
  .go { background: var(--accent); color: var(--on-accent, #fff); }
  .no { color: var(--danger); }
  .go:disabled, .no:disabled { opacity: .45; }
  @media (max-width: 480px) { .foot { flex-wrap: wrap; } textarea { flex-basis: calc(100% - 60px); } .go, .no { flex: 1; } }
</style>

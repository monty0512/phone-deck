<script lang="ts">
  import Mic from '@tabler/icons-svelte/icons/microphone';
  import Send from '@tabler/icons-svelte/icons/send';
  import X from '@tabler/icons-svelte/icons/x';
  import type { Notice, ReplyResult } from '../../shared/notices.ts';
  import type { Lang } from '../../shared/types.ts';
  import { colorFor, gradient } from './tiles.ts';
  import { canListen, listen as dictate } from './dictation.ts';
  import type { Key, T } from './i18n.ts';

  interface Props { list: Notice[]; lang: Lang; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; dismiss: (id: string) => void }
  let { list, lang, t, act, say, dismiss }: Props = $props();

  let answering = $state<Notice | null>(null);
  let text = $state('');
  let listening = $state(false);
  let sending = $state(false);
  let problem = $state('');
  let box = $state<HTMLTextAreaElement>();

  // Each notice leaves by itself unless it is being answered.
  $effect(() => {
    const timers = list.filter((n) => n !== answering).map((n) => setTimeout(() => dismiss(n.id), 25_000));
    return () => timers.forEach(clearTimeout);
  });

  function listen() {
    problem = '';
    listening = true;
    dictate(lang, (words) => {
      listening = false;
      if (words) text = text.trim() ? `${text.trim()} ${words}` : words;
    }, () => { listening = false; problem = t('dictationFailed'); });
  }

  function open(n: Notice) {
    answering = n; text = ''; problem = '';
    if (canListen) listen(); else setTimeout(() => box?.focus(), 50);
  }

  async function send() {
    if (!answering || !text.trim() || sending) return;
    sending = true; problem = '';
    const r = await act<{ result: ReplyResult; chat?: string }>('/api/reply', { id: answering.id, text: text.trim() });
    sending = false;
    if (!r) return;
    if (r.result === 'sent') { say(t('replySent', { who: r.chat ?? answering.who })); dismiss(answering.id); answering = null; return; }
    // Kept here, so nothing dictated is lost.
    problem = t(`reply_${r.result}` as Key, { who: r.chat ?? answering.who, app: answering.app });
    if (r.result === 'typed') { dismiss(answering.id); }
  }

  const time = (ms: number) => new Date(ms).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
</script>

{#if list.length && !answering}
  <div class="stack" role="log" aria-live="polite">
    {#each list.slice(0, 3) as n (n.id)}
      <div class="notice">
        <span class="app" style:background={gradient(colorFor(n.app))}>{n.app.slice(0, 1)}</span>
        <span class="body">
          <small>{n.app} · {time(n.time)}</small>
          <b>{n.who}</b>
          {#if n.text}<span class="text">{n.text}</span>{/if}
        </span>
        <span class="actions">
          {#if n.reply}<button class="reply" onclick={() => open(n)}>{t('reply')}</button>{/if}
          <button class="x" aria-label={t('close')} onclick={() => dismiss(n.id)}><X size="1em" /></button>
        </span>
      </div>
    {/each}
  </div>
{/if}

{#if answering}
  <div class="sheet" role="dialog" aria-label={t('replyTo', { who: answering.who })}>
    <div class="head">
      <span class="app" style:background={gradient(colorFor(answering.app))}>{answering.app.slice(0, 1)}</span>
      <span class="body"><small>{answering.app}</small><b>{t('replyTo', { who: answering.who })}</b></span>
      <button class="x" aria-label={t('close')} onclick={() => (answering = null)}><X size="1.1em" /></button>
    </div>
    {#if answering.text}<p class="quote">{answering.text}</p>{/if}
    <textarea bind:this={box} bind:value={text} rows="3" maxlength="2000" placeholder={t(canListen ? 'replyHint' : 'replyHintKeyboard')}></textarea>
    {#if problem}<p class="problem" role="status">{problem}</p>{/if}
    <div class="row">
      {#if canListen}<button class="mic" class:on={listening} aria-pressed={listening} onclick={listen}><Mic size="1.2em" />{listening ? t('listening') : t('dictate')}</button>{/if}
      <button class="send" disabled={!text.trim() || sending} onclick={send}><Send size="1.1em" />{sending ? t('sending') : t('send')}</button>
    </div>
    <small class="note">{t('replyNote', { app: answering.app })}</small>
  </div>
{/if}

<style>
  .stack { position: fixed; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); width: min(30rem, calc(100vw - 20px)); z-index: 30; display: flex; flex-direction: column; gap: 8px; }
  .notice { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 18px; border: 1px solid var(--line);
    background: linear-gradient(var(--card), var(--card)), var(--bg); box-shadow: 0 10px 30px rgb(0 0 0 / .45); animation: drop .28s cubic-bezier(.2, .9, .3, 1.2); }
  @keyframes drop { from { transform: translateY(-18px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .notice, .sheet { animation: none; } }
  .app { width: 2.3rem; height: 2.3rem; flex: none; border-radius: 23%; display: grid; place-items: center; font-weight: 700; color: #fff; }
  .body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .body small { color: var(--muted); font-size: .72rem; }
  .body b { font-size: .95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .text { font-size: .85rem; color: var(--text); opacity: .85; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .actions { display: flex; align-items: center; gap: 4px; }
  .reply { border: 0; border-radius: 999px; padding: 7px 14px; background: var(--accent); color: #fff; font-weight: 600; font-size: .85rem; }
  .x { border: 0; background: none; color: var(--muted); padding: 6px; display: grid; }
  .sheet { position: fixed; left: 50%; bottom: max(12px, env(safe-area-inset-bottom)); transform: translateX(-50%); width: min(34rem, calc(100vw - 20px)); z-index: 30;
    background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: 20px; padding: 14px; display: flex; flex-direction: column; gap: 10px;
    box-shadow: 0 14px 40px rgb(0 0 0 / .5); animation: rise .22s ease; max-height: calc(100dvh - 24px); overflow-y: auto; }
  @keyframes rise { from { transform: translate(-50%, 24px); opacity: 0; } }
  .head { display: flex; align-items: center; gap: 12px; }
  .quote { margin: 0; padding: 8px 12px; border-left: 3px solid var(--line); color: var(--muted); font-size: .88rem; white-space: pre-wrap; max-height: 5.5em; overflow-y: auto; }
  textarea { width: 100%; resize: none; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--text); padding: 10px 12px; font: inherit; }
  .row { display: flex; gap: 8px; }
  .row button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 12px; padding: 11px; font-weight: 600; }
  .mic { background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); }
  .mic.on { background: color-mix(in srgb, var(--danger) 25%, transparent); color: var(--danger); animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .6; } }
  .send { background: var(--accent); color: #fff; }
  .send:disabled { opacity: .45; }
  .problem { margin: 0; color: var(--warn, #f0b429); font-size: .86rem; }
  .note { color: var(--muted); font-size: .72rem; }
</style>

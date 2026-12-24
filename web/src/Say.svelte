<script lang="ts">
  import Microphone from '@tabler/icons-svelte/icons/microphone';
  import Send from '@tabler/icons-svelte/icons/send';
  import { canListen, listen } from './dictation.ts';
  import type { T } from './i18n.ts';

  /** One line to write or dictate to Claude. `send` says whether it went; what was not sent stays written. */
  interface Props { lang: string; hint: string; t: T; busy?: boolean; focus?: boolean; say: (text: string) => void; send: (text: string) => Promise<boolean> }
  let { lang, hint, t, busy = false, focus = false, say, send }: Props = $props();
  let text = $state('');
  let hearing = $state(false);
  let sending = $state(false);
  async function go() {
    const words = text.trim();
    if (!words || busy || sending) return;
    sending = true;
    if (await send(words)) text = '';
    sending = false;
  }
  function talk() {
    hearing = true;
    // What was dictated is shown first: it is sent only when the person says so.
    listen(lang, (words) => { hearing = false; if (words) text = text.trim() ? `${text.trim()} ${words}` : words; }, () => { hearing = false; say(t('dictationFailed')); });
  }
  const start = (box: HTMLTextAreaElement) => { if (focus) box.focus(); };
</script>

<form onsubmit={(e) => { e.preventDefault(); void go(); }}>
  <textarea use:start rows="1" maxlength="8000" bind:value={text} placeholder={hearing ? t('listening') : hint} aria-label={hint} enterkeyhint="send"
    onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void go(); } }}></textarea>
  {#if canListen}<button type="button" class:on={hearing} aria-label={t('dictate')} onclick={talk}><Microphone size="1.25em" /></button>{/if}
  <button class="go" aria-label={t('aiSend')} disabled={busy || sending || !text.trim()}><Send size="1.2em" /></button>
</form>

<style>
  form { display: flex; align-items: flex-end; gap: 6px; flex: none; }
  textarea { flex: 1; min-width: 0; resize: none; field-sizing: content; max-height: 7rem; border: 1px solid var(--line); border-radius: calc(22px * var(--round)); background: var(--bg); color: var(--text); font: inherit; font-size: 1rem; line-height: 1.35; padding: 10px 16px; outline: 0; }
  textarea:focus { border-color: var(--accent); }
  button { flex: none; width: 44px; height: 44px; border: 0; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--accent); padding: 0; }
  .on { background: var(--danger); color: #fff; }
  .go { background: var(--accent); color: var(--on-accent, #fff); }
  .go:disabled { opacity: .45; }
</style>

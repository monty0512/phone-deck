<script lang="ts">
  import Headphones from '@tabler/icons-svelte/icons/headphones-off';
  import Mic from '@tabler/icons-svelte/icons/microphone';
  import MicOff from '@tabler/icons-svelte/icons/microphone-off';
  import Phone from '@tabler/icons-svelte/icons/phone';
  import Leave from '@tabler/icons-svelte/icons/phone-off';
  import type { DiscordAction, Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { Playback } from './levels.svelte.ts';
  import Sound from './Sound.svelte';

  /**
   * A call, in one widget: the microphone (its live level inside the button; a tap mutes it in Windows, so in
   * every app) and Discord's sound and leave, pressed as the keys set in Discord's keybinds.
   */
  interface Props { title: string; s: Snapshot; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, s, t, act, say }: Props = $props();

  const play = new Playback(12);
  $effect(() => play.start());
  $effect(() => play.feed(s.t, s.levels?.mic));
  const muted = $derived(s.levels?.micMuted ?? s.audio?.mic?.muted ?? null);
  const level = $derived(play.history.at(-1) ?? 0);
  const db = $derived(level > 0.0005 ? Math.round(20 * Math.log10(level)) : null);
  const height = (v: number) => Math.min(100, Math.max(8, Math.sqrt(v) * 100));
  const tone = (v: number) => (v > 0.85 ? 'var(--danger)' : v > 0.5 ? 'var(--warn, #ffd60a)' : 'var(--ok)');

  async function mic() {
    if (muted === null) return;
    const r = await act('/api/audio', { target: 'mic', muted: !muted });
    if (r?.ok) say(t(muted ? 'micOn' : 'micOff'));
  }
  async function press(action: DiscordAction) {
    const r = await act('/api/discord', { action });
    say(r?.ok ? t(`discord_${action}_done`) : t('discordFailed'));
  }
</script>

<div class="box">
  <div class="call">
    <div class="head">
      <span class="label"><Phone size="1.1em" /><span class="title">{title || t('w_call')}</span>{#if !title}<span class="from">· Discord</span>{/if}</span>
      {#if s.discord === true}<span class="state on">● {t('inCall')}</span>{:else if s.discord === false}<span class="state">{t('noCall')}</span>{/if}
      <span class="which"><Sound kind="input" audio={s.audio} {t} {act} brief /></span>
    </div>
    <button class="mic" class:off={muted} onclick={mic} aria-label={t(muted ? 'micOn' : 'micOff')} aria-pressed={muted === true}>
      <span class="name">{#if muted}<MicOff size="1.2em" />{:else}<Mic size="1.2em" />{/if}<span>{t('micLevel')}</span></span>
      <span class="bars" aria-hidden="true">{#each play.history as v, i (i)}<i style:height="{muted ? 8 : height(v)}%" style:background={muted ? 'currentColor' : tone(v)}></i>{/each}</span>
      <span class="db">{muted ? t('muted') : db === null ? '' : `${db} dB`}</span>
    </button>
    <div class="keys">
      <button class="key" onclick={() => press('deafen')}><Headphones size="1.3em" /><span>{t('discord_deafen')}</span></button>
      <button class="key leave" onclick={() => press('leave')}><Leave size="1.3em" /><span>{t('discord_leave')}</span></button>
    </div>
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: call / size; }
  .call { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex: none; }
  .state { font-size: .8rem; color: var(--muted); white-space: nowrap; }
  .state.on { color: var(--ok); }
  .mic.mic, .key.key { min-height: 0; border: 0; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; transition: transform .12s, background .2s; }
  .mic:active, .key:active { transform: scale(.96); }
  /* The microphone: name, live bars and dB in one wide button. */
  .mic.mic { flex: 1.4 1 0; display: flex; align-items: center; gap: clamp(6px, 3cqmin, 14px); padding: 6px clamp(8px, 4cqmin, 16px); }
  .mic.off { background: color-mix(in srgb, var(--danger) 20%, transparent); color: var(--danger); }
  .name { display: flex; align-items: center; gap: 6px; font-size: clamp(.78rem, 5cqmin, 1rem); white-space: nowrap; }
  .bars { flex: 1; align-self: stretch; display: flex; align-items: flex-end; gap: 2px; padding: 4px 0; min-width: 2rem; }
  .bars i { flex: 1; border-radius: 2px; transition: height .1s linear; }
  .off .bars i { opacity: .45; }
  .db { font-size: .78rem; color: var(--muted); font-variant-numeric: tabular-nums; min-width: 3.2em; text-align: right; }
  .off .db { color: var(--danger); }
  .keys { flex: 1 1 0; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .key.key { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 4px; font-size: clamp(.75rem, 5cqmin, 1rem); }
  .leave { color: var(--danger); }
  /* Small (1×1): the microphone on top, name only as an icon. */
  @container call (max-width: 13rem) {
    .name span, .db { display: none; }
    .key.key { flex-direction: column; gap: 2px; }
  }
  .head .label { margin-right: auto; }
  .which { display: flex; margin: -6px 0; }
  .which:empty { display: none; }
  @container call (max-width: 13rem) { .which { display: none; } }
  .label { min-width: 0; overflow: hidden; white-space: nowrap; }
  @container call (max-width: 13rem) { .from { display: none; } .state { font-size: .72rem; } }
  @container call (max-height: 6.5rem) { .head { display: none; } }
  @media (prefers-reduced-motion: reduce) { .bars i { transition: none; } }
</style>

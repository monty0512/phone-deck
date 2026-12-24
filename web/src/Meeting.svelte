<script lang="ts">
  import Setup from './Setup.svelte';
  import Hand from '@tabler/icons-svelte/icons/hand-stop';
  import Mic from '@tabler/icons-svelte/icons/microphone';
  import NotesIcon from '@tabler/icons-svelte/icons/notes';
  import Leave from '@tabler/icons-svelte/icons/phone-off';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Video from '@tabler/icons-svelte/icons/video';
  import X from '@tabler/icons-svelte/icons/x';
  import type { Note } from '../../shared/desk.ts';
  import type { CalendarView, CallAction, Lang, Snapshot } from '../../shared/types.ts';
  import { canListen, listen } from './dictation.ts';
  import type { Key, T } from './i18n.ts';
  import Sound from './Sound.svelte';
  import { eventOf, joinCall, nextEvents } from './meeting.ts';
  import './desk.css';

  /** The next meeting and, once in it, the call's own buttons and a place for notes. */
  interface Props { title: string; s: Snapshot; view: CalendarView | null; notes: Note[]; lang: Lang; t: T; now: number; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, s, view, notes, lang, t, now, act, say }: Props = $props();

  const names = { meet: 'Meet', teams: 'Teams', zoom: 'Zoom' };
  const events = $derived(view?.events ?? []);
  const call = $derived(s.call ?? null);
  const name = $derived(call ? eventOf(call, events)?.title || t('callOf', { app: names[call.app] }) : '');
  const next = $derived(nextEvents(events, now));
  const one = $derived(next[0]);
  const locale = $derived(lang === 'es' ? 'es' : 'en');
  const time = (ms: number) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(ms);
  const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
  const day = (ms: number) => (sameDay(ms, now) ? '' : `${new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(ms)} `);
  /** "en 8 min", "en 2 h 5 min", "ahora", or the day when it is far. */
  const left = $derived.by(() => {
    if (!one) return '';
    const m = Math.ceil((one.start - now) / 60_000);
    if (m <= 0) return t('meetingNow');
    if (m < 60) return t('inTime', { time: `${m} min` });
    if (m < 12 * 60) return t('inTime', { time: `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` });
    const words = day(one.start).trim() || time(one.start);
    return words.charAt(0).toLocaleUpperCase(locale) + words.slice(1);
  });
  const clock = $derived.by(() => {
    if (!call) return '';
    const n = Math.max(0, Math.floor((s.t - call.since) / 1000)), two = (x: number) => String(x).padStart(2, '0');
    return n >= 3600 ? `${Math.floor(n / 3600)}:${two(Math.floor(n / 60) % 60)}:${two(n % 60)}` : `${Math.floor(n / 60)}:${two(n % 60)}`;
  });
  /** Only this time's: a weekly meeting keeps its name. */
  const mine = $derived(call ? notes.filter((n) => n.from === name && n.at >= call.since - 4 * 3600_000) : []);

  let busy = $state('');
  async function join() {
    if (!one || busy) return;
    busy = 'join';
    const ok = await joinCall(one.id, act);
    busy = '';
    say(t(ok ? 'joining' : 'joinFailed'));
  }
  async function press(action: CallAction) {
    if (busy) return;
    busy = action;
    const r = await act<{ ok: boolean; result?: string }>('/api/call', { action });
    busy = '';
    if (r?.ok) { if (r.result === 'confirm') say(t('callConfirm')); else say(t(`call_${action}_done` as Key)); }
    else say(t(r?.result === 'no-key' ? 'callNoKey' : r?.result === 'no-focus' ? 'callNoFocus' : 'callNoWindow'));
  }

  let text = $state('');
  let listening = $state(false);
  async function add() {
    const v = text.trim();
    if (!v) return;
    text = '';
    if (!(await act('/api/notes', { op: 'add', text: v, from: name }))) { text = v; say(t('noteFailed')); }
  }
  function dictate() {
    listening = true;
    listen(lang, (words) => { listening = false; if (words) text = text.trim() ? `${text.trim()} ${words}` : words; }, () => { listening = false; say(t('dictationFailed')); });
  }
</script>

<div class="box">
  {#if call}
    <div class="desk in">
      <span class="top"><b>{name}</b><span class="small">{names[call.app]} · {call.live ? clock : t('callOpening')}</span><span class="quick"><Sound kind="input" audio={s.audio} {t} {act} brief always /></span></span>
      <div class="keys">
        <button disabled={!!busy} onclick={() => press('mic')}><Mic size="1.5em" /><span>{t('callMic')}</span></button>
        <button class:on={call.cam} disabled={!!busy} onclick={() => press('camera')}><Video size="1.5em" /><span>{t('callCamera')}</span></button>
        <button disabled={!!busy} onclick={() => press('hand')}><Hand size="1.5em" /><span>{t('callHand')}</span></button>
        <button class="leave" disabled={!!busy} onclick={() => press('leave')}><Leave size="1.5em" /><span>{t('callLeave')}</span></button>
      </div>
      <div class="devices"><Sound kind="input" audio={s.audio} {t} {act} always /><Sound kind="output" audio={s.audio} {t} {act} always /></div>
      <form onsubmit={(e) => { e.preventDefault(); void add(); }}>
        <NotesIcon size="1.1em" />
        <input bind:value={text} maxlength="500" placeholder={t('meetingNote')} aria-label={t('meetingNote')} />
        {#if canListen}<button type="button" class="ghost" class:rec={listening} aria-label={t('dictate')} onclick={dictate}><Mic size="1.2em" /></button>{/if}
        <button class="ghost" aria-label={t('add')} disabled={!text.trim()}><Plus size="1.2em" /></button>
      </form>
      <div class="list">
        {#each mine as n (n.id)}<div class="item"><span class="text">{n.text}</span><button class="ghost" aria-label={t('remove')} onclick={() => act('/api/notes', { op: 'remove', id: n.id })}><X size="1em" /></button></div>{/each}
      </div>
    </div>
  {:else}
    <div class="desk idle">
      <span class="label"><Video size="1.1em" />{title || t('nextMeeting')}</span>
      {#if one}
        <b class="name">{one.title}</b>
        <span class="left">{left}</span>
        <span class="small">{day(one.start)}{time(one.start)} – {time(one.end)}</span>
        {#if next[1]}<span class="small then">{t('meetingThen')}: {next[1].title}, {day(next[1].start)}{time(next[1].start)}</span>{/if}
        {#if one.join}<button class="go" disabled={!!busy} onclick={join}><Video size="1.2em" />{t('joinOnPc')}</button>
        {:else}<span class="small last">{t('noCallLink')}</span>{/if}
      {:else}
        {#if view?.calendars.length}<span class="note">{t('noMeetings')}</span>{:else}<Setup text={t('meetingsConnect')} section="calendar" {t} />{/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .box { flex: 1; min-height: 0; min-width: 0; display: flex; container: meeting / size; }
  .desk { min-width: 0; gap: clamp(4px, 2.4cqh, 10px); }
  .name { font-size: clamp(1rem, 7cqh, 1.35rem); font-weight: 650; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; flex: none; }
  .left { flex: none; font-size: clamp(1.1rem, min(14cqh, 14cqw), 3rem); font-weight: 650; line-height: 1.1; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .small { font-size: .84rem; }
  .then { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .go, .last { margin-top: auto; }
  .go { flex: none; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; border: 0; border-radius: var(--pill); background: var(--accent); color: var(--on-accent, #fff); font: inherit; font-weight: 650; }
  .top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex: none; }
  .top b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .top .small { flex: none; font-variant-numeric: tabular-nums; }
  .devices { flex: none; display: flex; gap: 8px; }
  .devices:empty { display: none; }
  .devices > :global(.device) { flex: 1 1 0; min-height: 42px; }
  .quick { display: none; }
  /* Too short for a row of their own: the microphone is up there, by its icon. */
  @container meeting (max-height: 15.5rem) { .devices { display: none; } .top { align-items: center; } .quick { display: flex; margin: -6px 0; } .top .small { margin-left: auto; } }
  @container meeting (max-height: 9.5rem) { .in form, .in .list { display: none; } .keys.keys { flex: 1; min-height: 0; } .keys.keys button { min-height: 0; } }
  @container meeting (max-width: 12rem) { .top .small { display: none; } .top b { flex: 1; } .keys { gap: 5px; } .keys span { position: absolute; clip-path: inset(50%); } }
  @container meeting (max-width: 6rem) { .quick.quick { display: none; } }
  .keys { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; flex: none; }
  .keys button { min-height: clamp(56px, 28cqh, 92px); padding: 6px 2px; border: 0; border-radius: calc(16px * var(--round)); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .8rem;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; transition: transform .12s; }
  .keys button:active { transform: scale(.95); }
  .keys button:disabled { opacity: .6; }
  .keys .on { background: color-mix(in srgb, var(--accent) 24%, transparent); color: var(--accent); }
  .keys .leave { color: var(--danger); }
  form { display: flex; align-items: center; gap: 6px; flex: none; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); padding: 0 4px 0 10px; background: color-mix(in srgb, var(--text) 4%, transparent); color: var(--muted); }
  form input { flex: 1; min-width: 0; border: 0; background: none; color: var(--text); padding: 9px 0; font: inherit; outline: none; }
  .rec { color: var(--danger); }
  .text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .idle { overflow: hidden; }
  /* One row tall: what it is, how long is left and the button. */
  @container meeting (max-height: 9rem) { .idle .label, .idle .small:not(.last) { display: none; } .name { font-size: 1rem; -webkit-line-clamp: 1; line-clamp: 1; } .left { font-size: min(1.3rem, 14cqw); } .go { min-height: 40px !important; } }
  @container meeting (max-width: 10rem) { .go { font-size: .85rem; gap: 5px; line-height: 1.1; padding: 4px 8px; } }
  /* The button never leaves: with a wide letter, the times give way. */
  .idle > .small:not(.last) { flex: 0 1 auto; min-height: 0; overflow: hidden; }
  .item { padding: 4px 2px; }
  /* Narrow and not tall: its hours and the one after are left out, never half shown. */
  @container meeting (max-width: 12rem) and (max-height: 14rem) { .idle .small:not(.last) { display: none; } }
</style>

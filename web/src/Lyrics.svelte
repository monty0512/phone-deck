<script module lang="ts">
  import type { Lyrics } from '../../shared/lyrics.ts';
  /** The last songs asked for, for every widget; null when LRCLIB does not have it. */
  const known = new Map<string, Lyrics | null>();
</script>

<script lang="ts">
  import Mic from '@tabler/icons-svelte/icons/microphone-2';
  import { onMount } from 'svelte';
  import { lineAt, lyricsUrls, readLyrics, type Song } from '../../shared/lyrics.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { whileSeen } from './seen.ts';
  import Setup from './Setup.svelte';

  /** The words of what is playing, with the line being sung. */
  interface Props { title: string; on: boolean; s: Snapshot; now: number; t: T }
  let { title, on, s, now, t }: Props = $props();

  const m = $derived(s.media);
  const key = $derived(m?.title ? [m.title, m.artist, m.album, Math.round(m.length / 1000)].join('\n') : '');
  let song = $state.raw<{ key: string; lyrics: Lyrics | null | 'loading' | 'failed' }>({ key: '', lyrics: null });
  let root = $state<HTMLElement>();
  let seen = $state(false);
  let clock = $state(Date.now());
  onMount(() => whileSeen(root!, () => { seen = true; clock = Date.now(); }, 250));

  $effect(() => { if (on && seen && key && song.key !== key) void ask(key, { title: m!.title, artist: m!.artist, album: m!.album, length: m!.length }); });
  async function ask(id: string, about: Song) {
    if (known.has(id)) { song = { key: id, lyrics: known.get(id)! }; return; }
    song = { key: id, lyrics: 'loading' };
    let found: Lyrics | null = null, answered = false;
    for (const url of lyricsUrls(about)) {
      try {
        const r = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`);
        const status = Number(r.headers.get('X-Status') ?? r.status);
        if (r.ok && status < 500) { answered = true; if (status === 200) found = readLyrics(await r.json(), about.length); }
      } catch { /* the next one */ }
      if (found) break;
    }
    if (answered) { known.set(id, found); if (known.size > 40) known.delete(known.keys().next().value!); }
    if (song.key === id) song = { key: id, lyrics: answered ? found : 'failed' };
  }
  const retry = () => { song = { key: '', lyrics: null }; };

  // The reading's own arrival is the reference: the PC's clock and the phone's may differ.
  let mark = $state.raw({ at: 0, got: 0 });
  $effect(() => { mark = { at: s.media?.at ?? 0, got: Date.now() }; });
  const position = $derived(m ? Math.min(m.length || Infinity, mark.at + (m.playing ? Math.max(0, Math.max(clock, now) - mark.got) : 0)) : 0);
  const words = $derived(song.key === key && typeof song.lyrics === 'object' ? song.lyrics : null);
  const timed = $derived(!!m && m.length > 0 && !!words?.lines.length);
  const i = $derived(timed ? lineAt(words!.lines, position + 250) : -1);
  const time = (ms: number) => { const n = Math.floor(ms / 1000); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
</script>

<div class="lyrics" bind:this={root}>
  {#if !on}
    <span class="label"><Mic size="1.1em" />{title || t('w_lyrics')}</span>
    <Setup text={t('lyricsOff')} section="layout" {t} />
  {:else if !m?.title}
    <span class="label"><Mic size="1.1em" />{title || t('w_lyrics')}</span>
    <span class="note">{t('nothingPlaying')}</span>
  {:else}
    <span class="label split"><span class="who"><Mic size="1.1em" /><b>{m.title}</b>{#if m.artist}<span>· {m.artist}</span>{/if}</span>{#if m.length}<span class="time">{time(position)} / {time(m.length)}</span>{/if}</span>
    {#if timed}
      <div class="sung" aria-live="off">
        <p class="near">{words!.lines[i - 1]?.text ?? ''}</p>
        {#key i}<p class="now">{(i < 0 ? '' : words!.lines[i].text) || '♪'}</p>{/key}
        {#each [1, 2, 3, 4] as k (k)}{#if words!.lines[i + k]}<p class="near" style:opacity={1 - k * .17}>{words!.lines[i + k].text || '♪'}</p>{/if}{/each}
      </div>
    {:else if words?.instrumental && !words.plain}<p class="note mid">{t('lyricsInstrumental')}</p>
    {:else if words}<div class="whole">{words.plain}</div>
    {:else if song.key !== key || song.lyrics === 'loading'}<p class="note mid">{t('lyricsLooking')}</p>
    {:else if song.lyrics === 'failed'}<div class="mid"><p class="note">{t('lyricsFailed')}</p><button onclick={retry}>{t('tryAgain')}</button></div>
    {:else}<p class="note mid">{t('lyricsNone')}</p>{/if}
    <span class="foot">{t('lyricsFrom')}</span>
  {/if}
</div>

<style>
  .lyrics { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
  .who { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; white-space: nowrap; }
  .who b { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
  .who span { overflow: hidden; text-overflow: ellipsis; }
  .who > :global(svg) { flex: none; }
  .time { flex: none; font-variant-numeric: tabular-nums; }
  p { margin: 0; }
  .sung { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: center; gap: .4em; font-size: clamp(.95rem, 6.2cqmin, 1.5rem); }
  .near { color: var(--muted); line-height: 1.3; flex: none; }
  .now { font-size: 1.55em; font-weight: 700; line-height: 1.18; flex: none; overflow-wrap: anywhere; animation: sing .28s ease; }
  .whole { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; white-space: pre-wrap; line-height: 1.5; font-size: 1.02rem; }
  .mid { flex: 1; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 8px; }
  .mid button { border: 1px solid var(--line); border-radius: 999px; background: none; color: inherit; padding: 8px 16px; font: inherit; }
  .foot { flex: none; color: var(--muted); font-size: .72rem; opacity: .8; }
  @keyframes sing { from { opacity: .3; transform: translateY(8px); } }
  @media (prefers-reduced-motion: reduce) { .now { animation: none; } }
  @container cell (max-height: 11rem) { .sung { justify-content: flex-start; } .sung .near:first-child { display: none; } }
</style>

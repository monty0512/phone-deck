<script module lang="ts">
  import type { Look } from '../../shared/layout.ts';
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
  import Visualizer from './Visualizer.svelte';

  /** The words of what is playing, with the line being sung. */
  interface Props { look?: Look;
    title: string; on: boolean; s: Snapshot; now: number; t: T;
    /** Without the song's name above, for where it is already said. */
    bare?: boolean;
    act?: (path: string, body: object) => Promise<unknown>;
    /** Turns the words on from here. */
    enable?: () => void;
    /** Told whether this song has no words, by whoever has another place to go. Without it, the visualizer is shown here instead. */
    onnone?: (none: boolean) => void;
  }
  let { look, title, on, s, now, t, bare = false, act, enable, onnone }: Props = $props();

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
  /** Where a tapped line sent the song, until the PC says it is there. */
  let sent = $state.raw({ at: 0, when: 0 });
  const can = $derived(!!act && !!m?.seek);
  function jump(at: number) { sent = { at, when: Date.now() }; void act!('/api/media', { action: 'seek', at }); }
  const position = $derived(m && clock - sent.when < 3000 ? sent.at + (m.playing ? clock - sent.when : 0) : m ? Math.min(m.length || Infinity, mark.at + (m.playing ? Math.max(0, Math.max(clock, now) - mark.got) : 0)) : 0);
  const words = $derived(song.key === key && typeof song.lyrics === 'object' ? song.lyrics : null);
  const none = $derived(on && !!key && song.key === key && song.lyrics !== 'loading' && !words?.lines.length && !words?.plain);
  $effect(() => { onnone?.(none); });
  const heard = $derived(!!s.levels && !s.levels.problem);
  const timed = $derived(!!m && m.length > 0 && !!words?.lines.length);
  const i = $derived(timed ? lineAt(words!.lines, position + 250) : -1);
  const time = (ms: number) => { const n = Math.floor(ms / 1000); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
</script>

<div class="lyrics" bind:this={root}>
  {#if none && heard && !onnone}<Visualizer {look} {title} {s} {t} {bare} />
  {:else if !on}
    {#if !bare}<span class="label"><Mic size="1.1em" />{title || t('w_lyrics')}</span>{/if}
    {#if enable}<div class="mid ask"><p>{t('lyricsHelp')}</p><button onclick={enable}>{t('lyricsOn')}</button></div>
    {:else}<Setup text={t('lyricsOff')} section="lyrics" {t} />{/if}
  {:else if !m?.title}
    {#if !bare}<span class="label"><Mic size="1.1em" />{title || t('w_lyrics')}</span>{/if}
    <span class="note">{t('nothingPlaying')}</span>
  {:else}
    {#if !bare}<span class="label split"><span class="who"><Mic size="1.1em" /><b>{m.title}</b>{#if m.artist}<span>· {m.artist}</span>{/if}</span>{#if m.length}<span class="time">{time(position)} / {time(m.length)}</span>{/if}</span>{/if}
    {#if timed}
      <div class="sung" aria-live="off">
        {#if can && i > 0}<button class="near" onclick={() => jump(words!.lines[i - 1].at)}>{words!.lines[i - 1].text || '♪'}</button>{:else}<p class="near">{words!.lines[i - 1]?.text ?? ''}</p>{/if}
        {#key i}<p class="now">{(i < 0 ? '' : words!.lines[i].text) || '♪'}</p>{/key}
        {#each [1, 2, 3, 4] as k (k)}{#if words!.lines[i + k]}{@const line = words!.lines[i + k]}{#if can}<button class="near" style:opacity={1 - k * .17} onclick={() => jump(line.at)}>{line.text || '♪'}</button>{:else}<p class="near" style:opacity={1 - k * .17}>{line.text || '♪'}</p>{/if}{/if}{/each}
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
  button.near.near { min-height: 0; background: none; border: 0; padding: 0; text-align: left; font: inherit; }
  .ask { min-height: 0; }
  .ask p { flex: 0 1 auto; min-height: 0; font-size: .88rem; color: var(--muted); overflow-y: auto; scrollbar-width: none; }
  .ask.ask button { background: var(--accent); color: var(--on-accent); border-color: var(--accent); font-weight: 600; flex: none; }
  .near { color: var(--muted); line-height: 1.3; flex: none; }
  .now { font-size: 1.55em; font-weight: 700; line-height: 1.18; flex: none; overflow-wrap: anywhere; animation: sing .28s ease; }
  .whole { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; white-space: pre-wrap; line-height: 1.5; font-size: 1.02rem; }
  .mid { flex: 1; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 8px; }
  .mid button { border: 1px solid var(--line); border-radius: var(--pill); background: none; color: inherit; padding: 8px 16px; font: inherit; }
  .foot { flex: none; color: var(--muted); font-size: .72rem; opacity: .8; }
  @keyframes sing { from { opacity: .3; transform: translateY(8px); } }
  @media (prefers-reduced-motion: reduce) { .now { animation: none; } }
  /* No room to read it all: the button is what matters. */
  @container cell (max-height: 8.5rem) and (max-width: 13rem) { .ask p { display: none; } }
  @container cell (max-height: 11rem) { .sung { justify-content: flex-start; } .sung .near:first-child { display: none; } }
</style>

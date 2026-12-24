<script lang="ts">
  import { untrack } from 'svelte';
  import type { Look } from '../../shared/layout.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import type { Key, T } from './i18n.ts';
  import Lyrics from './Lyrics.svelte';
  import Mixer from './Mixer.svelte';
  import Visualizer from './Visualizer.svelte';

  /** Beside the song: its words, how it looks, or how loud each app is. */
  interface Props { look?: Look; id: string; lyrics: boolean; s: Snapshot; now: number; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; enable: () => void }
  let { look, id, lyrics, s, now, t, act, enable }: Props = $props();
  const views = [['lyrics', 'playerLyrics'], ['visualizer', 'playerVisualizer'], ['volume', 'volume']] as [string, Key][];
  let view = $state(untrack(() => { try { return (localStorage[`player:${id}`] as string) || 'lyrics'; } catch { return 'lyrics'; } }));
  /** A song without words goes to the visualizer by itself; the next one with words comes back. Tapping Lyrics stays there. */
  const song = $derived(`${s.media?.title}\n${s.media?.artist}`);
  let wordless = $state(''), stay = $state('');
  const shown = $derived(view === 'lyrics' && wordless === song && stay !== song && s.levels && !s.levels.problem ? 'visualizer' : view);
  function show(v: string) { stay = song; view = v; try { localStorage[`player:${id}`] = v; } catch { /* private browsing */ } }
</script>

<div class="player">
  <div class="pills" role="tablist">{#each views as [v, key] (v)}<button role="tab" aria-selected={shown === v} onclick={() => show(v)}>{t(key)}</button>{/each}</div>
  <div class="view">
    {#if shown === 'visualizer'}<Visualizer {look} title="" {s} {t} />
    {:else if shown === 'volume'}<Mixer title="" audio={s.audio} problem={s.helperProblem ?? null} {t} {now} {act} />
    {:else}<Lyrics {look} title="" on={lyrics} {s} {now} {t} {act} {enable} bare onnone={(none) => { if (none) wordless = song; else if (wordless === song) wordless = ''; }} />{/if}
  </div>
</div>

<style>
  .player { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
  .pills { flex: none; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .pills button { flex: none; border: 0; border-radius: var(--pill); padding: 6px 16px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .88rem; }
  .pills [aria-selected='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .view { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 6px; }
</style>

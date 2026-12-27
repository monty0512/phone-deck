<script lang="ts">
  import Brush from '@tabler/icons-svelte/icons/brush';
  import Music from '@tabler/icons-svelte/icons/music';
  import Close from './Close.svelte';
  import type { Snapshot } from '../../shared/types.ts';
  import { coverColors, type Colors } from './cover.ts';
  import { coverSwipe } from './coverswipe.ts';
  import type { Key, T } from './i18n.ts';
  import Level from './Level.svelte';
  import Mixer from './Mixer.svelte';
  import Popup from './Popup.svelte';
  import Lyrics from './Lyrics.svelte';
  import Progress from './Progress.svelte';
  import Sound from './Sound.svelte';
  import Transport from './Transport.svelte';
  import Visualizer from './Visualizer.svelte';
  import LookPick from './LookPick.svelte';
  import { looksOf } from './looks.ts';
  import type { Look, Placed } from '../../shared/layout.ts';

  /** The song on the whole screen: its cover, its words and its controls, over its own colours. */
  interface Props { s: Snapshot; lyrics: boolean; now: number; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; enable: () => void; onclose: () => void }
  let { s, lyrics, now, t, act, enable, onclose }: Props = $props();
  const m = $derived(s.media);
  const src = $derived(m?.cover ? `/api/cover?v=${m.cover}` : '');
  let colors = $state<Colors | null>(null);
  // The words, the visualizer or the volume, and the style of the second: what this device last chose.
  type View = 'words' | 'sound' | 'volume';
  const views: [View, Key][] = [['words', 'playerLyrics'], ['sound', 'playerVisualizer'], ['volume', 'volume']];
  let chosen = $state<View>(views.find(([v]) => v === localStorage.getItem('musicView'))?.[0] ?? 'words'), styling = $state(false), look = $state((looksOf('visualizer').find(([x]) => x === localStorage.getItem('musicLook'))?.[0] ?? '') as Look), none = $state(false);
  const heard = $derived(!!s.levels && !s.levels.problem);
  /** A song without words shows its sound, unless someone went to see that it has none. */
  let stay = $state('');
  /** Its name and not the reading it comes in, which is another one every second. */
  const song = $derived(`${m?.title}\n${m?.artist}`);
  const shown = $derived<View>(chosen === 'words' && none && heard && stay !== song ? 'sound' : chosen);
  $effect(() => { void song; none = false; });
  const view = (to: View) => { chosen = to; stay = song; localStorage.setItem('musicView', to); };
  const pick = (x: Look) => { look = x; styling = false; localStorage.setItem('musicLook', x); };
  const vars = $derived(colors ? `--accent:${colors.accent};--on-accent:#15121a;--text:${colors.text};--muted:${colors.muted};--line:${colors.line};--card:${colors.card};--bg:${colors.card}` : undefined);
  const send = (action: string) => void act('/api/media', { action });
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && !styling) onclose(); }} />
<div class="music" role="dialog" aria-modal="true" aria-label={t('musicFull')} style={vars} style:background={colors?.bg}>
  <div class="out">{#if m && shown === 'sound' && heard}<button class="brush" aria-label={t('eqStyle')} aria-haspopup="dialog" onclick={() => (styling = true)}><Brush size="1.3em" /></button>{/if}<Close label={t('close')} onclick={onclose} /></div>
  {#if m}
    <div class="views">{#each views as [v, name] (v)}<button aria-pressed={shown === v} onclick={() => view(v)}>{t(name)}</button>{/each}</div>
    <div class="left">
      <div class="cover" role="button" tabindex="0" aria-label={t('close')} use:coverSwipe={{ next: () => send('next'), previous: () => send('previous'), tap: onclose }}>
        {#key src}{#if src}<img {src} alt="" draggable="false" onload={async (e) => (colors = await coverColors(e.currentTarget as HTMLImageElement))} onerror={() => (colors = null)} />{:else}<Music size="4rem" />{/if}{/key}
      </div>
      <div class="song"><b>{m.title || '—'}</b><span>{[m.artist, m.album].filter(Boolean).join(' · ')}</span></div>
      {#if m.length > 0}<Progress {s} {now} {t} {act} />{/if}
      <div class="row"><Transport {m} {now} {t} {act} /><span class="out-of"><Sound kind="output" audio={s.audio} {t} {act} brief /></span></div>
      {#if shown !== 'volume'}<Level {s} {now} {t} {act} />{/if}
    </div>
    <div class="right">{#if shown === 'sound'}<Visualizer title="" {look} {s} {t} bare />{:else if shown === 'volume'}<Mixer title="" audio={s.audio} problem={s.helperProblem ?? null} {t} {now} {act} />{:else}<Lyrics title="" on={lyrics} {s} {now} {t} {act} {enable} bare onnone={(x) => (none = x)} />{/if}</div>
  {:else}<p class="none">{t('nothingPlaying')}</p>{/if}
</div>
{#if styling}<Popup wide title={t('eqStyle')} closeLabel={t('close')} {vars} onclose={() => (styling = false)}><div class="styles"><LookPick w={{ type: 'visualizer', look } as Placed} {t} onpick={pick} /></div></Popup>{/if}

<style>
  .music { container: music / size; position: fixed; inset: 0; z-index: 30; background: var(--backdrop, var(--bg)); color: var(--text); --play: #15121a; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 4vw; overflow: hidden;
    padding: calc(env(safe-area-inset-top) + 16px) calc(env(safe-area-inset-right) + 24px) calc(env(safe-area-inset-bottom) + 14px) calc(env(safe-area-inset-left) + 24px); }
  .out { position: absolute; z-index: 1; top: calc(env(safe-area-inset-top) + 8px); right: calc(env(safe-area-inset-right) + 10px); display: flex; align-items: center; gap: 8px; }
  .brush { width: 44px; height: 44px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--text) 13%, transparent); color: var(--text); }
  .left { min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
  .row { flex: none; display: flex; justify-content: center; align-items: center; gap: 14px; }
  .out-of { display: none; } .out-of > :global(.device) { border: 0; background: none; color: var(--muted); }
  .left :global(.volume) { flex: none; }
  .cover { flex: 0 1 26rem; min-height: 5rem; display: grid; place-items: center; }
  .cover img { max-width: 100%; max-height: 100%; min-height: 0; height: 100%; aspect-ratio: 1; object-fit: cover; border-radius: calc(14px * var(--round)); box-shadow: 0 14px 40px rgb(0 0 0 / .45); }
  .song { flex: none; display: flex; flex-direction: column; text-align: center; min-width: 0; }
  .song b { font-size: 1.25rem; font-weight: 650; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .song span { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .right > :global(.split > .label) { display: none; }
  .right { container: cell / size; min-height: 0; display: flex; flex-direction: column; padding: 44px 0 4px; }
  /* From the middle on; with wider letters they grow to the left, never under the brush. */
  .views { position: absolute; z-index: 1; top: calc(env(safe-area-inset-top) + 10px); right: calc(env(safe-area-inset-right) + 114px); min-width: calc(51% - 114px - env(safe-area-inset-right)); display: flex; gap: 6px; }
  .views button { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-height: 38px; padding: 4px 15px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 13%, transparent); color: var(--text); font: inherit; font-size: .9rem; font-weight: 600; }
  .views [aria-pressed='true'] { background: var(--accent); color: var(--play); }
  .styles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .styles :global(.look) { height: clamp(74px, 24vh, 104px); }
  /* On a phone lying down the volume has its own place, and the cover takes that room. */
  @media (orientation: landscape) and (max-height: 480px) { .left :global(.volume) { display: none; } .out-of { display: contents; } }
  .none { grid-column: 1 / -1; place-self: center; color: var(--muted); }
  @media (orientation: portrait) { .music { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 6fr) minmax(0, 5fr); gap: 10px; } .right { padding: 0; } .cover { margin-top: 44px; } .views { left: calc(env(safe-area-inset-left) + 16px); min-width: 0; gap: 4px; } .views button { padding: 4px min(11px, 2.1vw); font-size: min(.9rem, 3.4vw); } .styles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .styles :global(.look) { height: 84px; } }
  /* Short, like beside a lesson: no cover; upright, the volume has its own place. */
  @container music (max-height: 250px) { .cover { display: none; } .left { gap: 4px; } }
  @container music (orientation: portrait) and (max-height: 560px) { .cover { display: none; } .left { gap: 6px; padding-top: 44px; } .row { gap: 0; } .left :global(.volume) { display: none; } .out-of { display: contents; } }
  @media (orientation: portrait) and (max-width: 370px) { .views { left: calc(env(safe-area-inset-left) + 8px); right: calc(env(safe-area-inset-right) + 106px); } .views button { padding: 4px 5px; font-size: min(.8rem, 3.6vw); } .out { gap: 4px; } }
</style>

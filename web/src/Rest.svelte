<script lang="ts">
  import CalendarIcon from '@tabler/icons-svelte/icons/calendar';
  import Music from '@tabler/icons-svelte/icons/music';
  import { onMount } from 'svelte';
  import type { CalendarView, Lang, Snapshot } from '../../shared/types.ts';
  import { native } from './dictation.ts';
  import { sky, type T } from './i18n.ts';
  import { nextEvents } from './meeting.ts';
  import Visualizer from './Visualizer.svelte';

  /** After a while without a touch: a large clock on black. It moves a little every minute, so nothing burns into the screen. */
  interface Props { s: Snapshot; view: CalendarView | null; lang: Lang; t: T; now: number; onclose: () => void }
  let { s, view, lang, t, now, onclose }: Props = $props();
  onMount(() => { native?.rest?.(true); return () => native?.rest?.(false); });
  const time = (ms: number) => new Date(ms).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  const date = $derived(new Date(now).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }));
  const next = $derived(nextEvents(view?.events ?? [], now).find((e) => e.start > now && e.start - now < 12 * 3600_000));
  const bars = $derived(!!s.media?.playing && !!s.levels && !s.levels.problem);
  // A slow walk through 35 places: each minute a step away from the last one.
  const minute = $derived(Math.floor(now / 60_000));
  const x = $derived(((minute * 3) % 7 - 3) * 1.1), y = $derived(((minute * 2) % 5 - 2) * 1.8);
</script>

<!-- The touch that wakes it does nothing else. -->
<div class="rest" role="button" tabindex="-1" aria-label={t('restWake')} onclick={onclose} onkeydown={onclose}>
  <div class="in" style:transform="translate({x}vw, {y}vh)">
    <b>{time(now)}</b>
    <span class="date">{date}{#if s.weather}{' · '}{Math.round(s.weather.temp)}° {sky(s.weather.code, lang).text}{/if}</span>
    <div class="more">
      {#if next}<span><CalendarIcon size="1.2em" /><em>{next.title || t('noTitle')}</em> {time(next.start)}</span>{/if}
      {#if s.media?.playing}<span class="plays">{#if bars}<span class="bars"><Visualizer title="" {s} {t} bare soft /></span>{:else}<Music size="1.2em" />{/if}<em>{s.media.title}{s.media.artist ? ` · ${s.media.artist}` : ''}</em></span>{/if}
    </div>
  </div>
</div>

<style>
  .rest { position: fixed; inset: 0; z-index: 60; background: #000; color: #e9e9ee; display: flex; align-items: center; padding: 0 9vw; animation: in .8s ease; user-select: none; -webkit-user-select: none; }
  .in { min-width: 0; max-width: 100%; display: flex; flex-direction: column; gap: 6px; transition: transform 2s ease; }
  b { font-size: min(27vw, 44vh); line-height: .95; font-weight: 500; font-variant-numeric: tabular-nums; letter-spacing: -.02em; margin-left: -.04em; white-space: nowrap; }
  .date { font-size: 1.25rem; }
  .date::first-letter { text-transform: uppercase; }
  .more { display: flex; flex-wrap: wrap; gap: 6px 26px; margin-top: 10px; color: #a0a0ab; font-size: 1.05rem; }
  .more span { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; white-space: nowrap; }
  .more { align-items: flex-end; }
  .more .plays { align-items: flex-end; }
  .more .bars { flex: none; align-items: stretch; width: 8.5rem; height: 2.6rem; margin-right: 6px; }
  .more :global(svg) { flex: none; }
  em { font-style: normal; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  @keyframes in { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .rest, .in { animation: none; transition: none; } }
</style>

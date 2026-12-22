<script lang="ts">
  import type { Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';

  /** Where the song is; dragging it goes to another moment. */
  interface Props { s: Snapshot; now: number; t: T; act: (path: string, body: object) => Promise<unknown> }
  let { s, now, t, act }: Props = $props();

  const m = $derived(s.media!);
  // Readings come every two seconds; between them the song keeps moving.
  let held = $state<{ at: number; until: number } | null>(null);
  const position = $derived(held && now < held.until ? held.at : Math.min(m.length, m.at + (m.playing ? Math.max(0, now - s.t) : 0)));
  const clock = (ms: number) => { const sec = Math.floor(ms / 1000); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
  function seek(e: Event) {
    const at = Number((e.target as HTMLInputElement).value);
    held = { at, until: Date.now() + 3000 };
    void act('/api/media', { action: 'seek', at });
  }
</script>

<div class="time">
  <input class="range" type="range" min="0" max={m.length} step="1000" value={position} disabled={!m.seek} aria-label={t('position')} onchange={seek} style:--done="{(position / m.length) * 100}%" />
  <span class="split"><span>{clock(position)}</span><span>{clock(m.length)}</span></span>
</div>

<style>
  .time { display: flex; flex-direction: column; gap: 2px; }
  .split { display: flex; justify-content: space-between; color: var(--muted); font-size: .75rem; font-variant-numeric: tabular-nums; }
</style>

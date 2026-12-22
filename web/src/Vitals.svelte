<script lang="ts">
  import type { Snapshot } from '../../shared/types.ts';
  import { percent } from './format.ts';
  import type { T } from './i18n.ts';

  /** Processor, memory and graphics in three bars. */
  interface Props { title: string; s: Snapshot; t: T }
  let { title, s, t }: Props = $props();
  const rows = $derived([
    ['CPU', s.cpu.pct], [t('vitalsMemory'), s.mem.total ? (s.mem.used / s.mem.total) * 100 : null], ...(s.gpu ? [['GPU', s.gpu.pct]] : []),
  ] as [string, number | null][]);
  const level = (p: number) => (p >= 92 ? 'var(--danger)' : p >= 80 ? 'var(--warn)' : 'var(--accent)');
</script>

{#if title}<span class="label">{title}</span>{/if}
<div class="vitals">
  {#each rows as [name, p] (name)}
    <div><span class="split"><span class="what">{name}</span><b>{p === null ? '—' : percent(p)}</b></span><span class="bar"><i style:width="{Math.min(100, p ?? 0)}%" style:background={level(p ?? 0)}></i></span></div>
  {/each}
</div>

<style>
  .vitals { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-evenly; gap: 6px; font-size: clamp(.8rem, 9cqmin, 1.15rem); font-variant-numeric: tabular-nums; }
  .vitals div { display: flex; flex-direction: column; gap: 3px; }
  .split { display: flex; justify-content: space-between; line-height: 1.2; }
  .what { color: var(--muted); }
  b { font-weight: 600; }
  .bar { display: block; }
</style>

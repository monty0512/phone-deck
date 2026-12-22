<script lang="ts">
  import type { Look } from '../../shared/layout.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import { percent } from './format.ts';
  import Gauge from './Gauge.svelte';
  import type { T } from './i18n.ts';
  import type { History } from './layout.ts';

  /** Processor, memory and graphics: three bars, or any other chart side by side. */
  interface Props { title: string; s: Snapshot; look: Look; history: History; t: T }
  let { title, s, look, history, t }: Props = $props();
  const rows = $derived([
    ['CPU', s.cpu.pct, history.cpu], [t('vitalsMemory'), s.mem.total ? (s.mem.used / s.mem.total) * 100 : null, history.mem], ...(s.gpu ? [['GPU', s.gpu.pct, history.gpu]] : []),
  ] as [string, number | null, number[]][]);
  const level = (p: number) => (p >= 92 ? 'var(--danger)' : p >= 80 ? 'var(--warn)' : 'var(--accent)');
</script>

{#if title}<span class="label">{title}</span>{/if}
{#if look}
  <div class="several">
    {#each rows as [name, p, values] (name)}<div><span class="label">{name}</span>{#if p === null}<span class="value">—</span>{:else}<Gauge {p} {look} {values} />{/if}</div>{/each}
  </div>
{:else}
  <div class="vitals">
    {#each rows as [name, p] (name)}
      <div><span class="split"><span class="what">{name}</span><b>{p === null ? '—' : percent(p)}</b></span><span class="bar"><i style:width="{Math.min(100, p ?? 0)}%" style:background={level(p ?? 0)}></i></span></div>
    {/each}
  </div>
{/if}

<style>
  .vitals { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-evenly; gap: 6px; font-size: clamp(.8rem, 9cqmin, 1.15rem); font-variant-numeric: tabular-nums; }
  .vitals div { display: flex; flex-direction: column; gap: 3px; }
  .split { display: flex; justify-content: space-between; line-height: 1.2; }
  .what { color: var(--muted); }
  b { font-weight: 600; }
  .bar { display: block; }
</style>

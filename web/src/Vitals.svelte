<script lang="ts">
  import type { Look } from '../../shared/layout.ts';
  import type { Lang, Snapshot } from '../../shared/types.ts';
  import { percent, rate } from './format.ts';
  import Gauge from './Gauge.svelte';
  import type { T } from './i18n.ts';
  import type { History } from './layout.ts';

  /** Processor, memory and graphics: three bars, or any other chart side by side. Beside the game, which tells the first and the last, the disk and the network. */
  interface Props { title: string; s: Snapshot; look: Look; history: History; t: T; lang: Lang; beside?: boolean }
  let { title, s, look, history, t, lang, beside = false }: Props = $props();
  const memory = $derived([t('vitalsMemory'), s.mem.total ? (s.mem.used / s.mem.total) * 100 : null, history.mem] as [string, number | null, number[]]);
  const disk = $derived(s.disks[0]);
  const rows = $derived(beside
    ? [memory, ...(disk?.total ? [[`${t('disk')} ${disk.name.replace(/:?\\?$/, '')}`, (disk.used / disk.total) * 100, []] as [string, number, number[]]] : [])]
    : [['CPU', s.cpu.pct, history.cpu] as [string, number, number[]], memory, ...(s.gpu ? [['GPU', s.gpu.pct, history.gpu] as [string, number | null, number[]]] : [])]);
  const net = $derived(beside && s.net ? { said: `↓ ${rate(s.net.down, lang)}`, share: Math.min(100, (s.net.down / Math.max(1e6, s.net.down, ...history.down)) * 100) } : null);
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
    {#if net}<div><span class="split"><span class="what">{t('network')}</span><b>{net.said}</b></span><span class="bar"><i style:width="{net.share}%" style:background="var(--accent)"></i></span></div>{/if}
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

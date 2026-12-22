<script lang="ts">
  import type { Look } from '../../shared/layout.ts';
  import Cells from './Cells.svelte';
  import { percent } from './format.ts';
  import Spark from './Spark.svelte';

  /** One percentage, drawn the way that was chosen. `values` is its past, from 0 to 100; `xs`, where each goes if they are not one a second. */
  interface Props { p: number; look: Look; values?: number[] | null; xs?: number[]; color?: string }
  let { p, look, values = null, xs, color }: Props = $props();
  const full = $derived(Math.max(0, Math.min(100, p)));
  const ink = $derived(color ?? (p >= 92 ? 'var(--danger)' : p >= 80 ? 'var(--warn)' : 'var(--accent)'));
  const length = 2 * Math.PI * 42;
  // Two seconds in each square, so a minute fits.
  const pairs = $derived((values ?? []).reduceRight<number[]>((l, v, i, all) => ((all.length - i) % 2 ? [v, ...l] : [(l[0] + v) / 2, ...l.slice(1)]), []));
</script>

{#snippet ring()}
  <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="track" /><circle cx="50" cy="50" r="42" class="done" style:stroke={ink} stroke-dasharray="{(full / 100) * length} {length}" /></svg>
  <span class="value">{percent(p)}</span>
{/snippet}

{#if look === 'ring'}<div class="ring">{@render ring()}</div>
{:else if look === 'ringLine'}
  <div class="ringline"><div class="ring small">{@render ring()}</div>{#if values}<Spark series={[{ values, color: ink }]} max={100} {xs} />{/if}</div>
{:else if look === 'number'}<span class="value huge">{percent(p)}</span>
{:else}
  <span class="value">{percent(p)}</span>
  {#if look === 'area' && values}<div class="area"><Spark series={[{ values, color: ink }]} max={100} fill {xs} /></div>
  {:else if look === 'line' && values}<Spark series={[{ values, color: ink }]} max={100} {xs} />
  {:else if look === 'map' && values}<Cells values={pairs} max={100} color={ink} />
  {:else if look === 'heat'}<div class="heat"><i style:width="{100 - full}%"></i></div>
  {:else}<div class="bar"><i style:width="{full}%" style:background={ink}></i></div>{/if}
{/if}

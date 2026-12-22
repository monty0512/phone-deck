<script lang="ts">
  /**
   * `max` fixes the scale (100 for percentages); without it the tallest point sets it. Readings fill from the right, a minute of them across.
   * `fit` is for prices: the line spans the whole width and the height goes from its lowest point to its highest.
   * `xs` says where each reading goes, from 0 to 1.
   */
  let { series, max, fill = false, fit = false, xs }: { series: { values: number[]; color: string }[]; max?: number; fill?: boolean; fit?: boolean; xs?: number[] } = $props();
  const all = $derived(series.flatMap((s) => s.values));
  const top = $derived(fit ? Math.max(...all) : max ?? Math.max(1, ...all) * 1.1);
  const bottom = $derived(fit ? Math.min(...all) : 0);
  const x = (i: number, n: number) => (xs ? (xs[i] ?? 1) * 100 : fit ? (i / Math.max(1, n - 1)) * 100 : ((60 - n + i) / 59) * 100);
  const y = (v: number) => 38 - ((Math.min(v, top) - bottom) / (top - bottom || 1)) * 36;
  const points = (v: number[]) => v.map((n, i) => `${x(i, v.length).toFixed(2)},${y(n).toFixed(2)}`).join(' ');
</script>

<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
  {#each series as s}
    {#if fill && s.values.length > 1}<polygon points="{x(0, s.values.length).toFixed(2)},40 {points(s.values)} {x(s.values.length - 1, s.values.length).toFixed(2)},40" fill={s.color} opacity=".22" />{/if}
    <polyline points={points(s.values)} fill="none" stroke={s.color} stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
  {/each}
</svg>

<style>
  svg { width: 100%; flex: 1 1 0; min-height: 2rem; display: block; }
</style>

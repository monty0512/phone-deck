<script lang="ts">
  /** One square for each reading, stronger the higher it was. The latest is the last one. */
  let { values, max, color, count = 30, columns = 10 }: { values: number[]; max: number; color: string; count?: number; columns?: number } = $props();
  // The past still to come leaves its squares empty.
  const cells = $derived([...Array<number | null>(Math.max(0, count - values.length)).fill(null), ...values.slice(-count)]);
</script>

<div class="cells" aria-hidden="true" style:grid-template-columns="repeat({columns}, minmax(0, 1fr))">
  {#each cells as v}<i style:background={v ? color : 'var(--line)'} style:opacity={v ? 0.18 + 0.82 * Math.min(1, v / (max || 1)) : 0.6}></i>{/each}
</div>

<style>
  .cells { flex: 1 1 0; min-height: 1.6rem; display: grid; grid-auto-rows: minmax(0, 1fr); gap: 3px; }
  i { border-radius: 3px; transition: opacity .5s; }
</style>

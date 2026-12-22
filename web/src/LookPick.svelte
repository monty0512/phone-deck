<script lang="ts">
  import type { Look, Placed } from '../../shared/layout.ts';
  import type { T } from './i18n.ts';
  import { isChart, lookOf, looksOf } from './looks.ts';

  /** The charts a widget can use, each drawn, in one row. */
  let { w, t, onpick }: { w: Placed; t: T; onpick: (look: Look) => void } = $props();
  const now = $derived(lookOf(w.type, w.look));
  const wave = '4,28 16,20 28,24 40,11 52,17 64,8 76,18 88,12';
  const squares = [2, 4, 3, 6, 5, 8, 6, 9, 4, 7, 3, 5, 8, 6, 4, 2, 5, 7, 9, 6, 3];
</script>

{#each looksOf(w.type) as [look, name] (look)}
  <button type="button" class="look" class:drawn={isChart(w.type)} aria-pressed={now === look} onclick={() => onpick(look)}>
    {#if isChart(w.type)}
      <svg viewBox="0 0 92 36" aria-hidden="true">
        {#if name === 'look_bar'}<rect class="off" x="8" y="14" width="76" height="8" rx="4" /><rect class="fill" x="8" y="14" width="40" height="8" rx="4" />
        {:else if name === 'look_ring'}<circle class="off line" cx="46" cy="18" r="14" /><circle class="line" cx="46" cy="18" r="14" stroke-dasharray="50 90" transform="rotate(-90 46 18)" />
        {:else if name === 'look_ringLine'}<circle class="off line" cx="20" cy="18" r="13" /><circle class="line" cx="20" cy="18" r="13" stroke-dasharray="46 90" transform="rotate(-90 20 18)" /><polyline class="line thin" points="44,26 54,17 64,22 75,9 87,15" />
        {:else if name === 'look_line'}<polyline class="line thin" points={wave} />
        {:else if name === 'look_area'}<polygon class="fill soft" points="4,36 {wave} 88,36" /><polyline class="line thin" points={wave} />
        {:else if name === 'look_number'}<text x="46" y="28" text-anchor="middle">42</text>
        {:else if name === 'look_heat'}<rect x="8" y="13" width="26" height="10" rx="3" fill="#3ecf8e" /><rect x="33" y="13" width="26" height="10" fill="#f5b942" /><rect class="off" x="58" y="13" width="26" height="10" rx="3" />
        {:else if name === 'look_bars'}{#each [14, 22, 10, 28, 18, 32, 24] as h, i}<rect class="fill" x={6 + i * 12} y={34 - h} width="8" height={h} rx="2" />{/each}
        {:else}{#each squares as v, i}<rect class="fill" x={5 + (i % 7) * 12} y={1 + Math.floor(i / 7) * 12} width="10" height="10" rx="2" opacity={v / 10} />{/each}{/if}
      </svg>
    {/if}
    <span>{t(name)}</span>
  </button>
{/each}

<style>
  .look { flex: none; min-height: 42px; border: 0; border-radius: 999px; padding: 6px 18px; font: inherit; font-weight: 600; white-space: nowrap; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .drawn { display: flex; flex-direction: column; align-items: center; gap: 3px; border-radius: 14px; padding: 6px 10px; min-width: 5.4rem; font-size: .8rem; font-weight: 500; }
  .look[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  .drawn[aria-pressed='true'] { outline: 2px solid var(--accent); outline-offset: -2px; }
  svg { width: 62px; height: 24px; display: block; }
  .line { fill: none; stroke: var(--accent); stroke-width: 5; stroke-linecap: round; }
  .thin { stroke-width: 3.5; stroke-linejoin: round; }
  .fill { fill: var(--accent); }
  .soft { opacity: .3; }
  rect.off { fill: var(--line); }
  circle.off { stroke: var(--line); }
  text { fill: currentColor; font-size: 30px; font-weight: 650; }
</style>

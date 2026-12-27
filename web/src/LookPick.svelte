<script lang="ts">
  import type { Look, Placed } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import { isChart, lookOf, looksOf, restyled, tips } from './looks.ts';

  /** The forms a widget can have, large: the charts drawn, and those that are more than a chart as the widget itself. */
  let { w, t, onpick, live, now: clock = 0, shape = undefined, rowed = false }: { w: Placed; t: T; onpick: (look: Look) => void; live?: Live; now?: number; shape?: Shape; /** One under another, each with what it is like. */ rowed?: boolean } = $props();
  let boxW = $state<number[]>([]), boxH = $state<number[]>([]);
  /** Of a size where they are told apart. */
  const big = $derived(w.type === 'media' || w.type === 'games' || w.type === 'game'), cols = $derived(big ? 7 : 4), rows = $derived(w.type === 'calendar' || big ? 4 : 2), width = $derived(cols * 104 - 12), height = $derived(rows * 78 - 12), scale = $derived(Math.min((boxW[0] ?? 0) / width, (boxH[0] ?? 0) / height));
  const now = $derived(lookOf(w.type, w.look));
  const wave = '4,28 16,20 28,24 40,11 52,17 64,8 76,18 88,12';
  const squares = [2, 4, 3, 6, 5, 8, 6, 9, 4, 7, 3, 5, 8, 6, 4, 2, 5, 7, 9, 6, 3];
</script>

{#each looksOf(w.type) as [look, name], i (look)}
  <button type="button" class="look" class:rowed data-look={look || 'usual'} aria-pressed={now === look} onclick={() => onpick(look)}>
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
        {:else if name === 'eqClassic'}{#each [3, 4, 2, 4, 3, 1] as n, i}{#each { length: n } as _, k}<rect x={8 + i * 13} y={28 - k * 8} width="10" height="6" fill={k > 2 ? '#ff4d4d' : k > 1 ? '#ffd60a' : '#3ddc84'} />{/each}{/each}
        {:else if name === 'eqColumns'}{#each [30, 20, 26, 14, 22, 10] as h, i}<rect class="fill" x={9 + i * 13} y={34 - h} width="8" height={h} rx="4" />{/each}
        {:else if name === 'eqMirror'}{#each [8, 16, 24, 32, 24, 16, 8] as h, i}<rect class="fill" x={5 + i * 12} y={18 - h / 2} width="7" height={h} rx="3.5" />{/each}
        {:else if name === 'eqWave'}<path class="line thin" d="M4 18C14 2 20 2 28 18S44 34 52 18 68 4 88 18" /><path class="line thin soft" d="M4 18C14 34 20 34 28 18S44 2 52 18 68 32 88 18" />
        {:else if name === 'eqFilled'}<path class="fill soft" d="M4 34V22C16 4 24 6 34 16S52 26 62 12 80 14 88 24V34Z" /><path class="line thin" d="M4 22C16 4 24 6 34 16S52 26 62 12 80 14 88 24" />
        {:else if name === 'eqRound' || name === 'eqCover'}{#each { length: 14 } as _, i}<rect class="fill" x="44.5" y={i % 3 ? 2 : 0} width="3" height={i % 3 ? 6 : 8} rx="1.5" transform="rotate({i * 360 / 14} 46 18)" />{/each}<circle class="fill" class:soft={name === 'eqRound'} cx="46" cy="18" r={name === 'eqRound' ? 4 : 8} />
        {:else if name === 'eqDots'}{#each [3, 2, 3, 1, 2, 3, 1] as n, i}{#each { length: 3 } as _, k}<circle class={k < n ? 'fill' : 'faint'} cx={10 + i * 12} cy={30 - k * 12} r="4" />{/each}{/each}
        {:else}{#each squares as v, i}<rect class="fill" x={5 + (i % 7) * 12} y={1 + Math.floor(i / 7) * 12} width="10" height="10" rx="2" opacity={v / 10} />{/each}{/if}
      </svg>
    {:else}<span class="shot" bind:clientWidth={boxW[i]} bind:clientHeight={boxH[i]}>{#if scale > 0}<span class="fit" style="width:{width * scale}px;height:{height * scale}px"><span class="screen" style="width:{width}px;height:{height}px;transform:scale({scale})" inert>
      <span class="grid split"><span class="cell" data-type={w.type}><Cell w={{ ...restyled(w, look), id: `f-${look}`, w: cols, h: rows, narrow: 0, at: undefined, up: undefined }} shape={shape!} live={live!} {t} now={clock} armed="" sure={() => false} act={async () => null} say={() => {}} onkill={() => {}} /></span></span>
    </span></span>{/if}</span>{/if}
    <span class="word">{t(name)}{#if rowed && tips[name]}<small>{t(tips[name]!)}</small>{/if}</span>
  </button>
{/each}

<style>
  .look { min-width: 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 7px 8px 6px; border: 2px solid transparent; border-radius: calc(14px * var(--round)); font: inherit; color: var(--text); background: color-mix(in srgb, var(--text) 9%, var(--card)); }
  .look:not(:focus-visible) { outline: 0; }
  .look[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 20%, var(--card)); }
  .rowed { flex-direction: row; justify-content: flex-start; gap: 12px; padding: 6px 12px 6px 7px; text-align: left; }
  .rowed > .shot, .rowed > svg { flex: 0 0 54%; height: 100%; }
  .word small { display: block; margin-top: 2px; color: var(--muted); font-size: .8rem; font-weight: 400; }
  .rowed .word { flex: 1; min-width: 0; font-size: .96rem; }
  .word { flex: none; font-size: .88rem; line-height: 1.2; }
  [aria-pressed='true'] .word { font-weight: 600; }
  svg { flex: 1 1 0; min-height: 0; width: 100%; max-height: 92px; display: block; }
  .shot { flex: 1 1 0; min-height: 0; width: 100%; display: grid; place-items: center; }
  .fit { position: relative; display: block; }
  .screen { position: absolute; left: 0; top: 0; display: flex; transform-origin: 0 0; pointer-events: none; text-align: left; }
  .screen .grid.grid { flex: 1; min-width: 0; padding: 0; overflow: visible; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .screen .cell.cell { min-height: 0; min-width: 0; animation: none; container: cell / size; background-color: color-mix(in srgb, var(--text) 7%, var(--card)); }
  .line { fill: none; stroke: var(--accent); stroke-width: 5; stroke-linecap: round; }
  .thin { stroke-width: 3.5; stroke-linejoin: round; }
  .fill { fill: var(--accent); }
  .soft { opacity: .3; }
  .faint { fill: var(--line); }
  rect.off { fill: var(--line); }
  circle.off { stroke: var(--line); }
  text { fill: currentColor; font-size: 30px; font-weight: 650; }
</style>

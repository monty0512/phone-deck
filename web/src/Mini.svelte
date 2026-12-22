<script lang="ts">
  import type { Page } from '../../shared/layout.ts';
  import { isUpright, type Shape } from './layout.ts';
  import { ofWidget } from './pageicons.ts';
  import { fillScreen, screensOf } from './screens.ts';

  /** A page drawn small with the colours of a theme: '' keeps those of the panel. `vars` are those of a theme someone made. */
  interface Props { page: Page; shape: Shape; theme?: string; vars?: string }
  let { page, shape, theme = '', vars = '' }: Props = $props();
  const first = $derived.by(() => {
    const spots = screensOf(page[shape.form], shape, shape.form === 'phone' ? (isUpright(shape) ? 5 : 2) : 60)[0] ?? [];
    return fillScreen(spots, shape.columns);
  });
</script>

<span class="mini" data-theme={theme || undefined} style="{vars};grid-template-columns:repeat({shape.columns},minmax(0,1fr));grid-template-rows:repeat({first.rows},minmax(0,1fr))" aria-hidden="true">
  {#each first.spots as s, i (s.w.id)}
    {@const Icon = ofWidget[s.w.stack?.[0]?.type ?? s.w.type]}
    <i style:grid-column="{s.col} / span {s.cols}" style:grid-row="{s.row} / span {s.rows}"><Icon size="1.1em" /><u class:strong={i === 0}></u><u class="short"></u></i>
  {/each}
</span>

<style>
  .mini { display: grid; gap: 4px; padding: 6px; border-radius: 10px; background: var(--backdrop, var(--bg)); color: var(--text); font-size: .8rem; min-height: 0; overflow: hidden; }
  i { min-width: 0; min-height: 0; overflow: hidden; border-radius: 6px; background: var(--glass, var(--card)); border: 1px solid var(--line); padding: 4px 5px; display: flex; flex-direction: column; justify-content: flex-end; gap: 3px; }
  i > :global(svg) { color: var(--accent); margin-bottom: auto; flex: none; }
  u { height: 3px; border-radius: 2px; background: var(--muted); width: 80%; flex: none; }
  u.strong { background: var(--accent); }
  u.short { width: 45%; opacity: .6; }
</style>

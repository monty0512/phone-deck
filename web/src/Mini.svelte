<script lang="ts">
  import type { Page } from '../../shared/layout.ts';
  import { fitPage } from './cells.ts';
  import { rowsOf, type Shape } from './layout.ts';
  import type { T } from './i18n.ts';
  import { widgetName } from './library.ts';
  import { ofWidget } from './pageicons.ts';
  import { drawn } from './screens.ts';

  const sings = ['player', 'media', 'now'];

  /** A page drawn small with the colours of a theme: '' keeps those of the panel. `vars` are those of a theme someone made. */
  interface Props { page: Page; shape: Shape; theme?: string; vars?: string; /** Writes what each widget is. */ t?: T; /** The cover of what plays, for the widgets that show it. */ cover?: string }
  let { page, shape, theme = '', vars = '', t, cover = '' }: Props = $props();
  const first = $derived.by(() => {
    // One that comes from another screen, like a copy or a ready-made design, is seen as it would be here.
    const p = shape.cells ? fitPage(page, shape.form, shape.cells) : page;
    return drawn(p[shape.form], shape, rowsOf(shape))[0] ?? { spots: [], rows: 1 };
  });
</script>

<span class="mini" data-theme={theme || undefined} style="{vars};grid-template-columns:repeat({shape.columns},minmax(0,1fr));grid-template-rows:repeat({first.rows},minmax(0,1fr))" aria-hidden="true">
  {#each first.spots as s, i (s.w.id)}
    {@const type = s.w.stack?.[0]?.type ?? s.w.type}
    {@const Icon = ofWidget[type]}
    <i class:named={t} class:art={cover && sings.includes(type)} style:background={t && s.w.background ? s.w.background : undefined} style:background-image={cover && sings.includes(type) ? `linear-gradient(rgb(0 0 0 / .45), rgb(0 0 0 / .45)), url(${cover})` : undefined} style:grid-column="{s.col} / span {s.cols}" style:grid-row="{s.row} / span {s.rows}"><Icon size="1.1em" />{#if t}<em>{s.w.title || widgetName(type, t)}</em>{:else}<u class:strong={i === 0}></u><u class="short"></u>{/if}</i>
  {/each}
</span>

<style>
  .mini { display: grid; gap: 4px; padding: 6px; border-radius: calc(10px * var(--round)); background: var(--backdrop, var(--bg)); color: var(--text); font-size: .8rem; min-height: 0; overflow: hidden; }
  i { min-width: 0; min-height: 0; overflow: hidden; border-radius: calc(6px * var(--round)); background: var(--glass, var(--card)); border: 1px solid var(--line); padding: 4px 5px; display: flex; flex-direction: column; justify-content: flex-end; gap: 3px; }
  i > :global(svg) { color: var(--accent); margin-bottom: auto; flex: none; }
  .named { text-align: left; padding: 5px 6px; gap: 2px; justify-content: flex-start; }
  .named > :global(svg) { margin: 0; }
  .art { color: #fff; background-size: cover; background-position: center; }
  .art > :global(svg) { color: #fff; }
  em { font-style: normal; font-size: .66rem; line-height: 1.15; overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  u { height: 3px; border-radius: 2px; background: var(--muted); width: 80%; flex: none; }
  u.strong { background: var(--accent); }
  u.short { width: 45%; opacity: .6; }
</style>

<script lang="ts">
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Sort from '@tabler/icons-svelte/icons/arrows-sort';
  import type { Page } from '../../shared/layout.ts';
  import type { T } from './i18n.ts';
  import { isUpright, pageName, type Shape } from './layout.ts';
  import { pageIcon } from './pageicons.ts';
  import Popup from './Popup.svelte';
  import { fillScreen, screensOf } from './screens.ts';
  import { sortable } from './sortable.ts';

  /** Every page at a glance, drawn small as it is laid out here; tapping one goes to it. Pages are put in order here too. */
  interface Props {
    pages: Page[]; shape: Shape; rows: number; current: string; arranging: boolean; t: T;
    pick: (index: number) => void; move: (from: string, to: string) => void; arrange: () => void; done: () => void; onclose: () => void; setup: () => void;
  }
  let { pages, shape, rows, current, arranging, t, pick, move, arrange, done, onclose, setup }: Props = $props();

  function mini(p: Page) {
    // A tablet page scrolls or shrinks instead of being split: all of it is drawn.
    const all = screensOf(p[shape.form], shape, shape.form === 'phone' ? rows : 60);
    const first = all[0] ?? [];
    return { ...(shape.form === 'tablet' || isUpright(shape) ? fillScreen(first, shape.columns) : { spots: first, rows }), of: all.length };
  }
</script>

<Popup wide title={t('allPages')} closeLabel={t('close')} {onclose}>
  {#snippet tools()}
    {#if !arranging}<button class="sort" onclick={setup}><Gear size="1.1em" />{t('customize')}</button>{/if}
    <button class="sort" class:on={arranging} onclick={arranging ? done : arrange}>{#if !arranging}<Sort size="1.1em" />{/if}{t(arranging ? 'done' : 'sortPages')}</button>
  {/snippet}
  {#if arranging}<p>{t('sortHint')}</p>{/if}
  <div class="pages" class:arranging class:upright={isUpright(shape)} use:sortable={{ move, touch: true, off: !arranging }}>
    {#each pages as p, i (p.id)}
      {@const m = mini(p)}
      {@const Icon = pageIcon(p, shape.form)}
      <button class="page" data-sort={p.id} aria-current={p.id === current ? 'page' : undefined} onclick={() => { if (!arranging) pick(i); }}>
        {#if !arranging}
          <span class="mini" aria-hidden="true" style:grid-template-columns="repeat({shape.columns}, minmax(0, 1fr))" style:grid-template-rows="repeat({m.rows}, minmax(0, 1fr))">
            {#each m.spots as s (s.w.id)}<i style:grid-column="{s.col} / span {s.cols}" style:grid-row="{s.row} / span {s.rows}" style:background={s.w.background || undefined}></i>{/each}
          </span>
        {/if}
        <span class="who"><Icon size="1.15em" /><span class="text">{pageName(p, t)}</span>{#if m.of > 1 && !arranging}<small>{m.of}</small>{/if}</span>
      </button>
    {/each}
  </div>
</Popup>

<style>
  p { margin: 0; color: var(--muted); font-size: .85rem; }
  .sort { display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 6px 14px; border: 1px solid var(--line); border-radius: 999px; background: none; color: var(--text); font: inherit; font-size: .85rem; }
  .sort.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 600; }
  .pages { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .pages.upright { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .page { display: flex; flex-direction: column; gap: 8px; padding: 8px; border: 1px solid var(--line); border-radius: 14px; background: var(--bg); color: var(--text); font: inherit; min-height: 48px; justify-content: center; }
  .page[aria-current] { border-color: var(--accent); }
  .page[aria-current] .who { color: var(--accent); }
  .mini { display: grid; gap: 3px; height: 5rem; }
  .upright .mini { height: 7rem; }
  .mini i { border-radius: 4px; background: color-mix(in srgb, var(--text) 20%, var(--card)); }
  .who { display: flex; align-items: center; gap: 6px; font-size: .85rem; min-width: 0; }
  .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { margin-left: auto; color: var(--muted); }
  .arranging .page { touch-action: none; border-style: dashed; user-select: none; -webkit-user-select: none; }
  .pages :global(.held) { border-color: var(--accent); color: var(--accent); }
</style>

<script lang="ts">
  import Bug from '@tabler/icons-svelte/icons/message-report';
  import Pencil from '@tabler/icons-svelte/icons/layout-dashboard';
  import Grid from '@tabler/icons-svelte/icons/layout-grid-add';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Wand from '@tabler/icons-svelte/icons/wand';
  import Back from '@tabler/icons-svelte/icons/history';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Pages from '@tabler/icons-svelte/icons/stack-2';
  import type { Settings } from '../../shared/types.ts';
  import { configure, type Tool } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import { themeName } from './themes.ts';

  /** Everything that can be changed from the phone itself. */
  interface Props { settings: Settings; pages: number; /** Without a PC. */ alone?: boolean; t: T }
  let { settings, pages, alone = false, t }: Props = $props();
  const cards = $derived([
    ['themes', 'themes', Palette, themeName(settings, t)], ['pages', 'pagesTitle', Pages, t('pagesCount', { n: String(pages) })],
    ['buttons', 'buttons', Grid, t('configButtons')], ...(alone ? [['designs', 'aloneDesigns', Wand, t('aloneDesignsHelp')]] : []), ['settings', 'general', Gear, t('configSettings')], ...(alone ? [['before', 'aloneBack', Back, t('aloneBackHelp')]] : []),
  ] as [Tool, Key, typeof Gear, string][]);
</script>

<div class="box">
  <div class="config" class:alone>
    <button class="big" onclick={() => configure('editor')}><Pencil size="2.4em" /><b>{t('editorTitle')}</b><span>{t('editorHelp')}</span></button>
    {#each cards as [tool, key, Icon, what] (tool)}<button onclick={() => configure(tool)}><Icon size="1.7em" /><b>{t(key)}</b><span>{what}</span></button>{/each}
    {#if !alone}<button class="slim" onclick={() => configure('report')}><Bug size="1.25em" /><b>{t('reportTitle')}</b></button>{/if}
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; container: config / size; display: flex; }
  .config { flex: 1; min-height: 0; display: grid; grid-template-columns: 1.35fr 1fr 1fr; grid-template-rows: repeat(2, minmax(0, 1fr)) 44px; gap: 10px; }
  .alone { grid-template-columns: 1.35fr 1fr 1fr 1fr; grid-template-rows: repeat(2, minmax(0, 1fr)); }
  button { min-width: 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-end; gap: 3px; padding: 12px 14px; border: 1px solid var(--line); border-radius: calc(var(--radius) * .9);
    background: color-mix(in srgb, var(--text) 6%, transparent); color: var(--text); font: inherit; text-align: left; }
  button > :global(svg) { color: var(--accent); margin-bottom: auto; flex: none; }
  b { font-weight: 650; font-size: 1.02rem; }
  span { color: var(--muted); font-size: .82rem; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .slim { grid-column: 1 / -1; flex-direction: row; align-items: center; justify-content: center; gap: 8px; padding: 0 14px; }
  .slim > :global(svg) { margin: 0; color: var(--muted); }
  .slim b { font-weight: 550; font-size: .9rem; }
  .big { grid-row: span 2; background: var(--accent); border-color: var(--accent); color: var(--on-accent); padding: 16px 18px; }
  .big > :global(svg), .big span { color: inherit; }
  .big b { font-size: 1.35rem; }
  .big span { font-size: .92rem; -webkit-line-clamp: 4; line-clamp: 4; }
  @container config (max-height: 17rem) { button:not(.big) span { display: none; } }
  /* One row tall: the same doors side by side, sliding. */
  @container config (max-height: 9rem) {
    .config.config { display: flex; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; }
    .config button { flex: 0 0 8.5rem; scroll-snap-align: start; padding: 10px 12px; flex-direction: column; align-items: flex-start; justify-content: flex-end; }
    .config span { display: none; } .big b, b { font-size: .95rem; }
    .config .slim > :global(svg) { margin-bottom: auto; color: var(--accent); }
  }
  /* Narrow: the sign beside its name, and in one column all of them down a list. */
  @container config (max-width: 30rem) and (min-height: 9.01rem) {
    button { flex-direction: row; align-items: center; justify-content: flex-start; gap: 10px; padding: 8px 12px; }
    button > :global(svg) { margin: 0; } button span { display: none; } .big b { font-size: 1.15rem; }
  }
  @container config (max-width: 13rem) and (min-height: 9.01rem) { .config.config { display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: none; gap: 8px; } .config button { flex: 0 0 auto; min-height: 48px; } .config b, .big b { font-size: .92rem; } }
  @container config (max-width: 30rem) { .config { grid-template-columns: 1fr 1fr; grid-template-rows: minmax(0, 1.3fr) repeat(2, minmax(0, 1fr)) 44px; } .big { grid-row: auto; grid-column: span 2; }
    .alone { grid-template-rows: minmax(0, 1.3fr) repeat(3, minmax(0, 1fr)); } }
  /* Not tall enough for everything: what is used least goes. */
  @container config (min-height: 9.01rem) and (max-height: 14rem) {
    .config .slim, .config span { display: none; }
    .config button:not(.big) > :global(svg) { margin: 0; }
    .config button:not(.big) { padding: 6px 12px; flex-direction: row; align-items: center; justify-content: flex-start; gap: 8px; } .config b { font-size: .95rem; }
    .config:not(.alone) { grid-template-rows: repeat(2, minmax(0, 1fr)); }
  }
  @container config (min-height: 9.01rem) and (max-height: 14rem) and (max-width: 30rem) { .config:not(.alone) { grid-template-rows: repeat(3, minmax(0, 1fr)); } .config button > :global(svg) { width: 1.4em; height: 1.4em; } }
</style>

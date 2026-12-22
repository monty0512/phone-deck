<script lang="ts">
  import Pencil from '@tabler/icons-svelte/icons/layout-dashboard';
  import Grid from '@tabler/icons-svelte/icons/layout-grid-add';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Pages from '@tabler/icons-svelte/icons/stack-2';
  import type { Settings } from '../../shared/types.ts';
  import { configure, type Tool } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import { themeName } from './themes.ts';

  /** Everything that can be changed from the phone itself. */
  interface Props { settings: Settings; pages: number; t: T }
  let { settings, pages, t }: Props = $props();
  const cards = $derived([
    ['themes', 'themes', Palette, themeName(settings, t)], ['pages', 'pagesTitle', Pages, t('pagesCount', { n: String(pages) })],
    ['buttons', 'buttons', Grid, t('configButtons')], ['settings', 'settings', Gear, t('configSettings')],
  ] as [Tool, Key, typeof Gear, string][]);
</script>

<div class="box">
  <div class="config">
    <button class="big" onclick={() => configure('editor')}><Pencil size="2.4em" /><b>{t('editorTitle')}</b><span>{t('editorHelp')}</span></button>
    {#each cards as [tool, key, Icon, what] (tool)}<button onclick={() => configure(tool)}><Icon size="1.7em" /><b>{t(key)}</b><span>{what}</span></button>{/each}
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; container: config / size; display: flex; }
  .config { flex: 1; min-height: 0; display: grid; grid-template-columns: 1.35fr 1fr 1fr; grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 10px; }
  button { min-width: 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-end; gap: 3px; padding: 12px 14px; border: 1px solid var(--line); border-radius: calc(var(--radius) * .9);
    background: color-mix(in srgb, var(--text) 6%, transparent); color: var(--text); font: inherit; text-align: left; }
  button > :global(svg) { color: var(--accent); margin-bottom: auto; flex: none; }
  b { font-weight: 650; font-size: 1.02rem; }
  span { color: var(--muted); font-size: .82rem; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .big { grid-row: span 2; background: var(--accent); border-color: var(--accent); color: var(--on-accent); padding: 16px 18px; }
  .big > :global(svg), .big span { color: inherit; }
  .big b { font-size: 1.35rem; }
  .big span { font-size: .92rem; -webkit-line-clamp: 4; line-clamp: 4; }
  @container config (max-width: 30rem) { .config { grid-template-columns: 1fr 1fr; grid-template-rows: 1.3fr 1fr 1fr; } .big { grid-row: auto; grid-column: span 2; } }
</style>

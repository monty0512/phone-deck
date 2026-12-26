<script lang="ts">
  import Bug from '@tabler/icons-svelte/icons/message-report';
  import Book from '@tabler/icons-svelte/icons/book-2';
  import Pencil from '@tabler/icons-svelte/icons/layout-dashboard';
  import Grid from '@tabler/icons-svelte/icons/layout-grid-add';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Pages from '@tabler/icons-svelte/icons/stack-2';
  import { configure } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import { pcs } from './pcs.svelte.ts';
  import Popup from './Popup.svelte';

  /** The settings, from the window of the computers or that of the sections: what can be changed in the panel and, in the app, what this phone does. */
  interface Props { t: T; onclose: () => void; onback?: () => void }
  let { t, onclose, onback }: Props = $props();
  const doors: [string, Key, typeof Gear, () => void][] = [
    ['editor', 'editorTitle', Pencil, () => configure('editor')], ['themes', 'themes', Palette, () => configure('themes')], ['pages', 'pagesTitle', Pages, () => configure('pages')], ['buttons', 'buttons', Grid, () => configure('buttons')],
    ['settings', 'general', Gear, () => configure('settings')], ['guide', 'tutorial', Book, () => { onclose(); dispatchEvent(new Event('phonedeck-guide')); }], ['report', 'reportTitle', Bug, () => configure('report')],
  ];
  let phone = $state.raw(pcs.options());
  const switches = [['keepOn', 'optKeepOn'], ['dim', 'optDim'], ['autoLock', 'optLock'], ['notices', 'optNotices']] as const;
  const turns = [['auto', 'rotAuto'], ['landscape', 'rotLand'], ['portrait', 'rotPort']] as const;
</script>

<Popup wide title={t('config')} closeLabel={t('close')} {t} {onclose} {onback} both>
  <div class="setup" class:two={phone}>
    <div class="doors">{#each doors as [id, key, Icon, open] (id)}<button data-door={id} class:big={id === 'editor'} onclick={open}><Icon size="1.4em" /><b>{t(key)}</b></button>{/each}</div>
    {#if phone}
      <div class="this-phone">
        <h3>{t('thisPhone')}</h3>
        {#each switches as [key, name] (key)}<label><span>{t(name)}</span><input type="checkbox" role="switch" checked={phone[key]} onchange={(e) => (phone = pcs.setOption(key, e.currentTarget.checked))} /></label>{/each}
        <div class="turns" role="group" aria-label={t('optRotation')}>{#each turns as [id, name] (id)}<button aria-pressed={phone.rotation === id} onclick={() => (phone = pcs.setOption('rotation', id))}>{t(name)}</button>{/each}</div>
      </div>
    {/if}
  </div>
</Popup>

<style>
  .doors { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-content: stretch; min-width: 0; }
  button { font: inherit; color: var(--text); border: 0; }
  .doors button { min-width: 0; min-height: 48px; display: flex; align-items: center; gap: 10px; padding: 6px 14px; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); text-align: left; }
  .doors button > :global(svg) { flex: none; color: var(--accent); }
  .doors b { min-width: 0; font-size: .98rem; font-weight: 600; line-height: 1.15; }
  .doors .big { grid-column: 1 / -1; background: var(--accent); color: var(--on-accent); }
  .doors .big > :global(svg) { color: inherit; }
  .this-phone { display: flex; flex-direction: column; justify-content: space-between; min-width: 0; }
  h3 { margin: 0 0 2px; font-size: .85rem; font-weight: 600; color: var(--muted); }
  label { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 42px; font-size: .95rem; line-height: 1.2; }
  input { appearance: none; flex: none; position: relative; width: 46px; height: 28px; margin: 0; border-radius: 14px; background: color-mix(in srgb, var(--text) 28%, transparent); transition: background .15s; }
  input::after { content: ''; position: absolute; top: 4px; left: 4px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left .15s; }
  input:checked { background: var(--accent); } input:checked::after { left: 22px; }
  .turns { display: flex; margin-top: 4px; padding: 3px; border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); }
  .turns button { flex: 1 1 auto; min-height: 40px; padding: 4px 8px; border-radius: calc(10px * var(--round)); background: none; font-size: .88rem; }
  .turns [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  @media (orientation: landscape) { .setup.two { display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); } .two .this-phone { margin-left: 14px; padding-left: 14px; border-left: 1px solid var(--line); } }
  @media (orientation: portrait) { .this-phone { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line); } }
</style>

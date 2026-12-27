<script lang="ts">
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import type { T } from './i18n.ts';
  import { iconOf, icons } from './icons.ts';
  import Colour from '@tabler/icons-svelte/icons/palette';
  import Shape from '@tabler/icons-svelte/icons/icons';
  import Group from '@tabler/icons-svelte/icons/folder';
  import TabRow from './TabRow.svelte';
  import Popup from './Popup.svelte';
  import { logoOf, siteFor } from './sites.svelte.ts';
  import Tile from './Tile.svelte';
  import { gradient, tileChoices } from './tiles.ts';

  /** How a button looks and where it is; what it does stays as it is. Everything shows at once, and is kept with Done. */
  interface Props {
    b: { id: string; name: string; icon: string; color?: string; confirm: boolean; src: string; own: string; site?: string };
    groups: { id: string; name: string }[]; group: string; t: T; busy?: boolean;
    change: (to: { name?: string; icon?: string; color?: string | null; confirm?: boolean }) => void; move: (to: string) => void; copy: () => void; remove: () => void; onback: () => void; done: () => void;
  }
  let { b, groups, group, t, busy = false, change, move, copy, remove, onback, done }: Props = $props();
  let tab = $state<'color' | 'icon' | 'group'>('color');
</script>

<Popup wide firm tall title={t('editButton')} closeLabel={t('back')} onclose={onback} {onback}>
  {#snippet tools()}<button class="go" disabled={busy} onclick={done}>{t('save')}</button>{/snippet}
  <div class="look">
    <div class="left"><Tile name={b.name || '—'} id={b.id} color={b.color} image={b.src} site={siteFor(b.icon, b.site)} icon={iconOf(b.icon)} onclick={() => {}} /></div>
    <div class="right">
      <input class="name" aria-label={t('name')} maxlength="40" value={b.name} oninput={(e) => change({ name: e.currentTarget.value })} />
      <TabRow tabs={(['color', 'icon', 'group'] as const).map((id) => [id, t(id)] as const)} icons={{ color: Colour, icon: Shape, group: Group }} at={tab} label={t('editButton')} pick={(id) => (tab = id)} />
      {#if tab === 'color'}
        <div class="choices">
          <button class="auto" aria-pressed={!b.color} onclick={() => change({ color: null })}>{t('tileAuto')}</button>
          {#each tileChoices as c (c)}<button class="swatch" aria-label={t(`color_${c}` as 'color_gray')} aria-pressed={b.color === c} style:background={gradient(c)} onclick={() => change({ color: c })}></button>{/each}
        </div>
      {:else if tab === 'icon'}
        <div class="choices icons">
          {#if b.own}<button aria-label={t('appIcon')} aria-pressed={b.icon === 'app'} onclick={() => change({ icon: 'app' })}><img src={b.own} alt="" /></button>{/if}
          {#if b.site && logoOf(b.site)}<button aria-label={t('appIcon')} aria-pressed={!!siteFor(b.icon, b.site)} onclick={() => change({ icon: 'world' })}><img src={logoOf(b.site)} alt="" /></button>{/if}
          {#each Object.entries(icons) as [name, Icon] (name)}<button aria-label={name} aria-pressed={b.icon === name} onclick={() => change({ icon: name })}><Icon size="1.45em" /></button>{/each}
        </div>
      {:else}
        <div class="choices">{#each groups as g (g.id)}<button class="auto" aria-pressed={g.id === group} onclick={() => { if (g.id !== group) move(g.id); }}>{g.name}</button>{/each}</div>
      {/if}
    </div>
  </div>
  {#snippet foot()}<label class="ask"><input type="checkbox" role="switch" checked={b.confirm} onchange={(e) => change({ confirm: e.currentTarget.checked })} /><span>{t('askFirst')}</span></label><button class="act" onclick={copy}><Copy size="1.15em" />{t('duplicate')}</button><button class="act bad" onclick={remove}><Trash size="1.15em" />{t('remove')}</button>{/snippet}
</Popup>

<style>
  .look { flex: 1; min-height: 0; display: grid; grid-template: 11rem minmax(0, 1fr) / minmax(0, 1fr); gap: 12px; }
  @media (max-height: 30rem) { .look { grid-template: minmax(0, 1fr) / minmax(0, 2fr) minmax(0, 5fr); gap: 16px; } }
  .left { display: grid; place-content: center; pointer-events: none; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 5%, transparent); --tile: 5.6rem; --name: .95rem; }
  .left :global(.tile) { width: 8.5rem; }
  .right { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
  .name { flex: none; width: 100%; min-height: 44px; box-sizing: border-box; border: 1px solid var(--line); border-radius: calc(14px * var(--round)); padding: 6px 14px; background: color-mix(in srgb, var(--text) 6%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .auto { flex: none; min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 16px; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; white-space: nowrap; }
  .auto[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  .ask { margin-right: auto; display: flex; align-items: center; gap: 10px; font-size: .9rem; min-height: 40px; }
  .choices { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: flex; flex-wrap: wrap; align-content: flex-start; gap: 9px; padding: 4px; }
  .swatch { width: 42px; height: 42px; border: 0; border-radius: calc(12px * var(--round)); }
  .swatch[aria-pressed='true'] { outline: 2.5px solid var(--accent); outline-offset: 2px; }
  .choices.icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); gap: 7px; }
  .icons button { width: 100%; height: 44px; display: grid; place-items: center; padding: 0; border: 0; border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); }
  .icons [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 28%, transparent); color: var(--accent); outline: 2px solid var(--accent); }
  .icons img { width: 26px; height: 26px; object-fit: contain; }
  .act { display: flex; align-items: center; gap: 8px; min-height: 42px; border: 0; border-radius: var(--pill); padding: 6px 18px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .bad { color: var(--danger); }
  .go { flex: none; min-height: 42px; border: 0; border-radius: var(--pill); padding: 6px 18px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; }
  .go:disabled { opacity: .5; }
</style>

<script lang="ts" module>
  import type { All } from './systems.ts';
  export interface Item { id: string; /** Its name in the list, and alone. */ label: string; name: string; Icon: typeof All; own: boolean }
  export interface Folder { id: string; name: string; Icon: typeof All; items: Item[] }
</script>

<script lang="ts">
  import In from '@tabler/icons-svelte/icons/chevron-right';
  import type { Snippet } from 'svelte';
  import type { Page } from '../../shared/layout.ts';
  import Columns from './Columns.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import Mini from './Mini.svelte';

  /** The designs as folders: a system, its own design and its computers, and what the chosen one looks like, who uses it and what to do with it. */
  interface Props { folders: Folder[]; design: string; t: T; pick: (id: string) => void; page: Page | undefined; shape: Shape; note: string; actions: Snippet }
  let { folders, design, t, pick, page, shape, note, actions }: Props = $props();
  const folder = $derived(folders.find((f) => f.items.some((x) => x.id === design)) ?? folders[0]);
  const item = $derived(folder.items.find((x) => x.id === design) ?? folder.items[0]);
</script>

<Columns at={[design, 2]}>
  <div class="col">
    {#each folders as f (f.id)}<button class="item" data-folder={f.id} aria-current={f === folder || undefined} onclick={() => { if (f !== folder) pick(f.items[0].id); }}><f.Icon size="1.25em" /><span>{f.name}</span><In size="1.05em" class="go-in" /></button>{/each}
  </div>
  <div class="col now">
    {#each folder.items as x (x.id)}<button class="item" data-design={x.id} aria-current={x === item || undefined} onclick={() => pick(x.id)}><x.Icon size="1.2em" /><span>{x.label}</span>{#if x.own}<i title={t('designOwnMark')}></i>{/if}</button>{/each}
  </div>
  <div class="col last">
    <div class="seen">
      {#if page}<Mini {page} {shape} {t} />{/if}
      <div><b>{item.name}</b><p>{note}</p></div>
    </div>
    <div class="does">{@render actions()}</div>
  </div>
</Columns>

<style>
  i { flex: none; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: var(--accent); }
  .seen { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 8px 8px 4px; }
  .seen > :global(.mini) { flex: 0 1 13rem; min-width: 9rem; box-sizing: border-box; aspect-ratio: 16 / 8.4; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); }
  .seen > div { flex: 1 1 9rem; min-width: 0; } b { font-weight: 650; }
  @media (max-height: 30rem) { .seen > :global(.mini) { flex-basis: 9rem; } }
  p { margin: 4px 0 0; color: var(--muted); font-size: .88rem; line-height: 1.35; }
  .does { flex: none; display: flex; flex-wrap: wrap; gap: 8px; padding: 6px 8px 8px; }
  .does :global(button) { min-height: 42px; padding: 6px 18px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-size: .92rem; font-weight: 600; }
  .does :global(button.primary) { background: var(--accent); color: var(--on-accent); }
  .does :global(button.armed) { background: var(--danger); color: #fff; }
</style>

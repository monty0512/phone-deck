<script lang="ts">
  import { systems } from '../../shared/systems.ts';
  import type { Page } from '../../shared/layout.ts';
  import type { AdminState, Design } from '../../shared/types.ts';
  import DesignFolders, { type Folder } from './DesignFolders.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import { sure } from './sure.ts';
  import { All, pcIcon, systemIcon, systemName } from './systems.ts';

  /** On a phone: whose pages the editor changes. A PC shows its own design, or its system's, or everyone's. */
  interface Props { data: AdminState; design: string; shape: Shape; t: T; pick: (id: string) => void; put: (d: Design, pages: Page[] | null) => void; /** To the editor, with the one chosen. */ go?: () => void }
  let { data, design, shape, t, pick, put, go }: Props = $props();

  const designs = $derived(data.designs ?? []);
  const of = (id: string) => designs.find((d) => d.id === id);
  const target = $derived(of(design));
  const pcs = $derived(designs.filter((d) => d.id.startsWith('pc-')));
  const nameOf = (id: string) => (id in systemName ? systemName[id as keyof typeof systemName] : of(id)?.name ?? t('designAll'));
  /** Where a design without pages of its own gets them. */
  const next = $derived(target && target.id !== target.system && target.system && of(target.system)?.pages ? target.system : '');
  const others = $derived(designs.filter((d) => d.pages && d.id !== design && d.id !== next));
  const here = $derived(pcs.find((d) => d.here));
  const pc = (d: Design) => ({ id: d.id, label: d.name, name: d.name, Icon: pcIcon(d.system), own: !!d.pages });
  const folders = $derived<Folder[]>([
    { id: '', name: t('designAll'), Icon: All, items: [{ id: '', label: t('designOfAll'), name: t('designOfAll'), Icon: All, own: false }, ...pcs.filter((d) => !d.system).map(pc)] },
    ...systems.map((x) => ({ id: x, name: systemName[x], Icon: systemIcon[x], items: [{ id: x, label: t('designOf', { name: systemName[x] }), name: t('designOf', { name: systemName[x] }), Icon: systemIcon[x], own: !!of(x)?.pages }, ...pcs.filter((d) => d.system === x).map(pc)] })),
  ]);
  const pages = $derived(target?.pages ?? of(next)?.pages ?? data.pages);
  const page = $derived(pages.find((p) => p[shape.form].length) ?? pages[0]);
  const note = $derived([
    !target ? t('aloneAllHelp') : target.pages ? t('designOwn', { name: nameOf(target.id) }) : t(next ? 'designUsesSystem' : 'designUsesAll', { name: nameOf(target.id), from: nameOf(next) }),
    here && data.design !== undefined && data.design !== design && (!target || target.pages) ? t('designElsewhere', { name: here.name, from: nameOf(data.design) }) : '',
  ].filter(Boolean).join(' '));
</script>

<div class="picker">
  <DesignFolders {folders} {design} {t} {pick} {page} {shape} {note}>
    {#snippet actions()}
      {#if target && !target.pages}
        <button class="primary" onclick={() => { put(target, of(next)?.pages ?? data.pages); go?.(); }}>{t('designCreate')}</button>
        {#each others as d (d.id)}<button onclick={() => { put(target, d.pages); go?.(); }}>{t('designCopy', { name: nameOf(d.id) })}</button>{/each}
      {:else}
        {#if go}<button class="primary" onclick={go}>{t('designEdit')}</button>{/if}
        {#if target}<button onclick={async () => { const d = target; if (await sure(t, t('designDropAsk', { name: nameOf(d.id), from: nameOf(next) }))) put(d, null); }}>{next ? t('designBackTo', { from: nameOf(next) }) : t('designBack')}</button>{/if}
      {/if}
    {/snippet}
  </DesignFolders>
</div>

<style>
  .picker { flex: 1; min-height: min(24rem, 60vh); display: flex; }
</style>

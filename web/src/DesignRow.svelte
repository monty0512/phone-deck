<script lang="ts">
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import { systems, type System } from '../../shared/systems.ts';
  import type { Page } from '../../shared/layout.ts';
  import { api } from './api.ts';
  import DesignFolders, { type Folder } from './DesignFolders.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { SampleState } from './live.svelte.ts';
  import Popup from './Popup.svelte';
  import { All, pcIcon, systemIcon, systemName } from './systems.ts';

  /** Without a PC: whose panel is being changed. Its name opens the folders with all of them. */
  interface Props { at: SampleState; pages: Page[]; shape: Shape; t: T; say: (text: string) => void; sure: (key: string) => boolean; armed: string }
  let { at, pages, shape, t, say, sure, armed }: Props = $props();
  let open = $state(false);
  const of = (id: string) => at.designs.find((d) => d.id === id);
  const now = $derived(of(at.design));
  const nameOf = (id: string) => (id in systemName ? systemName[id as System] : of(id)?.name ?? t('aloneAll'));
  /** Where one without a design of its own gets it. */
  const next = $derived(now && now.id !== now.system && now.system && of(now.system)?.own ? now.system : '');
  const pick = (id: string, drop = false) => void api('POST', '/api/edit/design', { id, drop }).catch(() => say(t('actionFailed')));
  const pc = (d: SampleState['designs'][number]) => ({ id: d.id, label: d.name, name: d.name, Icon: pcIcon(d.system), own: d.own });
  const pcs = $derived(at.designs.filter((d) => d.id.startsWith('pc-')));
  const folders = $derived<Folder[]>([
    { id: '', name: t('aloneAll'), Icon: All, items: [{ id: '', label: t('designOfAll'), name: t('designOfAll'), Icon: All, own: false }, ...pcs.filter((d) => !(d.system in systemName)).map(pc)] },
    ...systems.map((s) => ({ id: s, name: systemName[s], Icon: systemIcon[s], items: [{ id: s, label: t('designOf', { name: systemName[s] }), name: t('designOf', { name: systemName[s] }), Icon: systemIcon[s], own: !!of(s)?.own }, ...pcs.filter((d) => d.system === s).map(pc)] })),
  ]);
  const Icon = $derived(folders.flatMap((f) => f.items).find((x) => x.id === at.design)?.Icon ?? All);
  const note = $derived(!now ? t('aloneAllHelp') : now.own ? t('designOwn', { name: nameOf(now.id) }) : `${t(next ? 'designUsesSystem' : 'designUsesAll', { name: nameOf(now.id), from: nameOf(next) })} ${t('aloneNext')}`);
</script>

<div class="whose"><button aria-haspopup="dialog" onclick={() => (open = true)}><Icon size="1.2em" /><span>{t('designFor')} <b>{nameOf(at.design)}</b></span><Down size="1.1em" /></button><small>{note}</small></div>
{#if open}
  <Popup huge tall title={t('designWho')} closeLabel={t('close')} onclose={() => (open = false)}>
    <DesignFolders {folders} design={at.design} {t} {pick} page={pages.find((p) => p[shape.form].length) ?? pages[0]} {shape} {note}>
      {#snippet actions()}
        <button class="primary" onclick={() => (open = false)}>{t('designEdit')}</button>
        {#if now?.own}<button class:armed={armed === `drop:${now.id}`} onclick={() => { if (sure(`drop:${now.id}`)) pick(now.id, true); }}>{next ? t('designBackTo', { from: nameOf(next) }) : t('designBack')}</button>{/if}
      {/snippet}
    </DesignFolders>
  </Popup>
{/if}

<style>
  .whose { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; }
  .whose button { flex: none; max-width: 100%; min-height: 44px; display: flex; align-items: center; gap: 9px; padding: 6px 18px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; }
  .whose button span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .whose button > :global(svg) { flex: none; color: var(--accent); }
  small { flex: 1 1 14rem; color: var(--muted); font-size: .88rem; }
</style>

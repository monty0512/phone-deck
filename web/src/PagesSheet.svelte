<script lang="ts">
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Up from '@tabler/icons-svelte/icons/chevron-up';
  import History from '@tabler/icons-svelte/icons/history';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Wand from '@tabler/icons-svelte/icons/wand';
  import { untrack } from 'svelte';
  import { allPages, type Page } from '../../shared/layout.ts';
  import { configure, savePages } from './edits.ts';
  import type { T } from './i18n.ts';
  import { pageName, type Shape } from './layout.ts';
  import { pageIcon } from './pageicons.ts';
  import Sheet from './Sheet.svelte';

  /** Which pages there are and in what order. Nothing changes until it is saved. */
  interface Props { saved: Page[]; shape: Shape; t: T; say: (text: string) => void; onclose: () => void }
  let { saved, shape, t, say, onclose }: Props = $props();
  let pages = $state.raw(untrack(() => saved));
  let busy = $state(false);
  const dirty = $derived(pages !== saved && JSON.stringify(pages) !== JSON.stringify(saved));
  const more = $derived(allPages().filter((p) => !pages.some((x) => x.id === p.id)));
  const swap = (i: number, j: number) => { const next = [...pages]; [next[i], next[j]] = [next[j], next[i]]; pages = next; };
  const rename = (id: string, name: string) => { pages = pages.map((p) => (p.id === id ? { ...p, name } : p)); };
  async function store() {
    busy = true;
    // A page someone left without a name keeps a usable one.
    const ok = await savePages(pages.map((p) => ({ ...p, name: p.name.trim() || (pageName({ ...p, name: '' }, t) ? '' : t('newPage')) })));
    busy = false;
    say(ok ? `✓ ${t('editorSaved')}` : t('actionFailed'));
    if (ok) onclose();
  }
</script>

<Sheet title={t('pagesTitle')} {t} {onclose}>
  {#snippet tools()}<button class="go" disabled={!dirty || busy} onclick={store}>{t('save')}</button>{/snippet}
  <div class="tools"><button class="soft" onclick={() => configure('designs')}><Wand size="1.2em" />{t('designChoose')}</button><button class="soft" onclick={() => configure('before')}><History size="1.2em" />{t('designBefore')}</button></div>
  <div class="pages">
    {#each pages as p, i (p.id)}
      {@const Icon = pageIcon(p, shape.form)}
      <div class="page"><Icon size="1.4em" /><input maxlength="30" aria-label={t('name')} value={p.name} placeholder={pageName({ ...p, name: '' }, t)} oninput={(e) => rename(p.id, e.currentTarget.value)} />
        <button aria-label={t('pageLeft')} disabled={i === 0} onclick={() => swap(i, i - 1)}><Up size="1.2em" /></button><button aria-label={t('pageRight')} disabled={i === pages.length - 1} onclick={() => swap(i, i + 1)}><Down size="1.2em" /></button>
        <button class="out" aria-label="{t('removePage')}: {pageName(p, t)}" disabled={pages.length === 1} onclick={() => (pages = pages.filter((x) => x.id !== p.id))}><Trash size="1.15em" /></button></div>
    {/each}
  </div>
  <h3>{t('pagesAdd')}</h3>
  <div class="more">
    {#each more as p (p.id)}{@const Icon = pageIcon(p, shape.form)}<button onclick={() => (pages = [...pages, p])}><Icon size="1.3em" />{pageName(p, t)}<Plus size="1em" /></button>{/each}
    <button onclick={() => (pages = [...pages, { id: crypto.randomUUID(), name: t('newPage'), phone: [], tablet: [] }])}>{t('pagesBlank')}<Plus size="1em" /></button>
  </div>
</Sheet>

<style>
  h3 { margin: 4px 0 -4px; font-size: .9rem; font-weight: 600; color: var(--muted); }
  .tools, .more { display: flex; flex-wrap: wrap; gap: 10px; }
  /* Down one column and then the next, as the arrows say. */
  .pages { flex: none; columns: 20rem; column-gap: 14px; margin-bottom: -8px; }
  .page { break-inside: avoid; margin-bottom: 8px; display: flex; align-items: center; gap: 4px; padding: 4px 4px 4px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--glass, var(--card)); }
  .page > :global(svg) { color: var(--accent); flex: none; margin-right: 6px; }
  input { flex: 1; min-width: 0; border: 0; background: none; color: var(--text); font: inherit; min-height: 44px; padding: 0 4px; }
  input::placeholder { color: var(--text); opacity: 1; }
  .page button { width: 42px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: var(--muted); flex: none; }
  .page .out { color: var(--danger); }
  .more button { display: flex; align-items: center; gap: 8px; min-height: 46px; padding: 6px 16px; border: 1px dashed var(--line); border-radius: 999px; background: none; color: var(--text); font: inherit; }
</style>

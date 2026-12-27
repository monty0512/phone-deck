<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { finePages, type Page } from '../../shared/layout.ts';
  import type { Lang } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { savePages } from './edits.ts';
  import type { T } from './i18n.ts';
  import { pageName, type Shape } from './layout.ts';
  import Mini from './Mini.svelte';
  import Popup from './Popup.svelte';
  import Sheet from './Sheet.svelte';

  /** The designs of the other PCs. Taking one keeps today's among the ones before. */
  interface One { name?: string; pages: Page[] }
  interface Props { /** Already here. */ given?: One[]; /** Where they are asked for, and who takes one: without it, it is kept from here. */ from?: string; take?: (pages: Page[]) => void; shape: Shape; lang: Lang; t: T; say?: (text: string) => void; onclose: () => void; onback?: () => void }
  let { given, from = '/api/edit/others', take, shape, lang, t, say = () => {}, onclose, onback }: Props = $props();
  let list = $state.raw<One[] | null>(untrack(() => given) ?? null);
  let failed = $state(false), busy = $state(false);
  onMount(() => given ? undefined : void api<{ list: One[] }>('GET', from).then((r) => (list = r.list.map((b) => ({ ...b, pages: finePages(b.pages) }))), () => (failed = true)));
  async function use(pages: Page[]) {
    if (take) { take(pages); onclose(); return; }
    busy = true;
    const ok = await savePages(pages);
    busy = false;
    say(ok ? `✓ ${t('designReady')}` : t('actionFailed'));
    if (ok) onclose();
  }
</script>

{#snippet body()}
  {#if failed}<p>{t('actionFailed')}</p>
  {:else if !list}<p>{t('loading')}</p>
  {:else if !list.length}<p>{t('copyNone')}</p>
  {:else}
    <p>{t('copyHelp')}</p>
    <div class="list">
      {#each list as b, i (i)}
        <div class="one"><Mini page={b.pages.find((p) => p[shape.form].length) ?? b.pages[0]} {shape} /><b>{b.name}</b><span>{b.pages.map((p) => pageName(p, t)).join(' · ')}</span><button class="soft" disabled={busy} onclick={() => use(b.pages)}>{t('copyUse')}</button></div>
      {/each}
    </div>
  {/if}
{/snippet}
{#if take}<Popup wide title={t('copyFrom')} closeLabel={t('close')} {onclose}>{@render body()}</Popup>
{:else}<Sheet title={t('copyFrom')} {t} {onclose} {onback}>{@render body()}</Sheet>{/if}

<style>
  p { margin: 0; color: var(--muted); font-size: .92rem; }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 14px; }
  .one { display: flex; flex-direction: column; gap: 6px; }
  .one :global(.mini) { height: 7rem; outline: 1px solid var(--line); }
  .one span { flex: 1; color: var(--muted); font-size: .82rem; }
</style>

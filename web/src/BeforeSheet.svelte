<script lang="ts">
  import { onMount } from 'svelte';
  import { finePages, type Page } from '../../shared/layout.ts';
  import type { Lang } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { savePages } from './edits.ts';
  import type { T } from './i18n.ts';
  import { pageName, type Shape } from './layout.ts';
  import Mini from './Mini.svelte';
  import Sheet from './Sheet.svelte';

  /** The designs there were before the last changes. Going back to one keeps today's among them. */
  interface Props { shape: Shape; lang: Lang; t: T; say: (text: string) => void; onclose: () => void; onback?: () => void }
  let { shape, lang, t, say, onclose, onback }: Props = $props();
  let list = $state.raw<{ at: number; pages: Page[] }[] | null>(null);
  let failed = $state(false), busy = $state(false);
  onMount(() => void api<{ list: { at: number; pages: Page[] }[] }>('GET', '/api/edit/before').then((r) => (list = r.list.map((b) => ({ ...b, pages: finePages(b.pages) }))), () => (failed = true)));
  async function use(pages: Page[]) {
    busy = true;
    const ok = await savePages(pages);
    busy = false;
    say(ok ? `✓ ${t('designReady')}` : t('actionFailed'));
    if (ok) onclose();
  }
</script>

<Sheet title={t('designBefore')} {t} {onclose} {onback}>
  {#if failed}<p>{t('actionFailed')}</p>
  {:else if !list}<p>{t('loading')}</p>
  {:else if !list.length}<p>{t('beforeNone')}</p>
  {:else}
    <p>{t('beforeHelp')}</p>
    <div class="list">
      {#each list as b, i (i)}
        <div class="one"><Mini page={b.pages.find((p) => p[shape.form].length) ?? b.pages[0]} {shape} /><b>{new Date(b.at).toLocaleString(lang, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</b><span>{b.pages.map((p) => pageName(p, t)).join(' · ')}</span><button class="soft" disabled={busy} onclick={() => use(b.pages)}>{t('beforeUse')}</button></div>
      {/each}
    </div>
  {/if}
</Sheet>

<style>
  p { margin: 0; color: var(--muted); font-size: .92rem; }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 14px; }
  .one { display: flex; flex-direction: column; gap: 6px; }
  .one :global(.mini) { height: 7rem; outline: 1px solid var(--line); }
  .one span { flex: 1; color: var(--muted); font-size: .82rem; }
</style>

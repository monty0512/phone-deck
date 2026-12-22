<script lang="ts">
  import { onMount } from 'svelte';
  import type { WindowInfo } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';

  /** The programs that are open now, to choose one. `taken` are left out. */
  interface Props { taken: string[]; t: T; pick: (a: { exe: string; app: string }) => void; onclose: () => void }
  let { taken, t, pick, onclose }: Props = $props();
  let open = $state.raw<{ exe: string; app: string }[] | null>(null);
  let failed = $state(false);
  onMount(async () => {
    try {
      const { list } = await api<{ list: WindowInfo[] | null }>('GET', '/api/windows');
      const seen = new Set(taken.map((x) => x.toLowerCase()));
      open = (list ?? []).filter((w) => w.exe && !seen.has(w.exe.toLowerCase()) && !!seen.add(w.exe.toLowerCase())).map((w) => ({ exe: w.exe!, app: w.app })).sort((a, b) => a.app.localeCompare(b.app));
      failed = !list;
    } catch { failed = true; }
  });
</script>

<div class="open">
  <b>{t('autoPick')}</b>
  {#if failed}<p class="muted">{t('autoNoApps')}</p>
  {:else if !open}<p class="muted">{t('loading')}</p>
  {:else}{#each open as a (a.exe)}<button type="button" onclick={() => pick(a)}>{a.app}<small>{a.exe.replace(/^ApplicationFrameHost:.*/, '')}</small></button>{:else}<p class="muted">{t('autoNoMore')}</p>{/each}{/if}
  <button type="button" class="cancel" onclick={onclose}>{t('cancel')}</button>
</div>

<style>
  .open { display: flex; flex-direction: column; gap: 6px; }
  .open button { display: flex; justify-content: space-between; gap: 12px; text-align: left; }
  .open button small { color: var(--muted); }
  .open .cancel { align-self: flex-start; margin-top: 4px; }
</style>

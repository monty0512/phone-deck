<script lang="ts">
  import AppWindow from '@tabler/icons-svelte/icons/app-window';
  import { onMount } from 'svelte';
  import type { WindowInfo } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';

  /** The windows open on the PC now, to choose which one to follow. */
  interface Props { t: T; pick: (w: WindowInfo) => void; onclose: () => void }
  let { t, pick, onclose }: Props = $props();
  let list = $state.raw<WindowInfo[] | null>(null), blind = $state<Record<string, boolean>>({});
  onMount(() => {
    const load = () => void api<{ list: WindowInfo[] | null }>('GET', '/api/windows').then((r) => { const now = r.list ?? []; if (JSON.stringify(now.map((w) => [w.id, w.title, w.min])) !== JSON.stringify(list?.map((w) => [w.id, w.title, w.min]))) list = now; }, () => { list ??= []; });
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  });
</script>

<Popup wide tall title={t('appPick')} closeLabel={t('close')} {onclose}>
  {#if list === null}<p>{t('loading')}</p>
  {:else if !list.length}<p>{t('appNone')}</p>
  {:else}
    <div class="wins">
      {#each list as w (w.id)}
        <button onclick={() => pick(w)}>
          <span class="shot">{#if w.min || blind[w.id]}<AppWindow size="1.8em" />{:else}<img src="/api/windows/thumb?id={w.id}&w=360" alt="" onerror={() => (blind[w.id] = true)} />{/if}</span>
          <b>{w.app}</b><small>{w.min ? t('appMin') : w.title}</small>
        </button>
      {/each}
    </div>
  {/if}
  {#snippet foot()}<small class="hint">{t('appPickHint')}</small>{/snippet}
</Popup>

<style>
  .wins { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(11rem, 44%), 1fr)); gap: 10px; }
  .wins button { min-width: 0; display: flex; flex-direction: column; gap: 2px; padding: 8px; border: 1.5px solid var(--line); border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 5%, transparent); color: var(--text); font: inherit; text-align: left; }
  .wins button:active { border-color: var(--accent); }
  .shot { aspect-ratio: 16 / 10; display: grid; place-items: center; overflow: hidden; border-radius: calc(8px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); margin-bottom: 4px; }
  img { width: 100%; height: 100%; object-fit: contain; }
  b, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  b { font-weight: 600; } small, p { color: var(--muted); } small { font-size: .8rem; }
  .hint { white-space: normal; } p { margin: auto; }
</style>

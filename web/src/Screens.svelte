<script lang="ts">
  import Sun from '@tabler/icons-svelte/icons/brightness-half';
  import Power from '@tabler/icons-svelte/icons/power';
  import { onMount } from 'svelte';
  import { displayModes, type DisplayMode, type ScreenInfo } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import type { Key, T } from './i18n.ts';
  import { whileSeen } from './seen.ts';
  import './desk.css';

  interface Props { title: string; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, t, act, say }: Props = $props();

  let list = $state.raw<ScreenInfo[] | null | undefined>(undefined);
  let mine = $state<Record<string, { value: number; until: number }>>({});
  let root = $state<HTMLElement>();
  const timers: Record<string, ReturnType<typeof setTimeout>> = {};

  async function load() { try { list = (await api<{ list: ScreenInfo[] | null }>('GET', '/api/screens')).list; } catch { /* keeps the last */ } }
  onMount(() => whileSeen(root!, load, 15_000));

  const level = (s: ScreenInfo) => (mine[s.id] && mine[s.id].until > Date.now() ? mine[s.id].value : s.brightness);
  function slide(s: ScreenInfo, value: number) {
    mine[s.id] = { value, until: Date.now() + 4000 };
    // Monitors take a moment for each change: only the last position is sent.
    clearTimeout(timers[s.id]);
    timers[s.id] = setTimeout(() => void act('/api/screens', { id: s.id, brightness: value }), 250);
  }
  async function mode(m: DisplayMode) { const r = await act<{ ok: boolean }>('/api/screens', { mode: m }); if (r) say(r.ok ? `✓ ${t(`display_${m}` as Key)}` : t('actionFailed')); }
  async function off() { const r = await act<{ ok: boolean }>('/api/screens', { off: true }); if (r && !r.ok) say(t('actionFailed')); }
</script>

<div class="desk" bind:this={root}>
  <span class="label"><Sun size="1.1em" />{title || t('screens')}</span>
  {#if list === undefined}<span class="note">{t('loading')}</span>
  {:else if list === null}<span class="note">{t('windowsOnly')}</span>
  {:else}
    <div class="list" class:many={list.length > 1}>
      {#each list as s, i (s.id)}
        <div class="item">
          <span class="name"><b>{t('screenN', { n: String(i + 1) })}</b><small class="small">{s.primary ? t('primary') : `${s.width}×${s.height}`}</small></span>
          {#if s.brightness >= 0}
            <input type="range" min="0" max="100" value={level(s)} style:--p="{level(s)}%" aria-label="{t('brightness')}: {t('screenN', { n: String(i + 1) })}" oninput={(e) => slide(s, Number(e.currentTarget.value))} />
            <b class="pct">{level(s)}</b>
          {:else}<span class="small grow">{t('noBrightness')}</span>{/if}
        </div>
      {/each}
    </div>
    <div class="modes" class:one={list.length < 2}>
      {#if list.length > 1}{#each displayModes as m}<button class="chip" onclick={() => mode(m)}>{t(`display_${m}` as Key)}</button>{/each}{/if}
      <button class="chip" onclick={off}><Power size="1em" />{t('screensOff')}</button>
    </div>
  {/if}
</div>

<style>
  .name { display: flex; flex-direction: column; width: 5.2rem; flex: none; }
  .name b { font-size: .9rem; font-weight: 600; }
  .list .item { flex: 1 1 0; min-height: 2.6rem; max-height: 4.5rem; padding: 2px; }
  @container cell (max-height: 13rem) { .name small { display: none; } }
  /* Every button in sight: they share the width, and a long name takes two lines instead of pushing the rest out. */
  .modes { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; flex: none; }
  .modes.one { grid-template-columns: minmax(0, 1fr); }
  .desk .modes .chip { flex-direction: column; justify-content: center; gap: 2px; min-width: 0; min-height: 2.6rem; padding: 4px 2px; border-radius: calc(12px * var(--round)); font-size: .8rem; line-height: 1.15; text-align: center; }
  .desk .modes.one .chip { flex-direction: row; gap: 6px; font-size: .84rem; }
  @container cell (max-width: 17rem) {
    .modes:not(.one) { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
    .modes:not(.one) .chip { font-size: 10.5px !important; padding: 2px 0; min-height: 2.2rem; }
    .modes .chip :global(svg) { display: none; }
    /* The slider goes under the name, where it has the whole width. */
    .list .item { flex-wrap: wrap; gap: 0 6px; align-content: center; }
    .item .name { flex: 1; }
    .item .name small { display: none; }
    .item input { order: 1; flex: 1 0 100%; height: 1.5rem; min-height: 0 !important; }
  }
  /* Short, with several screens: the sliders side by side in one row and the buttons in another, so neither hides the other. */
  @container cell (max-height: 11rem) {
    .list.many { flex-direction: row; gap: 14px; overflow: hidden; }
    .list.many .item { flex-wrap: wrap; align-content: center; gap: 0 6px; min-width: 0; min-height: 0; border-bottom: 0; }
    .list.many .name { flex: 1; width: auto; min-width: 0; }
    .list.many .name b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .list.many input { order: 1; flex: 1 0 100%; height: 1.6rem; min-height: 0 !important; }
    .modes:not(.one) { grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(0, 1.2fr); gap: 4px; }
    .modes:not(.one) .chip { min-height: 2rem; padding: 2px 0; font-size: 10.5px !important; }
    .modes:not(.one) .chip :global(svg) { display: none; }
  }
  @container cell (max-height: 11rem) and (max-width: 14rem) {
    .modes:not(.one) { display: flex; overflow-x: auto; scrollbar-width: none; }
    .modes:not(.one) .chip { flex: 1 0 auto; max-width: 5.6rem; padding: 2px 8px; }
  }
  .pct { width: 2rem; text-align: right; font-variant-numeric: tabular-nums; font-size: .9rem; }
</style>

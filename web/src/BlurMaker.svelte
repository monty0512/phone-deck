<script lang="ts">
  import Trash from '@tabler/icons-svelte/icons/trash';
  import { untrack } from 'svelte';
  import type { CustomTheme, Settings } from '../../shared/types.ts';
  import BlurControls from './BlurControls.svelte';
  import { saveSettings } from './edits.ts';
  import type { T } from './i18n.ts';
  import { trial } from './trial.svelte.ts';

  /** Makes a blurred theme over the panel itself, which wears it meanwhile. */
  interface Props { settings: Settings; start: CustomTheme; t: T; say: (text: string) => void; onclose: () => void }
  let { settings: s, start, t, say, onclose }: Props = $props();
  let theme = $state.raw(untrack(() => start));
  let busy = $state(false), sure = $state(false);
  const known = $derived(s.themes.some((x) => x.id === theme.id));
  $effect(() => { trial.draft = theme; });
  $effect(() => () => { trial.draft = null; });
  $effect(() => { if (!sure) return; const wait = setTimeout(() => (sure = false), 3000); return () => clearTimeout(wait); });

  async function put(patch: Partial<Settings>, said: string) {
    busy = true;
    const ok = await saveSettings(patch);
    busy = false;
    if (!ok) { say(t('actionFailed')); return; }
    say(`✓ ${said}`);
    onclose();
  }
  function save() {
    const mine = { ...theme, name: theme.name.trim() || t('bl_new') };
    void put({ themes: known ? s.themes.map((x) => (x.id === mine.id ? mine : x)) : [...s.themes, mine], theme: mine.id, autoTheme: false, accent: '' }, t('themeKept'));
  }
  function remove() {
    if (!sure) { sure = true; return; }
    const left = (id: string, instead: string) => (id === theme.id ? instead : id);
    void put({ themes: s.themes.filter((x) => x.id !== theme.id), theme: left(s.theme, 'aurora'), dayTheme: left(s.dayTheme, 'light'), nightTheme: left(s.nightTheme, 'midnight') }, t('bl_removed'));
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onclose(); } }} />
<div class="maker" role="dialog" aria-modal="true" aria-label={t('bl_create')}>
  <div class="top">
    <button class="soft" onclick={onclose}>{t('cancel')}</button>
    <input maxlength="30" aria-label={t('name')} placeholder={t('bl_new')} value={theme.name} oninput={(e) => (theme = { ...theme, name: e.currentTarget.value })} />
    {#if known}<button class="soft bin" class:sure disabled={busy} aria-label={t('remove')} onclick={remove}><Trash size="1.15em" />{#if sure}{t('bl_sure')}{/if}</button>{/if}
    <button class="go" disabled={busy} onclick={save}>{t('save')}</button>
  </div>
  <div class="low"><BlurControls {theme} {t} change={(next) => (theme = next)} /></div>
</div>

<style>
  .maker { position: fixed; inset: 0; z-index: 36; display: flex; flex-direction: column; justify-content: space-between; color: var(--text); touch-action: none;
    padding: max(6px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }
  .top, .low { background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(20px * var(--round)); box-shadow: 0 8px 26px rgb(0 0 0 / .4); }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 5px; }
  .low { width: 100%; max-width: 52rem; margin: 0 auto; padding: 8px 12px; }
  button { min-height: 42px; flex: none; border: 0; border-radius: var(--pill); padding: 6px 18px; font: inherit; font-weight: 600; display: flex; align-items: center; gap: 8px; }
  button:disabled { opacity: .5; }
  .soft { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .go { background: var(--accent); color: var(--on-accent); }
  .bin { padding: 6px 13px; color: var(--danger); }
  .bin.sure { background: var(--danger); color: var(--bg); }
  input { flex: 1; min-width: 0; min-height: 42px; border: 0; background: none; color: var(--text); font: inherit; font-weight: 650; text-align: center; }
  input::placeholder { color: var(--muted); }
</style>

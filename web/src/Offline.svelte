<script lang="ts">
  import CloudOff from '@tabler/icons-svelte/icons/cloud-off';
  import type { T } from './i18n.ts';

  /** What comes from outside could not be read: over what was kept, a strip with its hour; with nothing kept, that alone. */
  interface Props { /** When what is shown was read. */ at?: number; now: number; lang: string; t: T; again: () => Promise<unknown> }
  let { at = 0, now, lang, t, again }: Props = $props();
  let busy = $state(false);
  const today = $derived(new Date(at).toDateString() === new Date(now).toDateString());
  const time = $derived(new Date(at).toLocaleString(lang, { ...(today ? {} : { day: 'numeric', month: 'short' }), hour: 'numeric', minute: '2-digit' }));
  async function retry() { busy = true; try { await again(); } catch { /* it says it still */ } busy = false; }
</script>

{#if at}<div class="saved" role="status"><CloudOff size="1.15em" /><span>{t(today ? 'savedAt' : 'savedOn', { t: time })}</span><button type="button" disabled={busy} onclick={retry}>{t('retry')}</button></div>
{:else}<div class="none" role="status"><CloudOff size="2em" /><span>{t('notLoaded')}</span><button type="button" disabled={busy} onclick={retry}>{t('retry')}</button></div>{/if}

<style>
  .saved { flex: none; display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 0 4px 0 10px; border-radius: calc(10px * var(--round)); background: color-mix(in srgb, var(--warn) 18%, transparent); font-size: .84rem; }
  .saved span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .saved :global(svg) { flex: none; color: var(--warn); }
  .none { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--muted); text-align: center; font-size: .92rem; }
  .none :global(svg) { flex: none; }
  button { flex: none; min-height: 34px; border: 0; border-radius: var(--pill); padding: 4px 12px; font: inherit; font-weight: 600; background: none; color: var(--text); }
  .none button { min-height: 42px; padding: 6px 18px; background: color-mix(in srgb, var(--text) 10%, transparent); }
  button:disabled { opacity: .5; }
  @container cell (max-height: 9rem) { .none :global(svg) { display: none; } .none { gap: 4px; } }
</style>

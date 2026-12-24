<script lang="ts">
  import type { BackupState } from '../../shared/backup.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';

  /** The switch of the backup that keeps itself. On a phone it only shows where the phone holds the setup. */
  interface Props { t: T; lang: string; path: string; onphone?: boolean }
  let { t, lang, path, onphone = false }: Props = $props();
  let now = $state.raw<BackupState | null>(null);
  let failed = $state(false);
  $effect(() => { const read = () => api<BackupState>('GET', path).then((x) => { now = x; }, () => {}); void read(); const i = setInterval(read, 5000); return () => clearInterval(i); });
  async function set(box: HTMLInputElement) {
    failed = false;
    try { now = await api<BackupState>('POST', path, { on: box.checked }); } catch { failed = true; }
    box.checked = now?.on ?? false;
  }
  const when = (at: number) => {
    const d = new Date(at), days = (new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5;
    const time = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
    return `${Math.round(days) < 2 ? new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-Math.round(days), 'day') : d.toLocaleDateString(lang, { day: 'numeric', month: 'short' })} ${time}`;
  };
</script>

{#if now}
  <label class="row" class:onphone>
    <span><b>{t('backupAuto')}</b><small>{t(onphone ? 'backupAutoPhone' : 'backupAutoHelp')}{now.on && now.at ? ` · ${t('backupLast', { when: when(now.at) })}` : ''}</small>
      <small>{t('backupPrivate')}</small>
      {#if failed || (now.on && now.failed)}<small class="bad" role="alert">{t(failed ? 'saveFailed' : 'backupFailed')}</small>{/if}</span>
    <input type="checkbox" role="switch" checked={now.on} onchange={(e) => set(e.currentTarget)} />
  </label>
{/if}

<style>
  .row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 16px; border: 1px solid var(--line); border-radius: calc(16px * var(--round, 1)); }
  .onphone { background: var(--glass, var(--card)); }
  b { font-weight: 550; }
  small { display: block; color: var(--muted); font-size: .8rem; line-height: 1.35; }
  .bad { color: var(--danger); }
</style>

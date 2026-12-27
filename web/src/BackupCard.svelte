<script lang="ts">
  import Download from '@tabler/icons-svelte/icons/download';
  import Restore from '@tabler/icons-svelte/icons/restore';
  import { makeBackup, readBackup, restoreSteps, type Backup } from '../../shared/backup.ts';
  import { picturesOf } from '../../shared/pictures.ts';
  import type { Parcel } from '../../shared/packages.ts';
  import type { Profiles } from '../../shared/profiles.ts';
  import { groupsOf, systems } from '../../shared/systems.ts';
  import type { AdminState } from '../../shared/types.ts';
  import AutoBackup from './AutoBackup.svelte';
  import { api } from './api.ts';
  import type { Key, T } from './i18n.ts';
  import { saveHere } from './savefile.ts';
  import Told from './Told.svelte';

  /** One file with everything someone set up. Putting it back goes through the same doors as changing it by hand, so all of it is checked. */
  interface Props { t: T; done: () => Promise<void> }
  let { t, done }: Props = $props();

  let kept = $state.raw<AdminState | null>(null);
  $effect(() => { void api<AdminState>('GET', '/api/admin/state').then((s) => { kept = s; }, () => {}); });
  let picker = $state<HTMLInputElement>();
  let found = $state.raw<Backup | null>(null);
  let note = $state<Key | ''>('');
  let bad = $state(false);
  let busy = $state(false);
  const tell = (key: Key, isBad = false) => { note = key; bad = isBad; };

  async function now(): Promise<{ state: AdminState; backup: Backup; profiles: Profiles; parcels: Parcel[] }> {
    const [state, profiles, parcels] = await Promise.all([api<AdminState>('GET', '/api/admin/state'), api<Profiles>('GET', '/api/profiles'), api<Parcel[]>('GET', '/api/parcels')]);
    const pictures = Object.fromEntries((await Promise.all(picturesOf(state.settings).map((id) => api<{ data: string }>('GET', `/api/pictures?id=${id}`).then(({ data }) => [[id, data]], () => [])))).flat());
    return { state, profiles, parcels, backup: makeBackup(state, profiles.list, parcels, state.phone ?? '', Date.now(), pictures) };
  }

  async function save() {
    busy = true;
    try {
      const { backup } = await now(), d = new Date(), two = (n: number) => String(n).padStart(2, '0');
      await saveHere(`Phone Deck ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`, new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' }));
      tell('backupSaved');
    } catch { tell('backupNotSaved', true); }
    busy = false;
  }
  async function picked(file: File | undefined) {
    if (picker) picker.value = '';
    if (!file) return;
    note = '';
    found = file.size < 20_000_000 ? readBackup(await file.text()) : null;
    if (!found) tell('backupBad', true);
  }
  async function restore() {
    busy = true;
    try {
      const { state, profiles, parcels } = await now();
      const steps = restoreSteps(found!, state);
      // With its secrets: this one never leaves the page.
      const back = restoreSteps({ ...makeBackup(state, profiles.list, parcels, '', 0), control: state.control,
        ...(!state.designs && { designs: state.devices.map((d) => ({ id: d.id, name: d.name, pages: d.pages, theme: d.theme })) }) },
        // What the restore may have added has to go, too.
        { ...state, designs: state.designs && found!.designs.map((d) => ({ ...d, system: '' as const })) });
      try {
        for (const [method, path, body] of steps) await api(method, path, body);
        tell('backupRestored');
        found = null;
      } catch {
        // All or nothing: what was already changed goes back to how it was.
        let whole = true;
        for (const [method, path, body] of back) await api(method, path, body).catch(() => { whole = false; });
        tell(whole ? 'backupRefused' : 'backupHalf', true);
      }
      await done();
    } catch { tell('backupRefused', true); }
    busy = false;
  }
  const holds = $derived(found ? ([
    ['backupPages', found.pages.length], ['backupButtons', systems.flatMap((x) => groupsOf(found!.control, x) ?? []).reduce((n, g) => n + g.buttons.length, 0)], ['backupProfiles', found.profiles.length],
    ['backupThemes', found.settings.themes?.length ?? 0], ['backupParcels', found.parcels.length]] as [Key, number][]) : []);
</script>

<div class="card">
  <Told title={t('backup')} {t} text={[t('backupHelp'), t('backupLeaves')]} />
  {#if kept}<AutoBackup {t} lang={kept.settings.lang} path="/api/admin/backup" onphone={kept.phone !== undefined} />{/if}
  <span class="acts">
    <button class="primary" disabled={busy} onclick={save}><Download size={17} />{t('backupSave')}</button>
    <button disabled={busy} onclick={() => picker?.click()}><Restore size={17} />{t('backupPick')}</button>
    <input bind:this={picker} type="file" accept=".json,application/json" hidden onchange={(e) => picked(e.currentTarget.files?.[0])} />
  </span>
  {#if found}
    <div class="ask">
      <b>{t('backupOf', { when: new Date(found.at).toLocaleString() })}</b>
      <ul>{#each holds as [key, n]}<li>{t(key)}: <b>{n}</b></li>{/each}<li>{t('backupAlso')}</li></ul>
      <p>{t('backupReplace')}</p>
      <span class="acts"><button class="danger" disabled={busy} onclick={restore}>{t('backupRestore')}</button><button disabled={busy} onclick={() => (found = null)}>{t('cancel')}</button></span>
    </div>
  {/if}
  {#if note}<p class={bad ? 'error' : 'muted'} role="status">{t(note)}</p>{/if}
</div>

<style>
  .card { gap: 0; padding: 10px 16px; } .card > :global(.row) { padding: 8px 0; border: 0; border-top: 1px solid var(--line); border-radius: 0; background: none; }
  .card > .acts { padding: 8px 0 4px; } .card > .ask { margin: 6px 0; }
  .acts { display: flex; flex-wrap: wrap; gap: 10px; }
  .acts button { display: inline-flex; align-items: center; gap: 8px; }
  .ask { border: 1px solid var(--warn); border-radius: calc(var(--radius) * .7); padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .ask ul { margin: 0; padding-left: 1.2rem; }
  .ask p { margin: 0; }
</style>

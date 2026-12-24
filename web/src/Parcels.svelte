<script lang="ts">
  import Package from '@tabler/icons-svelte/icons/package';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import External from '@tabler/icons-svelte/icons/external-link';
  import { carrierNames, carriers, guessCarrier, trackingUrl, type Carrier, type Parcel } from '../../shared/packages.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import { copyOnPc, every, openOnPc } from './net.ts';
  import Popup from './Popup.svelte';

  /**
   * Packages being waited for. The + opens a window to add one (its carrier guessed from the number);
   * a tap opens the carrier's tracking page with the number in it, or copied, ready to paste, where the page can't take it.
   */
  interface Props { title: string; t: T; say: (text: string) => void }
  let { title, t, say }: Props = $props();

  let list = $state<Parcel[] | null>(null);
  let editing = $state<Parcel | 'new' | null>(null);
  let name = $state(''), carrier = $state<Carrier | ''>(''), number = $state(''), problem = $state('');
  let chose = false;
  $effect(() => every(async () => { list = await api<Parcel[]>('GET', '/api/parcels'); }, () => 60_000));

  const clean = (n: string) => n.trim().replace(/[\s.]+/g, '').toUpperCase();
  const guessed = $derived(guessCarrier(clean(number)));
  // The guess fills the carrier until the person picks one themselves.
  $effect(() => { if (!chose && guessed) carrier = guessed; });

  function open(p: Parcel | 'new') {
    editing = p; problem = ''; chose = p !== 'new';
    name = p === 'new' ? '' : p.name; carrier = p === 'new' ? '' : p.carrier; number = p === 'new' ? '' : p.number;
  }
  /** Something was written and not saved. */
  const dirty = $derived(!!editing && (editing === 'new' ? !!(name.trim() || number.trim()) : name !== editing.name || carrier !== editing.carrier || number !== editing.number));
  async function save(next: Parcel[]) {
    try { list = await api<Parcel[]>('PUT', '/api/parcels', next); return true; }
    catch { problem = t('parcelBad'); return false; }
  }
  async function submit() {
    const n = clean(number);
    if (!/^[A-Z0-9-]{4,40}$/.test(n)) { problem = t('parcelBad'); return; }
    if (!carrier) { problem = t('parcelPickCarrier'); return; }
    const item: Parcel = { id: editing === 'new' || !editing ? crypto.randomUUID().slice(0, 12) : editing.id, name: name.trim().slice(0, 40), carrier, number: n };
    const current = list ?? [];
    const next = editing === 'new' ? [...current, item] : current.map((x) => (x.id === item.id ? item : x));
    if (await save(next)) editing = null;
  }
  async function remove(p: Parcel) { if (await save((list ?? []).filter((x) => x.id !== p.id))) editing = null; }

  async function track(p: Parcel) {
    const { url, paste } = trackingUrl(p);
    // Opened in the PC's browser; a number the page can't take in its link waits on the PC's clipboard.
    const copied = paste ? await copyOnPc(p.number) : false;
    const opened = await openOnPc(url);
    say(!opened ? t('actionFailed') : !paste ? t('openedOnPc') : copied ? t('parcelCopied', { carrier: carrierNames[p.carrier] }) : t('parcelCopyFailed', { number: p.number }));
  }
  const short = (n: string) => (n.length > 14 ? `${n.slice(0, 6)}…${n.slice(-5)}` : n);
</script>

<div class="box">
  <div class="parcels">
    <div class="head">
      <span class="label"><Package size="1.1em" />{title || t('w_parcels')}</span>
      <button class="tool" aria-label={t('parcelAdd')} onclick={() => open('new')}><Plus size="1.15em" /></button>
    </div>
    {#if list === null}<span class="note">{t('loading')}</span>
    {:else if !list.length}<button class="empty" onclick={() => open('new')}>{t('parcelNone')}</button>
    {:else}
      <div class="list">
        {#each list as p (p.id)}
          <div class="item">
            <button class="open" onclick={() => track(p)}>
              <b>{p.name || carrierNames[p.carrier]}</b><small>{carrierNames[p.carrier]} · {short(p.number)}</small>
            </button>
            <button class="edit" aria-label={t('edit')} onclick={() => open(p)}><Pencil size="1em" /></button>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

{#if editing}
  <Popup title={editing === 'new' ? t('parcelAdd') : t('parcelEdit')} closeLabel={t('close')} {t} {dirty} onclose={() => (editing = null)}>
    <form class="form" onsubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label><span>{t('parcelNumber')}</span>
        <input maxlength="44" autocapitalize="characters" autocomplete="off" spellcheck="false" bind:value={number} oninput={() => (problem = '')} placeholder="1Z999AA10123456784" />
      </label>
      <label><span>{t('parcelName')}</span><input maxlength="40" bind:value={name} placeholder={t('parcelNameHint')} /></label>
      <div class="field"><span>{t('parcelCarrier')}{#if guessed && carrier === guessed}<em> · {t('parcelDetected')}</em>{/if}</span>
        <div class="chips">
          {#each carriers as c (c)}
            <button type="button" aria-pressed={carrier === c} onclick={() => { carrier = c; chose = true; problem = ''; }}>{c === 'other' ? t('parcelOther') : carrierNames[c]}</button>
          {/each}
        </div>
      </div>
      {#if carrier && trackingUrl({ carrier, number: 'x' }).paste}<small class="hint">{t('parcelPasteHint', { carrier: carrierNames[carrier] })}</small>{/if}
      {#if problem}<small class="bad">{problem}</small>{/if}
      <div class="actions">
        {#if editing !== 'new'}
          {@const p = editing}
          <button type="button" class="danger" onclick={() => remove(p)}><Trash size="1em" />{t('remove')}</button>
          <button type="button" onclick={() => track(p)}><External size="1em" />{t('parcelTrack')}</button>
        {/if}
        <button type="submit" class="primary">{t('save')}</button>
      </div>
    </form>
  </Popup>
{/if}

<style>
  .box { flex: 1; min-height: 0; display: flex; container: parcels / size; }
  .parcels { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex: none; }
  .tool.tool { min-height: 0; border: 0; color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); padding: 4px; border-radius: var(--pill); display: flex; }
  .empty.empty { min-height: 0; flex: 1; border: 1px dashed var(--line); border-radius: calc(12px * var(--round)); background: none; color: var(--muted); font: inherit; font-size: .82rem; padding: 6px; }
  .list { flex: 1; min-height: 0; display: grid; grid-auto-rows: minmax(2.6rem, auto); gap: 6px; overflow-y: auto; overscroll-behavior-y: contain; align-content: start; scrollbar-width: none; }
  @container parcels (min-aspect-ratio: 2 / 1) { .list { grid-template-columns: 1fr 1fr; } }
  .item { display: flex; gap: 4px; min-width: 0; }
  .open.open { flex: 1; min-width: 0; min-height: 0; border: 0; border-radius: calc(10px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text);
    font: inherit; text-align: left; padding: 5px 10px; display: flex; flex-direction: column; justify-content: center; }
  .open b { font-weight: 600; font-size: .88rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .open small { color: var(--muted); font-size: .72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .edit.edit { min-height: 0; border: 0; border-radius: calc(10px * var(--round)); background: none; color: var(--muted); padding: 0 6px; }
  @container parcels (max-width: 12rem) { .edit { display: none; } }

  .form { display: flex; flex-direction: column; gap: 10px; }
  .form label, .field { display: flex; flex-direction: column; gap: 4px; font-size: .8rem; color: var(--muted); }
  .field em { color: var(--ok); font-style: normal; }
  .form input { background: var(--bg); border: 1px solid var(--line); border-radius: calc(10px * var(--round)); padding: 9px 11px; color: var(--text); font: inherit; font-size: .95rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips button { min-height: 0; padding: 5px 10px; border-radius: var(--pill); border: 1px solid var(--line); background: none; color: var(--text); font: inherit; font-size: .8rem; }
  .chips button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .hint { color: var(--muted); font-size: .75rem; }
  .bad { color: var(--danger); font-size: .78rem; }
  /* Stays at the bottom of the window while the fields above it scroll. */
  .actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; position: sticky; bottom: 0; margin-top: auto; padding-top: 6px; background: var(--card); }
  .actions button { min-height: 0; border-radius: calc(10px * var(--round)); border: 1px solid var(--line); background: none; color: var(--text); font: inherit; font-size: .85rem; padding: 7px 12px; display: flex; gap: 6px; align-items: center; }
  .actions .primary { background: var(--accent); color: var(--bg); border-color: var(--accent); font-weight: 600; }
  .actions .danger { color: var(--danger); margin-right: auto; }
</style>

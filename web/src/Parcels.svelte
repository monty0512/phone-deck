<script lang="ts">
  import Package from '@tabler/icons-svelte/icons/package';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Check from '@tabler/icons-svelte/icons/check';
  import Truck from '@tabler/icons-svelte/icons/truck';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import External from '@tabler/icons-svelte/icons/external-link';
  import { carrierNames, carriers, daysSince, daysTo, guessCarrier, inOrder, stillKept, trackingUrl, type Carrier, type Parcel } from '../../shared/packages.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import type { Lang } from '../../shared/types.ts';
  import { copyOnPc, every, openOnPc } from './net.ts';
  import Popup from './Popup.svelte';

  /**
   * Packages being waited for. The + opens a window to add one (its carrier guessed from the number);
   * a tap shows all about it, and from there the carrier's tracking page, with the number in it, or copied where the page can't take it.
   * The one that came is ticked in its row, and goes by itself a week later.
   */
  interface Props { title: string; lang?: Lang; t: T; say: (text: string) => void }
  let { title, lang = 'es', t, say }: Props = $props();

  let list = $state<Parcel[] | null>(null);
  let editing = $state<Parcel | 'new' | null>(null);
  let name = $state(''), carrier = $state<Carrier | ''>(''), number = $state(''), problem = $state('');
  let chose = false;
  let seeing = $state('');
  let due = $state(''), note = $state('');
  const seen = $derived(list?.find((p) => p.id === seeing));
  const rows = $derived(inOrder(list ?? []));
  $effect(() => every(async () => {
    const all = await api<Parcel[]>('GET', '/api/parcels'), left = all.filter((p) => stillKept(p, Date.now()));
    list = left.length < all.length ? await api<Parcel[]>('PUT', '/api/parcels', left) : all;
  }, () => 60_000));
  const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
  const far = (days: number) => new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(days, 'day');
  const dayName = (due: string) => { const [y, m, d] = due.split('-').map(Number), at = new Date(y, m - 1, d); return at.toLocaleDateString(lang, Math.abs(daysTo(due, Date.now())) < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' }); };
  /** How it goes, in a few words: when it came, when it comes, or since when it is waited for. */
  function how(p: Parcel): string {
    const now = Date.now();
    if (p.arrived) return t('parcelCame', { day: far(-daysSince(p.arrived, now)) });
    if (p.due) { const n = daysTo(p.due, now); return n < 0 ? t('parcelLate', { day: dayName(p.due) }) : t('parcelComes', { day: n < 2 ? far(n) : dayName(p.due) }); }
    return p.added && daysSince(p.added, now) > 0 ? t('parcelSince', { day: far(-daysSince(p.added, now)) }) : short(p.number);
  }
  const patch = (p: Parcel, x: Partial<Parcel>) => save((list ?? []).map((y) => (y.id === p.id ? { ...y, ...x } : y)));
  async function came(p: Parcel, yes = true) { if (await patch(p, { arrived: yes ? Date.now() : undefined })) say(t(yes ? 'parcelCameSaid' : 'parcelBackSaid')); else say(t('actionFailed')); }

  const clean = (n: string) => n.trim().replace(/[\s.]+/g, '').toUpperCase();
  const guessed = $derived(guessCarrier(clean(number)));
  // The guess fills the carrier until the person picks one themselves.
  $effect(() => { if (!chose && guessed) carrier = guessed; });

  function open(p: Parcel | 'new') {
    editing = p; problem = ''; chose = p !== 'new';
    seeing = ''; due = p === 'new' ? '' : p.due ?? ''; note = p === 'new' ? '' : p.note ?? '';
    name = p === 'new' ? '' : p.name; carrier = p === 'new' ? '' : p.carrier; number = p === 'new' ? '' : p.number;
  }
  /** Something was written and not saved. */
  const dirty = $derived(!!editing && (editing === 'new' ? !!(name.trim() || number.trim()) : name !== editing.name || carrier !== editing.carrier || number !== editing.number || due !== (editing.due ?? '') || note !== (editing.note ?? '')));
  async function save(next: Parcel[]) {
    try { list = await api<Parcel[]>('PUT', '/api/parcels', next); return true; }
    catch { problem = t('parcelBad'); return false; }
  }
  async function submit() {
    const n = clean(number);
    if (!/^[A-Z0-9-]{4,40}$/.test(n)) { problem = t('parcelBad'); return; }
    if (!carrier) { problem = t('parcelPickCarrier'); return; }
    const item: Parcel = { id: editing === 'new' || !editing ? crypto.randomUUID().slice(0, 12) : editing.id, name: name.trim().slice(0, 40), carrier, number: n, due, note: note.trim(), added: editing === 'new' || !editing ? Date.now() : editing.added, arrived: editing === 'new' || !editing ? undefined : editing.arrived };
    const current = list ?? [];
    const next = editing === 'new' ? [...current, item] : current.map((x) => (x.id === item.id ? item : x));
    if (await save(next)) editing = null;
  }
  async function remove(p: Parcel) { if (await save((list ?? []).filter((x) => x.id !== p.id))) { editing = null; seeing = ''; } }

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
        {#each rows as p (p.id)}
          <div class="item" class:came={p.arrived} data-parcel={p.id}>
            <button class="open" onclick={() => (seeing = p.id)}>
              {#if p.arrived}<Check size="1.25em" />{:else}<Truck size="1.25em" />{/if}
              <span><b>{p.name || carrierNames[p.carrier]}</b><small class:late={!p.arrived && p.due && daysTo(p.due, Date.now()) < 0}>{p.name && !p.arrived ? `${carrierNames[p.carrier]} · ` : ''}{how(p)}</small></span>
            </button>
            {#if p.arrived}<button class="tick gone" aria-label={t('parcelDrop')} title={t('parcelDrop')} onclick={() => remove(p)}><Trash size="1.1em" /></button>
            {:else}<button class="tick" aria-label={t('parcelHere')} title={t('parcelHere')} onclick={() => came(p)}><Check size="1.2em" /></button>{/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

{#if seen}
  {@const p = seen}
  <Popup title={p.name || carrierNames[p.carrier]} closeLabel={t('close')} {t} onclose={() => (seeing = '')}>
    <div class="about">
      <div class="fact"><span>{carrierNames[p.carrier]}</span><b class="num">{p.number}</b><button class="small" aria-label={t('parcelCopy')} title={t('parcelCopy')} onclick={async () => say(t((await copyOnPc(p.number)) ? 'copiedOnPc' : 'actionFailed'))}><Copy size="1.1em" /></button><button class="small" aria-label={t('edit')} title={t('edit')} onclick={() => open(p)}><Pencil size="1.1em" /></button></div>
      {#if p.arrived}<div class="fact"><span>{t('parcelHere')}</span><b>{cap(far(-daysSince(p.arrived, Date.now())))}</b></div><small class="hint">{t('parcelGoes')}</small>
      {:else}
        {#if p.added}<div class="fact"><span>{t('parcelWaiting')}</span><b>{far(-daysSince(p.added, Date.now()))}</b></div>{/if}
        <label class="fact"><span>{t('parcelDue')}</span><input type="date" value={p.due ?? ''} onchange={(e) => patch(p, { due: e.currentTarget.value })} /></label>
      {/if}
      <label class="fact"><span>{t('parcelNote')}</span><input class="wide" maxlength="120" placeholder={t('parcelNoteHint')} value={p.note ?? ''} onchange={(e) => patch(p, { note: e.currentTarget.value })} /></label>
      {#if problem}<small class="bad">{problem}</small>{/if}
      <div class="actions">
        <button class="danger" onclick={() => remove(p)}><Trash size="1em" />{t('parcelDrop')}</button>
        <button onclick={() => track(p)}><External size="1em" />{t('parcelTrack')}</button>
        {#if p.arrived}<button onclick={() => came(p, false)}><Undo size="1em" />{t('parcelNotYet')}</button>
        {:else}<button class="primary" onclick={() => { void came(p); seeing = ''; }}><Check size="1em" />{t('parcelHere')}</button>{/if}
      </div>
    </div>
  </Popup>
{/if}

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
      <div class="two">
        <label><span>{t('parcelDue')}</span><input type="date" bind:value={due} /></label>
        <label><span>{t('parcelNote')}</span><input maxlength="120" bind:value={note} placeholder={t('parcelNoteHint')} /></label>
      </div>
      {#if carrier && trackingUrl({ carrier, number: 'x' }).paste}<small class="hint">{t('parcelPasteHint', { carrier: carrierNames[carrier] })}</small>{/if}
      {#if problem}<small class="bad">{problem}</small>{/if}
      <div class="actions">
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
    font: inherit; text-align: left; padding: 5px 10px; display: flex; align-items: center; gap: 10px; }
  .open > :global(svg) { flex: none; color: var(--accent); }
  .open > span { min-width: 0; display: flex; flex-direction: column; }
  .came .open { color: var(--muted); } .came .open > :global(svg) { color: var(--ok); }
  .late.late { color: var(--danger); }
  .open b { font-weight: 600; font-size: .88rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .open small { color: var(--muted); font-size: .72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tick.tick { flex: none; align-self: center; display: grid; place-items: center; width: 44px; height: 44px; min-height: 0; padding: 0; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--ok) 16%, transparent); color: var(--ok); }
  .tick.gone { background: none; color: var(--muted); }
  @container parcels (max-width: 12rem) { .open > :global(svg) { display: none; } .tick.tick { width: 36px; height: 36px; } }

  .about { display: flex; flex-direction: column; gap: 4px; min-width: min(26rem, 78vw); }
  .fact { display: flex; align-items: center; gap: 10px; min-height: 48px; border-bottom: 1px solid var(--line); }
  .fact > span { color: var(--muted); font-size: .9rem; margin-right: auto; }
  .fact b { font-weight: 600; } .num { overflow-wrap: anywhere; text-align: right; user-select: text; }
  .fact input { background: var(--bg); border: 1px solid var(--line); border-radius: calc(10px * var(--round)); padding: 7px 10px; color: var(--text); font: inherit; font-size: .92rem; }
  .fact .wide { flex: 0 1 18rem; min-width: 0; }
  .small { flex: none; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; background: none; color: var(--muted); }
  .two { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 10px; } .two input { min-width: 0; }
  input[type='date'] { color-scheme: light dark; }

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

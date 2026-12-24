<script lang="ts">
  import Upload from '@tabler/icons-svelte/icons/file-upload';
  import Download from '@tabler/icons-svelte/icons/file-download';
  import Folder from '@tabler/icons-svelte/icons/folder-open';
  import Check from '@tabler/icons-svelte/icons/check';
  import Send from '@tabler/icons-svelte/icons/arrow-right';
  import { onMount } from 'svelte';
  import type { Files, PcView, SharedFile } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import { native } from './dictation.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { saveHere } from './savefile.ts';
  import { whileSeen } from './seen.ts';
  import { systemIcon } from './systems.ts';
  import './desk.css';

  interface Props { title: string; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, t, act, say }: Props = $props();

  type Row = SharedFile & { /** The computer that has it; null when there is only one. */ pc: PcView | null };
  let rows = $state.raw<Row[]>([]);
  /** Every computer connected to this phone, when there is more than one. */
  let pcs = $state.raw<PcView[]>([]);
  let chosen = $state('');
  const to = $derived(pcs.find((p) => p.id === chosen) ?? pcs.find((p) => p.viewing) ?? null);
  /** Which file is being sent to another computer, and how far it is. */
  let passing = $state<Record<string, number>>({});
  let asking = $state.raw<Row | null>(null);
  const keyOf = (f: Row) => `${f.pc?.id ?? ''}/${f.name}`;
  const others = (f: Row) => pcs.filter((p) => p.id !== f.pc?.id);
  let sending = $state<{ name: string; pct: number }[]>([]);
  let getting = $state('');
  let root = $state<HTMLElement>();
  let picker = $state<HTMLInputElement>();

  async function load() {
    try {
      const all = await api<{ list: PcView[] }>('GET', '/api/pcs').then((r) => r.list, () => []);
      pcs = all.length > 1 ? all : [];
      // One that is slow or just left shows nothing; the rest stay.
      const got = await Promise.all((pcs.length ? pcs : [null]).map(async (pc): Promise<Row[]> => {
        const r = await api<Files>('GET', `/api/files${pc ? `?pc=${pc.id}` : ''}`).catch(() => null);
        return r ? r.outbox.map((f) => ({ ...f, pc })) : rows.filter((f) => f.pc?.id === pc?.id);
      }));
      rows = got.flat().sort((a, b) => b.time - a.time);
    } catch { /* keeps the last */ }
  }
  onMount(() => whileSeen(root!, load, 10_000));

  const size = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

  /** In pieces of 1 MB, so it goes the same way when the phone itself is the server. */
  async function upload(file: File, pc: string): Promise<boolean> {
    const row = { name: file.name, pct: 0 };
    sending = [...sending, row];
    const id = crypto.randomUUID();
    const piece = 1024 * 1024;
    try {
      for (let at = 0; at < file.size || at === 0; at += piece) {
        const last = at + piece >= file.size;
        const r = await fetch(`/api/files/part?id=${id}&name=${encodeURIComponent(file.name)}&at=${at}&last=${last ? 1 : 0}${pc ? `&pc=${pc}` : ''}`, { method: 'POST', body: file.slice(at, at + piece) });
        if (!r.ok) return false;
        row.pct = Math.round((Math.min(file.size, at + piece) / Math.max(1, file.size)) * 100);
        sending = [...sending];
        if (last) break;
      }
      return true;
    } catch { return false; } finally { sending = sending.filter((r) => r !== row); }
  }
  async function picked(list: FileList | null) {
    const all = [...(list ?? [])];
    if (picker) picker.value = '';
    // Changing the choice while they go does not change where these go.
    const pc = to?.id ?? '', name = to?.name;
    let ok = 0;
    for (const f of all) if (await upload(f, pc)) ok++;
    if (all.length) say(ok === all.length ? `✓ ${name ? t('filesSentTo', { n: String(ok), name }) : t('filesSent', { n: String(ok) })}` : t('filesFailed', { n: String(all.length - ok) }));
  }

  /** The Android app saves into Downloads itself (a WebView cannot download); a browser downloads as usual. */
  async function take(f: Row) {
    const name = f.name, url = `/api/files/get?name=${encodeURIComponent(name)}${f.pc ? `&pc=${f.pc.id}` : ''}`;
    if (!native?.saveStart) { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); return; }
    getting = keyOf(f);
    try {
      say(`✓ ${t('savedTo', { where: await saveHere(name, await (await fetch(url)).blob()) })}`);
    } catch { say(t('actionFailed')); }
    getting = '';
  }

  /** From one computer to another, a piece at a time through this phone. */
  async function pass(f: Row, pc: PcView) {
    const key = keyOf(f), id = crypto.randomUUID();
    asking = null;
    if (key in passing) return;
    passing[key] = 0;
    try {
      for (let at = 0; ;) {
        const r = await api<{ at: number; size: number; done: boolean }>('POST', `/api/files/pass?pc=${f.pc!.id}`, { name: f.name, to: pc.id, id, at });
        passing[key] = Math.round((r.at / Math.max(1, r.size)) * 100);
        if (r.done) break;
        at = r.at;
      }
      say(`✓ ${t('filePassed', { file: f.name, name: pc.name })}`);
    } catch { say(t('fileNotPassed', { file: f.name, name: pc.name })); }
    delete passing[key];
  }
</script>

<div class="desk files" class:many={pcs.length > 0} bind:this={root}>
  <span class="label"><Upload size="1.1em" />{title || t('sendFiles')}</span>
  <input bind:this={picker} type="file" multiple hidden onchange={(e) => picked(e.currentTarget.files)} />
  <div class="send">
    {#if pcs.length}
      <span class="small extra">{t('sendTo')}</span>
      <div class="to" role="group" aria-label={t('sendTo')}>
        {#each pcs as p (p.id)}
          {@const Icon = systemIcon[p.system]}
          <button aria-pressed={p.id === to?.id} onclick={() => (chosen = p.id)}><Icon size="1.2em" /><span>{p.name}</span>{#if p.id === to?.id}<Check size="1.1em" />{/if}</button>
        {/each}
      </div>
    {/if}
    <button class="drop" onclick={() => picker?.click()}><Upload size="1.4em" /><b>{t('pickFiles')}</b><small class="small extra">{t('filesArrive')}</small></button>
    {#each sending as r}<div class="item"><span class="grow">{r.name}</span><span class="bar" style:--p="{r.pct}%"></span></div>{/each}
  </div>
  <div class="list">
    {#each rows as f (keyOf(f))}
      {@const key = keyOf(f)}
      <div class="item">
        <Download size="1.1em" /><span class="name"><b>{f.name}</b><small class="small">{f.pc ? `${t('fileFrom', { name: f.pc.name })} · ` : ''}{size(f.size)}</small></span>
        {#if key in passing}<span class="small num">{passing[key]} %</span><span class="bar" style:--p="{passing[key]}%"></span>
        {:else}
          <button class="chip" disabled={getting === key} onclick={() => take(f)}>{getting === key ? '…' : t(f.pc ? 'toPhone' : 'take')}</button>
          {#if f.pc}{@const away = others(f)}<button class="chip" onclick={() => (away.length === 1 ? pass(f, away[0]) : (asking = f))}><Send size="1em" /><span class="dest">{away.length === 1 ? away[0].name : t('toOther')}</span></button>{/if}
        {/if}
      </div>
    {:else}<span class="small extra">{t('outboxEmpty')}</span>{/each}
  </div>
  <div class="chips slide"><button class="chip" onclick={() => act('/api/files/open', { which: 'inbox' })}><Folder size="1em" />{t('openOnPc')}</button><button class="chip" onclick={() => act('/api/files/open', { which: 'outbox' })}><Folder size="1em" />{t('openOutbox')}</button></div>
</div>

{#if asking}
  {@const f = asking}
  <Popup title={t('fileWhere', { file: f.name })} closeLabel={t('close')} onclose={() => (asking = null)}>
    <div class="where">{#each others(f) as p (p.id)}{@const Icon = systemIcon[p.system]}<button onclick={() => pass(f, p)}><Icon size="1.5em" />{p.name}</button>{/each}</div>
  </Popup>
{/if}

<style>
  .drop { border: 1.5px dashed color-mix(in srgb, var(--text) 25%, transparent); background: none; border-radius: calc(14px * var(--round)); padding: 12px; color: var(--text); display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .drop b { font-size: .9rem; font-weight: 600; }
  /* One short row: the title and hints go, the button lies flat, so both folder buttons still fit. */
  @container (max-height: 9rem) {
    .label, .extra { display: none; }
    .drop { flex-direction: row; justify-content: center; padding: 6px 10px; gap: 8px; }
  }
  @container (max-height: 9rem) and (max-width: 13rem) { .drop { font-size: .78rem; line-height: 1.1; padding: 4px 8px; } .drop :global(svg) { display: none; } }
  .send { flex: none; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .to { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .to button { flex: 1 0 auto; max-width: 14rem; min-height: 44px; display: flex; align-items: center; gap: 8px; padding: 6px 12px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: none; color: var(--text); font: inherit; font-size: .88rem; }
  .to span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  .to [aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 20%, transparent); }
  .to button > :global(svg) { flex: none; }
  .name { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .name b { font-weight: 500; font-size: .88rem; } .name b, .name small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item > :global(svg), .item .chip { flex: none; }
  .many .item .chip { min-height: 38px; white-space: nowrap; }
  .dest { max-width: 6.5rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .num { flex: none; font-variant-numeric: tabular-nums; }
  /* Several computers and a wide widget: where to send at the left, what can be taken at the right. */
  @container cell (min-aspect-ratio: 5 / 4) {
    .files.many { display: grid; grid-template-columns: minmax(8.5rem, 2fr) minmax(0, 5fr); grid-template-rows: auto minmax(0, 1fr) auto; column-gap: 14px; }
    .many > .label { grid-column: 1 / -1; }
    .many .send { grid-row: 2 / -1; min-height: 0; overflow-y: auto; scrollbar-width: none; }
    .many .to { flex-direction: column; }
    .many .to button { flex: none; }
    .many .send .drop { margin-top: auto; padding: 8px; }
    .many .extra { display: none; }
    .many .list .extra { display: block; }
  }
  /* One row tall: where to and which at the left, the first to take at the right. */
  @container cell (min-aspect-ratio: 5 / 4) and (max-height: 13rem) {
    .files.many { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); grid-template-rows: minmax(0, 1fr); }
    .many .chips { display: none; }
    .many .send { grid-row: 1; }
    .many .to { flex-direction: row; } .many .to button { flex: 1 0 auto; }
    .many .send .drop { margin: 0; min-width: 0; } .many .drop b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .many .label { display: none; }
  }
  /* Upright or square: the button lies flat and the folders wait, so what can be taken has room. */
  @container cell (max-aspect-ratio: 5 / 4) {
    .many .drop { flex-direction: row; justify-content: center; padding: 8px 10px; gap: 8px; min-height: 46px; }
    .many .drop .small, .many .send > .extra { display: none; }
  }
  @container cell (max-height: 20rem) and (max-aspect-ratio: 5 / 4) { .many .chips { display: none; } }
  @container cell (max-width: 27rem) { .many .item { flex-wrap: wrap; row-gap: 4px; } .many .name { flex-basis: calc(100% - 2.5rem); } .many .item .chip { flex: 1; min-width: 0; justify-content: center; padding: 6px 8px; } }
  .where { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: 10px; }
  .where button { min-height: 72px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--line); border-radius: calc(14px * var(--round)); background: none; color: var(--text); font: inherit; }
  .bar { flex: none; width: 5rem; height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--accent) var(--p), var(--line) var(--p)); }
</style>

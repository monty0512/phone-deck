<script lang="ts">
  import Upload from '@tabler/icons-svelte/icons/file-upload';
  import Download from '@tabler/icons-svelte/icons/file-download';
  import Folder from '@tabler/icons-svelte/icons/folder-open';
  import { onMount } from 'svelte';
  import type { Files } from '../../shared/desk.ts';
  import { api } from './api.ts';
  import { native } from './dictation.ts';
  import type { T } from './i18n.ts';
  import { saveHere } from './savefile.ts';
  import { whileSeen } from './seen.ts';
  import './desk.css';

  interface Props { title: string; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, t, act, say }: Props = $props();

  let files = $state.raw<Files | null>(null);
  let sending = $state<{ name: string; pct: number }[]>([]);
  let getting = $state('');
  let root = $state<HTMLElement>();
  let picker = $state<HTMLInputElement>();

  async function load() { try { files = await api<Files>('GET', '/api/files'); } catch { /* keeps the last */ } }
  onMount(() => whileSeen(root!, load, 10_000));

  const size = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

  /** In pieces of 1 MB, so it goes the same way when the phone itself is the server. */
  async function upload(file: File): Promise<boolean> {
    const row = { name: file.name, pct: 0 };
    sending = [...sending, row];
    const id = crypto.randomUUID();
    const piece = 1024 * 1024;
    try {
      for (let at = 0; at < file.size || at === 0; at += piece) {
        const last = at + piece >= file.size;
        const r = await fetch(`/api/files/part?id=${id}&name=${encodeURIComponent(file.name)}&at=${at}&last=${last ? 1 : 0}`, { method: 'POST', body: file.slice(at, at + piece) });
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
    let ok = 0;
    for (const f of all) if (await upload(f)) ok++;
    if (all.length) say(ok === all.length ? `✓ ${t('filesSent', { n: String(ok) })}` : t('filesFailed', { n: String(all.length - ok) }));
  }

  /** The Android app saves into Downloads itself (a WebView cannot download); a browser downloads as usual. */
  async function take(name: string) {
    const url = `/api/files/get?name=${encodeURIComponent(name)}`;
    if (!native?.saveStart) { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); return; }
    getting = name;
    try {
      say(`✓ ${t('savedTo', { where: await saveHere(name, await (await fetch(url)).blob()) })}`);
    } catch { say(t('actionFailed')); }
    getting = '';
  }
</script>

<div class="desk" bind:this={root}>
  <span class="label"><Upload size="1.1em" />{title || t('sendFiles')}</span>
  <input bind:this={picker} type="file" multiple hidden onchange={(e) => picked(e.currentTarget.files)} />
  <button class="drop" onclick={() => picker?.click()}><Upload size="1.4em" /><b>{t('pickFiles')}</b><small class="small extra">{t('filesArrive')}</small></button>
  {#each sending as r}<div class="item"><span class="grow">{r.name}</span><span class="bar" style:--p="{r.pct}%"></span></div>{/each}
  <div class="list">
    {#each files?.outbox ?? [] as f (f.name)}
      <div class="item"><Download size="1.1em" /><span class="grow">{f.name}<small class="small"> · {size(f.size)}</small></span><button class="chip" disabled={getting === f.name} onclick={() => take(f.name)}>{getting === f.name ? '…' : t('take')}</button></div>
    {:else}<span class="small extra">{t('outboxEmpty')}</span>{/each}
  </div>
  <div class="chips slide"><button class="chip" onclick={() => act('/api/files/open', { which: 'inbox' })}><Folder size="1em" />{t('openOnPc')}</button><button class="chip" onclick={() => act('/api/files/open', { which: 'outbox' })}><Folder size="1em" />{t('openOutbox')}</button></div>
</div>

<style>
  .drop { border: 1.5px dashed color-mix(in srgb, var(--text) 25%, transparent); background: none; border-radius: 14px; padding: 12px; color: var(--text); display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .drop b { font-size: .9rem; font-weight: 600; }
  /* One short row: the title and hints go, the button lies flat, so both folder buttons still fit. */
  @container (max-height: 9rem) {
    .label, .extra { display: none; }
    .drop { flex-direction: row; justify-content: center; padding: 6px 10px; gap: 8px; }
  }
  .bar { width: 5rem; height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--accent) var(--p), var(--line) var(--p)); }
</style>

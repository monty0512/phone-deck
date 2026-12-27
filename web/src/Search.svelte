<script lang="ts">
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import AppIcon from '@tabler/icons-svelte/icons/apps';
  import File from '@tabler/icons-svelte/icons/file';
  import Folder from '@tabler/icons-svelte/icons/folder';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Microphone from '@tabler/icons-svelte/icons/microphone';
  import World from '@tabler/icons-svelte/icons/world';
  import { onMount } from 'svelte';
  import { findApps, webSearch, type FoundApp, type FoundFile } from '../../shared/search.ts';
  import type { Fan } from '../../shared/fans.ts';
  import type { Lang } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { canListen, listen } from './dictation.ts';
  import { openSports } from './fans.svelte.ts';
  import { bytes } from './format.ts';
  import type { Key, T } from './i18n.ts';
  import { openOnPc } from './net.ts';
  import Popup from './Popup.svelte';

  /** Finds an app, a file or something on the web, and opens it on the PC. */
  interface Props { lang: Lang; fans: Fan[]; t: T; say: (text: string) => void; onclose: () => void }
  let { lang, fans, t, say, onclose }: Props = $props();

  type Kind = 'all' | 'apps' | 'files' | 'web';
  const kinds: [Kind, Key][] = [['all', 'searchAll'], ['apps', 'searchApps'], ['files', 'searchFiles'], ['web', 'searchWeb']];
  let kind = $state<Kind>('all');
  let query = $state('');
  let box = $state<HTMLInputElement>();
  let hearing = $state(false);
  let apps = $state.raw<FoundApp[] | null>(null);
  let files = $state.raw<FoundFile[] | null>([]);
  /** The words the files on screen belong to; until it catches up, the search is still running. */
  let filesFor = $state('');
  let noIcon = $state<Record<string, boolean>>({});
  let busy = $state('');

  onMount(() => {
    box?.focus();
    void api<{ list: FoundApp[] }>('GET', '/api/search/apps').then((r) => (apps = r.list), () => (apps = []));
  });

  const q = $derived(query.trim());
  const foundApps = $derived(kind === 'files' || kind === 'web' ? [] : findApps(apps ?? [], q, kind === 'all' ? 4 : 30));
  /** Sports and whoever is followed open here, on the phone, and not on the PC. */
  const simple = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const sports = $derived.by(() => {
    const x = simple(q);
    if (x.length < 3 || kind !== 'all') return [];
    return [...(['deportes', 'sports', simple(t('spTeams'))].some((w) => w.startsWith(x)) ? [{ id: '', name: t('w_sports') }] : []), ...fans.filter((f) => simple(f.name).includes(x)).slice(0, 3).map((f) => ({ id: f.id, name: f.name }))];
  });
  const wantFiles = $derived(q.length >= 2 && (kind === 'all' || kind === 'files'));
  const foundFiles = $derived(wantFiles && filesFor === q ? (files ?? []).slice(0, kind === 'all' ? 6 : 20) : []);
  const searching = $derived((wantFiles && filesFor !== q) || (!apps && !!q && kind !== 'files' && kind !== 'web'));
  $effect(() => {
    const words = q;
    if (!wantFiles) return;
    // Waits for a pause in the typing, and only the last question's answer counts.
    let last = true;
    const timer = setTimeout(async () => {
      const r = await api<{ list: FoundFile[] | null }>('GET', `/api/search/files?q=${encodeURIComponent(words)}`).catch(() => ({ list: null }));
      if (last) { files = r.list; filesFor = words; }
    }, 350);
    return () => { last = false; clearTimeout(timer); };
  });

  async function open(key: string, body: object) {
    if (busy) return;
    busy = key;
    const r = await api<{ ok: boolean }>('POST', '/api/search/open', body).catch(() => null);
    busy = '';
    say(r?.ok ? t('openedOnPc') : t('actionFailed'));
    if (r?.ok) onclose();
  }
  const openApp = (a: FoundApp) => open(a.target, { target: a.target });
  const openFile = (f: FoundFile, folder = f.run) => open(f.path, { path: f.path, folder });
  async function web() {
    if (!q) return;
    const ok = await openOnPc(webSearch(q));
    say(t(ok ? 'openedOnPc' : 'actionFailed'));
    if (ok) onclose();
  }
  function enter() {
    box?.blur();
    if (sports[0]) { onclose(); openSports(sports[0].id ? { fan: sports[0].id } : {}); }
    else if (kind !== 'web' && foundApps[0]) void openApp(foundApps[0]);
    else if (kind !== 'web' && foundFiles[0]) void openFile(foundFiles[0]);
    else if (kind === 'web' || (kind === 'all' && !searching)) void web();
  }
  function talk() {
    hearing = true;
    listen(lang, (words) => { hearing = false; if (words) query = words.replace(/[.?!]+$/, ''); }, () => { hearing = false; say(t('dictationFailed')); });
  }
  const day = (time: number) => new Date(time).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: new Date(time).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
</script>

<Popup wide title={t('searchPc')} closeLabel={t('close')} {onclose}>
  <form onsubmit={(e) => { e.preventDefault(); enter(); }}>
    <Lens size="1.2em" />
    <input bind:this={box} bind:value={query} type="text" inputmode="search" enterkeyhint="search" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={t(hearing ? 'listening' : 'searchHint')} aria-label={t('searchPc')} />
    {#if canListen}<button type="button" class="mic" class:on={hearing} aria-label={t('dictate')} onclick={talk}><Microphone size="1.25em" /></button>{/if}
  </form>
  <div class="chips">{#each kinds as [id, label] (id)}<button aria-pressed={kind === id} onclick={() => (kind = id)}>{t(label)}</button>{/each}</div>
  <div class="found">
    {#each sports as s (s.id)}
      <button class="hit" data-sports={s.id} onclick={() => { onclose(); openSports(s.id ? { fan: s.id } : {}); }}><span class="pic"><Ball size="1.4em" /></span><span class="about"><b>{s.name}</b><small>{t('spOnPhone')}</small></span><span class="go">{t('spOpenHere')}</span></button>
    {/each}
    {#each foundApps as a (a.target)}
      <button class="hit" disabled={busy === a.target} onclick={() => openApp(a)}>
        <span class="pic">{#if noIcon[a.target]}<AppIcon size="1.4em" />{:else}<img src="/api/search/icon?target={encodeURIComponent(a.target)}" alt="" onerror={() => (noIcon[a.target] = true)} />{/if}</span>
        <span class="about"><b>{a.name}</b><small>{t('searchApp')}</small></span><span class="go">{t('searchOpen')}</span>
      </button>
    {/each}
    {#each foundFiles as f (f.path)}
      <button class="hit" disabled={busy === f.path} onclick={() => openFile(f)}>
        <span class="pic">{#if f.dir}<Folder size="1.4em" />{:else}<File size="1.4em" />{/if}</span>
        <span class="about"><b>{f.name}</b><small>{#if f.run}<span class="only">{t('searchShow')} · </span>{/if}{f.dir ? '' : `${bytes(f.size, lang)} · `}{day(f.time)} · {f.folder}</small></span><span class="go">{t(f.run ? 'searchShow' : 'searchOpen')}</span>
      </button>
    {/each}
    {#if q && kind !== 'apps' && kind !== 'files'}
      <button class="hit" onclick={web}><span class="pic"><World size="1.4em" /></span><span class="about"><b>{t('searchWebFor', { q })}</b><small>Google</small></span><span class="go">{t('searchOpen')}</span></button>
    {/if}
    {#if !q}<p>{t('searchStart')}</p>
    {:else if searching}<p role="status">{t('searchBusy')}</p>
    {:else if wantFiles && files === null}<p>{t('searchNoIndex')}</p>
    {:else if kind !== 'web' && !foundApps.length && !foundFiles.length && !sports.length}<p>{t('searchNone')}</p>{/if}
  </div>
</Popup>

<style>
  form { display: flex; align-items: center; gap: 10px; flex: none; padding: 0 4px 0 14px; border: 1px solid var(--line); border-radius: var(--pill); background: var(--bg); color: var(--muted); }
  form:focus-within { border-color: var(--accent); }
  form input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--text); font: inherit; font-size: 1rem; padding: 11px 0; }
  .mic { border: 0; background: none; color: var(--accent); width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; }
  .mic.on { background: var(--danger); color: #fff; }
  .chips { display: flex; gap: 8px; flex: none; }
  .chips button { border: 0; border-radius: var(--pill); padding: 0 16px; min-height: 36px; font: inherit; font-size: .88rem; color: var(--text); background: color-mix(in srgb, var(--text) 8%, transparent); }
  .chips button[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .found { display: flex; flex-direction: column; min-height: 6rem; }
  .hit { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 5px 2px; border: 0; border-bottom: 1px solid var(--line); background: none; color: var(--text); font: inherit; text-align: left; min-width: 0; }
  .hit:disabled { opacity: .5; }
  .pic { width: 2rem; height: 2rem; flex: none; display: grid; place-items: center; color: var(--accent); }
  .pic img { width: 100%; height: 100%; object-fit: contain; }
  .about { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .about b, .about small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .about b { font-weight: 600; }
  .about small { color: var(--muted); font-size: .78rem; }
  .go { flex: none; font-size: .82rem; color: var(--accent); }
  .only { display: none; }
  @media (max-width: 480px) { .go { display: none; } .only { display: inline; color: var(--accent); } }
  p { color: var(--muted); font-size: .9rem; margin: 10px 2px; }
</style>

<script lang="ts">
  import Bookmark from '@tabler/icons-svelte/icons/bookmark';
  import Check from '@tabler/icons-svelte/icons/check';
  import Down from '@tabler/icons-svelte/icons/download';
  import Plug from '@tabler/icons-svelte/icons/plug';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Up from '@tabler/icons-svelte/icons/file-upload';
  import { onMount } from 'svelte';
  import type { Page } from '../../shared/layout.ts';
  import { addedPage, kinds, needsOf, readyPages, withApp, type Need, type PageKind } from '../../shared/readypages.ts';
  import type { T } from './i18n.ts';
  import { appSource } from './knob.ts';
  import { downloadPage, readKept, takeFile, writeKept, type Door } from './kept.ts';
  import { isUpright, pageName, type Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import Mini from './Mini.svelte';
  import { pageIcon } from './pageicons.ts';
  import PageView from './PageView.svelte';
  import Popup from './Popup.svelte';

  /** Pages ready to be added, and those someone kept. The same on the phone and on the PC: a tap shows one large before it is added. */
  interface Props { pages: Page[]; live: Live; shape: Shape; /** The screen they are for. */ size: [number, number]; door: Door; now: number; t: T; cover?: string; start?: 'all' | 'mine'
    add: (p: Page) => void; drop: (id: string) => void; onclose: () => void }
  let { pages, live, shape, size, door, now, t, cover = '', start = 'all', add, drop, onclose }: Props = $props();

  type Tab = 'all' | 'mine' | PageKind;
  const all = readyPages();
  // svelte-ignore state_referenced_locally
  let tab = $state<Tab>(start), open = $state.raw<{ page: Page; mine: boolean } | null>(null), kept = $state.raw<Page[] | null>(null), note = $state(''), picker = $state<HTMLInputElement>(), sure = $state(false);
  const load = async () => { kept = await readKept(door).catch(() => []); };
  onMount(() => void load());
  const owned = (id: string) => pages.some((p) => p.id === id);
  const shown = $derived(tab === 'mine' ? [] : all.filter((x) => tab === 'all' || x.kind === tab).map((x) => x.page));
  const mine = $derived(tab === 'mine' || tab === 'all' ? kept ?? [] : []);
  /** What it needs and is not there now. */
  const lacks = (p: Page): Need[] => needsOf(p).filter((n) => (n === 'obs' ? !live.snap?.obs : !live.ai?.on.github || !live.ai.github || !!live.ai.github.problem));
  const brand: Record<Need, string> = { obs: 'OBS', github: 'GitHub' };
  let body = $state<HTMLElement>();
  $effect(() => { void tab; body?.scrollTo({ top: 0 }); });

  function toggle() {
    const { page, mine } = open!;
    if (!mine && owned(page.id)) { if (pages.length > 1) drop(page.id); return; }
    add(mine ? addedPage(page, crypto.randomUUID()) : page);
    note = `✓ ${t('pgAdded', { name: pageName(page, t) })}`;
  }
  async function forget() {
    if (!sure) { sure = true; return; }
    const id = open!.page.id;
    try { await writeKept(door, (kept ?? []).filter((p) => p.id !== id)); open = null; } catch { note = t('actionFailed'); }
    sure = false; void load();
  }
  async function take(file: File | undefined) {
    if (picker) picker.value = '';
    if (!file) return;
    const name = await takeFile(door, file, t).catch(() => null);
    note = name === null ? t('pgFileBad') : `✓ ${t('pgKept', { name })}`;
    await load();
  }
  async function download() { try { const where = await downloadPage(open!.page); note = `✓ ${where || t('pgFileSaved')}`; } catch { note = t('actionFailed'); } }
  const leave = () => { note = ''; sure = false; if (open) open = null; else onclose(); };
</script>

{#snippet card(p: Page, isMine: boolean)}
  {@const Icon = pageIcon(p, shape.form)}
  {@const missing = lacks(p)}
  <button class="card" data-ready={p.id} onclick={() => { const a = live.snap?.audio?.apps[0]; note = ''; sure = false; open = { page: isMine ? p : withApp(p, a ? appSource(a.id, a.name) : 'light'), mine: isMine }; }}>
    <Mini page={p} {shape} {t} {cover} />
    <span class="who"><Icon size="1.15em" /><b>{pageName(p, t)}</b></span>
    <small class:have={!isMine && owned(p.id)} class:lack={!owned(p.id) && missing.length}>
      {#if isMine}<Bookmark size="1.1em" />{t('pgMine')}{:else if owned(p.id)}<Check size="1.1em" />{t('pgHave')}{:else if missing.length}<Plug size="1.1em" />{t('pgNeeds', { what: brand[missing[0]] })}{:else}{t(`pgs_${p.id}` as never)}{/if}
    </small>
  </button>
{/snippet}

<Popup wide tall title={open ? pageName(open.page, t) : t('pgTitle')} closeLabel={t(open ? 'back' : 'close')} onclose={leave} onback={open ? leave : undefined}>
  {#snippet tools()}
    {#if open}
      {@const have = !open.mine && owned(open.page.id)}
      <button class="pill" class:go={!have} disabled={have && pages.length < 2} onclick={toggle}>{#if have}<Trash size="1.15em" />{t('pgDrop')}{:else}<Plus size="1.15em" />{t('pgAdd')}{/if}</button>
    {/if}
  {/snippet}
  {#if open}
    <PageView page={open.page} {shape} {size} {live} {t} {now} />
    {@const missing = lacks(open.page)}
    {#if open.mine}<div class="chips"><button class="pill" onclick={download}><Down size="1.15em" />{t('pgDownload')}</button><button class="pill bad" onclick={forget}><Trash size="1.15em" />{t(sure ? 'pgForgetSure' : 'pgForget')}</button></div>{/if}
    {#if note || missing.length}<p class="note" role="status">{note || t('pgNeedsLong', { what: brand[missing[0]] })}</p>{/if}
  {:else}
    <div class="chips">{#each ['all', ...kinds, 'mine'] as Tab[] as k (k)}<button aria-pressed={tab === k} onclick={() => { tab = k; note = ''; }}>{t(`pgk_${k}`)}</button>{/each}</div>
    {#if note}<p class="note" role="status">{note}</p>{/if}
    <div class="cards" class:upright={isUpright(shape)} bind:this={body}>
      {#each mine as p (p.id)}{@render card(p, true)}{/each}
      {#each shown as p (p.id)}{@render card(p, false)}{/each}
      {#if tab === 'mine'}
        <button class="card blank" onclick={() => picker?.click()}><span class="empty"><Up size="1.8em" /></span><span class="who"><b>{t('pgFile')}</b></span><small>{t('pgFileHelp')}</small></button>
        {#if kept && !kept.length}<p class="none">{t('pgNone')}</p>{/if}
      {/if}
    </div>
    <input type="file" accept="application/json,.json" hidden bind:this={picker} onchange={(e) => void take(e.currentTarget.files?.[0])} />
  {/if}
</Popup>

<style>
  .chips { flex: none; display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .chips button, .pill { flex: none; display: inline-flex; align-items: center; gap: 7px; min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 15px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; white-space: nowrap; }
  .chips [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  .pill { font-weight: 600; } .pill:disabled { opacity: .45; }
  .pill.go { background: var(--accent); color: var(--on-accent); }
  .pill.bad { color: var(--danger); }
  .cards { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr)); align-content: start; gap: 12px; padding: 2px; }
  .cards.upright { grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); }
  .card { min-width: 0; display: flex; flex-direction: column; gap: 5px; padding: 6px; border: 1.5px solid var(--line); border-radius: calc(15px * var(--round)); background: none; color: var(--text); font: inherit; text-align: left; }
  .card > :global(.mini), .empty { width: 100%; box-sizing: border-box; aspect-ratio: 16 / 8.6; }
  .upright .card > :global(.mini), .upright .empty { aspect-ratio: 10 / 14; }
  .empty { display: grid; place-items: center; border: 1.5px dashed var(--line); border-radius: calc(10px * var(--round)); color: var(--accent); }
  .who { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 3px; }
  .who > :global(svg) { flex: none; color: var(--accent); }
  .who b { font-weight: 600; font-size: .95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { display: flex; align-items: center; gap: 4px; padding: 0 3px 2px; color: var(--muted); font-size: .8rem; line-height: 1.25; }
  .have { color: var(--ok); } .lack { color: var(--warn); }
  .note { flex: none; margin: 0; font-size: .9rem; color: var(--muted); }
  .none { align-self: center; margin: 0; padding: 0 8px; color: var(--muted); font-size: .9rem; }
  @media (orientation: portrait) and (max-width: 640px) { .pill { padding: 5px 11px; font-size: .88rem; } .pill.go :global(svg) { display: none; } }
</style>

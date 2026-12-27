<script lang="ts">
  import { untrack } from 'svelte';
  import Shop from '@tabler/icons-svelte/icons/building-store';
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import type { Look } from '../../shared/layout.ts';
  import type { Game, Store } from '../../shared/types.ts';
  import { api, keepRead, lastRead } from './api.ts';
  import GameCover from './GameCover.svelte';
  import { asCover, choice, chooseStore, ownPicture, played, recent, setPicture, storeInfo, storesOf } from './games.svelte.ts';
  import GamesBig from './GamesBig.svelte';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { longPress } from './sortable.ts';
  import StoreMark from './StoreMark.svelte';

  /** The installed games as covers; a tap opens one on the PC through its store. */
  interface Props { title: string; look?: Look; lang?: string; /** The PC whose games these are. */ host: string; running: string | null; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, look: style = '', lang = 'es', host, running, t, act, say }: Props = $props();

  let list = $state<Game[] | null | undefined>(untrack(() => lastRead(`games ${host}`)));
  const look = () => { list = undefined; void api<{ list: Game[] | null }>('GET', '/api/games').then((r) => (list = r.list), () => (list = null)); };
  let order = $state<'recent' | 'all'>('recent');
  // Only one store's games, when there are several; the choice is kept.
  const from = $derived(list ? storesOf(list) : []);
  const only = $derived(from.length > 1 && from.some((x) => x.id === choice.store) ? choice.store : '');
  const here = $derived((list ?? []).filter((g) => !only || g.store === only));
  // A style that would not be read at this size leaves its place to the shelf.
  let boxW = $state(0), boxH = $state(0);
  const as = $derived<Look>(!boxW ? style : (style === 'featured' && (boxW < 250 || boxH < 95)) || (style === 'carousel' && (boxW < 170 || boxH < 150)) || (style === 'list' && (boxW < 130 || boxH < 85)) ? '' : style);
  let choosing = $state(false), changing = $state<Game | null>(null), file = $state<HTMLInputElement>(), shelf = $state<HTMLElement>();
  const toStart = () => shelf?.scrollTo({ left: 0, behavior: 'instant' });
  function see(s: Store | '') { chooseStore(s); letter = ''; picking = false; choosing = false; toStart(); }
  function sort(by: typeof order) { order = by; letter = ''; toStart(); }
  $effect(() => { if (running) played(running); });
  // Covers as big as the widget allows: only as many rows as it takes to see them all, and never too small to touch.
  let shelfHeight = $state(0), shelfWidth = $state(0);
  const rows = $derived.by(() => {
    let n = 1;
    while (n < 4 && shelfHeight / (n + 1) >= 94 && shown.length > n * Math.max(1, Math.floor((shelfWidth + 8) / (((shelfHeight - 8 * (n - 1)) / n) * (2 / 3) + 8)))) n++;
    return n;
  });
  const coverWidth = $derived(Math.max(40, ((shelfHeight - 8 * (rows - 1)) / rows) * (2 / 3)));
  // A–Z: the letters that have games; one chosen shows only those, in order.
  let letter = $state('');
  let picking = $state(false);
  const initial = (name: string) => { const c = name.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
  const letters = $derived(list ? [...new Set(here.map((g) => initial(g.name)))].sort((a, b) => (a === '#' ? -1 : b === '#' ? 1 : a.localeCompare(b))) : []);
  const shown = $derived.by(() => {
    if (!list) return [];
    if (letter) return here.filter((g) => initial(g.name) === letter).sort((a, b) => a.name.localeCompare(b.name));
    return order === 'recent' ? recent(here) : [...here].sort((a, b) => a.name.localeCompare(b.name));
  });
  function choose(l: string) { letter = l; picking = false; }

  $effect(() => {
    let live = true;
    const load = () => api<{ list: Game[] | null }>('GET', '/api/games').then((r) => { keepRead(`games ${host}`, r.list); if (live) list = r.list; }).catch(() => { if (live && list === undefined) list = null; });
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => { live = false; clearInterval(id); };
  });

  async function open(g: Game) {
    say(t('opening', { name: g.name }));
    const r = await act('/api/games', { id: g.id });
    if (r?.ok) played(g.id); else say(t('gameFailed', { name: g.name }));
  }
  /** Somebody's own picture for a game. */
  async function picked(f: File | undefined) {
    const g = changing;
    if (!f || !g) return;
    let made = '';
    try { made = await asCover(f); } catch { /* not a picture */ }
    say(!made ? t('gameArtBad') : (await setPicture(g.id, made)) ? t('gameArtDone') : t('gameArtFull'));
    if (file) file.value = '';
  }
</script>

{#snippet storeList()}
  <button aria-pressed={!only} onclick={() => see('')}>{t('allStores')}<small>{list?.length}</small></button>
  {#each from as x (x.id)}<button aria-pressed={only === x.id} onclick={() => see(x.id)}><StoreMark store={x.id} />{storeInfo[x.id].name}<small>{x.n}</small></button>{/each}
{/snippet}

<div class="games" class:styled={as} class:over={as === 'featured' && !!list?.length && !picking} bind:clientWidth={boxW} bind:clientHeight={boxH}>
  <div class="head">
    <span class="label"><Gamepad size="1.1em" />{title || t('w_games')}</span>
    {#if list?.length}
      {#if from.length > 1}<button class="az which" class:on={only} aria-label={t('gameStore')} onclick={() => (choosing = true)}>{#if only}<StoreMark store={only} />{:else}<Shop size="1.2em" />{/if}<span>{only ? storeInfo[only].name : t('allStores')}</span></button>{/if}
      <span class="tabs">
        <button class="tab wide" aria-pressed={!letter && order === 'recent'} onclick={() => sort('recent')}>{t('recent')}</button>
        <button class="tab wide" aria-pressed={!letter && order === 'all'} onclick={() => sort('all')}>{t('allGames')}</button>
      </span>
      <button class="az" class:on={letter || picking} aria-expanded={picking} onclick={() => (picking = !picking)}>{letter || 'A–Z'}</button>
    {/if}
  </div>
  {#if from.length > 1}<div class="stores" role="group" aria-label={t('gameStore')}>{@render storeList()}</div>{/if}
  {#if list === undefined}<span class="note">{t('loading')}</span>
  {:else if list === null}<span class="note">{t('windowsOnly')}</span>
  {:else if !list.length}<div class="nothing"><Gamepad size="2.2em" /><span class="note">{t('gamesEmpty')}</span><button onclick={look}>{t('gamesLook')}</button></div>
  {:else if picking}
    <div class="letters">
      <button class="l all" class:on={!letter} onclick={() => choose('')}>{t('allLetters')}</button>
      {#each letters as l (l)}<button class="l" class:on={letter === l} onclick={() => choose(l)}>{l}</button>{/each}
    </div>
  {:else if as}<GamesBig look={as} games={shown} {running} mark={from.length > 1 && !only} latest={order === 'recent' && !letter} {t} {lang} onopen={(g) => void open(g)} onhold={(g) => (changing = g)} />
  {:else}
    <div class="shelf" bind:this={shelf} bind:clientHeight={shelfHeight} bind:clientWidth={shelfWidth} style:--rows={rows} style:--cover="{coverWidth}px">
      {#each shown as g (g.id)}
        <button class="box" class:on={g.id === running} aria-label={g.name} title={g.name} use:longPress={() => (changing = g)} onclick={() => open(g)}><GameCover game={g} mark={from.length > 1 && !only} /></button>
      {/each}
    </div>
  {/if}
</div>

{#if choosing}
  <Popup title={t('gameStore')} closeLabel={t('close')} onclose={() => (choosing = false)}>
    <div class="stores in" role="group" aria-label={t('gameStore')}>{@render storeList()}</div>
    <div class="stores in" role="group" aria-label={t('sortBy')}><button aria-pressed={order === 'recent'} onclick={() => { sort('recent'); choosing = false; }}>{t('recent')}</button><button aria-pressed={order === 'all'} onclick={() => { sort('all'); choosing = false; }}>{t('allGames')}</button></div>
  </Popup>
{/if}
{#if changing}
  {@const g = changing}
  <Popup title={g.name} closeLabel={t('close')} onclose={() => (changing = null)}>
    <div class="own"><div class="look"><GameCover game={g} /></div>
      <div class="do"><span>{t('gameArtHelp')}</span><button class="go" onclick={() => file?.click()}>{t('gameArtPick')}</button>{#if ownPicture(g.id)}<button onclick={async () => { if (!(await setPicture(g.id, ''))) say(t('gameArtFull')); }}>{t('gameArtDrop')}</button>{/if}</div></div>
    <input bind:this={file} type="file" accept="image/*" hidden onchange={(e) => picked(e.currentTarget.files?.[0])} />
  </Popup>
{/if}

<style>
  .games { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; container: games / size; }
  /* The other styles keep the room for the games: the stores go in their button. */
  .styled .stores:not(.in) { display: none; } .styled .which.which { display: inline-flex; }
  .over { color: #fff; --text: #fff; --muted: rgb(255 255 255 / .8); } .over .head { position: relative; z-index: 1; }
  .nothing { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; color: var(--accent); overflow: hidden; }
  .nothing button { flex: none; border: 0; border-radius: var(--pill); padding: 8px 18px; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); font: inherit; font-weight: 600; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; }
  .tabs { display: flex; gap: 4px; }
  @container games (max-width: 16rem) { .tabs { display: none; } }
  .head .label { margin-right: auto; min-width: 0; overflow: hidden; white-space: nowrap; }
  .az.az { flex: none; min-height: 0; border: 1px solid color-mix(in srgb, var(--text) 20%, transparent); background: none; color: var(--muted); font: inherit; font-size: .8rem;
    padding: 1px 9px; border-radius: var(--pill); }
  .az.on { border-color: var(--accent); color: var(--accent); }
  /* The letters, as big as the widget allows. */
  .letters { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(2.2rem, 14cqmin, 3.4rem), 1fr)); grid-auto-rows: minmax(2.2rem, 1fr);
    gap: 6px; overflow-y: auto; overscroll-behavior-y: contain; align-content: start; }
  .l.l { min-height: 0; border: 0; border-radius: calc(10px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; font-weight: 600;
    font-size: clamp(.9rem, 6cqmin, 1.3rem); }
  .l.all { grid-column: span 2; font-size: .85rem; font-weight: 500; }
  .l.on { background: color-mix(in srgb, var(--accent) 28%, transparent); color: var(--accent); }
  .tabs .tab.tab { background: none; border: 0; color: var(--muted); font: inherit; font-size: .8rem; padding: 2px 8px; border-radius: var(--pill); min-height: 0; }
  .tabs .tab.tab[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  /* A swipe that finds no more games turns the page: with few of them, the widget would not let anyone past. */
  .shelf { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-template-rows: repeat(var(--rows, 1), minmax(0, 1fr)); grid-auto-columns: var(--cover);
    gap: 8px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; scroll-snap-type: x proximity; }
  .shelf::-webkit-scrollbar { display: none; }
  .box.box { width: 100%; height: 100%; min-height: 0; padding: 0; border: 0; border-radius: calc(10px * var(--round)); overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent);
    scroll-snap-align: start; box-shadow: 0 4px 12px rgb(0 0 0 / .3); transition: transform .12s; }
  .box:active { transform: scale(.94); }
  .box.on { outline: 2px solid var(--accent); outline-offset: -2px; }
  /* The stores: a row where it fits; a button that opens them where it does not. */
  .stores { flex: none; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
  .stores.in { flex-wrap: wrap; overflow: visible; gap: 8px; }
  .stores.stores button { flex: none; min-height: 36px; display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: var(--pill); padding: 4px 12px; font: inherit; font-size: .85rem; white-space: nowrap;
    background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); }
  .stores.in.in button { min-height: 46px; padding: 6px 16px; font-size: .95rem; }
  .stores small { opacity: .7; font-variant-numeric: tabular-nums; }
  .stores [aria-pressed='true'] { background: var(--accent); color: var(--on-accent, var(--bg)); }
  .which.which { display: none; align-items: center; gap: 5px; }
  @container games (max-height: 240px) or (max-width: 24rem) {
    .stores:not(.in) { display: none; } .which.which { display: inline-flex; }
    .tabs { display: none; }
  }
  @container games (max-width: 14rem) { .which span { display: none; } }
  .own { display: flex; gap: 18px; align-items: center; }
  .look { flex: none; width: 7rem; aspect-ratio: 2 / 3; border-radius: calc(10px * var(--round)); overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent); }
  .do { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
  .do button { min-height: 44px; border: 0; border-radius: var(--pill); padding: 8px 18px; font: inherit; font-weight: 600; background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); }
  .do .go { background: var(--accent); color: var(--on-accent, var(--bg)); }
</style>

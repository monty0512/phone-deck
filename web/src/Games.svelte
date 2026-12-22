<script lang="ts">
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import type { Game } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { cover, covers } from './games.ts';
  import type { T } from './i18n.ts';

  /** The installed games as covers; a tap opens one on the PC through its store. */
  interface Props { title: string; running: string | null; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, running, t, act, say }: Props = $props();

  let list = $state<Game[] | null | undefined>(undefined);
  const look = () => { list = undefined; void api<{ list: Game[] | null }>('GET', '/api/games').then((r) => (list = r.list), () => (list = null)); };
  let order = $state<'recent' | 'all'>('recent');
  let broken = $state<Record<string, number>>({});
  // Covers as tall as the widget allows: two rows when it is tall enough.
  let shelfHeight = $state(0);
  const rows = $derived(shelfHeight >= 230 ? 2 : 1);
  const coverWidth = $derived(Math.max(40, ((shelfHeight - 8 * (rows - 1)) / rows) * (2 / 3)));
  // A–Z: the letters that have games; one chosen shows only those, in order.
  let letter = $state('');
  let picking = $state(false);
  const initial = (name: string) => { const c = name.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
  const letters = $derived(list ? [...new Set(list.map((g) => initial(g.name)))].sort((a, b) => (a === '#' ? -1 : b === '#' ? 1 : a.localeCompare(b))) : []);
  const shown = $derived.by(() => {
    if (!list) return [];
    if (letter) return list.filter((g) => initial(g.name) === letter).sort((a, b) => a.name.localeCompare(b.name));
    return order === 'recent' ? list : [...list].sort((a, b) => a.name.localeCompare(b.name));
  });
  function choose(l: string) { letter = l; picking = false; }

  $effect(() => {
    let live = true;
    const load = () => api<{ list: Game[] | null }>('GET', '/api/games').then((r) => { if (live) list = r.list; }).catch(() => { if (live && list === undefined) list = null; });
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => { live = false; clearInterval(id); };
  });

  async function open(g: Game) {
    say(t('opening', { name: g.name }));
    const r = await act('/api/games', { id: g.id });
    if (!r?.ok) say(t('gameFailed', { name: g.name }));
  }
</script>

<div class="games">
  <div class="head">
    <span class="label"><Gamepad size="1.1em" />{title || t('w_games')}</span>
    {#if list?.length}
      <span class="tabs">
        <button class="tab wide" aria-pressed={!letter && order === 'recent'} onclick={() => { order = 'recent'; letter = ''; }}>{t('recent')}</button>
        <button class="tab wide" aria-pressed={!letter && order === 'all'} onclick={() => { order = 'all'; letter = ''; }}>{t('allGames')}</button>
      </span>
      <button class="az" class:on={letter || picking} aria-expanded={picking} onclick={() => (picking = !picking)}>{letter || 'A–Z'}</button>
    {/if}
  </div>
  {#if list === undefined}<span class="note">{t('loading')}</span>
  {:else if list === null}<span class="note">{t('windowsOnly')}</span>
  {:else if !list.length}<div class="nothing"><Gamepad size="2.2em" /><span class="note">{t('gamesEmpty')}</span><button onclick={look}>{t('gamesLook')}</button></div>
  {:else if picking}
    <div class="letters">
      <button class="l all" class:on={!letter} onclick={() => choose('')}>{t('allLetters')}</button>
      {#each letters as l (l)}<button class="l" class:on={letter === l} onclick={() => choose(l)}>{l}</button>{/each}
    </div>
  {:else}
    <div class="shelf" bind:clientHeight={shelfHeight} style:--rows={rows} style:--cover="{coverWidth}px">
      {#each shown as g (g.id)}
        <button class="box" class:on={g.id === running} aria-label={g.name} title={g.name} onclick={() => open(g)}>
          {#if (g.store === 'steam' && (broken[g.id] ?? 0) < covers) || (g.store === 'app' && !broken[g.id])}
            <img class:whole={g.store === 'app'} src={cover(g.app, broken[g.id] ?? 0)} alt="" loading="lazy" onerror={() => (broken[g.id] = (broken[g.id] ?? 0) + 1)} />
          {:else}<span class="letter"><b>{g.name}</b><small>{g.store === 'epic' ? 'Epic' : g.store === 'steam' ? 'Steam' : 'Mac'}</small></span>{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .games { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; container: games / size; }
  .nothing { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; color: var(--accent); overflow: hidden; }
  .nothing button { flex: none; border: 0; border-radius: 999px; padding: 8px 18px; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); font: inherit; font-weight: 600; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; }
  .tabs { display: flex; gap: 4px; }
  @container games (max-width: 16rem) { .tabs { display: none; } }
  .head .label { margin-right: auto; }
  .az.az { flex: none; min-height: 0; border: 1px solid color-mix(in srgb, var(--text) 20%, transparent); background: none; color: var(--muted); font: inherit; font-size: .8rem;
    padding: 1px 9px; border-radius: 999px; }
  .az.on { border-color: var(--accent); color: var(--accent); }
  /* The letters, as big as the widget allows. */
  .letters { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(2.2rem, 14cqmin, 3.4rem), 1fr)); grid-auto-rows: minmax(2.2rem, 1fr);
    gap: 6px; overflow-y: auto; overscroll-behavior-y: contain; align-content: start; }
  .l.l { min-height: 0; border: 0; border-radius: 10px; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; font-weight: 600;
    font-size: clamp(.9rem, 6cqmin, 1.3rem); }
  .l.all { grid-column: span 2; font-size: .85rem; font-weight: 500; }
  .l.on { background: color-mix(in srgb, var(--accent) 28%, transparent); color: var(--accent); }
  .tabs .tab.tab { background: none; border: 0; color: var(--muted); font: inherit; font-size: .8rem; padding: 2px 8px; border-radius: 999px; min-height: 0; }
  .tabs [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  /* A swipe that finds no more games turns the page: with few of them, the widget would not let anyone past.
     Covers in rows as tall as the widget allows (two rows when it is tall enough), sliding sideways. */
  .shelf { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-template-rows: repeat(var(--rows, 1), minmax(0, 1fr)); grid-auto-columns: var(--cover);
    gap: 8px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; scroll-snap-type: x proximity; }
  .shelf::-webkit-scrollbar { display: none; }
  .box.box { width: 100%; height: 100%; min-height: 0; padding: 0; border: 0; border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent);
    scroll-snap-align: start; box-shadow: 0 4px 12px rgb(0 0 0 / .3); transition: transform .12s; }
  .box:active { transform: scale(.94); }
  .box.on { outline: 2px solid var(--accent); outline-offset: -2px; }
  .box img { width: 100%; height: 100%; object-fit: cover; display: block; }
  /* A Mac's own game has its icon, not a cover. */
  .box img.whole { object-fit: contain; padding: 14%; box-sizing: border-box; }
  .letter { height: 100%; display: flex; flex-direction: column; justify-content: flex-end; gap: 2px; padding: 8px; text-align: left; color: var(--text);
    background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 35%, transparent), transparent); }
  .letter b { font-size: .8rem; line-height: 1.15; overflow-wrap: anywhere; }
  .letter small { font-size: .65rem; color: var(--muted); }
</style>

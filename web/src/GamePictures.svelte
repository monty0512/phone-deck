<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Photo from '@tabler/icons-svelte/icons/photo-plus';
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import type { Game } from '../../shared/types.ts';
  import { api } from './api.ts';
  import GameCover from './GameCover.svelte';
  import { asCover, ownPicture, recent, setPicture } from './games.svelte.ts';
  import type { Key, T } from './i18n.ts';
  import { sideways } from './sideways.ts';

  /** Somebody's own picture for each game: chosen, dragged from a folder or pasted. It is saved at once, for every panel. */
  let { t, running = null }: { t: T; running?: string | null } = $props();
  let list = $state<Game[] | null | undefined>(), id = $state(''), query = $state(''), file = $state<HTMLInputElement>(), over = $state(false), busy = $state(false);
  let told = $state<{ key: Key; bad: boolean } | null>(null);
  onMount(() => { api<{ list: Game[] | null }>('GET', '/api/games').then((r) => (list = r.list && recent(r.list)), () => (list = null)); });
  const plain = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const seen = $derived((list ?? []).filter((g) => plain(g.name).includes(plain(query.trim()))));
  const game = $derived(list?.find((g) => g.id === id) ?? list?.find((g) => g.id === running) ?? list?.[0]);
  /** With a mouse there are folders to drag from. */
  const mouse = new MediaQuery('(hover: hover) and (pointer: fine)');
  const paste = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform) ? '⌘V' : 'Ctrl+V';

  async function put(f: Blob | null | undefined) {
    const g = game;
    if (!g || busy || f === undefined) return;
    busy = true; told = null;
    let made = '';
    if (f) try { made = await asCover(f); } catch { told = { key: 'gameArtBad', bad: true }; }
    if (!told) told = (await setPicture(g.id, made)) ? { key: f ? 'gameArtDone' : 'gameArtGone', bad: false } : { key: 'gameArtFull', bad: true };
    busy = false;
    if (file) file.value = '';
  }
  const carries = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  // A file let go anywhere else would open in place of this page.
  function hover(e: DragEvent) { if (!carries(e)) return; e.preventDefault(); over = true; }
  function drop(e: DragEvent) { if (!carries(e)) return; e.preventDefault(); over = false; void put(e.dataTransfer!.files[0]); }
  function pasted(e: ClipboardEvent) { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); void put(f); } }
</script>

<svelte:window ondragover={hover} ondragleave={(e) => { if (!e.relatedTarget) over = false; }} ondrop={drop} onpaste={pasted} />

{#if list === undefined}<p class="muted">{t('loading')}</p>
{:else if !list?.length || !game}<p class="muted">{t('gamesEmpty')}</p>
{:else}
  <div class="gamepics"><div class="all">
    <div class="games">
      {#if list.length > 8}<input type="search" aria-label={t('gameFind')} placeholder={t('gameFind')} bind:value={query} />{/if}
      <div class="row" use:sideways>
        {#each seen as g (g.id)}
          <button type="button" class="one" aria-pressed={g.id === game.id} title={g.name} onclick={() => { id = g.id; told = null; }}><span class="pic"><GameCover game={g} />{#if ownPicture(g.id)}<i><Check size="100%" /></i>{/if}</span><small>{g.name}</small></button>
        {:else}<p class="muted">{t('gameNone')}</p>{/each}
      </div>
    </div>
    <div class="zone" class:over>
      <Photo size="1.7em" /><b>{game.name}</b>
      <span class:bad={told?.bad} role="status">{told ? t(told.key) : mouse.current ? t('gameArtDrag', { key: paste }) : t('gameArtHelp')}</span>
      <div class="do"><button type="button" class="go" disabled={busy} onclick={() => file?.click()}>{t('gameArtPick')}</button>{#if ownPicture(game.id)}<button type="button" disabled={busy} onclick={() => put(null)}>{t('gameArtDrop')}</button>{/if}</div>
      <input bind:this={file} type="file" accept="image/*" hidden onchange={(e) => put(e.currentTarget.files?.[0])} />
    </div>
  </div></div>
{/if}

<style>
  .gamepics { flex: 1 0 auto; container-type: inline-size; }
  .all { display: flex; flex-direction: column; gap: 10px; min-height: 100%; }
  .games { min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  input[type='search'] { flex: none; width: 100%; min-height: 38px; box-sizing: border-box; padding: 0 14px; border: 1px solid var(--line); border-radius: var(--pill); background: none; color: var(--text); font: inherit; font-size: .9rem; }
  .row { display: flex; gap: 8px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 3px; }
  .one { flex: none; width: 4.4rem; min-height: 0; padding: 0; border: 0; background: none; color: var(--muted); font: inherit; display: flex; flex-direction: column; gap: 4px; }
  .one:not(:focus-visible) { outline: 0; }
  .pic { position: relative; display: block; width: 100%; aspect-ratio: 2 / 3; border-radius: calc(9px * var(--round)); overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent); }
  .one[aria-pressed='true'] { color: var(--text); font-weight: 600; } .one[aria-pressed='true'] .pic { box-shadow: 0 0 0 2.5px var(--accent); }
  .pic i { position: absolute; left: 4px; bottom: 4px; width: 1.05rem; height: 1.05rem; box-sizing: border-box; padding: 2px; display: grid; border-radius: 50%; background: var(--accent); color: var(--on-accent); }
  small { width: 100%; font-size: .74rem; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .zone { flex: 1 0 auto; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 10px 12px; text-align: center; border: 2px dashed color-mix(in srgb, var(--accent) 55%, transparent); border-radius: calc(14px * var(--round)); }
  .zone > :global(svg) { flex: none; color: var(--accent); }
  @media (max-height: 35rem) { .zone { padding: 6px 10px; } .zone > :global(svg) { display: none; } }
  .zone.over { border-style: solid; background: color-mix(in srgb, var(--accent) 18%, transparent); }
  .zone span { color: var(--muted); font-size: .86rem; } .zone .bad { color: var(--danger); }
  .do { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 4px; }
  .do button { min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 16px; font: inherit; font-size: .92rem; font-weight: 600; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .do .go { background: var(--accent); color: var(--on-accent); } .do :disabled { opacity: .5; }
  .muted { margin: 0; color: var(--muted); font-size: .9rem; }
  @container (min-width: 21rem) { .all { flex-direction: row; align-items: stretch; gap: 10px; } .games { flex: 1 1 50%; justify-content: center; } .zone { flex: 1 1 50%; min-width: 0; } }
  @container (min-width: 42rem) { .all { flex-direction: row; align-items: stretch; gap: 18px; } .games { flex: 1 1 58%; justify-content: center; } .zone { flex: 1 1 42%; } .one { width: 5.4rem; } }
</style>

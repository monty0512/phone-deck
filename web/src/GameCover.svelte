<script lang="ts">
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import type { Store } from '../../shared/types.ts';
  import { coverColors } from './cover.ts';
  import { wantArt } from './gameart.svelte.ts';
  import { ownPicture, pictures, storeInfo } from './games.svelte.ts';
  import StoreMark from './StoreMark.svelte';

  /** A game's picture, filling what holds it: a cover, or its icon over its own colours with the name below. */
  interface Props { game: { id: string; store: Store; app: string; name: string; art?: string }; /** Says which store it is from. */ mark?: boolean; /** Without the name: it is beside it. */ bare?: boolean; /** Behind the numbers of the game being played. */ wide?: boolean }
  let { game, mark = false, bare = false, wide = false }: Props = $props();
  let failed = $state<Record<string, boolean>>({}), back = $state('');
  const id = $derived(game.id);
  $effect(() => { void id; failed = {}; back = ''; });
  const own = $derived(ownPicture(game.id));
  const at = $derived(own ? { src: own, icon: false } : pictures(game, wide).find((x) => !failed[x.src]));
  // With nothing but its icon, or for the wide place, a picture of the game is looked for.
  $effect(() => { if (!own && (!at || at.icon || (wide && game.store !== 'steam'))) wantArt(game); });
  const paint = async (e: Event) => { const c = await coverColors(e.currentTarget as HTMLImageElement); if (c) back = c.bg; };
</script>

<span class="cover" class:wide style:background={at?.icon ? back : ''}>
  {#if !at && wide}<span class="plain"><Gamepad size="100%" /></span>
  {:else if !at}<span class="name"><b>{bare ? game.name.slice(0, 1) : game.name}</b>{#if !bare && !mark}<small>{storeInfo[game.store].name}</small>{/if}</span>
  {:else if at.icon}<span class="icon"><img src={at.src} alt="" loading="lazy" onload={paint} onerror={() => (failed[at.src] = true)} />{#if !bare}<b>{game.name}</b>{/if}</span>
  {:else}<img class="full" src={at.src} alt="" loading="lazy" onerror={() => { if (!own) failed[at.src] = true; }} />{/if}
  {#if mark}<i title={storeInfo[game.store].name}><StoreMark store={game.store} /></i>{/if}
</span>

<style>
  .cover { position: relative; display: block; width: 100%; height: 100%; overflow: hidden; container: cover / size; }
  .full { width: 100%; height: 100%; object-fit: cover; display: block; }
  .icon { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6cqh; padding: 6cqmin; box-sizing: border-box; color: #fff; text-shadow: 0 1px 3px rgb(0 0 0 / .6); }
  .icon img { width: min(64cqw, 60cqh); aspect-ratio: 1; min-height: 0; object-fit: contain; }
  .icon b { flex: none; max-width: 100%; font-size: clamp(.6rem, 12cqw, 1rem); font-weight: 650; line-height: 1.25; text-align: center; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .wide .full { object-position: 50% 25%; } .wide .icon img { width: min(46cqw, 52cqh); } @container cover (min-height: 13rem) { .wide .icon { justify-content: flex-start; padding-top: 8cqh; } .wide .icon img { width: min(40cqw, 42cqh); } }
  .plain { height: 100%; box-sizing: border-box; padding: 6cqh 0; display: grid; justify-items: center; color: color-mix(in srgb, #fff 26%, transparent); background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 35%, transparent), transparent); }
  .plain > :global(svg) { width: min(40cqw, 40cqh); height: min(40cqw, 40cqh); }
  .name { height: 100%; display: flex; flex-direction: column; justify-content: flex-end; gap: 2px; padding: 8px; box-sizing: border-box; text-align: left; color: var(--text); overflow: hidden;
    background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 35%, transparent), transparent); }
  .name b { font-size: .8rem; line-height: 1.25; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; hyphens: auto; }
  .name small { font-size: .65rem; color: var(--muted); }
  i { position: absolute; top: 4px; right: 4px; width: min(1.55rem, 28cqw); aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; background: rgb(12 12 20 / .8); color: #fff; font-style: normal; font-size: min(.85rem, 15cqw); }
  @container cover (max-height: 5.5rem) { .icon b { display: none; } .icon img { width: min(80cqw, 80cqh); } .name { padding: 4px 3px; } .name b { font-size: .58rem; } .name small, i { display: none; } }
</style>

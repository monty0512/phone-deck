<script lang="ts">
  import Music from '@tabler/icons-svelte/icons/music';
  import Pause from '@tabler/icons-svelte/icons/player-pause-filled';
  import Play from '@tabler/icons-svelte/icons/player-play-filled';
  import type { Media } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { tap } from './signal.ts';

  /** The song at the left of the top bar. */
  interface Props { m: Media; t: T; act: (path: string, body: object) => Promise<unknown>; open: () => void; /** Only the cover: something else needs the room. */ bare?: boolean }
  let { m, t, act, open, bare = false }: Props = $props();
  let broken = $state('');
</script>

<div class="mini" class:bare>
  <button class="tune" aria-label={bare ? m.title : undefined} onclick={open}>
    {#if m.cover && broken !== m.cover}<img src="/api/cover?v={m.cover}" alt="" onerror={() => (broken = m.cover!)} />{:else}<Music size="1.1em" />{/if}
    <span>{m.title}{#if m.artist}<small> · {m.artist}</small>{/if}</span>
  </button>
  <button class="toggle" aria-label={t('playPause')} onclick={() => { tap(); void act('/api/media', { action: 'toggle' }); }}>{#if m.playing}<Pause size="1.05em" />{:else}<Play size="1.05em" />{/if}</button>
</div>

<style>
  .mini { flex: 0 1 22rem; min-width: 0; display: flex; align-items: center; margin: -6px 0; color: var(--text); font-size: .85rem; }
  .tune { min-width: 0; display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 3px 6px 3px 4px; background: none; border: 0; color: inherit; font: inherit; }
  img { width: 26px; height: 26px; border-radius: calc(6px * var(--round)); object-fit: cover; flex: none; }
  .tune > :global(svg) { flex: none; color: var(--accent); }
  span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { color: var(--muted); font-size: 1em; }
  .bare { flex: none; } .bare span { display: none; }
  .toggle { position: relative; flex: none; width: 34px; height: 34px; display: grid; place-items: center; background: none; border: 0; color: inherit; }
  .toggle::before { content: ''; position: absolute; inset: -5px; }
  /* Upright there is only room for the cover. */
  @media (max-width: 34rem) { .mini { flex: none; } span { display: none; } }
</style>

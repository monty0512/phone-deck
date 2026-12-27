<script lang="ts">
  import Mix from '@tabler/icons-svelte/icons/arrows-shuffle';
  import Pause from '@tabler/icons-svelte/icons/player-pause-filled';
  import Play from '@tabler/icons-svelte/icons/player-play-filled';
  import Back from '@tabler/icons-svelte/icons/player-skip-back-filled';
  import Forward from '@tabler/icons-svelte/icons/player-skip-forward-filled';
  import Again from '@tabler/icons-svelte/icons/repeat';
  import Once from '@tabler/icons-svelte/icons/repeat-once';
  import { repeats, type Media, type Repeat } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { tap } from './signal.ts';
  import { sourceApp } from './source.ts';

  /** The player's own buttons. Shuffle and repeat are always in their place: dimmed, and saying why, when what plays does not allow them. */
  interface Props { m: Media; now: number; t: T; act: (path: string, body: object) => Promise<unknown> }
  let { m, now, t, act }: Props = $props();

  // What was just chosen wins until the PC says the same.
  let mine = $state<{ shuffle?: boolean; repeat?: Repeat; until: number }>({ until: 0 });
  const shuffle = $derived(typeof m.shuffle !== 'boolean' ? null : now < mine.until ? mine.shuffle ?? m.shuffle : m.shuffle);
  const repeat = $derived(!repeats.includes(m.repeat!) ? null : now < mine.until ? mine.repeat ?? m.repeat! : m.repeat!);
  function send(body: object) { tap(); void act('/api/media', body); }
  const no = (key: 'noShuffle' | 'noRepeat') => { tap(); dispatchEvent(new CustomEvent('tell', { detail: t(key, { app: sourceApp(m.source, []).name || t('whatPlays') }) })); };
  function mix() { if (shuffle === null) return no('noShuffle'); const on = !shuffle; mine = { ...mine, shuffle: on, until: Date.now() + 4000 }; send({ action: 'shuffle', on }); }
  function again() { if (repeat === null) return no('noRepeat'); const mode = repeats[(repeats.indexOf(repeat) + 1) % repeats.length]; mine = { ...mine, repeat: mode, until: Date.now() + 4000 }; send({ action: 'repeat', mode }); }
</script>

<div class="transport">
  <button class="mode" class:on={shuffle} aria-disabled={shuffle === null} aria-pressed={shuffle ?? false} aria-label={t('shuffle')} onclick={mix}><Mix /></button>
  <button aria-label={t('previous')} onclick={() => send({ action: 'previous' })}><Back /></button>
  <button class="main" aria-label={t('playPause')} onclick={() => send({ action: 'toggle' })}>{#if m.playing}<Pause />{:else}<Play />{/if}</button>
  <button aria-label={t('next')} onclick={() => send({ action: 'next' })}><Forward /></button>
  <button class="mode" class:on={repeat && repeat !== 'off'} aria-disabled={repeat === null} aria-label={repeat ? `${t('repeat')}: ${t(`repeat_${repeat}`)}` : t('repeat')} onclick={again}>{#if repeat === 'one'}<Once />{:else}<Again />{/if}</button>
</div>

<style>
  .transport { display: flex; align-items: center; gap: 14px; }
  button { background: none; border: 0; color: var(--text); padding: 6px; border-radius: 50%; display: grid; place-items: center; transition: transform .12s ease, opacity .12s; }
  button:active { transform: scale(.88); opacity: .8; }
  .transport :global(svg) { width: 1.6rem; height: 1.6rem; }
  .main { width: 3.4rem; height: 3.4rem; background: var(--text); color: var(--play, var(--card)); box-shadow: 0 4px 14px rgb(0 0 0 / .3); }
  .main :global(svg) { width: 1.5rem; height: 1.5rem; }
  .mode { position: relative; color: var(--muted); }
  .mode :global(svg) { width: 1.3rem; height: 1.3rem; }
  .mode[aria-disabled='true'] { opacity: .4; }
  .mode.on { color: var(--accent); }
  .mode.on::after { content: ''; position: absolute; bottom: 3px; left: 50%; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: currentColor; }
</style>

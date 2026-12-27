<script lang="ts">
  import Speaker from '@tabler/icons-svelte/icons/volume';
  import Quiet from '@tabler/icons-svelte/icons/volume-off';
  import type { Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import Sound from './Sound.svelte';
  import { tap } from './signal.ts';
  import { sourceApp } from './source.ts';

  /** How loud what plays is, and where it sounds. */
  interface Props { s: Snapshot; now: number; t: T; act: (path: string, body: object) => Promise<unknown> }
  let { s, now, t, act }: Props = $props();

  const app = $derived(sourceApp(s.media?.source, s.audio?.apps ?? []));
  // The player's own bar, where the PC can reach it; if not, what the system gives that app; and when it is not known which one plays, the general one.
  const own = $derived(app.audio && s.audio?.player?.id === app.audio.id ? s.audio.player : null);
  const level = $derived(app.audio && own ? { target: 'player', silence: `app:${app.audio.id}`, volume: own.volume, muted: app.audio.muted, name: app.name } : app.audio ? { target: `app:${app.audio.id}`, silence: `app:${app.audio.id}`, volume: app.audio.volume, muted: app.audio.muted, name: app.name }
    : s.audio?.master ? { target: 'master', silence: 'master', volume: s.audio.master.volume, muted: s.audio.master.muted, name: t('master') } : null);
  let mine = $state<{ volume: number; until: number } | null>(null);
  const volume = $derived(mine && now < mine.until ? mine.volume : level?.volume ?? 0);
  // The icon silences it and brings it back; the PC keeps the volume it had. Down to zero by hand, it goes back to the last one heard.
  let quiet = $state<{ on: boolean; until: number } | null>(null), heard = 0;
  const muted = $derived(quiet && now < quiet.until ? quiet.on : level?.muted ?? false);
  $effect(() => { if (!muted && volume) heard = volume; });
  function mute() {
    const target = level?.target, silence = level?.silence;
    if (!target) return;
    tap();
    if (!muted && volume === 0) { mine = { volume: heard || 30, until: Date.now() + 2500 }; void act('/api/audio', { target, volume: heard || 30 }); return; }
    quiet = { on: !muted, until: Date.now() + 2500 };
    void act('/api/audio', { target: silence, muted: quiet.on });
  }
  // One request at a time; while it travels only the newest value waits.
  let sending = false, next: number | null = null;
  async function slide(e: Event) {
    const target = level?.target;
    if (!target) return;
    next = Number((e.target as HTMLInputElement).value);
    mine = { volume: next, until: Date.now() + 2500 };
    // Moving it is asking to hear it.
    if (muted) { quiet = { on: false, until: Date.now() + 2500 }; void act('/api/audio', { target: level?.silence, muted: false }); }
    if (sending) return;
    sending = true;
    while (next !== null) {
      const value = next;
      next = null;
      await act('/api/audio', { target, volume: value });
    }
    sending = false;
  }
</script>

{#if level}
  <div class="volume" class:muted>
    <button class="mute" aria-pressed={muted} aria-label={t(muted ? 'soundOn' : 'soundOff')} title={t(muted ? 'soundOn' : 'soundOff')} onclick={mute}>{#if muted || volume === 0}<Quiet size="1.35em" />{:else}<Speaker size="1.35em" />{/if}</button>
    <input class="range" type="range" min="0" max="100" step="1" value={volume} aria-label={t('appVolume').replace('{app}', level.name)} oninput={slide} style:--done="{volume}%" />
    <span class="n">{volume}</span>
    <Sound kind="output" audio={s.audio} {t} {act} brief />
  </div>
{/if}

<style>
  .volume { flex: 1; min-width: 9rem; display: flex; align-items: center; gap: 10px; color: var(--muted); }
  .muted .range, .muted .n { opacity: .45; }
  .volume .mute[aria-pressed='true'] { color: var(--danger); }
  .n { min-width: 1.6em; text-align: right; font-size: .85rem; font-variant-numeric: tabular-nums; }
  .volume > :global(.device) { border: 0; background: none; color: var(--muted); }
  .volume button { flex: none; background: none; border: 0; color: var(--text); padding: 6px; display: grid; place-items: center; border-radius: 50%; min-width: 40px; }
</style>

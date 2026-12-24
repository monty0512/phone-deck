<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Device from '@tabler/icons-svelte/icons/device-speaker';
  import Speaker from '@tabler/icons-svelte/icons/volume';
  import Quiet from '@tabler/icons-svelte/icons/volume-off';
  import type { Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { tap } from './signal.ts';
  import { sourceApp } from './source.ts';

  /** How loud what plays is, and where it sounds. */
  interface Props { s: Snapshot; now: number; t: T; act: (path: string, body: object) => Promise<unknown> }
  let { s, now, t, act }: Props = $props();

  const app = $derived(sourceApp(s.media?.source, s.audio?.apps ?? []));
  // The app's own volume; when the PC doesn't say which mixer line is playing, the general one.
  const level = $derived(app.audio ? { target: `app:${app.audio.id}`, volume: app.audio.volume, muted: app.audio.muted, name: app.name }
    : s.audio?.master ? { target: 'master', volume: s.audio.master.volume, muted: s.audio.master.muted, name: t('master') } : null);
  let mine = $state<{ volume: number; until: number } | null>(null);
  const volume = $derived(mine && now < mine.until ? mine.volume : level?.volume ?? 0);
  // The icon silences it and brings it back; the PC keeps the volume it had. Down to zero by hand, it goes back to the last one heard.
  let quiet = $state<{ on: boolean; until: number } | null>(null), heard = 0;
  const muted = $derived(quiet && now < quiet.until ? quiet.on : level?.muted ?? false);
  $effect(() => { if (!muted && volume) heard = volume; });
  function mute() {
    const target = level?.target;
    if (!target) return;
    tap();
    if (!muted && volume === 0) { mine = { volume: heard || 30, until: Date.now() + 2500 }; void act('/api/audio', { target, volume: heard || 30 }); return; }
    quiet = { on: !muted, until: Date.now() + 2500 };
    void act('/api/audio', { target, muted: quiet.on });
  }
  // One request at a time; while it travels only the newest value waits.
  let sending = false, next: number | null = null;
  async function slide(e: Event) {
    const target = level?.target;
    if (!target) return;
    next = Number((e.target as HTMLInputElement).value);
    mine = { volume: next, until: Date.now() + 2500 };
    // Moving it is asking to hear it.
    if (muted) { quiet = { on: false, until: Date.now() + 2500 }; void act('/api/audio', { target, muted: false }); }
    if (sending) return;
    sending = true;
    while (next !== null) {
      const value = next;
      next = null;
      await act('/api/audio', { target, volume: value });
    }
    sending = false;
  }

  const outputs = $derived(s.audio?.outputs ?? []);
  let choosing = $state(false);
  function choose(id: string) { choosing = false; void act('/api/audio', { output: id }); }
</script>

{#if level}
  <div class="volume" class:muted>
    <button class="mute" aria-pressed={muted} aria-label={t(muted ? 'soundOn' : 'soundOff')} title={t(muted ? 'soundOn' : 'soundOff')} onclick={mute}>{#if muted || volume === 0}<Quiet size="1.35em" />{:else}<Speaker size="1.35em" />{/if}</button>
    <input class="range" type="range" min="0" max="100" step="1" value={volume} aria-label={t('appVolume').replace('{app}', level.name)} oninput={slide} style:--done="{volume}%" />
    <span class="n">{volume}</span>
    {#if outputs.length > 1}<button aria-haspopup="dialog" aria-label={t('output')} title={outputs.find((o) => o.current)?.name} onclick={() => (choosing = true)}><Device size="1.35em" /></button>{/if}
  </div>
{/if}
{#if choosing}
  <Popup title={t('output')} closeLabel={t('close')} onclose={() => (choosing = false)}>
    {#each outputs as o (o.id)}<button class="out" aria-pressed={o.current} onclick={() => choose(o.id)}><Device size="1.3em" /><span>{o.name}</span>{#if o.current}<Check size="1.2em" />{/if}</button>{/each}
  </Popup>
{/if}

<style>
  .volume { flex: 1; min-width: 9rem; display: flex; align-items: center; gap: 10px; color: var(--muted); }
  .muted .range, .muted .n { opacity: .45; }
  .volume .mute[aria-pressed='true'] { color: var(--danger); }
  .n { min-width: 1.6em; text-align: right; font-size: .85rem; font-variant-numeric: tabular-nums; }
  .volume button { flex: none; background: none; border: 0; color: var(--text); padding: 6px; display: grid; place-items: center; border-radius: 50%; min-width: 40px; }
  .out { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 10px 14px; text-align: left; background: none; color: var(--text); border: 1px solid var(--line); border-radius: calc(12px * var(--round)); font: inherit; }
  .out span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .out[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
</style>

<script lang="ts">
  import Grid from '@tabler/icons-svelte/icons/layout-grid';
  import Lock from '@tabler/icons-svelte/icons/lock';
  import Microphone from '@tabler/icons-svelte/icons/microphone';
  import MicrophoneOff from '@tabler/icons-svelte/icons/microphone-off';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Pause from '@tabler/icons-svelte/icons/player-pause';
  import Play from '@tabler/icons-svelte/icons/player-play';
  import Record from '@tabler/icons-svelte/icons/player-record';
  import Back from '@tabler/icons-svelte/icons/player-skip-back';
  import Forward from '@tabler/icons-svelte/icons/player-skip-forward';
  import Stop from '@tabler/icons-svelte/icons/player-stop';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Video from '@tabler/icons-svelte/icons/video';
  import type { PanelGroup, RunResult, Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import Tile from './Tile.svelte';
  import { fitTiles } from './tilefit.ts';
  import { longPress, moveTo, sortable } from './sortable.ts';
  import { untrack } from 'svelte';

  interface Props {
    type: 'button' | 'buttons' | 'obs' | 'system'; title: string; source: string; s: Snapshot; groups: PanelGroup[]; t: T; armed: string;
    /** True on the second tap. The first one asks for it. */
    sure: (key: string) => boolean;
    act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>;
    say: (text: string) => void;
  }
  let { type, title, source, s, groups, t, armed, sure, act, say }: Props = $props();

  let chosen = $state((() => { try { return localStorage.group ?? ''; } catch { return ''; } })());
  let busy = $state('');
  const group = $derived(groups.find((g) => g.id === (source || chosen)) ?? groups[0]);
  const single = $derived(groups.flatMap((g) => g.buttons).find((b) => b.id === source));
  const micMuted = $derived(s.audio?.mic?.muted ?? false);

  function choose(id: string) {
    chosen = id;
    try { localStorage.group = id; } catch { /* private browsing */ }
  }

  // Holding a button puts the group in order mode: drag, then Done.
  let arranging = $state(false);
  let order = $state.raw<PanelGroup['buttons'] | null>(null);
  const shown = $derived(order ?? group?.buttons ?? []);
  // The saved order comes back from the PC; until then the new one stays on screen.
  $effect(() => { void groups; untrack(() => { if (!arranging) order = null; }); });
  async function finish() {
    arranging = false;
    if (!order || !group) return;
    const r = await act('/api/order', { group: group.id, buttons: order.map((b) => b.id) });
    if (r) say(`✓ ${t('orderSaved')}`);
    else order = null;
  }

  async function press(b: PanelGroup['buttons'][number]) {
    if (arranging || busy || (b.confirm && !sure(b.id))) return;
    busy = b.id;
    const r = await act<RunResult>('/api/button', { id: b.id });
    busy = '';
    if (r) say(r.ok ? `✓ ${b.name}` : r.why === 'access' ? t('macAccess') : r.why === 'no-app' ? t('noSuchApp', { name: b.name }) : t('buttonFailed', { name: b.name, n: String(r.step) }));
  }

  async function simple(path: string, body: object, done: string) {
    const r = await act(path, body);
    if (r) say(r.ok ? `✓ ${done}` : t('actionFailed'));
  }

  const elapsed = (ms: number) => {
    const n = Math.floor(ms / 1000), two = (x: number) => String(x).padStart(2, '0');
    return `${n >= 3600 ? `${Math.floor(n / 3600)}:` : ''}${two(Math.floor(n / 60) % 60)}:${two(n % 60)}`;
  };
</script>

{#snippet pad(b: PanelGroup['buttons'][number], name: string)}
  <Tile {name} id={b.id} sort={b.id} color={b.color} image={b.image ? `/api/icon?b=${encodeURIComponent(b.id)}&v=${b.image}` : ''} icon={iconOf(b.icon)}
    busy={busy === b.id} armed={armed === b.id} onclick={() => press(b)} />
{/snippet}

{#if type === 'button'}
  {#if single}<div class="keys one" style:--tile="5.5rem">{@render pad(single, title || single.name)}</div>
  {:else}<span class="label"><Grid size="1.1em" />{title || t('w_button')}</span><span class="note">{t(source && groups.length ? 'otherSystem' : 'pickButton')}</span>{/if}
{:else if type === 'buttons'}
  <span class="label split">
    <span class="label"><Grid size="1.1em" />{title || t('quick')}</span>
    {#if groups.length > 1 && !source}
      <select aria-label={t('group')} value={group.id} onchange={(e) => choose(e.currentTarget.value)}>{#each groups as g}<option value={g.id}>{g.name}</option>{/each}</select>
    {:else if group}<span>{group.name}</span>{/if}
  </span>
  {#if group?.buttons.length}
    {#if arranging}<div class="arrange"><span>{t('dragToSort')}</span><button onclick={finish}>{t('done')}</button></div>{/if}
    <div class="keys home" class:arranging use:fitTiles use:longPress={() => (arranging = true)} use:sortable={{ move: (a, b) => (order = moveTo(shown, (x) => x.id, a, b)), touch: true, off: !arranging }}>
      {#each shown as b (b.id)}
        {@render pad(b, b.name)}
      {/each}
    </div>
  {:else}<span class="note">{t('noButtons')}</span>{/if}
{:else if type === 'obs'}
  <span class="label split">
    <span class="label"><Video size="1.1em" />{title || 'OBS'}</span>
    {#if s.obs}<span class="label"><i class="dot" class:on={s.obs.connected}></i>{t(s.obs.connected ? 'obsOn' : 'obsOff')}</span>{/if}
  </span>
  {#if !s.obs}<span class="note">{t('obsDisabled')}</span>
  {:else if !s.obs.connected}<span class="note">{t(s.obs.problem === 'password' ? 'obsPassword' : 'obsClosed')}</span>
  {:else}
    <div class="keys">
      {#each s.obs.scenes as scene}
        <button class="pad" class:current={scene === s.obs.scene} aria-pressed={scene === s.obs.scene} onclick={() => act('/api/obs', { scene })}><span>{scene}</span></button>
      {/each}
      <button class="pad" class:live={s.obs.recording} onclick={() => simple('/api/obs', {}, t(s.obs!.recording ? 'recordStopped' : 'recordStarted'))}>
        {#if s.obs.recording}<Stop size="1.7em" />{:else}<Record size="1.7em" />{/if}<span>{t(s.obs.recording ? 'stopRecord' : 'record')}</span>
      </button>
    </div>
    <span class="label split"><span>{t('streaming')}: {t(s.obs.streaming ? 'yes' : 'no')}</span><span class="key">{t('recording')}: {s.obs.recording ? elapsed(s.obs.recordMs) : t('no')}</span></span>
  {/if}
{:else}
  <span class="label"><Gear size="1.1em" />{title || t('systemMedia')}</span>
  <div class="keys home" use:fitTiles>
    <Tile id="previous" name={t('previous')} icon={Back} color="gray" onclick={() => act('/api/media', { action: 'previous' })} />
    <Tile id="toggle" name={t(s.media?.playing ? 'pause' : 'play')} icon={s.media?.playing ? Pause : Play} color="blue" onclick={() => act('/api/media', { action: 'toggle' })} />
    <Tile id="next" name={t('next')} icon={Forward} color="gray" onclick={() => act('/api/media', { action: 'next' })} />
    {#if s.audio?.mic}
      <Tile id="mic" name={t(micMuted ? 'muted' : 'mic')} icon={micMuted ? MicrophoneOff : Microphone} color={micMuted ? 'red' : 'green'} live={micMuted}
        onclick={() => simple('/api/audio', { target: 'mic', muted: !micMuted }, t(micMuted ? 'micOn' : 'micOff'))} />
    {/if}
    <Tile id="lock" name={t('lock')} icon={Lock} color="black" onclick={() => simple('/api/system', { action: 'lock' }, t('locked'))} />
    <Tile id="suspend" name={t('suspend')} icon={Moon} color="indigo" armed={armed === 'suspend'} onclick={() => { if (sure('suspend')) void simple('/api/system', { action: 'suspend' }, t('suspended')); }} />
  </div>
{/if}

<style>
  .keys { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; overscroll-behavior-y: contain; display: grid; grid-template-columns: repeat(auto-fill, minmax(4.7rem, 1fr)); grid-auto-rows: minmax(4.2rem, 1fr); gap: 8px; }
  /* Home-screen icons: four across on a phone, more on wider screens, each the same size. */
  .keys.home { grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr)); grid-auto-rows: auto; align-content: space-evenly; justify-items: center; gap: 10px 6px; }
  /* No room for names: hidden from sight (still read aloud), the icons bigger instead. */
  .keys.home:global(.bare) { gap: 6px; }
  .keys.home:global(.bare) :global(.name) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .pad { background: var(--bg); border: 1px solid var(--line); border-radius: calc(var(--radius) * .7); padding: 8px 4px; min-width: 0; touch-action: manipulation;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: .82rem; transition: transform .1s; }
  .pad span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pad:active { transform: scale(.94); border-color: var(--accent); }
  .pad.current { border-color: var(--ok); color: var(--ok); }
  .pad.live { background: var(--danger); border-color: var(--danger); color: #1a0505; }
  :global(:root[data-theme='light']) .pad.live { color: #fff; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
  .dot.on { background: var(--ok); }
  select { background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; color: var(--text); max-width: 12rem; }
  /* On a phone the icons grow with the widget, like a home screen with bigger icons. */
  /* Short: the buttons side by side in rows that share the height, the icon beside its name. */
  @container cell (max-height: 13rem) {
    .keys:not(.home) { grid-template-columns: repeat(auto-fill, minmax(6.8rem, 1fr)); grid-auto-rows: minmax(0, 1fr); gap: 6px; }
    .keys:not(.home) .pad { flex-direction: row; gap: 6px; padding: 2px 8px; justify-content: flex-start; font-size: .8rem; min-height: 0; }
  }
  @container screen (min-width: 600px) and (min-height: 600px) { .keys:not(.home) { grid-template-columns: repeat(auto-fill, minmax(5.8rem, 1fr)); grid-auto-rows: minmax(5.2rem, 8rem); } .pad { font-size: .95rem; } }
  .keys { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .arranging :global(.tile) { touch-action: none; animation: wiggle .3s ease-in-out infinite alternate; }
  .arranging :global(.tile:nth-child(2n)) { animation-delay: -.15s; }
  .arranging :global(.held) { animation: none; transform: scale(1.1); }
  @keyframes wiggle { from { transform: rotate(-1.2deg); } to { transform: rotate(1.2deg); } }
  @media (prefers-reduced-motion: reduce) { .arranging :global(.tile) { animation: none; } }
  .arrange { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: color-mix(in srgb, var(--accent) 16%, transparent);
    color: var(--accent); border-radius: calc(var(--radius) * .6); padding: 4px 6px 4px 10px; font-size: .85rem; }
  .arrange button { background: var(--accent); color: var(--bg); border: 0; border-radius: calc(var(--radius) * .5); padding: 6px 14px; font-weight: 600; }
  .keys.one { grid-template-columns: minmax(0, 1fr); grid-auto-rows: 1fr; place-items: center; container-type: size; }
</style>

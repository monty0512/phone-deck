<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Chevron from '@tabler/icons-svelte/icons/chevron-right';
  import Device from '@tabler/icons-svelte/icons/device-speaker';
  import Mic from '@tabler/icons-svelte/icons/microphone';
  import Settings from '@tabler/icons-svelte/icons/settings';
  import type { Audio } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { tap } from './signal.ts';

  /** Which microphone listens, or where the PC sounds: says it, and a touch changes it. Not there when the PC cannot tell nor change it. */
  interface Props { kind: 'input' | 'output'; audio: Audio | null | undefined; t: T; act: (path: string, body: object) => Promise<{ ok: boolean } | null | unknown>; /** Only its icon. */ brief?: boolean; /** Also when there is a single one. */ always?: boolean }
  let { kind, audio, t, act, brief = false, always = false }: Props = $props();

  const list = $derived((kind === 'input' ? audio?.mics : audio?.outputs) ?? []);
  const shown = $derived(!!audio?.settings || list.length > (always ? 0 : 1));
  // What was just chosen wins until the PC says it too, or did not do it.
  let mine = $state(''), open = $state(false), failed = $state(false);
  const now = $derived(list.find((d) => (mine ? d.id === mine : d.current)) ?? list.find((d) => d.current));
  $effect(() => { if (mine && list.find((d) => d.current)?.id === mine) mine = ''; });
  const title = $derived(t(kind === 'input' ? 'chooseMic' : 'output'));
  const Icon = $derived(kind === 'input' ? Mic : Device);
  async function send(body: object) { failed = false; const r = (await act('/api/audio', body)) as { ok: boolean } | null; if (r?.ok) return true; failed = true; return false; }
  async function choose(id: string) {
    tap();
    if (id === now?.id) { open = false; return; }
    mine = id;
    if (await send({ [kind]: id })) { open = false; setTimeout(() => { if (mine === id) mine = ''; }, 6000); } else mine = '';
  }
</script>

{#if shown}
  <button type="button" class="device" class:brief aria-haspopup="dialog" aria-label="{title}{now ? `: ${now.name}` : ''}" title={now?.name} onclick={() => { failed = false; open = true; }}>
    <Icon size="1.2em" />{#if !brief}<span>{now?.name ?? title}</span><Chevron size="1em" />{/if}
  </button>
{/if}
{#if open}
  <Popup {title} closeLabel={t('close')} onclose={() => (open = false)}>
    <div class="list">
      {#each list as d (d.id)}<button type="button" class="one" aria-pressed={d.id === now?.id} onclick={() => choose(d.id)}><Icon size="1.3em" /><span>{d.name}</span>{#if d.id === now?.id}<Check size="1.2em" />{/if}</button>{/each}
      {#if audio?.settings}<button type="button" class="one" onclick={() => send({ settings: true }).then((ok) => { if (ok) open = false; })}><Settings size="1.3em" /><span>{t('soundSettings')}</span><Chevron size="1.1em" /></button>{/if}
    </div>
    {#if failed}<p role="status">{t('soundFailed')}</p>{:else if kind === 'input'}<p>{t('micHint')}</p>{/if}
  </Popup>
{/if}

<style>
  .device { min-width: 0; max-width: 100%; min-height: 38px; display: flex; align-items: center; gap: 6px; padding: 4px 8px 4px 12px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--text) 5%, transparent); color: var(--text); font: inherit; font-size: .92rem; }
  .device span { flex: 1; min-width: 0; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .device :global(svg), .one :global(svg) { flex: none; color: var(--muted); }
  .brief { width: 40px; flex: none; justify-content: center; padding: 0; }
  .list { display: flex; flex-direction: column; gap: 8px; }
  .one { min-height: 52px; display: flex; align-items: center; gap: 12px; padding: 8px 14px; border: 1.5px solid var(--line); border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 5%, transparent); color: var(--text); font: inherit; text-align: left; }
  .one span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .one[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 22%, transparent); font-weight: 600; }
  p { margin: 0; color: var(--muted); font-size: .88rem; }
</style>

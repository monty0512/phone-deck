<script lang="ts">
  import Camera from '@tabler/icons-svelte/icons/camera';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Download from '@tabler/icons-svelte/icons/download';
  import Share from '@tabler/icons-svelte/icons/share-3';
  import { onMount, type Snippet } from 'svelte';
  import type { ScreenInfo } from '../../shared/desk.ts';
  import type { Capture, Lang } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { canShare, saveHere, shareHere } from './savefile.ts';
  import { lockedNow } from './screenlock.svelte.ts';
  import './desk.css';

  /** A picture of one of the PC's screens, only when asked. It is kept nowhere until someone saves it. */
  interface Props { title: string; lang: Lang; t: T; say: (text: string) => void; /** Only a button that takes it. */ mini?: Snippet<[() => void, boolean]> }
  let { title, lang, t, say, mini }: Props = $props();

  let screens = $state.raw<ScreenInfo[]>([]);
  let chosen = $state('');
  let phase = $state<'' | 'taking' | 'saving'>('');
  let shot = $state.raw<(Capture & { at: number; name: string }) | null>(null);
  let open = $state(false);
  let large = $state(false);

  onMount(() => { void api<{ list: ScreenInfo[] | null }>('GET', '/api/screens').then((r) => { screens = r.list ?? []; }, () => {}); });
  const screen = $derived(screens.find((s) => s.id === chosen) ?? screens.find((s) => s.primary) ?? screens[0]);

  async function take() {
    if (phase) return;
    phase = 'taking';
    try {
      const r = await api<Capture>('POST', '/api/capture', { screen: screen?.id ?? '' });
      const d = new Date(), two = (n: number) => String(n).padStart(2, '0');
      shot = { ...r, at: Date.now(), name: `${t('w_capture')} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}.jpg` };
      large = false; open = true;
    } catch { say(t('captureFailed')); }
    phase = '';
  }
  const picture = $derived(shot ? `data:image/jpeg;base64,${shot.data}` : '');
  const blob = () => new Blob([Uint8Array.from(atob(shot!.data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
  async function save() {
    phase = 'saving';
    try { const where = await saveHere(shot!.name, blob(), true); if (where) say(`✓ ${t('savedTo', { where })}`); } catch { say(t('captureNotSaved')); }
    phase = '';
  }
  async function share() {
    if (lockedNow()) { say(t('lockBlocksApps')); return; }
    phase = 'saving';
    try { await shareHere(shot!.name, blob()); } catch { say(t('captureNotShared')); }
    phase = '';
  }
  async function copy() {
    const r = await api<{ ok: boolean }>('POST', '/api/capture/copy', { id: shot!.id }).catch(() => null);
    say(r?.ok ? `✓ ${t('captureCopied')}` : t('actionFailed'));
  }
</script>

{#if mini}{@render mini(() => void take(), phase === 'taking')}
{:else}<div class="desk shot">
  <span class="label"><Camera size="1.1em" />{title || t('w_capture')}</span>
  {#if screens.length > 1}
    <div class="chips pick">{#each screens as s, i (s.id)}<button class="chip" aria-pressed={s === screen} onclick={() => (chosen = s.id)} aria-label={t('screenN', { n: String(i + 1) })}><span class="full">{t('screenN', { n: String(i + 1) })}</span><span class="brief">{i + 1}</span></button>{/each}</div>
  {/if}
  {#if shot}<button class="last" aria-label={t('captureSee')} onclick={() => { large = false; open = true; }}><img src={picture} alt="" /></button>{/if}
  <button class="primary" class:grow={!shot} disabled={phase === 'taking'} onclick={take}><Camera size="1.2em" />{t(phase === 'taking' ? 'captureTaking' : 'captureTake')}</button>
</div>{/if}

{#if open && shot}
  <Popup wide title="{t('w_capture')} · {new Date(shot.at).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })}" closeLabel={t('close')} onclose={() => (open = false)}>
    <button class="see" class:large aria-label={t(large ? 'captureSmaller' : 'captureLarger')} onclick={() => (large = !large)}><img src={picture} width={shot.width} height={shot.height} alt={shot.name} /></button>
    <div class="acts">
      <button class="main" disabled={phase === 'saving'} onclick={save}><Download size="1.15em" />{t('save')}</button>
      {#if canShare}<button disabled={phase === 'saving'} onclick={share}><Share size="1.15em" />{t('captureShare')}</button>{/if}
      <button onclick={copy}><Copy size="1.15em" />{t('captureCopy')}</button>
    </div>
  </Popup>
{/if}

<style>
  .shot { justify-content: space-between; }
  .pick { flex: none; }
  .brief { display: none; }
  .pick .chip { white-space: nowrap; }
  /* Until there is a picture to show, the button takes its place. */
  .grow { flex: 1; }
  @container cell (max-width: 15rem) { .full { display: none; } .brief { display: inline; } .pick .chip { flex: 1; justify-content: center; } }
  .last { flex: 1; min-height: 0; border: 0; padding: 0; background: none; border-radius: calc(10px * var(--round)); overflow: hidden; display: none; }
  .last img { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
  @container cell (min-height: 15rem) { .last { display: block; } }
  @container cell (max-height: 8rem) { .shot { gap: 6px; } .shot .primary { padding-block: 6px; } .pick { flex-wrap: nowrap; overflow: hidden; } :global(html) .shot .pick .chip.chip { min-height: 36px; padding-block: 6px; } }
  .see { flex: 0 1 auto; min-height: 0; border: 0; padding: 0; background: none; border-radius: calc(10px * var(--round)); overflow: hidden; display: flex; justify-content: center; }
  .see img { max-width: 100%; max-height: calc(100dvh - 150px); width: auto; height: auto; object-fit: contain; border-radius: calc(10px * var(--round)); }
  .see.large { display: block; overflow: auto; max-height: calc(100dvh - 150px); touch-action: pan-x pan-y; }
  .see.large img { max-width: none; max-height: none; }
  .acts { display: flex; flex-wrap: wrap; gap: 8px; flex: none; }
  .acts button { flex: 1 1 auto; min-height: 44px; border: 0; border-radius: calc(12px * var(--round)); padding: 0 14px; font: inherit; font-weight: 600; color: var(--text); background: color-mix(in srgb, var(--text) 9%, transparent); display: flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap; }
  .acts .main { background: var(--accent); color: var(--on-accent, #fff); }
  .acts button:disabled { opacity: .5; }
</style>

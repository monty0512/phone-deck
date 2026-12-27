<script lang="ts">
  import type { Page } from '../../shared/layout.ts';
  import type { System } from '../../shared/systems.ts';
  import { api } from './api.ts';
  import { fitPage } from './cells.ts';
  import { fullQuiet, quietNow } from '../../shared/quiet.ts';
  import { coverUrl } from './net.ts';
  import { onMount } from 'svelte';
  import BeforeSheet from './BeforeSheet.svelte';
  import ButtonsOrder from './ButtonsOrder.svelte';
  import ConfigHome from './ConfigHome.svelte';
  import DesignChooser from './DesignChooser.svelte';
  import DesignRow from './DesignRow.svelte';
  import Editor from './Editor.svelte';
  import { lyricsOn, savePages, setLyrics, whenLeft, type Tool } from './edits.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import PagesSheet from './PagesSheet.svelte';
  import { pcs } from './pcs.svelte.ts';
  import Report from './Report.svelte';
  import RestoreSheet from './RestoreSheet.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import Sheet from './Sheet.svelte';
  import ThemeGallery from './ThemeGallery.svelte';
  import { trial } from './trial.svelte.ts';

  /** Whatever is being set up on the phone, over the panel. */
  interface Props { live: Live; shape: Shape; rows: number; current: string; fresh: boolean; now: number; t: T; armed: string; sure: (key: string) => boolean; say: (text: string) => void; open: boolean }
  let { live, shape, rows, current, fresh, now, t, armed, sure, say, open = $bindable() }: Props = $props();
  let tool = $state<Tool | ''>('');
  /** Without a PC there is no panel to go back to: everything returns to the first screen, and that one leaves. */
  const alone = $derived(!!live.sample);
  $effect(() => { if (alone && !tool) tool = 'home'; });
  /** Where each window was opened from, to go back one step at a time. */
  let trail = $state.raw<{ tool: Tool; sent: string }[]>([]);
  /** The page being edited from the list of pages, which comes back afterwards. */
  let from = $state('');
  /** One it was sent straight to. */
  let sent = $state('');
  /** Back from a window the settings opened: they stay where they were. */
  let again = $state(false);
  async function edit(id: string, was: unknown) {
    // What was just saved takes a moment to come back.
    for (let i = 0; i < 30 && was && live.pages === was; i++) await new Promise((r) => setTimeout(r, 100));
    trail = [...trail, { tool: 'pages', sent: '' }]; from = id; tool = 'editor';
  }
  /** All of it, to the panel. */
  const close = () => { tool = alone ? 'home' : ''; trail = []; from = ''; trial.theme = ''; };
  /** One step: to the window it was opened from. */
  const back = () => { const was = trail.at(-1); if (!was) return close(); trail = trail.slice(0, -1); from = ''; trial.theme = ''; sent = was.sent; again = true; tool = was.tool; };
  const onback = $derived(trail.length ? back : undefined);
  $effect(() => { open = !!tool; });
  onMount(() => {
    const go = (e: Event) => { const [what, id = ''] = (e as CustomEvent<string>).detail.split(':'); 
      // Only the settings and the list of sections open others; from anywhere else it starts anew.
      trail = what && (tool === 'home' && what !== 'home' || tool === 'settings' && what !== 'settings' || tool === 'pages' && (what === 'designs' || what === 'copy')) ? [...trail, { tool, sent }] : [];
      from = ''; sent = id; again = false; tool = what as Tool; };
    addEventListener('config-open', go);
    const left = whenLeft(() => { if (!alone) close(); });
    return () => { removeEventListener('config-open', go); left(); };
  });
  const settings = $derived(live.settings!);
  const quiet = $derived(!!live.settings && !!quietNow(fullQuiet(live.settings.quiet), new Date(now), { game: live.snap?.game, call: live.snap?.call }));
  /** Without a PC the design is that of the one being changed, and its base that of its system. */
  let system = $state<System | ''>(''), restoring = $state(false);
  $effect(() => { if (tool === 'before') void api<{ system: System }>('GET', '/api/pc-system').then((r) => (system = r.system), () => { /* the usual one */ }); });
  async function restore(next: Page[]) {
    restoring = true;
    const ok = await savePages(next.map((p) => (shape.cells ? fitPage(p, shape.form, shape.cells) : p)));
    restoring = false;
    say(ok ? `✓ ${t('baseDone')}` : t('actionFailed'));
    if (ok) back();
  }
  const page = $derived(live.pages.find((p) => p.id === 'home' && p[shape.form].length) ?? live.pages.find((p) => p[shape.form].length) ?? live.pages[0]);
  const behind = $derived([...new Set((live.pages.find((p) => p.id === current)?.[shape.form] ?? []).flatMap((w) => [w.type, ...(w.stack ?? []).map((x) => x.type)]))]);
</script>

{#if tool === 'home' && live.sample}
  <Sheet title={t('aloneTitle')} {t} onclose={() => pcs.finder()}>
    {#snippet tools()}<span class="alone">{t('alone')}</span>{/snippet}
    <DesignRow at={live.sample} {t} {say} />
    <div class="tall low"><ConfigHome {settings} pages={live.pages.length} alone {t} /></div>
  </Sheet>
{:else if tool === 'home'}<SettingsSheet {settings} {quiet} {again} lyrics={lyricsOn(live.pages)} {t} {say} setLyrics={(on) => setLyrics(live.kept, on)} onclose={close} onback={sent ? () => { const where = sent; close(); dispatchEvent(new CustomEvent('panel-open', { detail: where })); } : undefined} />
{:else if tool === 'editor'}<Editor {live} {shape} panelRows={rows} start={from || sent || current} {now} {t} {say} onclose={back} />
{:else if tool === 'themes'}<ThemeGallery {settings} {page} {shape} {live} {now} {t} {say} onclose={close} {onback} />
{:else if tool === 'pages'}<PagesSheet saved={live.pages} {live} {now} {shape} {t} {say} {edit} cover={live.snap?.media?.cover ? coverUrl(live.snap.media.cover) : ''} onclose={close} {onback} />
{:else if tool === 'designs'}<DesignChooser {fresh} {t} {say} onclose={close} {onback} />
{:else if tool === 'copy'}<BeforeSheet {shape} lang={settings.lang} {t} {say} onclose={close} {onback} />
{:else if tool === 'before'}<RestoreSheet inside={!!onback} pages={live.pages} {system} {shape} lang={settings.lang} {t} busy={restoring} go={(x) => void restore(x)} onclose={back} />
{:else if tool === 'buttons'}<ButtonsOrder groups={live.groups} start="" sample={live.sample} lang={settings.lang} {t} {say} onclose={close} {onback} />
{:else if tool === 'report'}<Report snap={live.snap} {settings} {shape} widgets={behind} {t} {say} onclose={close} {onback} />
{:else if tool === 'settings'}<SettingsSheet {settings} {quiet} {alone} {again} start={sent} lyrics={lyricsOn(live.pages)} {t} {say} setLyrics={(on) => setLyrics(live.kept, on)} onclose={close} {onback} />{/if}

<style>.alone { order: -1; flex: none; padding: 6px 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--warn) 20%, transparent); color: var(--warn); font-size: .88rem; font-weight: 600; white-space: nowrap; }
  .tall { flex: 1; min-height: 15rem; display: flex; }
  .low { min-height: 11.5rem; }</style>

<script lang="ts">
  import { coverUrl } from './net.ts';
  import { onMount } from 'svelte';
  import BeforeSheet from './BeforeSheet.svelte';
  import ButtonsOrder from './ButtonsOrder.svelte';
  import ConfigHome from './ConfigHome.svelte';
  import DesignChooser from './DesignChooser.svelte';
  import DesignRow from './DesignRow.svelte';
  import Editor from './Editor.svelte';
  import { lyricsOn, setLyrics, type Tool } from './edits.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import PagesSheet from './PagesSheet.svelte';
  import { pcs } from './pcs.svelte.ts';
  import Report from './Report.svelte';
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
  /** The page being edited from the list of pages, which comes back afterwards. */
  let from = $state('');
  /** One it was sent straight to. */
  let sent = $state('');
  async function edit(id: string, was: unknown) {
    // What was just saved takes a moment to come back.
    for (let i = 0; i < 30 && was && live.pages === was; i++) await new Promise((r) => setTimeout(r, 100));
    from = id; tool = 'editor';
  }
  const close = () => { tool = from ? 'pages' : alone ? 'home' : ''; from = ''; trial.theme = ''; };
  $effect(() => { open = !!tool; });
  onMount(() => {
    const go = (e: Event) => { const [what, id = ''] = (e as CustomEvent<string>).detail.split(':'); from = ''; sent = id; tool = what as Tool; };
    addEventListener('config-open', go);
    return () => removeEventListener('config-open', go);
  });
  const settings = $derived(live.settings!);
  const page = $derived(live.pages.find((p) => p.id === 'home' && p[shape.form].length) ?? live.pages.find((p) => p[shape.form].length) ?? live.pages[0]);
  const behind = $derived([...new Set((live.pages.find((p) => p.id === current)?.[shape.form] ?? []).flatMap((w) => [w.type, ...(w.stack ?? []).map((x) => x.type)]))]);
</script>

{#if tool === 'home' && live.sample}
  <Sheet title={t('aloneTitle')} {t} onclose={() => pcs.finder()}>
    {#snippet tools()}<span class="alone">{t('alone')}</span>{/snippet}
    <DesignRow at={live.sample} pages={live.pages} {shape} {t} {say} {sure} {armed} />
    <div class="tall low"><ConfigHome {settings} pages={live.pages.length} alone {t} /></div>
  </Sheet>
{:else if tool === 'home'}<Sheet title={t('config')} {t} onclose={close}><div class="tall"><ConfigHome {settings} pages={live.pages.length} {t} /></div></Sheet>
{:else if tool === 'editor'}<Editor {live} {shape} panelRows={rows} start={from || sent || current} {now} {t} {say} onclose={close} />
{:else if tool === 'themes'}<ThemeGallery {settings} {page} {shape} {live} {now} {t} {say} onclose={close} />
{:else if tool === 'pages'}<PagesSheet saved={live.pages} {live} {now} {shape} {t} {say} {edit} cover={live.snap?.media?.cover ? coverUrl(live.snap.media.cover) : ''} onclose={close} />
{:else if tool === 'designs'}<DesignChooser {fresh} {t} {say} onclose={close} />
{:else if tool === 'before'}<BeforeSheet {shape} lang={settings.lang} {t} {say} onclose={close} />
{:else if tool === 'buttons'}<ButtonsOrder groups={live.groups} start="" sample={live.sample} lang={settings.lang} {t} {say} onclose={close} />
{:else if tool === 'report'}<Report snap={live.snap} {settings} {shape} widgets={behind} {t} {say} onclose={close} />
{:else if tool === 'settings'}<SettingsSheet {settings} lyrics={lyricsOn(live.pages)} {t} {say} setLyrics={(on) => setLyrics(live.kept, on)} onclose={close} />{/if}

<style>.alone { order: -1; flex: none; padding: 6px 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--warn) 20%, transparent); color: var(--warn); font-size: .88rem; font-weight: 600; white-space: nowrap; }
  .tall { flex: 1; min-height: 15rem; display: flex; }
  .low { min-height: 11.5rem; }</style>

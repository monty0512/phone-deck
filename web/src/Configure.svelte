<script lang="ts">
  import { onMount } from 'svelte';
  import BeforeSheet from './BeforeSheet.svelte';
  import ButtonsSheet from './ButtonsSheet.svelte';
  import ConfigHome from './ConfigHome.svelte';
  import DesignChooser from './DesignChooser.svelte';
  import Editor from './Editor.svelte';
  import { lyricsOn, setLyrics, type Tool } from './edits.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import PagesSheet from './PagesSheet.svelte';
  import Report from './Report.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import Sheet from './Sheet.svelte';
  import ThemeGallery from './ThemeGallery.svelte';
  import { trial } from './trial.svelte.ts';

  /** Whatever is being set up on the phone, over the panel. */
  interface Props { live: Live; shape: Shape; current: string; fresh: boolean; now: number; t: T; armed: string; sure: (key: string) => boolean; say: (text: string) => void; open: boolean }
  let { live, shape, current, fresh, now, t, armed, sure, say, open = $bindable() }: Props = $props();
  let tool = $state<Tool | ''>('');
  /** The page being edited from the list of pages, which comes back afterwards. */
  let from = $state('');
  async function edit(id: string, was: unknown) {
    // What was just saved takes a moment to come back.
    for (let i = 0; i < 30 && was && live.pages === was; i++) await new Promise((r) => setTimeout(r, 100));
    from = id; tool = 'editor';
  }
  const close = () => { tool = from ? 'pages' : ''; from = ''; trial.theme = ''; };
  $effect(() => { open = !!tool; });
  onMount(() => {
    const go = (e: Event) => { from = ''; tool = (e as CustomEvent<Tool>).detail; };
    addEventListener('config-open', go);
    return () => removeEventListener('config-open', go);
  });
  const settings = $derived(live.settings!);
  const page = $derived(live.pages.find((p) => p.id === 'home' && p[shape.form].length) ?? live.pages.find((p) => p[shape.form].length) ?? live.pages[0]);
  const behind = $derived([...new Set((live.pages.find((p) => p.id === current)?.[shape.form] ?? []).flatMap((w) => [w.type, ...(w.stack ?? []).map((x) => x.type)]))]);
</script>

{#if tool === 'home'}<Sheet title={t('config')} {t} onclose={close}><div class="tall"><ConfigHome {settings} pages={live.pages.length} {t} /></div></Sheet>
{:else if tool === 'editor'}<Editor {live} {shape} start={from || current} {now} {t} {say} onclose={close} />
{:else if tool === 'themes'}<ThemeGallery {settings} {page} {shape} {t} {say} onclose={close} />
{:else if tool === 'pages'}<PagesSheet saved={live.pages} {shape} {t} {say} {edit} cover={live.snap?.media?.cover ? `/api/cover?v=${live.snap.media.cover}` : ''} onclose={close} />
{:else if tool === 'designs'}<DesignChooser {fresh} {t} {say} onclose={close} />
{:else if tool === 'before'}<BeforeSheet {shape} lang={settings.lang} {t} {say} onclose={close} />
{:else if tool === 'buttons'}<ButtonsSheet groups={live.groups} {t} {say} {sure} {armed} onclose={close} />
{:else if tool === 'report'}<Report snap={live.snap} {settings} {shape} widgets={behind} {t} {say} onclose={close} />
{:else if tool === 'settings'}<SettingsSheet {settings} lyrics={lyricsOn(live.pages)} {t} {say} setLyrics={(on) => setLyrics(live.pages, on)} onclose={close} />{/if}

<style>.tall { flex: 1; min-height: 15rem; display: flex; }</style>

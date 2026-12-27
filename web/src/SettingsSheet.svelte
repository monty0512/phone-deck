<script lang="ts" module>
  /** How far down it was, for whoever comes back from a window opened from here. */
  let left = 0;
</script>
<script lang="ts">
  import Bell from '@tabler/icons-svelte/icons/bell';
  import Book from '@tabler/icons-svelte/icons/book-2';
  import Bug from '@tabler/icons-svelte/icons/message-report';
  import Chevron from '@tabler/icons-svelte/icons/chevron-right';
  import Desktop from '@tabler/icons-svelte/icons/device-desktop';
  import Grid from '@tabler/icons-svelte/icons/layout-grid-add';
  import Message from '@tabler/icons-svelte/icons/message';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Pages from '@tabler/icons-svelte/icons/stack-2';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Pencil from '@tabler/icons-svelte/icons/layout-dashboard';
  import Phone from '@tabler/icons-svelte/icons/device-mobile';
  import Refresh from '@tabler/icons-svelte/icons/refresh';
  import Sliders from '@tabler/icons-svelte/icons/adjustments-horizontal';
  import { onMount } from 'svelte';
  import { houseReady } from '../../shared/house.ts';
  import { defaultNotify } from '../../shared/notices.ts';
  import { restMinutes, type Settings } from '../../shared/types.ts';
  import AlertSettings from './AlertSettings.svelte';
  import { api } from './api.ts';
  import AutoBackup from './AutoBackup.svelte';
  import { configure, saveSettings } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import { pcs } from './pcs.svelte.ts';
  import Picker from './Picker.svelte';
  import { openSettings } from './setup.ts';
  import Sheet from './Sheet.svelte';
  import Told from './Told.svelte';
  import UpdateRow from './UpdateRow.svelte';

  /** Every setting of the panel on one page, in the same blocks as on the PC: what is changed most at the top, the rest slides under it. */
  interface Props { settings: Settings; lyrics: boolean; /** Nothing disturbs now. */ quiet: boolean; /** Without a PC: the first screen already has the doors to the rest. */ alone?: boolean; t: T; say: (text: string) => void; setLyrics: (on: boolean) => Promise<boolean>; /** The block to open at. */ start?: string; /** Back from a window opened here. */ again?: boolean; onclose: () => void; onback?: () => void }
  let { settings: s, lyrics, quiet, alone = false, t, say, setLyrics, start = '', again = false, onclose, onback }: Props = $props();
  type City = NonNullable<Settings['city']>;
  const set = async (patch: Partial<Settings>) => { if (!(await saveSettings(patch))) say(t('actionFailed')); };
  const hush = () => { onclose(); dispatchEvent(new CustomEvent('quiet-open', { detail: alone ? 'settings:notices' : 'home' })); };
  const doors: [string, Key, typeof Pencil, () => void][] = [
    ['editor', 'editorTitle', Pencil, () => configure('editor')], ['themes', 'themes', Palette, () => configure('themes')], ['pages', 'pagesTitle', Pages, () => configure('pages')], ['buttons', 'buttons', Grid, () => configure('buttons')], ['quiet', 'quiet', Moon, hush],
  ];

  let query = $state(''), looking = $state(false);
  let cities = $state.raw<City[] | null>(null);
  async function search() {
    if (query.trim().length < 2) return;
    looking = true;
    try { cities = await api<City[]>('GET', `/api/edit/cities?q=${encodeURIComponent(query.trim())}`); } catch { say(t('actionFailed')); }
    looking = false;
  }
  const minutes = (n: number) => (n ? t('restAfter', { n: String(n) }) : t('restNever'));

  /** What only the app can do on this phone; null in a browser. */
  let phone = $state.raw(pcs.options());
  const turns = [['auto', 'rotAuto'], ['landscape', 'rotLand'], ['portrait', 'rotPort']] as const;

  let top = $state<HTMLElement>();
  onMount(() => {
    const body = top!.parentElement!;
    if (again) body.scrollTop = left; else if (start) body.querySelector(`[data-part="${start}"]`)?.scrollIntoView({ block: 'start' });
    left = body.scrollTop;
    const keep = () => { left = body.scrollTop; };
    body.addEventListener('scroll', keep, { passive: true });
    return () => body.removeEventListener('scroll', keep);
  });
</script>

{#snippet choice(label: Key, value: string, options: [string, string][], pick: (v: string) => void)}
  <div class="row choice"><b>{t(label)}</b><span class="seg" role="group" aria-label={t(label)}>{#each options as [v, text] (v)}<button aria-pressed={v === value} onclick={() => pick(v)}>{text}</button>{/each}</span></div>
{/snippet}
{#snippet turn(label: Key, help: Key | '', on: boolean, change: (on: boolean) => unknown, act = '')}
  <label class="row"><span><b>{t(label)}</b>{#if help}<small>{t(help)}</small>{/if}</span><input type="checkbox" role="switch" data-act={act || undefined} checked={on} onchange={(e) => change(e.currentTarget.checked)} /></label>
{/snippet}
{#snippet native(key: 'keepOn' | 'dim' | 'autoLock' | 'notices', label: Key)}{@render turn(label, '', !!phone?.[key], (on) => (phone = pcs.setOption(key, on)))}{/snippet}

<Sheet title={t('config')} {t} {onclose} {onback}>
  <div class="page" bind:this={top}>
    {#if !alone}<div class="doors">{#each doors as [id, key, Icon, open] (id)}<button data-door={id} class:big={id === 'editor'} onclick={open}><Icon size="1.35em" /><span>{t(key)}{#if id === 'quiet' && quiet}<small>{t('quietIs')}</small>{/if}</span></button>{/each}</div>{/if}

    <section data-part="general"><h3 class="part"><Sliders size="1.2em" />{t('general')}</h3>
      <div class="pairs">
        <div class="card"><h4>{t('pcRegion')}</h4>
          {@render choice('language', s.lang, [['es', 'Español'], ['en', 'English']], (v) => set({ lang: v as Settings['lang'] }))}
          <div class="row city">
            <span><b>{t('city')}</b><small>{s.city ? s.city.name : t('cityHelp')}</small></span>
            {#if s.city}<button class="soft" onclick={() => set({ city: null })}>{t('cityChange')}</button>
            {:else}<form onsubmit={(e) => { e.preventDefault(); void search(); }}><input type="search" aria-label={t('citySearch')} placeholder={t('citySearch')} bind:value={query} /><button class="soft" disabled={looking}>{t('search')}</button></form>{/if}
            {#if cities && !s.city}<div class="found">{#each cities as c (c.name + c.lat)}<button onclick={() => { cities = null; query = ''; void set({ city: c }); }}>{c.name}</button>{:else}<small>{t('cityNone')}</small>{/each}</div>{/if}
          </div>
          {@render choice('units', s.units, [['C', '°C'], ['F', '°F']], (v) => set({ units: v as Settings['units'] }))}
          {#if houseReady}<div class="row" data-row="house"><span><b>{t('houseName')}</b><small>{t('houseWhat')}</small></span><button class="soft" onclick={() => { onclose(); dispatchEvent(new Event('house-open')); }}>{t('houseChoose')}</button></div>{/if}
        </div>
        <div class="card"><h4>{t('pcPanel')}</h4>
          {@render choice('textSize', s.textSize, [['normal', t('normal')], ['large', t('large')]], (v) => set({ textSize: v as Settings['textSize'] }))}
          {@render choice('corners', s.corners, [['round', t('round')], ['square', t('square')]], (v) => set({ corners: v as Settings['corners'] }))}
          <div class="row"><b>{t('restScreen')}</b><Picker title={t('restScreen')} help={t('restHelp')} value={s.rest} options={restMinutes.map((n): [number, string] => [n, minutes(n)])} {t} small onpick={(rest) => set({ rest })} /></div>
          {@render turn('scoreSetting', 'scoreHelp', s.score !== false, (score) => set({ score }), 'score')}
          {@render turn('lyricsOn', 'lyricsHelp', lyrics, async (on) => { if (!(await setLyrics(on))) say(t('actionFailed')); }, 'lyrics')}
        </div>
      </div>
    </section>

    <section data-part="phone"><h3 class="part"><Phone size="1.2em" />{t('thisPhone')}</h3>
      <div class="pairs">
        <div class="card">
          {#if phone}{@render native('keepOn', 'optKeepOn')}{@render native('dim', 'optDim')}{/if}
          {@render turn('vibrateSetting', phone ? '' : 'vibrateHelp', s.vibrate !== false, (vibrate) => set({ vibrate }))}
        </div>
        {#if phone}<div class="card">
          {@render native('autoLock', 'optLock')}{@render native('notices', 'optNotices')}
          {@render choice('optRotation', phone.rotation, turns.map(([id, name]) => [id, t(name)]), (id) => (phone = pcs.setOption('rotation', id)))}
        </div>{/if}
      </div>
    </section>

    <section data-part="notices"><h3 class="part"><Message size="1.2em" />{t('notices')}</h3>
      <div class="card">
        {#if alone}<div class="row"><span><b>{t('quiet')}</b><small>{t('quietHelp')}</small></span><button class="soft" onclick={hush}>{t('quietSet')}</button></div>{/if}
        <Told title={t('noticesChats')} {t} text={[t('noticesAppsHelp')]} />
        <div class="found" data-apps>{#each defaultNotify as app (app)}<button aria-pressed={s.notify.includes(app)} onclick={() => set({ notify: s.notify.includes(app) ? s.notify.filter((x) => x !== app) : [...s.notify, app] })}>{app.replace('Microsoft ', '')}</button>{/each}</div>
      </div>
    </section>

    <section data-part="alerts" class="alerts"><h3 class="part"><Bell size="1.2em" />{t('alerts')}</h3><AlertSettings {s} {t} {set} /></section>

    <section data-part="system"><h3 class="part"><Desktop size="1.2em" />{t('system')}</h3>
      <div class="pairs">
        <div class="card">
          <UpdateRow {t} lang={s.lang} />
          {@render turn('updatesSetting', '', s.updates !== false, (updates) => set({ updates }))}
          <AutoBackup {t} lang={s.lang} path="/api/edit/backup" onphone />
        </div>
        <div class="card">
          <button class="row go-to again" data-door="guide" onclick={() => { onclose(); dispatchEvent(new Event('phonedeck-guide')); }}><Book size="1.25em" /><b>{t('tutorialSee')}</b><Chevron size="1.15em" /></button>
          {#if !alone}<button class="row go-to" data-door="report" onclick={() => configure('report')}><Bug size="1.25em" /><b>{t('reportTitle')}</b><Chevron size="1.15em" /></button>
          <button class="row go-to" data-onpc onclick={() => openSettings('general', t)}><Desktop size="1.25em" /><b>{t('settingsOnPc')}</b><Chevron size="1.15em" /></button>{/if}
        </div>
      </div>
    </section>
  </div>
</Sheet>

<style>
  .page { container: settings / inline-size; display: flex; flex-direction: column; gap: 14px; }
  .doors { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
  .doors button { min-width: 0; min-height: 48px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 6px 10px; border: 0; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .95rem; font-weight: 600; line-height: 1.15; }
  .doors button > :global(svg) { flex: none; color: var(--accent); }
  .doors .big { background: var(--accent); color: var(--on-accent); } .doors .big > :global(svg) { color: inherit; }
  .doors small { color: var(--accent); }
  section { display: flex; flex-direction: column; gap: 8px; min-width: 0; scroll-margin-top: 4px; }
  .part { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 1rem; font-weight: 600; } .part > :global(svg) { color: var(--accent); }
  h4 { margin: 0; min-height: 28px; display: flex; align-items: center; font-size: .85rem; font-weight: 600; color: var(--muted); }
  .pairs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr)); gap: 10px; align-items: start; }
  .card, .page :global(.alerts > .card) { min-width: 0; display: flex; flex-direction: column; gap: 0; padding: 8px 16px; border: 1px solid var(--line); border-radius: calc(16px * var(--round)); background: var(--glass, var(--card)); }
  .row, .card :global(.row) { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; padding: 4px 0; border: 0; border-radius: 0; background: none; }
  .card > .row + .row, .card > h4 + .row, .card > :global(.row) + :global(.row), .card > .row + :global(.line) { border-top: 1px solid var(--line); }
  .row > span:first-child { min-width: 0; }
  .city, .choice { flex-wrap: wrap; } .choice .seg { margin-left: auto; }
  b { font-weight: 550; }
  small { display: block; color: var(--muted); font-size: .8rem; font-weight: 400; line-height: 1.3; }
  .seg { display: flex; flex: none; max-width: 100%; padding: 3px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); }
  .seg button { min-height: 38px; padding: 4px 14px; border: 0; border-radius: var(--pill); background: none; color: var(--text); font: inherit; font-size: .88rem; }
  .seg [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  form { display: flex; gap: 8px; min-width: 0; }
  input[type='search'] { min-width: 0; width: 9rem; min-height: 44px; padding: 6px 12px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--bg); color: var(--text); font: inherit; }
  .found { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 8px; padding: 2px 0 6px; }
  .found button { min-height: 44px; padding: 6px 16px; border: 1px solid var(--line); border-radius: var(--pill); background: none; color: var(--text); font: inherit; }
  .found [aria-pressed='true'] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
  .go-to { width: 100%; justify-content: flex-start; color: var(--text); font: inherit; text-align: left; } .go-to b { flex: 1; min-width: 0; } .go-to > :global(svg) { flex: none; color: var(--accent); } .go-to > :global(svg:last-child) { color: var(--muted); }
  /* The lines of the warnings are those of the PC, with room for a finger. */
  .alerts :global(.ways button) { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: none; color: var(--muted); }
  .alerts :global(.ways [aria-pressed='true']) { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); }
  .alerts :global(.limit input) { width: 3.6rem; min-height: 44px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--bg); color: var(--text); font: inherit; }
  .page :global(.about) { flex: none; width: 38px; height: 40px; }
  @container settings (max-width: 30rem) { .page :global(.line h3) { font-size: .92rem; } .page :global(.version) { flex-wrap: wrap; } .page :global(.version > :first-child) { flex: 1 0 100%; } }
  @container settings (max-width: 38rem) { .doors button { flex-direction: column; gap: 5px; padding: 8px 2px; font-size: .78rem; text-align: center; } }
  /* Five in a line of a narrow phone: lighter, since some letters are much wider than others. */
  @container settings (max-width: 26rem) { .doors { gap: 4px; } .doors button { padding: 8px 0; font-size: min(.78rem, 3.1vw); font-weight: 500; } .seg button { padding: 4px 8px; font-size: .82rem; } }
</style>

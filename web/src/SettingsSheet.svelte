<script lang="ts">
  import { restMinutes, type Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { saveSettings } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import Sheet from './Sheet.svelte';
  import { openSettings } from './setup.ts';

  /** How the panel speaks, looks and rests. What it may do on the PC is chosen on the PC. */
  interface Props { settings: Settings; lyrics: boolean; t: T; say: (text: string) => void; setLyrics: (on: boolean) => Promise<boolean>; onclose: () => void }
  let { settings: s, lyrics, t, say, setLyrics, onclose }: Props = $props();
  type City = NonNullable<Settings['city']>;
  const set = async (patch: Partial<Settings>) => { if (!(await saveSettings(patch))) say(t('actionFailed')); };
  let query = $state(''), looking = $state(false);
  let cities = $state.raw<City[] | null>(null);
  async function search() {
    if (query.trim().length < 2) return;
    looking = true;
    try { cities = await api<City[]>('GET', `/api/edit/cities?q=${encodeURIComponent(query.trim())}`); } catch { say(t('actionFailed')); }
    looking = false;
  }
  const minutes = (n: number) => (n ? t('restAfter', { n: String(n) }) : t('restNever'));
</script>

{#snippet choice(label: Key, value: string, options: [string, string][], pick: (v: string) => void)}
  <div class="row"><b>{t(label)}</b><span class="seg">{#each options as [v, text] (v)}<button aria-pressed={v === value} onclick={() => pick(v)}>{text}</button>{/each}</span></div>
{/snippet}

<Sheet title={t('settings')} {t} {onclose}>
  {#snippet tools()}<button class="soft" onclick={() => openSettings('general', t)}>{t('settingsOnPc')}</button>{/snippet}
  <div class="rows">
    {@render choice('language', s.lang, [['es', 'Español'], ['en', 'English']], (v) => set({ lang: v as Settings['lang'] }))}
    {@render choice('units', s.units, [['C', '°C'], ['F', '°F']], (v) => set({ units: v as Settings['units'] }))}
    {@render choice('textSize', s.textSize, [['normal', t('normal')], ['large', t('large')]], (v) => set({ textSize: v as Settings['textSize'] }))}
    {@render choice('corners', s.corners, [['round', t('round')], ['square', t('square')]], (v) => set({ corners: v as Settings['corners'] }))}
    <div class="row city">
      <span><b>{t('city')}</b><small>{s.city ? s.city.name : t('cityHelp')}</small></span>
      {#if s.city}<button class="soft" onclick={() => set({ city: null })}>{t('cityChange')}</button>
      {:else}<form onsubmit={(e) => { e.preventDefault(); void search(); }}><input type="search" aria-label={t('citySearch')} placeholder={t('citySearch')} bind:value={query} /><button class="soft" disabled={looking}>{t('search')}</button></form>{/if}
      {#if cities && !s.city}<div class="found">{#each cities as c (c.name + c.lat)}<button onclick={() => { cities = null; query = ''; void set({ city: c }); }}>{c.name}</button>{:else}<small>{t('cityNone')}</small>{/each}</div>{/if}
    </div>
    <label class="row"><span><b>{t('restScreen')}</b><small>{t('restHelp')}</small></span><select value={s.rest} onchange={(e) => set({ rest: Number(e.currentTarget.value) })}>{#each restMinutes as n (n)}<option value={n}>{minutes(n)}</option>{/each}</select></label>
    <label class="row"><span><b>{t('vibrateSetting')}</b><small>{t('vibrateHelp')}</small></span><input type="checkbox" role="switch" checked={s.vibrate !== false} onchange={(e) => set({ vibrate: e.currentTarget.checked })} /></label>
    <label class="row"><span><b>{t('lyricsOn')}</b><small>{t('lyricsHelp')}</small></span><input type="checkbox" role="switch" checked={lyrics} onchange={async (e) => { if (!(await setLyrics(e.currentTarget.checked))) say(t('actionFailed')); }} /></label>
  </div>
</Sheet>

<style>
  .rows { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(21rem, 100%), 1fr)); gap: 10px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 16px; min-height: 60px; border: 1px solid var(--line); border-radius: 16px; background: var(--glass, var(--card)); }
  .row > span:first-child { min-width: 0; }
  .city { flex-wrap: wrap; }
  b { font-weight: 550; }
  small { display: block; color: var(--muted); font-size: .8rem; line-height: 1.3; }
  .seg { display: flex; flex: none; padding: 3px; border-radius: 999px; background: color-mix(in srgb, var(--text) 9%, transparent); }
  .seg button { min-height: 38px; padding: 4px 16px; border: 0; border-radius: 999px; background: none; color: var(--text); font: inherit; font-size: .9rem; }
  .seg [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  form { display: flex; gap: 8px; min-width: 0; }
  input[type='search'], select { min-width: 0; min-height: 44px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--text); font: inherit; }
  select { flex: none; padding-right: 6px; }
  form input { width: 11rem; }
  .found { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 8px; }
  .found button { min-height: 42px; padding: 6px 14px; border: 1px solid var(--line); border-radius: 999px; background: none; color: var(--text); font: inherit; }
</style>

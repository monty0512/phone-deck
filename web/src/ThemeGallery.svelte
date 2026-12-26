<script lang="ts">
  import Restore from '@tabler/icons-svelte/icons/restore';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Sun from '@tabler/icons-svelte/icons/sun';
  import type { Page } from '../../shared/layout.ts';
  import type { Settings } from '../../shared/types.ts';
  import { saveSettings } from './edits.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import Sheet from './Sheet.svelte';
  import Themes from './Themes.svelte';
  import { nameOfTheme, shownThemes } from './themes.ts';
  import { trial } from './trial.svelte.ts';

  /** The person's own page in every theme. A tap dresses the whole panel in it, and only "use" keeps it. */
  interface Props { settings: Settings; page: Page; shape: Shape; live: Live; now: number; t: T; say: (text: string) => void; onclose: () => void; onback?: () => void }
  let { settings: s, page, shape, live, now, t, say, onclose, onback }: Props = $props();

  const all = $derived(shownThemes(s));
  let busy = $state(false);
  async function keep(patch: Partial<Settings>) {
    busy = true;
    const ok = await saveSettings(patch);
    busy = false;
    if (!ok) { say(t('actionFailed')); return; }
    trial.theme = '';
    say(`✓ ${t('themeKept')}`);
  }
  async function recover() { say(await saveSettings({ hiddenThemes: [] }) ? `✓ ${t('themesBack')}` : t('actionFailed')); }
  const step = (by: number) => { trial.theme = all[(all.indexOf(trial.theme) + by + all.length) % all.length]; };
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && trial.theme) { e.stopImmediatePropagation(); trial.theme = ''; } }} />
{#if trial.theme}
  <!-- The panel itself shows how it looks; only this bar stays over it. -->
  <div class="bar" role="dialog" aria-modal="true" aria-label={t('themes')}>
    <button class="soft arrow" aria-label={t('previous')} onclick={() => step(-1)}>‹</button><b>{nameOfTheme(trial.theme, s, t)}</b><button class="soft arrow" aria-label={t('next')} onclick={() => step(1)}>›</button>
    <button class="soft" onclick={() => (trial.theme = '')}>{t('themeBack')}</button>
    {#if s.autoTheme}
      <button class="go" disabled={busy} onclick={() => keep({ dayTheme: trial.theme, accent: '' })}><Sun size="1.1em" />{t('themeDay')}</button>
      <button class="go" disabled={busy} onclick={() => keep({ nightTheme: trial.theme, accent: '' })}><Moon size="1.1em" />{t('themeNight')}</button>
    {:else}<button class="go" disabled={busy} onclick={() => keep({ theme: trial.theme, accent: '' })}>{t('themeUse')}</button>{/if}
  </div>
{:else}
  <Sheet title={t('themes')} {t} {onclose} {onback}>
    {#snippet tools()}{#if s.hiddenThemes.length}<button class="recover" onclick={recover}><Restore size="1.1em" />{t('themesRecover', { n: String(s.hiddenThemes.length) })}</button>{/if}<label class="auto"><span>{t('themeAuto')}</span><input type="checkbox" role="switch" checked={s.autoTheme} onchange={(e) => keep({ autoTheme: e.currentTarget.checked })} /></label>{/snippet}
    {#if s.autoTheme}<p class="hint">{t('themeAutoHint', { day: nameOfTheme(s.dayTheme, s, t), night: nameOfTheme(s.nightTheme, s, t) })}</p>{/if}
    <Themes settings={s} {page} {shape} size={[innerWidth, Math.max(280, innerHeight - 60)]} {live} {t} {now} set={(patch) => saveSettings(patch).then(Boolean)} {say} pick={(id) => (trial.theme = id)} />
  </Sheet>
{/if}

<style>
  .recover { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; border: 0; border-radius: var(--pill); padding: 4px 14px; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); font: inherit; font-size: .86rem; font-weight: 600; }
  .hint { margin: 0; color: var(--muted); font-size: .9rem; }
  .auto { display: flex; align-items: center; gap: 10px; font-size: .9rem; color: var(--muted); }
  .bar { position: fixed; z-index: 36; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 10px); transform: translateX(-50%); width: max-content; max-width: calc(100vw - 20px); display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px; padding: 8px 10px;
    background: linear-gradient(var(--card), var(--card)), var(--bg); color: var(--text); border: 1px solid var(--line); border-radius: calc(28px * var(--round)); box-shadow: 0 10px 34px rgb(0 0 0 / .45); }
  .bar b { min-width: 6.5rem; text-align: center; }
  .bar button { min-height: 44px; border: 0; border-radius: var(--pill); padding: 6px 18px; font: inherit; font-weight: 600; display: flex; align-items: center; gap: 6px; }
  .bar .arrow { font-size: 1.4rem; padding: 0 16px; line-height: 1; }
  .bar .soft { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .bar .go { background: var(--accent); color: var(--on-accent); }
</style>

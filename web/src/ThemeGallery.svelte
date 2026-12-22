<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Sun from '@tabler/icons-svelte/icons/sun';
  import type { Page } from '../../shared/layout.ts';
  import type { Settings } from '../../shared/types.ts';
  import { saveSettings } from './edits.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import Mini from './Mini.svelte';
  import Sheet from './Sheet.svelte';
  import { themeNow, themeVars } from './theme.ts';
  import { nameOfTheme, themeKinds } from './themes.ts';
  import { trial } from './trial.svelte.ts';

  /** The person's own page in every theme. A tap dresses the whole panel in it, and only "use" keeps it. */
  interface Props { settings: Settings; page: Page; shape: Shape; t: T; say: (text: string) => void; onclose: () => void }
  let { settings: s, page, shape, t, say, onclose }: Props = $props();

  const all = $derived([...themeKinds.flatMap(([, list]) => list), ...s.themes.map((x) => x.id)]);
  const now = $derived(themeNow(s));
  const vars = (id: string) => { const c = s.themes.find((x) => x.id === id); return c ? Object.entries(themeVars(c)).map(([k, v]) => `${k}:${v}`).join(';') : ''; };
  let busy = $state(false);
  async function keep(patch: Partial<Settings>) {
    busy = true;
    const ok = await saveSettings(patch);
    busy = false;
    if (!ok) { say(t('actionFailed')); return; }
    trial.theme = '';
    say(`✓ ${t('themeKept')}`);
  }
  const step = (by: number) => { trial.theme = all[(all.indexOf(trial.theme) + by + all.length) % all.length]; };
</script>

{#snippet card(id: string)}
  <button class="theme" class:on={!s.autoTheme && now === id} onclick={() => (trial.theme = id)}>
    <Mini {page} {shape} theme={vars(id) ? 'midnight' : id} vars={vars(id)} />
    <span>{#if s.autoTheme && s.dayTheme === id}<Sun size="1em" />{/if}{#if s.autoTheme && s.nightTheme === id}<Moon size="1em" />{/if}{#if !s.autoTheme && s.theme === id}<Check size="1em" />{/if}{nameOfTheme(id, s, t)}</span>
  </button>
{/snippet}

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
  <Sheet title={t('themes')} {t} {onclose}>
    {#snippet tools()}<label class="auto"><span>{t('themeAuto')}</span><input type="checkbox" role="switch" checked={s.autoTheme} onchange={(e) => keep({ autoTheme: e.currentTarget.checked })} /></label>{/snippet}
    {#if s.autoTheme}<p class="hint">{t('themeAutoHint', { day: nameOfTheme(s.dayTheme, s, t), night: nameOfTheme(s.nightTheme, s, t) })}</p>{/if}
    {#each themeKinds as [kind, list] (kind)}<h3>{t(kind)}</h3><div class="grid-themes" class:tall={shape.columns === 2}>{#each list as id (id)}{@render card(id)}{/each}</div>{/each}
    {#if s.themes.length}<h3>{t('themesMine')}</h3><div class="grid-themes" class:tall={shape.columns === 2}>{#each s.themes as x (x.id)}{@render card(x.id)}{/each}</div>{/if}
  </Sheet>
{/if}

<style>
  h3 { margin: 6px 0 -4px; font-size: .9rem; font-weight: 600; color: var(--muted); }
  .hint { margin: 0; color: var(--muted); font-size: .9rem; }
  .grid-themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 12px; }
  .grid-themes.tall { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .theme { display: flex; flex-direction: column; gap: 6px; padding: 0; border: 0; background: none; color: var(--text); font: inherit; }
  .theme :global(.mini) { height: 6.6rem; outline: 1px solid var(--line); }
  .tall .theme :global(.mini) { height: 11rem; }
  .theme.on :global(.mini) { outline: 3px solid var(--accent); }
  .theme span:last-child { display: flex; align-items: center; justify-content: center; gap: 6px; font-size: .95rem; }
  .auto { display: flex; align-items: center; gap: 10px; font-size: .9rem; color: var(--muted); }
  .bar { position: fixed; z-index: 36; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 10px); transform: translateX(-50%); width: max-content; max-width: calc(100vw - 20px); display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px; padding: 8px 10px;
    background: linear-gradient(var(--card), var(--card)), var(--bg); color: var(--text); border: 1px solid var(--line); border-radius: 28px; box-shadow: 0 10px 34px rgb(0 0 0 / .45); }
  .bar b { min-width: 6.5rem; text-align: center; }
  .bar button { min-height: 44px; border: 0; border-radius: 999px; padding: 6px 18px; font: inherit; font-weight: 600; display: flex; align-items: center; gap: 6px; }
  .bar .arrow { font-size: 1.4rem; padding: 0 16px; line-height: 1; }
  .bar .soft { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .bar .go { background: var(--accent); color: var(--on-accent); }
</style>

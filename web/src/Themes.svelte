<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Sun from '@tabler/icons-svelte/icons/sun';
  import { onMount, untrack } from 'svelte';
  import { columns, type Page } from '../../shared/layout.ts';
  import type { CustomTheme, Settings } from '../../shared/types.ts';
  import { offerUndo } from './bin.svelte.ts';
  import { blurred, solids, surprise } from './blur.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import Mini from './Mini.svelte';
  import './pictures.svelte.ts';
  import { sortable } from './sortable.ts';
  import ThemeMaker from './ThemeMaker.svelte';
  import { themeNow, themeVars } from './theme.ts';
  import { nameOfTheme, shownThemes, themeKinds, withoutTheme } from './themes.ts';

  /** Every theme there is, the same on the phone and on the PC: one first to make a new one, and each with its pencil. */
  interface Props { settings: Settings; page: Page; shape: Shape; size: [number, number]; live?: Live; t: T; now: number; /** False when it could not be. */ set: (patch: Partial<Settings>) => Promise<boolean>; say: (text: string) => void; pick: (id: string) => void; show?: (theme: CustomTheme | null) => void; /** Opens straight on a new one. */ fresh?: boolean }
  let { settings: s, page, shape, size, live, t, now, set, say, pick, show, fresh = false }: Props = $props();

  const all = $derived(shownThemes(s)), here = $derived(themeNow(s));
  const vars = (id: string) => { const c = s.themes.find((x) => x.id === id); return c ? Object.entries(themeVars(c, true)).map(([k, v]) => `${k}:${v}`).join(';') : ''; };
  /** Dragged to the bin, or taken out in its window: gone, with a way back for a moment. Those of the app can be brought back later too. */
  async function remove(id: string) {
    const patch = withoutTheme(s, id), name = nameOfTheme(id, s, t);
    if (!patch) { say(t('themeLast')); return; }
    const was = Object.fromEntries(Object.keys(patch).map((k) => [k, $state.snapshot(s[k as keyof Settings])])) as Partial<Settings>;
    making = null;
    if (await set(patch)) offerUndo(t('binGone', { name }), t('undo'), async () => { if (!(await set(was))) say(t('actionFailed')); });
    else say(t('actionFailed'));
  }

  let making = $state.raw<CustomTheme | null>(null);
  const newId = () => `c-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  const room = () => { if (s.themes.length < 20) return true; say(t('bl_full')); return false; };
  function create() { if (!room()) return; const x = surprise(); making = { id: newId(), name: '', ...solids(x.blur), radius: 14, scale: 100, accent: x.accent, blur: x.blur }; }
  onMount(() => { if (untrack(() => fresh)) create(); });
  /** The colours a theme of the app has, as they are on screen. */
  function plainOf(id: string) {
    const probe = document.createElement('i'), g = document.createElement('canvas').getContext('2d')!;
    probe.dataset.theme = id; probe.hidden = true; document.body.append(probe);
    const css = getComputedStyle(probe), of = (name: string) => { g.fillStyle = '#101418'; g.fillStyle = css.getPropertyValue(name).trim(); return String(g.fillStyle).startsWith('#') ? String(g.fillStyle) : '#101418'; };
    const c = { bg: of('--bg'), card: of('--card'), accent: of('--accent'), text: of('--text') };
    probe.remove();
    return c;
  }
  /** One of your own is changed itself; one of the app becomes a copy, and stays as it was. */
  function edit(id: string) {
    const mine = s.themes.find((x) => x.id === id);
    if (mine) { making = $state.snapshot(mine); return; }
    if (!room()) return;
    const from = blurred[id] ?? (id === 'cover' ? { colors: ['#552040', '#92453d', '#392a66'], way: 'diagonal', glass: 42, accent: '#ffc27a' } as const : null);
    const base = { id: newId(), name: `${nameOfTheme(id, s, t)} 2`, radius: s.corners === 'square' ? 3 : 14, scale: 100 };
    if (from) { const blur = { colors: [...from.colors] as [string, string, string], way: from.way, glass: from.glass }; making = { ...base, ...solids(blur), accent: from.accent, blur }; }
    else making = { ...base, ...plainOf(id) };
  }
  async function save(theme: CustomTheme): Promise<boolean> {
    const known = s.themes.some((x) => x.id === theme.id), used = known && s.autoTheme;
    const ok = await set({ themes: known ? s.themes.map((x) => (x.id === theme.id ? theme : x)) : [...s.themes, theme], ...(!used && { theme: theme.id, autoTheme: false, accent: '' }) });
    if (ok) say(`✓ ${t('themeKept')}`);
    return ok;
  }
</script>

{#snippet card(id: string)}
  <div class="theme" data-sort={id} class:on={!s.autoTheme && here === id}>
    <button class="choose" aria-pressed={!s.autoTheme && here === id} onclick={() => pick(id)}>
      <Mini {page} {shape} theme={vars(id) ? 'midnight' : id} vars={vars(id)} />
      <span>{#if s.autoTheme && s.dayTheme === id}<Sun size="1em" />{/if}{#if s.autoTheme && s.nightTheme === id}<Moon size="1em" />{/if}{#if !s.autoTheme && s.theme === id}<Check size="1em" />{/if}<b>{nameOfTheme(id, s, t)}</b></span>
    </button>
    <button class="edit" aria-label="{t('th_edit')} {nameOfTheme(id, s, t)}" title={t('th_edit')} onclick={() => edit(id)}><i><Pencil size="1.05em" /></i></button>
  </div>
{/snippet}

<div class="all" use:sortable={{ move: () => {}, drop: remove }}>
  <div class="grid-themes" class:tall={shape.columns === columns.phone.upright}>
    <button class="new" onclick={create}><Plus size="1.8em" /><b>{t('th_create')}</b></button>
    {#each s.themes as x (x.id)}{@render card(x.id)}{/each}
  </div>
  {#each themeKinds as [kind, every] (kind)}{@const list = every.filter((id) => all.includes(id))}{#if list.length}<h3>{t(kind)}</h3><div class="grid-themes" class:tall={shape.columns === columns.phone.upright}>{#each list as id (id)}{@render card(id)}{/each}</div>{/if}{/each}
</div>
{#if making}<ThemeMaker settings={s} start={making} {page} {shape} {size} {live} {t} {now} {save} {show} remove={() => remove(making!.id)} onclose={() => (making = null)} />{/if}

<style>
  .all { display: flex; flex-direction: column; }
  h3 { margin: 16px 0 8px; font-size: .9rem; font-weight: 600; color: var(--muted); }
  .grid-themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 12px; }
  .grid-themes.tall { grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); }
  .theme { position: relative; min-width: 0; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .choose.choose { outline: 0; width: 100%; display: flex; flex-direction: column; gap: 6px; padding: 0; border: 0; background: none; color: var(--text); font: inherit; }
  .choose :global(.mini) { height: 6.6rem; outline: 1px solid var(--line); }
  .tall .choose :global(.mini) { height: 11rem; }
  .theme.on :global(.mini) { outline: 3px solid var(--accent); }
  .choose > span:last-child { display: flex; align-items: center; justify-content: center; gap: 6px; font-size: .95rem; min-width: 0; }
  .choose b { font-weight: 400; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .edit { position: absolute; top: 0; right: 0; width: 46px; height: 46px; padding: 0; border: 0; background: none; display: grid; place-items: center; color: #fff; }
  .edit i { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 50%; background: rgb(10 12 18 / .72); box-shadow: 0 0 0 1px rgb(255 255 255 / .22); }
  .new { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 6.6rem; border: 1.5px dashed color-mix(in srgb, var(--accent) 65%, transparent); border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); font: inherit; }
  .new b { font-weight: 600; }
</style>

<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Music from '@tabler/icons-svelte/icons/music';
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
  import TabRow from './TabRow.svelte';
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

  // One kind at a time, or all of them: the one that follows the song first, then to make one, your own and the rest.
  let kind = $state('all');
  const kinds = $derived(themeKinds.filter(([k]) => k !== 'kindSong').map(([k, every]) => [k, every.filter((id) => all.includes(id))] as const).filter(([, l]) => l.length));
  const tabs = $derived<[string, string][]>([['all', t('themeAll')], ...kinds.map(([k]): [string, string] => [k, t(k)]), ['mine', t('themeMine')]]);
  const before = $derived(kind === 'all' && all.includes('cover') ? ['cover'] : []);
  const after = $derived(kind === 'all' ? [...s.themes.map((x) => x.id), ...kinds.flatMap(([, l]) => l)] : kind === 'mine' ? s.themes.map((x) => x.id) : [...(kinds.find(([k]) => k === kind)?.[1] ?? []), ...(kind === 'kindBlur' && all.includes('cover') ? ['cover'] : [])]);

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
      {#if id === 'cover'}<span class="song" aria-hidden="true"><i></i><i></i><i></i></span>{:else}<Mini {page} {shape} theme={vars(id) ? 'midnight' : id} vars={vars(id)} />{/if}
      <span>{#if id === 'cover'}<Music size="1.1em" />{/if}{#if s.autoTheme && s.dayTheme === id}<Sun size="1em" />{/if}{#if s.autoTheme && s.nightTheme === id}<Moon size="1em" />{/if}{#if !s.autoTheme && s.theme === id}<Check size="1em" />{/if}<b>{nameOfTheme(id, s, t)}</b></span>
    </button>
    <button class="edit" aria-label="{t('th_edit')} {nameOfTheme(id, s, t)}" title={t('th_edit')} onclick={() => edit(id)}><i><Pencil size="1.05em" /></i></button>
  </div>
{/snippet}

<div class="all" use:sortable={{ move: () => {}, drop: remove }}>
  <TabRow {tabs} at={kind} label={t('themes')} pick={(k) => (kind = k)} />
  <div class="grid-themes" class:tall={shape.columns === columns.phone.upright}>
    {#each before as id (id)}{@render card(id)}{/each}
    {#if kind === 'all' || kind === 'mine'}<button class="new" onclick={create}><span><Plus size="1.8em" /></span><b>{t('th_create')}</b></button>{/if}
    {#each after as id (id)}{@render card(id)}{/each}
  </div>
</div>
{#if making}<ThemeMaker settings={s} start={making} {page} {shape} {size} {live} {t} {now} {save} {show} remove={() => remove(making!.id)} onclose={() => (making = null)} />{/if}

<style>
  .all { display: flex; flex-direction: column; gap: 12px; }
  .grid-themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.6rem, 1fr)); gap: 10px 12px; }
  .grid-themes.tall { grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); }
  .theme { position: relative; min-width: 0; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .choose.choose { outline: 0; width: 100%; display: flex; flex-direction: column; gap: 6px; padding: 0; border: 0; background: none; color: var(--text); font: inherit; }
  .choose :global(.mini) { height: 5.1rem; outline: 1px solid var(--line); }
  .tall .choose :global(.mini) { height: 11rem; }
  .song { height: 5.1rem; display: flex; overflow: hidden; border-radius: calc(10px * var(--round)); outline: 1px solid var(--line); } .tall .song { height: 11rem; }
  .song i { flex: 1; background: #e25f7c; } .song i + i { background: #7a2c46; } .song i + i + i { background: #2b1a4d; }
  .theme.on :global(.mini), .theme.on .song { outline: 3px solid var(--accent); }
  .choose > span:last-child { display: flex; align-items: center; gap: 6px; min-height: 30px; padding-right: 38px; font-size: .92rem; text-align: left; min-width: 0; }
  .choose b { font-weight: 400; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .edit { position: absolute; bottom: -7px; right: -4px; width: 44px; height: 44px; padding: 0; border: 0; background: none; display: grid; place-items: center; color: var(--muted); }
  .edit i { display: grid; }
  .new { min-width: 0; display: flex; flex-direction: column; gap: 6px; padding: 0; border: 0; background: none; color: var(--accent); font: inherit; }
  .new span { height: 5.1rem; box-sizing: border-box; display: grid; place-items: center; border: 1.5px dashed color-mix(in srgb, var(--accent) 65%, transparent); border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--accent) 10%, transparent); } .tall .new span { height: 11rem; }
  .new b { min-height: 30px; display: flex; align-items: center; font-size: .92rem; font-weight: 600; }
</style>

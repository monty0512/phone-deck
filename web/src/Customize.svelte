<script lang="ts">
  import Size from '@tabler/icons-svelte/icons/arrows-maximize';
  import Form from '@tabler/icons-svelte/icons/layout-2';
  import Photos from '@tabler/icons-svelte/icons/photo';
  import Topics from '@tabler/icons-svelte/icons/tags';
  import Outlets from '@tabler/icons-svelte/icons/news';
  import Colour from '@tabler/icons-svelte/icons/palette';
  import More from '@tabler/icons-svelte/icons/dots';
  import Told from '@tabler/icons-svelte/icons/adjustments-horizontal';
  import { MediaQuery } from 'svelte/reactivity';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import { tick, untrack, type Snippet } from 'svelte';
  import type { Look, Placed, WidgetType } from '../../shared/layout.ts';
  import GamePictures from './GamePictures.svelte';
  import type { Key, T } from './i18n.ts';
  import { isMini, spanOf, tallOf, type Shape } from './layout.ts';
  import { widgetName } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import LookPick from './LookPick.svelte';
  import { lookOf, looksOf, stageLook } from './looks.ts';
  import { outletsOf, readNews } from './newsfeed.ts';
  import Popup from './Popup.svelte';
  import { sideways } from './sideways.ts';
  import SizeStage from './SizeStage.svelte';
  import TabRow from './TabRow.svelte';
  import { cardStyle, themeNow } from './theme.ts';
  import WidgetContent from './WidgetContent.svelte';
  import './widgets.css';

  /** All that can be changed in a widget: seen in its own section at one side, and in parts at the other its size, its form, its colours and what it shows. Cancel leaves it as it was. */
  interface Props {
    live: Live; now: number; t: T; lang: string; w: Placed; /** Itself, or the one that shows in a stack. */ focus: Placed; shape: Shape; most: number;
    groups: { id: string; name: string; buttons: { id: string; name: string }[] }[]; disks: string[]; onphone?: boolean;
    edit: (patch: Partial<Placed>, key?: string) => void; look: (look: Look) => void;
    /** Its page, with every widget held where it is seen. */ list: Placed[];
    /** How a page is with the widget at another size, and whether it no longer fits beside the others. */ plan: (from: Placed[], cols: number, rows: number, at?: [number, number]) => { list: Placed[]; alone: boolean };
    /** Keeps that. */ place: (list: Placed[]) => void;
    places?: Snippet; onclose: () => void;
  }
  let { live, now, t, lang, w, focus, shape, most, groups, disks, onphone = false, edit, look, list, plan, place, places, onclose }: Props = $props();

  const asked: WidgetType[] = ['button', 'buttons', 'disk', 'knob', 'temp', 'clock', 'chat', 'app', 'status', 'sports', 'news', 'home', 'translator', 'frame', 'lyrics', 'player', 'note', 'windows'];
  const helped: WidgetType[] = ['discord', 'speed', 'capture', 'parcels', 'house'];
  const formed = $derived(looksOf(focus.type).length > 0), asks = $derived(asked.includes(focus.type) || helped.includes(focus.type));
  /** What can be told, one thing in each part. */
  const tabs = $derived.by((): [string, string][] => {
    const form: [string, string][] = formed ? [['form', t('look')]] : [], size: [string, string] = ['size', t('editSize')], color: [string, string] = ['color', t('tabColor')];
    if (focus.type === 'news') { const c = readNews(focus); return [size, ...form, ['topics', `${t('tabTopics')} · ${c.sections.filter((x) => x !== 'mine').length}`], ['outlets', `${t('tabOutlets')} · ${outletsOf(lang).filter((o) => !c.off.includes(o.id)).length}`], color, ['more', t('tabMore')]]; }
    if ((focus.type === 'games' || focus.type === 'game') && !live.sample) return [size, ...form, color, ['art', t('tabArt')]];
    return [size, ...form, color, ...(asks ? [['told', t('widgetOptions')] as [string, string]] : [])];
  });
  /** One that shows nothing until it is told what opens there. */
  const empty = untrack(() => ['button', 'frame'].includes(focus.type) && !focus.source);
  let picked = $state(empty ? 'told' : 'size');
  const tab = $derived(tabs.some(([id]) => id === picked) ? picked : 'size');
  const icons = { size: Size, form: Form, topics: Topics, outlets: Outlets, color: Colour, art: Photos, more: More, told: Told };
  /** On a screen lying down there is only room for it at one side. */
  const low = new MediaQuery('(max-height: 35rem)');
  const rowed = $derived(low.current && looksOf(focus.type).length < 4);
  const name = $derived(focus.title || widgetName(focus.type, t));
  let naming = $state(false), field = $state<HTMLInputElement>();
  async function rename() { naming = true; await tick(); field?.focus(); field?.select(); }

  // ---- Its size: every one is tried on the page as it was, so whoever made room comes back ----
  const base = untrack(() => list);
  let trying = $state.raw<{ list: Placed[]; alone: boolean } | null>(null), alone = $state(false);
  /** The places of one page with what the widgets are now. */
  const dressed = (l: Placed[]) => l.map(({ id, w: wide, h, narrow, at, up }) => ({ ...list.find((x) => x.id === id)!, w: wide, h, narrow, at, up }));
  const drawnNow = $derived(trying ? dressed(trying.list) : list);
  const me = $derived(drawnNow.find((x) => x.id === w.id) ?? w);
  const cols = $derived(spanOf(me, shape)), rows = $derived(tallOf(me, shape));
  /** Where it was dragged to. */
  let spot: [number, number] | undefined;
  const attempt = (c: number, r: number, at?: [number, number]) => { spot = at ?? spot; trying = plan(base, c, r, spot); };
  /** Whoever is there makes room; with no room for everyone it stays where it was. */
  function go(x: number, y: number) {
    const next = plan(base, cols, rows, [x, y]);
    if (next.alone && !(trying?.alone ?? alone)) return false;
    spot = [x, y]; trying = next; return true;
  }
  function done() { if (!trying) return; const next = dressed(trying.list); alone = trying.alone; trying = null; place(next); }
  const sizes = $derived.by(() => {
    const all: [string, Key, number, number][] = [['tiny', 'sizeTiny', 1, 1], ['small', 'sizeSmall', 2, 2], ['medium', 'sizeMedium', 4, 2], ['large', 'sizeLarge', 4, 4], ['full', 'sizeFull', shape.columns, most]];
    const fit = all.map(([id, label, c, r]) => [id, label, Math.min(c, shape.columns), Math.min(r, most)] as const);
    return fit.filter((x, i) => !fit.some((y, j) => j > i && y[2] === x[2] && y[3] === x[3]));
  });

  // ---- Cancel: all as it was ----
  const dirty = $derived(!!trying || JSON.stringify(list) !== JSON.stringify(base));
  function cancel() { trying = null; if (dirty) place(base); onclose(); }

  const backs = ['', '#111318', '#23262e', '#16324a', '#143d33', '#4a1f2d', '#3a2458', '#5a3412', '#f4eee3', '#ffffff'];
  const accents = ['', '#5b8cff', '#38c6d9', '#3ecf8e', '#f5a524', '#ff6b6b', '#ff4fae', '#a98bff'];
</script>

{#snippet dots(label: Key, key: 'background' | 'accent', list: string[])}
  <div class="tones" role="group" aria-label={t(label)} use:sideways>
    <span class="what">{t(label)}</span>
    {#if key === 'background'}<button type="button" class="act" aria-pressed={focus.plain} onclick={() => edit({ plain: !focus.plain, background: '' })}>{t('plain')}</button>{/if}
    {#each list as x (x)}<button type="button" class="dot" class:auto={!x} aria-label={x || t('themeColor')} title={x || t('themeColor')} aria-pressed={focus[key] === x && !(key === 'background' && focus.plain)} style:background={x || (key === 'accent' ? 'var(--accent)' : 'var(--card)')} onclick={() => edit({ [key]: x, ...(key === 'background' && { plain: false }) })}></button>{/each}
    <label class="dot mine" title={t('otherColor')} style:background={focus[key] && !list.includes(focus[key]) ? focus[key] : null}><input type="color" aria-label={t('otherColor')} value={focus[key] || '#5b8cff'} oninput={(e) => edit({ [key]: e.currentTarget.value }, key)} />{#if !focus[key] || list.includes(focus[key])}+{/if}</label>
  </div>
{/snippet}
{#snippet colours()}{@render dots('barColor', 'accent', accents)}{@render dots('colorBack', 'background', backs)}{/snippet}
{#snippet stage()}<SizeStage {live} {now} {t} list={drawnNow} {w} {focus} {shape} {most} ontry={attempt} onmove={go} ondone={done} />{/snippet}
{#snippet choices()}
  <div class="sizes" role="group" aria-label={t('editSize')}>
    {#each sizes as [id, label, c, r] (id)}<button type="button" class="act size" data-size={id} aria-pressed={cols === c && rows === r} onclick={() => { if (cols === c && rows === r) return; attempt(c, r); done(); }}>{t(label)}<small>{c} × {r}</small></button>{/each}
  </div>
{/snippet}
{#snippet said()}<p class="said" role="status"><b class="now">{cols} {t(cols === 1 ? 'colOne' : 'colMany')} x {rows} {t(rows === 1 ? 'rowOne' : 'rowMany')}</b> <span>{t(trying?.alone ?? alone ? 'sizeAlone' : formed && isMini({ ...focus, w: me.w, h: me.h, narrow: me.narrow, up: me.up }, shape) ? 'sizeNoForm' : 'sizePull')}</span></p>{/snippet}

<Popup edit tall title={t('customOf', { name })} closeLabel={t('close')} {t} {dirty} onclose={cancel} save={onclose}>
  {#snippet lead()}
    {#if naming}<input class="name" bind:this={field} maxlength="40" aria-label={t('title')} value={focus.title} placeholder={widgetName(focus.type, t)} oninput={(e) => edit({ title: e.currentTarget.value }, 'title')} onblur={() => (naming = false)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.stopPropagation(); naming = false; } }} />
    {:else}<button type="button" class="named" aria-label="{t('sizeRename')}: {name}" title={t('sizeRename')} onclick={rename}><b>{name}</b><Pencil size="1.05em" /></button>{/if}
  {/snippet}
  <div class="custom">
    <div class="seen">{@render stage()}</div>
    <div class="side">
      <TabRow {tabs} {icons} at={tab} label={t('widgetOptions')} pick={(id) => (picked = id)} />
      {#key tab}<div class="told" role="tabpanel" data-part={tab}>
        {#if tab === 'size'}{@render choices()}<div class="under">{@render said()}{#if places}<div class="places">{@render places()}</div>{/if}</div>
        {:else if tab === 'form'}<div class="forms" class:few={rowed} class:four={looksOf(focus.type).length === 4} style={cardStyle(focus)}><LookPick w={focus} {t} onpick={look} {live} {now} {rowed} shape={{ form: shape.form, columns: 8 }} /></div>{#if focus.type === 'media'}
          {#if lookOf('media', focus.look) === 'stage'}<b class="sub">{t('mdBehind')}</b><div class="forms bars" data-behind style={cardStyle(focus)}><LookPick w={{ ...focus, type: 'visualizer', look: stageLook(focus) }} {t} onpick={(x) => edit({ source: `eq:${x}` })} /></div>{/if}
          <p class="said">{t('mdRoom')}</p>{/if}
        {:else if tab === 'color'}{@render colours()}{#if live.settings && themeNow(live.settings) === 'cover'}<p class="said">{t('songRules')}</p>{/if}
        {:else if tab === 'art'}<GamePictures {t} running={live.snap?.game?.id} />
        {:else}<WidgetContent w={focus} {t} {lang} {groups} {disks} sounds={live.snap?.audio?.apps ?? []} {onphone} part={tab} {edit} />{/if}
      </div>{/key}
    </div>
  </div>
</Popup>

<style>
  .custom { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) 17rem / minmax(0, 1fr); gap: 12px; }
  @media (max-height: 35rem) { .custom { grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr); gap: 16px; } }
  .custom > * { min-width: 0; min-height: 0; }
  .seen { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .seen > :global(*) { min-width: 0; min-height: 0; }
  .told { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: flex; flex-direction: column; gap: 10px; padding: 2px; }
  .side { display: flex; flex-direction: column; gap: 10px; }
  .side > .told { flex: 1; min-height: 0; }
  .told .tones { flex-wrap: wrap; } .told .what { flex: 1 0 100%; }
  .under { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 18px; } .under .said { flex: 1 1 15rem; }
  .forms { flex: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(8.6rem, 1fr)); grid-auto-rows: minmax(92px, auto); gap: 8px; border-radius: calc(14px * var(--round)); }
  @media (max-height: 35rem) { .forms { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(74px, 1fr); } }
  .forms.bars { flex: none; grid-template-columns: repeat(8, minmax(0, 1fr)); grid-auto-rows: 78px; }
  @media (max-height: 35rem), (max-width: 48rem) { .forms.bars { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: 70px; } }
  .sub { flex: none; font-size: .9rem; font-weight: 600; }
  @media (max-height: 35rem) { .forms.four { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .forms.few { grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(60px, 1fr); }
  .tones, .sizes { flex: none; display: flex; align-items: center; gap: 7px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 3px; }
  .told .sizes { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); overflow: visible; container-type: inline-size; }
  .what { flex: none; min-width: 3.4rem; color: var(--muted); font-size: .88rem; }
  .said { flex: none; margin: 0; color: var(--muted); font-size: .88rem; }
  .now { color: var(--accent); font-weight: 600; font-variant-numeric: tabular-nums; margin-right: 4px; }
  .places { flex: 1 1 20rem; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .places :global(.chips) { display: flex; align-items: center; gap: 3px; padding: 4px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); }
  .places :global(.chips .muted) { flex: none; padding: 0 8px 0 12px; font-size: .88rem; }
  .places :global(small) { font-size: .82rem; }
  .places :global(button) { flex: 1 1 auto; min-width: 0; min-height: 36px; border: 0; border-radius: var(--pill); padding: 4px 10px; display: inline-flex; align-items: center; justify-content: center; background: none; color: var(--text); font: inherit; font-size: .88rem; }
  .places :global(button:not(:focus-visible)) { outline: 0; }
  .places :global(button[aria-pressed='true']) { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  .act { flex: none; min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 16px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .94rem; font-weight: 600; white-space: nowrap; }
  .act small { color: var(--muted); font-size: .8rem; font-weight: 400; font-variant-numeric: tabular-nums; }
  .act:not(:focus-visible) { outline: 0; }
  .act[aria-pressed='true'], .act[aria-pressed='true'] small { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .act[aria-pressed='true'] small { background: none; }
  .act.size { flex-direction: column; gap: 0; min-width: 0; min-height: 52px; padding: 4px 3px; border-radius: calc(12px * var(--round)); line-height: 1.3; font-size: clamp(.68rem, 3.4cqi, .9rem); border: 2px solid transparent; }
  .act.size[aria-pressed='true'] { border-color: var(--accent); color: var(--text); }
  .tones .act { min-height: 34px; padding: 3px 14px; }
  .dot { flex: none; position: relative; width: 34px; height: 34px; min-height: 0; box-sizing: border-box; padding: 0; border-radius: 50%; border: 2px solid var(--line); display: grid; place-items: center; color: var(--muted); }
  .dot.auto, .dot.mine { border-style: dashed; }
  .dot[aria-pressed='true'] { outline: 2.5px solid var(--accent); outline-offset: 0; }
  .mine input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .named { min-width: 0; min-height: 44px; display: flex; align-items: center; gap: 8px; border: 0; padding: 0; background: none; color: var(--text); font: inherit; }
  .named b { min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .named > :global(svg) { flex: none; color: var(--muted); }
  .name { flex: 1; min-width: 0; min-height: 42px; box-sizing: border-box; padding: 0 14px; border: 1px solid var(--line); border-radius: var(--pill); background: none; color: var(--text); font: inherit; }
  @media (orientation: portrait) and (max-width: 640px) and (min-height: 35.01rem) { .custom { grid-template: minmax(0, 5fr) minmax(0, 6fr) / minmax(0, 1fr); } }
</style>

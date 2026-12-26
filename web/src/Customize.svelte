<script lang="ts">
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import { tick, untrack, type Snippet } from 'svelte';
  import type { Look, Placed, WidgetType } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import type { Key, T } from './i18n.ts';
  import { isMini, spanOf, tallOf, type Shape } from './layout.ts';
  import { widgetName } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import LookPick from './LookPick.svelte';
  import { looksOf } from './looks.ts';
  import { outletsOf, readNews } from './newsfeed.ts';
  import Popup from './Popup.svelte';
  import { sideways } from './sideways.ts';
  import SizeStage from './SizeStage.svelte';
  import { cardStyle } from './theme.ts';
  import WidgetContent from './WidgetContent.svelte';
  import './widgets.css';

  /** All that can be changed in a widget, one thing at a time: first its form (and what it needs to be told), with its colours, and then its size, seen in its own section. One with nothing to choose goes straight to the size. */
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

  const asked: WidgetType[] = ['button', 'buttons', 'disk', 'knob', 'temp', 'clock', 'chat', 'app', 'status', 'sports', 'news', 'home', 'translator', 'frame', 'lyrics', 'player', 'note'];
  const helped: WidgetType[] = ['discord', 'speed', 'capture', 'parcels'];
  const formed = $derived(looksOf(focus.type).length > 0), asks = $derived(asked.includes(focus.type)), two = $derived(formed || asks);
  let step = $state<'form' | 'size'>('form');
  const now_ = $derived(two ? step : 'one');
  /** What can be told, one thing in each tab. Its colours have their own. */
  const tabs = $derived.by((): [string, string][] => {
    if (focus.type === 'news') { const c = readNews(focus); return [['topics', `${t('tabTopics')} · ${c.sections.filter((x) => x !== 'mine').length}`], ['outlets', `${t('tabOutlets')} · ${outletsOf(lang).filter((o) => !c.off.includes(o.id)).length}`], ['color', t('tabColor')], ['more', t('tabMore')]]; }
    return asks ? [['told', t('widgetOptions')], ['color', t('tabColor')]] : [['color', t('tabColor')]];
  });
  let picked = $state('');
  const tab = $derived(tabs.some(([id]) => id === picked) ? picked : tabs[0][0]);
  const rowed = $derived(looksOf(focus.type).length < 5);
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

  // ---- The widget alone, while what it shows is chosen ----
  let boxW = $state(0), boxH = $state(0);
  const cell = { w: 92, h: 66, gap: 12 };
  const width = $derived(cols * (cell.w + cell.gap) - cell.gap), height = $derived(rows * (cell.h + cell.gap) - cell.gap), scale = $derived(Math.min(1.2, boxW / width, boxH / height));
  const seen = $derived<Placed>({ ...focus, w: cols, h: rows, narrow: 0, up: undefined, at: undefined });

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

<Popup wide tall title={t('customOf', { name })} closeLabel={t('close')} {onclose}>
  {#snippet lead()}
    {#if naming}<input class="name" bind:this={field} maxlength="40" aria-label={t('title')} value={focus.title} placeholder={widgetName(focus.type, t)} oninput={(e) => edit({ title: e.currentTarget.value }, 'title')} onblur={() => (naming = false)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.stopPropagation(); naming = false; } }} />
    {:else}<div class="titled"><button type="button" class="named" aria-label="{t('sizeRename')}: {name}" title={t('sizeRename')} onclick={rename}><b>{name}</b><Pencil size="1.05em" /></button>
      {#if two}<span class="which">{t(step === 'size' ? 'stepTwo' : 'stepOne')} · {t(step === 'size' ? 'stepSize' : formed ? 'stepForm' : 'stepOwn')}</span>{/if}</div>{/if}
  {/snippet}
  <div class="custom" data-step={now_}>
    {#if now_ === 'form'}
      <div class="top halves">
        {#if formed}<div class="forms" class:few={rowed} style={cardStyle(focus)}><LookPick w={focus} {t} onpick={look} {live} {now} {rowed} shape={{ form: shape.form, columns: 8 }} /></div>
        {:else}<div class="view" bind:clientWidth={boxW} bind:clientHeight={boxH}>
          {#if scale > 0}<div class="fit" style="width:{width * scale}px;height:{height * scale}px"><div class="screen" style="width:{width}px;height:{height}px;transform:scale({scale})" inert>
            <section class="grid split"><article class="cell" class:plain={focus.plain} data-type={focus.type} style={cardStyle(focus)}><Cell w={seen} shape={{ form: shape.form, columns: 8 }} {live} {t} {now} armed="" sure={() => false} act={async () => null} say={() => {}} onkill={() => {}} /></article></section>
          </div></div>{/if}
        </div>{/if}
        <div class="side">
          {#if tabs.length > 1}<div class="kinds" role="tablist" aria-label={t('widgetOptions')}>{#each tabs as [id, word] (id)}<button type="button" role="tab" data-kind={id} aria-selected={tab === id} onclick={() => (picked = id)}>{word}</button>{/each}</div>{/if}
          {#key tab}<div class="told" role={tabs.length > 1 ? 'tabpanel' : undefined}>{#if tab === 'color'}{@render colours()}{:else}<WidgetContent w={focus} {t} {lang} {groups} {disks} sounds={live.snap?.audio?.apps ?? []} {onphone} part={tab} {edit} />{/if}</div>{/key}
          <div class="low"><button type="button" class="act go" data-next onclick={() => (step = 'size')}>{t('stepNext')}</button></div>
        </div>
      </div>
    {:else if now_ === 'size'}
      {@render stage()}{@render said()}
      {#if places}<div class="places">{@render places()}</div>{/if}
      <div class="low"><button type="button" class="act" data-before onclick={() => (step = 'form')}>{t('stepBefore')}</button>{@render choices()}<button type="button" class="act go" data-done onclick={onclose}>{t('done')}</button></div>
    {:else}
      <div class="top halves">
        {@render stage()}
        <div class="told">{@render choices()}{@render said()}{@render colours()}{#if places}<div class="places">{@render places()}</div>{/if}{#if helped.includes(focus.type)}<WidgetContent w={focus} {t} {lang} {groups} {disks} {onphone} {edit} />{/if}</div>
      </div>
    {/if}
  </div>
</Popup>

<style>
  .custom { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
  .top { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .halves { grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); gap: 16px; }
  .top > :global(*) { min-width: 0; min-height: 0; }
  .told { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: flex; flex-direction: column; gap: 10px; padding: 2px; }
  .side { display: flex; flex-direction: column; gap: 10px; }
  .side > .told { flex: 1; min-height: 0; }
  .side > .low { justify-content: flex-end; }
  .kinds { flex: none; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(max-content, 1fr); gap: 3px; padding: 3px; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); overflow-x: auto; scrollbar-width: none; }
  .kinds button { min-height: 40px; border: 0; border-radius: calc(11px * var(--round)); padding: 4px 8px; background: none; color: var(--text); font: inherit; font-size: .9rem; white-space: nowrap; }
  .kinds button:not(:focus-visible) { outline: 0; }
  .kinds [aria-selected='true'] { background: color-mix(in srgb, var(--accent) 30%, transparent); font-weight: 600; }
  @media (min-height: 31rem) { .told .tones { flex-wrap: wrap; } .told .what { flex: 1 0 100%; } }
  .forms { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(74px, 1fr); gap: 8px; border-radius: calc(14px * var(--round)); }
  .forms.few { grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(60px, 1fr); }
  .low { flex: none; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .low > .sizes { flex: 1; min-width: 0; }
  .tones, .sizes { flex: none; display: flex; align-items: center; gap: 7px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 3px; }
  .low .sizes { justify-content: safe center; }
  .told .sizes { flex-wrap: wrap; }
  .what { flex: none; min-width: 3.4rem; color: var(--muted); font-size: .88rem; }
  .said { flex: none; margin: 0; color: var(--muted); font-size: .88rem; }
  .custom > .said { text-align: center; }
  .now { color: var(--accent); font-weight: 600; font-variant-numeric: tabular-nums; margin-right: 4px; }
  .places { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .places :global(.chips) { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .places :global(button) { min-height: 36px; border: 0; border-radius: var(--pill); padding: 5px 14px; display: inline-flex; align-items: center; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .88rem; }
  .places :global(button:not(:focus-visible)) { outline: 0; }
  .places :global(button[aria-pressed='true']) { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  .view { display: grid; place-items: center; overflow: hidden; }
  .fit { position: relative; }
  .screen { position: absolute; left: 0; top: 0; display: flex; transform-origin: 0 0; pointer-events: none; }
  .screen .grid.grid { flex: 1; min-width: 0; padding: 0; overflow: visible; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .screen .cell.cell { min-height: 0; min-width: 0; animation: none; container: cell / size; background-color: color-mix(in srgb, var(--text) 7%, var(--card)); }
  .act { flex: none; min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 16px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .94rem; font-weight: 600; white-space: nowrap; }
  .act small { color: var(--muted); font-size: .8rem; font-weight: 400; font-variant-numeric: tabular-nums; }
  .act:not(:focus-visible) { outline: 0; }
  .act[aria-pressed='true'], .act[aria-pressed='true'] small { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .act[aria-pressed='true'] small { background: none; }
  .act.go { background: var(--accent); color: var(--on-accent); padding: 5px 24px; }
  .act.size { flex-direction: column; gap: 0; min-width: 4.4rem; min-height: 44px; padding: 3px 12px; line-height: 1.25; }
  .tones .act { min-height: 34px; padding: 3px 14px; }
  .dot { flex: none; position: relative; width: 34px; height: 34px; min-height: 0; box-sizing: border-box; padding: 0; border-radius: 50%; border: 2px solid var(--line); display: grid; place-items: center; color: var(--muted); }
  .dot.auto, .dot.mine { border-style: dashed; }
  .dot[aria-pressed='true'] { outline: 2.5px solid var(--accent); outline-offset: 0; }
  .mine input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .titled { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; }
  .named { min-width: 0; min-height: 44px; display: flex; align-items: center; gap: 8px; border: 0; padding: 0; background: none; color: var(--text); font: inherit; }
  .named b { min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .named > :global(svg) { flex: none; color: var(--muted); }
  .which { flex: none; color: var(--muted); font-size: .88rem; }
  .name { flex: 1; min-width: 0; min-height: 42px; box-sizing: border-box; padding: 0 14px; border: 1px solid var(--line); border-radius: var(--pill); background: none; color: var(--text); font: inherit; }
  @media (orientation: portrait) and (max-width: 640px) {
    .halves { grid-template: minmax(0, 5fr) minmax(0, 6fr) / minmax(0, 1fr); }
    .titled { flex-direction: column; align-items: flex-start; gap: 0; } .named { min-height: 34px; max-width: 100%; }
    .low > .go { margin-left: auto; }
    .low { flex-wrap: wrap; justify-content: space-between; }
    .low > .sizes { flex: 1 1 100%; order: -1; }
    .low .sizes { flex-wrap: wrap; }
  }
</style>

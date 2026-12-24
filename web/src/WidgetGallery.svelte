<script lang="ts">
  import { onMount } from 'svelte';
  import { teach } from './tips.svelte.ts';
  import Before from '@tabler/icons-svelte/icons/chevron-left';
  import Next from '@tabler/icons-svelte/icons/chevron-right';
  import Lens from '@tabler/icons-svelte/icons/search';
  import type { Form, Placed, WidgetType } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import Close from './Close.svelte';
  import { onScreen } from './onscreen.ts';
  import type { Key, T } from './i18n.ts';
  import { shapeOf } from './layout.ts';
  import { firstSize, forYou, freshWidget, library, seekWidgets, widgetName, type Section, type Size } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import { minis, miniTypes, onlyMini } from './minis.ts';
  import Popup from './Popup.svelte';
  import SizePicker from './SizePicker.svelte';
  import Sizes from '@tabler/icons-svelte/icons/arrows-maximize';
  import { available, preview } from './preview.svelte.ts';
  import { dragArea } from './sortable.ts';
  import './widgets.css';

  /** Every widget as it will look, in sections and with a search. A tap adds it; it can also be dragged to its place. The same on the phone, in a window, and on the PC, in one row. */
  interface Props {
    live: Live; form: Form; t: T; now: number; title?: string;
    /** In one row, inside whatever holds it. */ row?: boolean;
    /** The columns and rows there are to choose a size from. */ grid?: [number, number];
    /** Only what goes in a place this large. */ fits?: [number, number];
    /** Not offered: a stack inside a stack. */ without?: WidgetType[];
    add: (w: Placed) => void; /** It begins to be pulled. */ grab?: (e: PointerEvent, w: Placed, name: string) => void;
    /** Out of sight, but still following the finger. */ away?: boolean; /** All of them, from those that fit. */ onall?: () => void; onclose?: () => void;
  }
  let { live, form, t, now, title = '', row = false, grid, fits, without = [], add, grab, away = false, onall, onclose }: Props = $props();

  type Tab = 'you' | 'minis' | Section;
  const tabs: Tab[] = ['you', 'minis', ...library.map(([k]) => k)];
  let tab = $state<Tab>('you'), query = $state('');
  let picked = $state<Record<string, Size>>({});
  const seeking = $derived(!!query.trim());
  const all = library.flatMap(([, list]) => list.map(([type]) => type));
  const small = $derived(!seeking && tab === 'minis' && !fits);
  const shown = $derived((seeking ? seekWidgets(query, t) : fits ? [...new Set([...forYou((x) => available(live, x)), ...all])] : tab === 'you' ? forYou((x) => available(live, x)) : tab === 'minis' ? miniTypes : library.find(([k]) => k === tab)![1].map(([type]) => type))
    .filter((type) => !without.includes(type)));
  const data = $derived(preview(live));

  const sizeOf = (type: WidgetType): Size => picked[`${small}${type}`] ?? firstSize(type, form, small, fits);
  /** The one whose size is being chosen. */
  let sizing = $state<WidgetType | null>(null);
  const nameOf = (type: WidgetType, h: number) => (minis[type] && (h < 2 || onlyMini.includes(type)) ? t(minis[type].name) : widgetName(type, t));
  function make(type: WidgetType, id: string = crypto.randomUUID()): Placed {
    const [w, h] = sizeOf(type), fresh = freshWidget(type, form, id);
    // Upright, a widget may have a width of its own there; the one chosen here wins.
    return { ...fresh, w, h, narrow: 0, ...(type === 'button' && { source: live.groups[0]?.buttons[0]?.id ?? '' }) };
  }
  const shape = $derived(shapeOf(form, false));
  /** As large as on a phone lying down, and then all made to fit the same height. */
  const cell = { w: 92, h: 66, gap: 12 };
  const box = (w: number, h: number) => { const width = w * cell.w + (w - 1) * cell.gap, height = h * cell.h + (h - 1) * cell.gap, scale = Math.min(fits ? 1 : 1.15, (fits ? 66 : row ? 84 : 104) / height, 210 / width); return { width, height, scale }; };

  /** Those in sight at once are there from the start, so the window never opens with empty cards. */
  const first = 9;
  let body = $state<HTMLElement>(), seen = $state.raw(new Set<string>());
  $effect(() => { void tab; void seeking; body?.scrollTo({ top: 0, left: 0 }); });
  const see = (type: string, on: boolean) => { if (seen.has(type) === on) return; const next = new Set(seen); if (on) next.add(type); else next.delete(type); seen = next; };
  let edges = $state({ left: false, right: false });
  function measure() { if (body && row) edges = { left: body.scrollLeft > 2, right: body.scrollLeft + body.clientWidth < body.scrollWidth - 2 }; }
  $effect(() => { void shown; if (!body || !row) return; const o = new ResizeObserver(measure); o.observe(body); measure(); return () => o.disconnect(); });
  const slide = (by: number) => body?.scrollBy({ left: by * body.clientWidth * .8, behavior: 'smooth' });
  onMount(() => { if (!fits) teach('widget'); });
</script>

{#snippet find()}<label class="find"><Lens size="1.15em" /><input type="search" maxlength="60" placeholder={t('widFind')} aria-label={t('searchWidget')} bind:value={query} /></label>{/snippet}
{#snippet pills()}<div class="pills">{#each tabs as k (k)}<button type="button" aria-pressed={!seeking && tab === k} onclick={() => { query = ''; tab = k; }}>{t(`sec_${k}` as Key)}</button>{/each}</div>{/snippet}
{#snippet cards()}
  <div class="cards" class:row bind:this={body} onscroll={measure} use:dragArea={() => away}>
    {#each shown as type, i (`${small}${type}`)}
      {@const [w, h] = sizeOf(type)}
      {@const b = box(w, h)}
      {@const name = nameOf(type, h)}
      <div class="offer" data-widget={type}>
        <button type="button" class="show" aria-label={t('widAdd', { name })} title={row ? t('widDrag') : undefined} use:onScreen={(on) => see(type, on)} onclick={() => add(make(type))} onpointerdown={(e) => grab?.(e, make(type), name)}>
          <span class="fit" style="width:{b.width * b.scale}px;height:{b.height * b.scale}px"><span class="screen" style="width:{b.width}px;height:{b.height}px;transform:scale({b.scale})" inert>
            <span class="grid split"><span class="cell" data-type={type}>{#if i < first || seen.has(type)}<Cell w={make(type, `g-${type}`)} {shape} live={data} {t} {now} armed="" sure={() => false} act={async () => null} say={() => {}} onkill={() => {}} />{/if}</span></span>
          </span></span>
        </button>
        <span class="name">{name}</span>
        {#if !fits}<button type="button" class="size" aria-label="{name}: {t('editSize')} {t('sizeNow', { c: String(w), r: String(h) })}" onclick={() => (sizing = type)}><Sizes size="1.1em" />{t('sizeNow', { c: String(w), r: String(h) })}</button>{/if}
      </div>
    {:else}<p>{t(fits ? 'widNoFit' : 'noWidget')}</p>{/each}
  </div>
{/snippet}

{#if fits}
  <div class="gallery here">
    <div class="line"><b>{t('widFits', { w: String(fits[0]), h: String(fits[1]) })}</b>{#if onall}<button type="button" class="all" onclick={onall}>{t('widAll')}</button>{/if}{#if onclose}<Close label={t('close')} onclick={onclose} />{/if}</div>
    {@render cards()}
  </div>
{:else if row}
  <div class="gallery shelf">
    <div class="line">{@render find()}{@render pills()}<button type="button" class="arrow" aria-label={t('previous')} disabled={!edges.left} onclick={() => slide(-1)}><Before size={18} /></button><button type="button" class="arrow" aria-label={t('next')} disabled={!edges.right} onclick={() => slide(1)}><Next size={18} /></button></div>
    {@render cards()}
  </div>
{:else}
  <div class="holder" class:away>
    <Popup wide firm tall title={title || t('editorAdd')} closeLabel={t('close')} onclose={() => onclose?.()}>
      {#snippet lead()}{@render find()}{/snippet}
      <div class="gallery" class:away>{@render pills()}{@render cards()}{#if grab}<small class="tip">{t('widDragPhone')}</small>{/if}</div>
    </Popup>
  </div>
{/if}

{#if sizing}
  {@const type = sizing}
  <SizePicker w={make(type, `s-${type}`)} name={widgetName(type, t)} cols={sizeOf(type)[0]} rows={sizeOf(type)[1]} shape={{ form, columns: grid?.[0] ?? shape.columns }} most={grid?.[1] ?? (form === 'phone' ? 4 : 8)} live={data} {now} {t} onpick={(c, r) => (picked = { ...picked, [`${small}${type}`]: [c, r] })} onclose={() => (sizing = null)} />
{/if}

<style>
  :global(.back:has(.gallery.away)) { opacity: 0; pointer-events: none; animation: none; }
  .gallery { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
  .here, .shelf { flex: none; gap: 8px; }
  .line { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .line b { font-weight: 600; font-size: .95rem; }
  .line .find { flex: 0 1 19rem; }
  .line .pills { flex: 1; min-width: 0; }
  .find { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; padding: 0 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); }
  .find input { flex: 1; min-width: 0; min-height: 42px; border: 0; outline: 0; background: none; color: var(--text); font: inherit; padding: 0; }
  .shelf .find input { min-height: 36px; width: auto; }
  .find:focus-within { outline: 1.5px solid var(--accent); }
  .pills { flex: none; display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .pills button, .all { flex: none; min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 15px; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; font-size: .92rem; white-space: nowrap; outline-offset: -2px; }
  .shelf .pills button { min-height: 34px; font-size: .88rem; }
  .pills button:not(:focus-visible) { outline: 0; }
  .pills [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  .all { margin-left: auto; color: var(--accent); font-weight: 600; }
  .arrow { flex: none; display: flex; padding: 6px; }
  .arrow:disabled { opacity: .35; }
  .cards { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: flex; flex-wrap: wrap; align-content: flex-start; justify-content: center; gap: 16px 14px; padding: 4px 2px 10px; }
  .cards.row, .here .cards { flex: none; flex-wrap: nowrap; justify-content: flex-start; overflow-x: auto; overflow-y: hidden; padding: 2px; }
  .offer { flex: none; min-width: 6.2rem; display: flex; flex-direction: column; align-items: center; gap: 5px; }
  .show.show { min-height: 0; border: 0; padding: 0; background: none; color: inherit; font: inherit; flex: none; height: 106px; display: grid; place-items: center; text-align: left; touch-action: pan-y; -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; cursor: grab; border-radius: calc(14px * var(--round)); }
  .cards.row .show, .here .show { touch-action: pan-x; }
  .here .show { height: 68px; }
  .shelf .show { height: 86px; }
  .here .offer { min-width: 5.4rem; }
  .show:active .fit { transform: scale(.96); }
  .fit { display: block; position: relative; transition: transform .12s; }
  .fit .screen { position: absolute; left: 0; top: 0; display: flex; transform-origin: 0 0; pointer-events: none; }
  .fit .grid.grid { flex: 1; min-width: 0; padding: 0; overflow: visible; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .fit .cell.cell { min-height: 0; min-width: 0; animation: none; container: cell / size; background-color: color-mix(in srgb, var(--text) 7%, var(--card)); }
  /* They come in with the window, not one by one. */
  .fit :global(*:not(.scene *)) { animation-duration: 0s !important; animation-delay: 0s !important; }
  .name { max-width: 12rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .84rem; line-height: 1.2; }
  .size { height: 32px; min-height: 0; display: inline-flex; align-items: center; gap: 5px; border: 0; border-radius: var(--pill); padding: 0 12px; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); font: inherit; font-size: .84rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .shelf .size { height: 26px; }
  p, .tip { margin: 0; color: var(--muted); font-size: .88rem; }
  .tip { flex: none; text-align: center; }
  @media (max-height: 27rem) { .pills button { min-height: 36px; } .tip { display: none; } }
</style>

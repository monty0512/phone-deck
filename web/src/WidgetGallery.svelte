<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Star from '@tabler/icons-svelte/icons/star';
  import Small from '@tabler/icons-svelte/icons/square-rounded';
  import Lens from '@tabler/icons-svelte/icons/search';
  import type { Form, Placed, WidgetType } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import { onScreen } from './onscreen.ts';
  import type { Key, T } from './i18n.ts';
  import { shapeOf } from './layout.ts';
  import { firstSize, forYou, freshWidget, library, seekWidgets, widgetName, type Section, type Size } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import { minis, miniTypes, onlyMini } from './minis.ts';
  import Popup from './Popup.svelte';
  import SizePicker from './SizePicker.svelte';
  import { available, preview } from './preview.svelte.ts';
  import { dragArea } from './sortable.ts';
  import './widgets.css';

  /** Every widget as it will look: what it is for at the side, and a search. A tap adds it; it can also be dragged to its place. The same window on the phone and on the PC. */
  interface Props {
    live: Live; form: Form; t: T; now: number; title?: string; /** Already written in the search. */ seek?: string;
    /** The columns and rows there are to choose a size from. */ grid?: [number, number];
    /** Not offered: a stack inside a stack. */ without?: WidgetType[];
    add: (w: Placed) => void; /** It begins to be pulled. */ grab?: (e: PointerEvent, w: Placed, name: string) => void;
    /** Out of sight, but still following the finger. */ away?: boolean; onclose?: () => void;
  }
  let { live, form, t, now, title = '', seek = '', grid, without = [], add, grab, away = false, onclose }: Props = $props();

  type Tab = 'you' | 'minis' | Section;
  const tabs: [Tab, typeof Star][] = [['you', Star], ['minis', Small], ...library.map(([k, list]): [Tab, typeof Star] => [k, list[0][2]])];
  let tab = $state<Tab>('you'), query = $state(untrack(() => seek));
  let picked = $state<Record<string, Size>>({});
  const seeking = $derived(!!query.trim());
  const small = $derived(!seeking && tab === 'minis');
  const shown = $derived((seeking ? seekWidgets(query, t) : tab === 'you' ? forYou((x) => available(live, x)) : tab === 'minis' ? miniTypes : library.find(([k]) => k === tab)![1].map(([type]) => type))
    .filter((type) => !without.includes(type)));
  const data = $derived(preview(live));

  const sizeOf = (type: WidgetType): Size => picked[`${small}${type}`] ?? firstSize(type, form, small);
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
  /** How wide a card is: as many as fit, all alike. */
  let room = $state(0);
  const across = $derived(Math.max(2, Math.floor((room + 10) / 158))), wide = $derived(room ? (room - 10 * (across - 1)) / across : 150);
  const box = (w: number, h: number) => { const width = w * cell.w + (w - 1) * cell.gap, height = h * cell.h + (h - 1) * cell.gap, scale = Math.min(1.1, 96 / height, Math.max(60, wide - 20) / width); return { width, height, scale }; };

  /** Those in sight at once are there from the start, so the window never opens with empty cards. */
  const first = 9;
  let body = $state<HTMLElement>(), seen = $state.raw(new Set<string>());
  $effect(() => { void tab; void seeking; body?.scrollTo({ top: 0 }); });
  const see = (type: string, on: boolean) => { if (seen.has(type) === on) return; const next = new Set(seen); if (on) next.add(type); else next.delete(type); seen = next; };
</script>

<div class="holder" class:away>
  <Popup huge firm tall title={title || t('editorAdd')} closeLabel={t('close')} onclose={() => onclose?.()}>
    {#snippet lead()}<label class="find"><Lens size="1.15em" /><input type="search" maxlength="60" placeholder={t('widFind')} aria-label={t('searchWidget')} bind:value={query} /></label>{/snippet}
    <div class="gallery" class:away>
      <div class="kinds" role="group" aria-label={t('widKinds')}>{#each tabs as [k, Icon] (k)}<button type="button" aria-pressed={!seeking && tab === k} onclick={() => { query = ''; tab = k; }}><Icon size="1.15em" /><span>{t(`sec_${k}` as Key)}</span></button>{/each}</div>
      <div class="cards" bind:this={body} bind:clientWidth={room} style:--across={across} use:dragArea={() => away}>
        {#each shown as type, i (`${small}${type}`)}
          {@const [w, h] = sizeOf(type)}
          {@const b = box(w, h)}
          {@const name = nameOf(type, h)}
          <div class="offer" data-widget={type}>
            <button type="button" class="show" aria-label={t('widAdd', { name })} title={grab ? t('widDrag') : undefined} use:onScreen={(on) => see(type, on)} onclick={() => add(make(type))} onpointerdown={(e) => grab?.(e, make(type), name)}>
              <span class="fit" style="width:{b.width * b.scale}px;height:{b.height * b.scale}px"><span class="screen" style="width:{b.width}px;height:{b.height}px;transform:scale({b.scale})" inert>
                <span class="grid split"><span class="cell" data-type={type}>{#if i < first || seen.has(type)}<Cell w={make(type, `g-${type}`)} {shape} live={data} {t} {now} armed="" sure={() => false} act={async () => null} say={() => {}} onkill={() => {}} />{/if}</span></span>
              </span></span>
            </button>
            <span class="under"><span class="name">{name}</span><button type="button" class="size" aria-label="{name}: {t('editSize')} {t('sizeNow', { c: String(w), r: String(h) })}" onclick={() => (sizing = type)}>{w} × {h}</button></span>
          </div>
        {:else}<p>{t('noWidget')}</p>{/each}
      </div>
    </div>
  </Popup>
</div>

{#if sizing}
  {@const type = sizing}
  <SizePicker w={make(type, `s-${type}`)} name={widgetName(type, t)} cols={sizeOf(type)[0]} rows={sizeOf(type)[1]} shape={{ form, columns: grid?.[0] ?? shape.columns }} most={grid?.[1] ?? (form === 'phone' ? 4 : 8)} live={data} {now} {t} onpick={(c, r) => (picked = { ...picked, [`${small}${type}`]: [c, r] })} onclose={() => (sizing = null)} />
{/if}

<style>
  .holder { display: contents; }
  :global(.back:has(.gallery.away)) { opacity: 0; pointer-events: none; animation: none; }
  .gallery { flex: 1; min-height: 0; min-width: 0; display: flex; gap: 14px; }
  .find { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; padding: 0 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); }
  .find input { flex: 1; min-width: 0; min-height: 42px; border: 0; outline: 0; background: none; color: var(--text); font: inherit; padding: 0; }
  .find:focus-within { outline: 1.5px solid var(--accent); }
  .kinds { flex: none; width: 9.4rem; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .kinds button { flex: none; min-height: 40px; display: flex; align-items: center; gap: 10px; border: 0; border-radius: calc(12px * var(--round)); padding: 4px 12px; background: none; color: var(--text); font: inherit; font-size: .94rem; text-align: left; white-space: nowrap; outline-offset: -2px; }
  .kinds button:not(:focus-visible) { outline: 0; }
  .kinds button > :global(svg) { flex: none; opacity: .8; }
  .kinds [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  .cards { flex: 1; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: grid; grid-template-columns: repeat(var(--across), minmax(0, 1fr)); align-content: start; gap: 12px 10px; padding-bottom: 10px; }
  .offer { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
  .show.show { min-height: 0; border: 0; padding: 0; background: color-mix(in srgb, var(--text) 5%, transparent); color: inherit; font: inherit; height: 118px; display: grid; place-items: center; text-align: left; touch-action: pan-y; -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; cursor: grab; border-radius: calc(16px * var(--round)); }
  @media (hover: hover) { .show.show:hover { background: color-mix(in srgb, var(--accent) 18%, transparent); } }
  .show:active .fit { transform: scale(.96); }
  .fit { display: block; position: relative; transition: transform .12s; }
  .fit .screen { position: absolute; left: 0; top: 0; display: flex; transform-origin: 0 0; pointer-events: none; }
  .fit .grid.grid { flex: 1; min-width: 0; padding: 0; overflow: visible; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .fit .cell.cell { min-height: 0; min-width: 0; animation: none; container: cell / size; background-color: color-mix(in srgb, var(--text) 7%, var(--card)); }
  /* They come in with the window, not one by one. */
  .fit :global(*:not(.scene *)) { animation-duration: 0s !important; animation-delay: 0s !important; }
  .under { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 4px; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .88rem; line-height: 1.2; }
  .size.size { flex: none; height: 28px; min-height: 0; border: 0; border-radius: var(--pill); padding: 0 9px; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); font: inherit; font-size: .78rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  p { grid-column: 1 / -1; margin: 0; color: var(--muted); font-size: .88rem; }
  /* Standing up there is no room at the side: they go over the widgets. */
  @media (max-width: 34rem) {
    .gallery { flex-direction: column; gap: 10px; }
    .kinds { width: auto; flex-direction: row; gap: 6px; overflow: auto hidden; }
    .kinds button { border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); padding: 4px 14px; gap: 7px; }
  }
  @media (max-height: 27rem) { .kinds button { min-height: 34px; } .show.show { height: 108px; } }
</style>

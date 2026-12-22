<script lang="ts">
  import Undo from '@tabler/icons-svelte/icons/arrow-back-up';
  import Chart from '@tabler/icons-svelte/icons/chart-donut-3';
  import Check from '@tabler/icons-svelte/icons/check';
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Minus from '@tabler/icons-svelte/icons/minus';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Target from '@tabler/icons-svelte/icons/click';
  import Size from '@tabler/icons-svelte/icons/resize';
  import StackIcon from '@tabler/icons-svelte/icons/stack-2';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import X from '@tabler/icons-svelte/icons/x';
  import { tick, untrack } from 'svelte';
  import { maxRows, maxStack, place, type Look, type Page, type Placed, type WidgetType } from '../../shared/layout.ts';
  import Cell from './Cell.svelte';
  import { lyricsOn, savePages } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import { isUpright, pageName, spanOf, type Shape } from './layout.ts';
  import LookPick from './LookPick.svelte';
  import { isChart, looksOf } from './looks.ts';
  import { freshWidget, library, widgetName } from './library.ts';
  import type { Live } from './live.svelte.ts';
  import { fillScreen, rowsFor, screensOf } from './screens.ts';
  import Sheet from './Sheet.svelte';
  import { tap } from './signal.ts';
  import { moveTo } from './sortable.ts';
  import { cardStyle } from './theme.ts';

  /** The panel put together with a finger: a tap chooses a widget, holding it moves it, its corner sizes it. Nothing changes until it is saved. */
  interface Props { live: Live; shape: Shape; start: string; now: number; t: T; say: (text: string) => void; onclose: () => void }
  let { live, shape, start, now, t, say, onclose }: Props = $props();

  const saved = untrack(() => live.pages);
  let pages = $state.raw(saved);
  let past = $state.raw<Page[][]>([]);
  let pageId = $state(untrack(() => (saved.some((p) => p.id === start) ? start : saved[0].id)));
  let chosen = $state('');
  let drawer = $state<'' | 'size' | 'color' | 'stack' | 'source' | 'look' | 'pages'>('');
  /** What the library is open for: a new widget or one more for the stack. */
  let adding = $state<'' | 'page' | 'stack'>('');
  let busy = $state(false), leaving = $state(false);

  const form = $derived(shape.form);
  const page = $derived(pages.find((p) => p.id === pageId) ?? pages[0]);
  const list = $derived(page[form]);
  const widget = $derived(list.find((w) => w.id === chosen));
  /** In a stack, the one that shows: its chart is the one that changes. */
  let part = $state('');
  const shown = $derived(widget?.stack?.find((x) => x.id === part) ?? widget?.stack?.at(-1) ?? widget);
  const dirty = $derived(pages !== saved);

  let box = $state<HTMLElement>();
  let boxW = $state(0), boxH = $state(0);
  const rem = $derived.by(() => { void boxW; return parseFloat(getComputedStyle(document.documentElement).fontSize) || 17.5; });
  const rows = $derived(form === 'phone' ? rowsFor(boxH - 14, rem) : 60);
  // Drawn exactly as the panel does.
  const screens = $derived(boxW ? screensOf(list, shape, rows).map((spots) => (form === 'tablet' || isUpright(shape) ? fillScreen(spots, shape.columns) : { spots, rows })) : []);

  const put = (next: Page[]) => { past = [...past.slice(-49), pages]; pages = next; };
  const withList = (l: Placed[]) => pages.map((p) => (p.id === page.id ? { ...p, [form]: l } : p));
  const edit = (change: (w: Placed) => Placed) => put(withList(list.map((w) => (w.id === chosen ? change(w) : w))));
  function undo() { pages = past.at(-1)!; past = past.slice(0, -1); if (!pages.some((p) => p.id === pageId)) pageId = pages[0].id; chosen = ''; drawer = ''; }

  // ---- Size, colour, stack ----
  const cols = $derived(widget ? spanOf(widget, shape) : 1);
  const mostRows = $derived(Math.min(maxRows, form === 'phone' ? rows : maxRows));
  const sized = (w: Placed, c: number, r: number): Placed => ({ ...w, h: Math.max(1, Math.min(mostRows, r)), ...(isUpright(shape) ? { narrow: Math.max(1, Math.min(shape.columns, c)) } : { w: Math.max(1, Math.min(shape.columns, c)) }) });
  const colors = ['', '#111318', '#23262e', '#16324a', '#143d33', '#4a1f2d', '#3a2458', '#5a3412', '#f4eee3', '#ffffff'];
  const accents = ['', '#5b8cff', '#38c6d9', '#3ecf8e', '#f5a524', '#ff6b6b', '#ff4fae', '#a98bff'];
  const setLook = (look: Look) => { const id = shown!.id; edit((w) => (w.id === id ? { ...w, look } : { ...w, stack: (w.stack ?? []).map((x) => (x.id === id ? { ...x, look } : x)) })); };
  function toStack() {
    edit((w) => ({ ...place(w.id, 'stack', w.w, w.narrow), h: w.h, stack: [{ ...w, id: crypto.randomUUID() }], turn: 0 }));
    adding = 'stack';
  }
  function dropPart(id: string) {
    // The last one left goes back to being just a widget.
    edit((w) => { const rest = (w.stack ?? []).filter((x) => x.id !== id); return rest.length === 1 ? { ...rest[0], id: w.id, w: w.w, h: w.h, narrow: w.narrow } : { ...w, stack: rest }; });
    if (widget?.type !== 'stack') drawer = '';
  }
  async function add(type: WidgetType) {
    const fresh = freshWidget(type, form);
    // Whoever turned the words on does not have to do it again.
    if ((type === 'lyrics' || type === 'player') && lyricsOn(pages)) fresh.source = 'on';
    if (adding === 'stack') { edit((w) => ({ ...w, stack: [...(w.stack ?? []), fresh] })); drawer = 'stack'; }
    else { put(withList([...list, fresh])); chosen = fresh.id; drawer = ''; }
    adding = '';
    await tick();
    show(chosen);
  }
  function remove() { put(withList(list.filter((w) => w.id !== chosen))); chosen = ''; drawer = ''; }
  const show = (id: string) => {
    const at = screens.findIndex((x) => x.spots.some((y) => y.w.id === id));
    if (at >= 0) box?.scrollTo({ left: at * box.clientWidth, behavior: 'smooth' });
  };
  let kind = $state<Key | ''>('');
  const offered = $derived((kind ? library.filter(([k]) => k === kind) : library).flatMap(([, items]) => items).filter(([type]) => adding !== 'stack' || type !== 'stack'));

  async function store() {
    if (!dirty) { onclose(); return; }
    busy = true;
    const ok = await savePages(pages);
    busy = false;
    say(ok ? `✓ ${t('editorSaved')}` : t('actionFailed'));
    if (ok) onclose();
  }
  const leave = () => { if (dirty && !leaving) leaving = true; else onclose(); };

  // ---- Moving and sizing with a finger ----
  let held = $state.raw<{ id: string; pointer: number; x: number; y: number; dx: number; dy: number; moving: boolean } | null>(null);
  let sizing: { pointer: number; x: number; y: number; cols: number; rows: number; stepX: number; stepY: number } | null = null;
  let before: Page[] | null = null, hold: ReturnType<typeof setTimeout> | undefined, over = '', movedAt = 0, turnedAt = 0;
  function lift() {
    if (!held) return;
    before = pages;
    held = { ...held, moving: true };
    chosen = held.id; drawer = ''; over = held.id;
    tap();
  }
  function down(e: PointerEvent) {
    if (e.button > 0 || held || sizing) return;
    const el = e.target as HTMLElement, id = el.closest<HTMLElement>('[data-id]')?.dataset.id;
    if (!id) return;
    if (el.closest('.corner')) {
      const grid = el.closest<HTMLElement>('.grid')!, spots = screens.find((x) => x.spots.some((y) => y.w.id === id))!;
      sizing = { pointer: e.pointerId, x: e.clientX, y: e.clientY, cols, rows: widget!.h, stepX: grid.clientWidth / shape.columns, stepY: grid.clientHeight / spots.rows };
      before = pages;
      return;
    }
    held = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moving: false };
    if (e.pointerType !== 'mouse' && id !== chosen) hold = setTimeout(lift, 320);
  }
  function move(e: PointerEvent) {
    if (sizing?.pointer === e.pointerId) {
      const next = sized(widget!, sizing.cols + Math.round((e.clientX - sizing.x) / sizing.stepX), sizing.rows + Math.round((e.clientY - sizing.y) / sizing.stepY));
      if (spanOf(next, shape) !== cols || next.h !== widget!.h) pages = withList(list.map((w) => (w.id === chosen ? next : w)));
      return;
    }
    if (held?.pointer !== e.pointerId) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (!held.moving) {
      if (Math.hypot(dx, dy) < 8) return;
      // Swiping over a widget that is not chosen goes to the next screen; the chosen one and a mouse move it.
      if (e.pointerType !== 'mouse' && held.id !== chosen) { clearTimeout(hold); held = null; return; }
      lift();
    }
    held = { ...held!, dx, dy };
    const at = Date.now(), r = box!.getBoundingClientRect();
    if (at - turnedAt > 700 && (e.clientX < r.left + 26 || e.clientX > r.right - 26)) { turnedAt = at; box!.scrollBy({ left: e.clientX < r.left + 26 ? -r.width : r.width, behavior: 'smooth' }); return; }
    const under = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>('[data-id]')?.dataset.id).find((id) => id && id !== held!.id) ?? '';
    // Widgets of different sizes could swap back and forth under a still finger.
    if (!under) { over = ''; return; }
    if (under === over || at - movedAt < 260) return;
    over = under; movedAt = at;
    pages = withList(moveTo(list, (w) => w.id, held.id, under));
    held = { ...held, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  }
  function up(e: PointerEvent) {
    if (e.pointerId !== held?.pointer && e.pointerId !== sizing?.pointer) return;
    clearTimeout(hold);
    const was = held;
    held = null; sizing = null;
    if (before) { if (before !== pages) past = [...past.slice(-49), before]; before = null; return; }
    if (was && e.type === 'pointerup') { tap(); chosen = chosen === was.id ? '' : was.id; drawer = ''; leaving = false; }
  }
  /** While a widget is being moved, the screens stay still. */
  function still(node: HTMLElement) {
    const stop = (e: TouchEvent) => { if (held?.moving || sizing) e.preventDefault(); };
    const menu = (e: Event) => e.preventDefault();
    node.addEventListener('touchmove', stop, { passive: false });
    node.addEventListener('contextmenu', menu);
    return { destroy: () => { node.removeEventListener('touchmove', stop); node.removeEventListener('contextmenu', menu); } };
  }
  const none = async () => null;
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={(e) => { if (e.key === 'Escape' && !adding) leave(); }} />
<div class="editor" role="dialog" aria-modal="true" aria-label={t('editorTitle')}>
  <header>
    <button class="soft" onclick={leave}>{t(leaving ? 'editorDrop' : 'cancel')}</button>
    <button class="which" aria-expanded={drawer === 'pages'} onclick={() => { chosen = ''; drawer = drawer === 'pages' ? '' : 'pages'; }}><span>{t('editorOf', { name: pageName(page, t) })}</span><Down size="1.1em" /></button>
    <button class="go" disabled={busy} onclick={store}>{t('save')}</button>
  </header>

  <div class="screens screen" bind:this={box} bind:clientWidth={boxW} bind:clientHeight={boxH} use:still onpointerdown={down} role="presentation">
    {#each screens as s, i (i)}
      <section class="grid split" style:grid-template-columns="repeat({shape.columns}, minmax(0, 1fr))" style:grid-template-rows="repeat({s.rows}, minmax(0, 1fr))">
        {#each s.spots as { w, col, row, cols: c, rows: h } (w.id)}
          <article class="cell" class:plain={w.plain} class:on={w.id === chosen} class:held={held?.moving && held.id === w.id} data-id={w.id} data-type={w.type}
            style="{cardStyle(w)};grid-column:{col} / span {c};grid-row:{row} / span {h};{held?.moving && held.id === w.id ? `transform:translate(${held.dx}px,${held.dy}px) scale(1.03)` : ''}">
            <div class="inside" inert><Cell {w} {shape} {live} {t} {now} armed="" showing={(w.id === chosen ? shown?.id : w.stack?.at(-1)?.id) ?? ''} sure={() => false} act={none} say={() => {}} onkill={() => {}} /></div>
            {#if w.id === chosen}<span class="corner" aria-hidden="true"></span>{/if}
          </article>
        {/each}
      </section>
    {:else}<p class="empty">{t('editorEmpty')}</p>{/each}
  </div>

  {#if drawer === 'pages'}
    <div class="drawer">{#each pages as p (p.id)}<button class="soft" aria-pressed={p.id === page.id} onclick={() => { pageId = p.id; drawer = ''; box?.scrollTo({ left: 0 }); }}>{pageName(p, t)}</button>{/each}</div>
  {:else if widget && drawer === 'size'}
    <div class="drawer sizes">
      <span>{t('sizeWide')}<button class="soft" aria-label="{t('sizeWide')} −" disabled={cols <= 1} onclick={() => edit((w) => sized(w, cols - 1, w.h))}><Minus size="1.1em" /></button><b>{cols}</b><button class="soft" aria-label="{t('sizeWide')} +" disabled={cols >= shape.columns} onclick={() => edit((w) => sized(w, cols + 1, w.h))}><Plus size="1.1em" /></button></span>
      <span>{t('sizeTall')}<button class="soft" aria-label="{t('sizeTall')} −" disabled={widget.h <= 1} onclick={() => edit((w) => sized(w, cols, w.h - 1))}><Minus size="1.1em" /></button><b>{widget.h}</b><button class="soft" aria-label="{t('sizeTall')} +" disabled={widget.h >= mostRows} onclick={() => edit((w) => sized(w, cols, w.h + 1))}><Plus size="1.1em" /></button></span>
    </div>
  {:else if widget && drawer === 'color'}
    <div class="drawer">
      <em>{t('colorBack')}</em>{#each colors as c, i (c)}<button class="dot" class:auto={!c} aria-label={c || t('accentDefault')} title={c || t('accentDefault')} aria-pressed={widget.background === c} style:background={c || 'var(--card)'} onclick={() => edit((w) => ({ ...w, background: c }))}></button>{/each}
      <em>{t('colorAccent')}</em>{#each accents as c (c)}<button class="dot" class:auto={!c} aria-label={c || t('accentDefault')} title={c || t('accentDefault')} aria-pressed={widget.accent === c} style:background={c || 'var(--accent)'} onclick={() => edit((w) => ({ ...w, accent: c }))}></button>{/each}
    </div>
  {:else if widget?.type === 'stack' && drawer === 'stack'}
    <div class="drawer">
      {#each widget.stack ?? [] as x (x.id)}<span class="part" class:seen={shown?.id === x.id}><button class="name" aria-pressed={shown?.id === x.id} onclick={() => (part = x.id)}>{x.title || widgetName(x.type, t)}</button><button aria-label="{t('remove')}: {x.title || widgetName(x.type, t)}" onclick={() => dropPart(x.id)}><X size="1.1em" /></button></span>{/each}
      {#if (widget.stack?.length ?? 0) < maxStack}<button class="soft" onclick={() => (adding = 'stack')}><Plus size="1.1em" />{t('stackAdd')}</button>{/if}
    </div>
  {:else if shown && widget && drawer === 'look'}
    <div class="drawer"><LookPick w={shown} {t} onpick={setLook} /></div>
  {:else if widget && drawer === 'source'}
    <div class="drawer">
      {#if widget.type === 'buttons'}
        <button class="soft" aria-pressed={!widget.source} onclick={() => edit((w) => ({ ...w, source: '' }))}>{t('allGroups')}</button>
        {#each live.groups as g (g.id)}<button class="soft" aria-pressed={widget.source === g.id} onclick={() => edit((w) => ({ ...w, source: g.id }))}>{g.name}</button>{/each}
      {:else}{#each live.groups.flatMap((g) => g.buttons) as b (b.id)}<button class="soft" aria-pressed={widget.source === b.id} onclick={() => edit((w) => ({ ...w, source: b.id }))}>{b.name}</button>{/each}{/if}
    </div>
  {/if}

  <footer>
    {#if widget}
      <button class="act" aria-pressed={drawer === 'size'} onclick={() => (drawer = drawer === 'size' ? '' : 'size')}><Size size="1.2em" />{t('editorSize')}</button>
      <button class="act" aria-pressed={drawer === 'color'} onclick={() => (drawer = drawer === 'color' ? '' : 'color')}><Palette size="1.2em" />{t('color')}</button>
      {#if shown && looksOf(shown.type).length}<button class="act" aria-pressed={drawer === 'look'} onclick={() => (drawer = drawer === 'look' ? '' : 'look')}><Chart size="1.2em" />{t(isChart(shown.type) ? 'chart' : 'look')}</button>{/if}
      {#if widget.type === 'buttons' || widget.type === 'button'}<button class="act" aria-pressed={drawer === 'source'} onclick={() => (drawer = drawer === 'source' ? '' : 'source')}><Target size="1.2em" />{t('editorShows')}</button>{/if}
      <button class="act" aria-pressed={drawer === 'stack'} onclick={() => { if (widget.type === 'stack') drawer = drawer === 'stack' ? '' : 'stack'; else toStack(); }}><StackIcon size="1.2em" />{t(widget.type === 'stack' ? 'w_stack' : 'makeStack')}</button>
      <button class="act out" onclick={remove}><Trash size="1.2em" />{t('remove')}</button>
      <button class="go" onclick={() => { chosen = ''; drawer = ''; }}><Check size="1.2em" />{t('done')}</button>
    {:else}
      <button class="go" onclick={() => { adding = 'page'; kind = ''; }}><Plus size="1.2em" />{t('editorAdd')}</button>
      <button class="act" disabled={!past.length} onclick={undo}><Undo size="1.2em" />{t('undo')}</button>
      <span class="hint">{leaving ? t('editorUnsaved') : t('editorHint')}</span>
    {/if}
  </footer>
</div>

{#if adding}
  <Sheet title={t(adding === 'stack' ? 'stackAdd' : 'editorAdd')} {t} onclose={() => { adding = ''; if (widget?.type === 'stack' && (widget.stack?.length ?? 0) < 2) undo(); }}>
    <div class="kinds"><button class="soft" aria-pressed={!kind} onclick={() => (kind = '')}>{t('searchAll')}</button>{#each library as [k] (k)}<button class="soft" aria-pressed={kind === k} onclick={() => (kind = k)}>{t(k)}</button>{/each}</div>
    <div class="library">{#each offered as [type, , Icon] (type)}<button onclick={() => add(type)}><Icon size="1.5em" /><span>{widgetName(type, t)}</span></button>{/each}</div>
  </Sheet>
{/if}

<style>
  .editor { position: fixed; inset: 0; z-index: 32; background: var(--backdrop, var(--bg)); color: var(--text); display: flex; flex-direction: column; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  header, footer { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 14px; }
  header { justify-content: space-between; }
  footer { overflow-x: auto; scrollbar-width: none; padding: 6px 14px 8px; }
  button { font: inherit; }
  .which { min-width: 0; flex: 0 1 auto; overflow: hidden; display: flex; align-items: center; gap: 6px; min-height: 42px; border: 0; background: none; color: var(--text); font-weight: 650; white-space: nowrap; }
  .which span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .which :global(svg) { flex: none; }
  .go, .soft, .act { flex: none; min-height: 42px; border: 0; border-radius: 999px; padding: 6px 18px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; }
  .go { background: var(--accent); color: var(--on-accent); }
  .soft, .act { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .act.out { color: var(--danger); }
  [aria-pressed='true']:not(.dot) { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  button:disabled { opacity: .45; }
  footer .go:last-child { margin-left: auto; }
  .hint { color: var(--muted); font-size: .9rem; margin-left: 6px; line-height: 1.2; }
  @media (max-width: 34rem) { header .go, header .soft { padding: 6px 13px; } header { padding: 6px 10px; gap: 4px; } .which { font-size: .95rem; padding: 0 2px; } }
  .screens { flex: 1; min-height: 0; display: flex; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; }
  section { scroll-snap-align: start; scroll-snap-stop: always; }
  .cell.cell { animation: none; outline: 1px dashed color-mix(in srgb, var(--text) 32%, transparent); outline-offset: 2px; touch-action: pan-x; }
  .cell.on { outline: 2.5px solid var(--accent); touch-action: none; }
  .cell.held { z-index: 3; opacity: .85; box-shadow: 0 14px 34px rgb(0 0 0 / .45); }
  .inside { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: inherit; gap: inherit; }
  /* 44 px to touch around a smaller mark. */
  .corner { position: absolute; z-index: 2; right: 0; bottom: 0; width: 48px; height: 48px; touch-action: none; }
  .corner::after { content: ''; position: absolute; right: 5px; bottom: 5px; width: 22px; height: 22px; border-radius: 50%; background: var(--accent); border: 3px solid var(--bg); }
  .empty { margin: auto; color: var(--muted); }
  .drawer { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 14px; overflow-x: auto; scrollbar-width: none; }
  .drawer em { flex: none; font-style: normal; color: var(--muted); font-size: .88rem; }
  .drawer em:not(:first-child) { margin-left: 14px; }
  .sizes { gap: 28px; }
  .sizes span { display: flex; align-items: center; gap: 10px; color: var(--muted); }
  .sizes b { min-width: 1.2em; text-align: center; color: var(--text); font-size: 1.15rem; }
  .dot { flex: none; width: 38px; height: 38px; padding: 0; border-radius: 50%; border: 2px solid var(--line); }
  .dot.auto { border-style: dashed; }
  .dot[aria-pressed='true'] { outline: 3px solid var(--accent); outline-offset: 1px; }
  .part { flex: none; display: flex; align-items: center; overflow: hidden; border: 1px solid var(--line); border-radius: 999px; }
  .part .name.name { width: auto; padding: 0 4px 0 14px; color: var(--text); background: none; }
  .part.seen { border-color: var(--accent); }
  .part button { width: 42px; height: 40px; display: grid; place-items: center; border: 0; background: none; color: var(--muted); }
  .kinds { flex: none; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .library { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 10px; }
  .library button { min-width: 0; min-height: 5.2rem; display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 16px; background: var(--glass, var(--card)); color: var(--text); text-align: left; }
  .library button > :global(svg) { color: var(--accent); }
  .library span { font-size: .92rem; line-height: 1.2; }
</style>

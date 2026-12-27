<script lang="ts">
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Copies from '@tabler/icons-svelte/icons/copy';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Wand from '@tabler/icons-svelte/icons/wand';
  import Bookmark from '@tabler/icons-svelte/icons/bookmark';
  import { onDestroy, tick, untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import type { Page } from '../../shared/layout.ts';
  import { bin, clearUndo, hideBin, offerUndo, overBin, showBin } from './bin.svelte.ts';
  import Restore from '@tabler/icons-svelte/icons/restore';
  import type { System } from '../../shared/systems.ts';
  import { api } from './api.ts';
  import RestoreSheet from './RestoreSheet.svelte';
  import { blankPage, fitPage } from './cells.ts';
  import { bare, configure, savePages, tidy, whenLeft } from './edits.ts';
  import { keepPage } from './kept.ts';
  import type { Live } from './live.svelte.ts';
  import NewSection from './NewSection.svelte';
  import SectionSheet from './SectionSheet.svelte';
  import PageGallery from './PageGallery.svelte';
  import type { T } from './i18n.ts';
  import { isUpright, pageName, type Shape } from './layout.ts';
  import Mini from './Mini.svelte';
  import { pageIcon } from './pageicons.ts';
  import { pcs } from './pcs.svelte.ts';
  import Sheet from './Sheet.svelte';
  import { tap } from './signal.ts';
  import { dragArea, ownTouch } from './sortable.ts';

  /** Every page side by side with what it has: held and dragged to put them in order, tapped to change one. Nothing changes until it is saved. */
  interface Props { saved: Page[]; live: Live; now: number; shape: Shape; cover: string; t: T; say: (text: string) => void; edit: (id: string, was: Page[] | null) => void; onclose: () => void; onback?: () => void }
  let { saved, live, now, shape, cover, t, say, edit, onclose, onback }: Props = $props();
  // One with widgets only for another kind of device is not shown here, and keeps its place.
  const first = untrack(() => { const l = saved.filter((p) => p[shape.form].length || bare(p)); return l.length ? l : saved; });
  const whole = (shown: Page[]) => {
    const all = [...shown];
    saved.forEach((p, i) => { if (first.includes(p)) return; const j = all.findIndex((x) => x.id === p.id); if (j < 0) all.splice(Math.min(i, all.length), 0, p); else all[j] = { ...all[j], tablet: p.tablet, phone: all[j].phone.length ? all[j].phone : p.phone }; });
    return all;
  };
  let pages = $state.raw(first);
  let busy = $state(false), chosen = $state(''), adding = $state<'' | 'how' | 'ready'>(''), looking = $state(false);
  const dirty = $derived(pages !== first && JSON.stringify(pages) !== JSON.stringify(first));
  const page = $derived(pages.find((p) => p.id === chosen));
  const rename = (id: string, name: string) => { clearUndo(); pages = pages.map((p) => (p.id === id ? { ...p, name } : p)); };
  const restyle = (id: string, icon: Page['icon']) => { clearUndo(); pages = pages.map((p) => (p.id === id ? { ...p, icon } : p)); };
  /** An empty page is only kept while it is being filled. */
  async function store(fill = '', whose = '') {
    busy = true;
    const next = whole(pages), kept = tidy(next.filter((p) => p.id !== fill));
    // A page someone left without a name keeps a usable one.
    const ok = await savePages(next.filter((p) => p.id === fill || kept.includes(p)).map((p) => ({ ...p, name: p.name.trim() || (pageName({ ...p, name: '' }, t) ? '' : t('newPage')) })), whose);
    busy = false;
    say(ok ? `✓ ${t('editorSaved')}` : t('actionFailed'));
    return ok;
  }
  $effect(() => whenLeft((whose) => { if (dirty && whose) void store('', whose); }));
  async function open(id: string) { const was = dirty ? saved : null; if (!was || await store(id)) edit(id, was); }
  let basing = $state(false), system = $state<System | ''>('');
  $effect(() => { void api<{ system: System }>('GET', '/api/pc-system').then((r) => (system = r.system), () => { /* the usual one */ }); });
  async function based(next: Page[]) {
    busy = true;
    const ok = (!dirty || await store()) && await savePages(next.map((p) => (shape.cells ? fitPage(p, shape.form, shape.cells) : p)));
    busy = false; basing = false;
    say(ok ? `✓ ${t('baseDone')}` : t('actionFailed'));
    if (ok) onclose();
  }
  /** Another window of the settings, that comes back here: what was changed is kept first. */
  async function away(to: 'designs' | 'copy') { if (!dirty || await store()) configure(to); }
  async function add(p: Page) {
    clearUndo();
    pages = [...pages, p];
    chosen = p.id;
    await tick();
    row?.lastElementChild?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }
  async function keep(p: Page) {
    busy = true;
    const ok = await keepPage('/api/edit', p, t).catch(() => null);
    busy = false;
    say(ok === null ? t('actionFailed') : ok ? `✓ ${t('pgKept', { name: pageName(p, t) })}` : t('pgKeepFull'));
  }
  function drop(id: string) {
    const was = pages, name = pageName(pages.find((x) => x.id === id)!, t);
    pages = pages.filter((x) => x.id !== id); chosen = '';
    offerUndo(t('binGone', { name }), t('undo'), () => (pages = was));
  }

  // ---- Putting them in order with a finger ----
  let row = $state<HTMLElement>();
  let held = $state.raw<{ id: string; pointer: number; sx: number; sy: number; x: number; y: number; gx: number; gy: number; w: number; moving: boolean } | null>(null);
  const flying = $derived(held?.moving ? pages.find((p) => p.id === held!.id) : undefined);
  let hold: ReturnType<typeof setTimeout> | undefined, sliding = 0, placedAt = 0, before = first, lifted = false;
  let near = $state(false);
  onDestroy(() => { clearTimeout(hold); cancelAnimationFrame(sliding); hideBin(); clearUndo(); });

  function lift() {
    if (!held) return;
    clearTimeout(hold);
    held = { ...held, moving: true };
    before = pages; lifted = true; chosen = ''; adding = '';
    try { row?.setPointerCapture(held.pointer); } catch { /* already lifted */ }
    tap();
    near = false;
    if (pages.length > 1) showBin();
    sliding = requestAnimationFrame(slide);
  }
  /** At an edge the row goes on by itself. */
  function slide() {
    if (!held?.moving || !row) return;
    const r = row.getBoundingClientRect(), edge = 70, x = held.x;
    const push = x < r.left + edge ? (x - r.left - edge) / edge : x > r.right - edge ? (x - r.right + edge) / edge : 0;
    if (push && !near) row.scrollLeft += Math.max(-1, Math.min(1, push)) * 11;
    settle();
    sliding = requestAnimationFrame(slide);
  }
  function settle() {
    if (!held || near || !row || row.children.length < 2 || Date.now() - placedAt < 160) return;
    const a = row.children[0] as HTMLElement, step = (row.children[1] as HTMLElement).offsetLeft - a.offsetLeft;
    const middle = held.x - held.gx + held.w / 2 - row.getBoundingClientRect().left + row.scrollLeft - (a.offsetLeft - row.offsetLeft);
    const from = pages.findIndex((p) => p.id === held!.id), to = Math.max(0, Math.min(pages.length - 1, Math.floor(middle / step)));
    if (to === from) return;
    placedAt = Date.now();
    const next = [...pages];
    next.splice(to, 0, ...next.splice(from, 1));
    pages = next;
    tap();
  }
  function down(e: PointerEvent) {
    lifted = false;
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-page]');
    if (!card || e.button > 0 || held) return;
    ownTouch(e, () => !!held?.moving);
    const r = card.getBoundingClientRect();
    held = { id: card.dataset.page!, pointer: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, gx: e.clientX - r.left, gy: e.clientY - r.top, w: r.width, moving: false };
    if (e.pointerType !== 'mouse') hold = setTimeout(lift, 260);
  }
  function move(e: PointerEvent) {
    if (held?.pointer !== e.pointerId) return;
    if (!held.moving) {
      if (Math.hypot(e.clientX - held.sx, e.clientY - held.sy) < 9) return;
      // A finger that moves at once slides the row.
      if (e.pointerType !== 'mouse') { clearTimeout(hold); held = null; return; }
      lift();
    }
    held = { ...held!, x: e.clientX, y: e.clientY };
    near = overBin(e.clientX, e.clientY);
  }
  function up(e: PointerEvent) {
    if (held?.pointer !== e.pointerId) return;
    clearTimeout(hold); cancelAnimationFrame(sliding);
    const { id, moving } = held, binned = near;
    if (moving) { if (e.type !== 'pointerup' || binned) pages = before; else { placedAt = 0; settle(); } hideBin(); }
    held = null; near = false;
    if (moving && binned && e.type === 'pointerup') drop(id);
  }
  function choose(id: string) { if (lifted) return; adding = ''; chosen = chosen === id ? '' : id; }
  function key(e: KeyboardEvent, i: number) {
    const j = i + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0);
    if (j === i || j < 0 || j >= pages.length) return;
    e.preventDefault();
    const next = [...pages]; [next[i], next[j]] = [next[j], next[i]]; pages = next;
  }
</script>

{#if adding === 'how'}<NewSection {pages} {shape} {t} blank={() => blankPage('', undefined)} add={(p, empty) => { adding = ''; void add(p); if (empty) void open(p.id); }} ready={() => (adding = 'ready')} onclose={() => (adding = '')} />{/if}
{#if looking && page}<SectionSheet {t} {page} form={shape.form} rename={(name) => rename(page.id, name)} icon={(icon) => restyle(page.id, icon)}
  onclose={() => (looking = false)} />{/if}
{#if adding === 'ready'}<PageGallery {pages} {live} {now} {shape} size={[innerWidth, Math.max(280, innerHeight - 60)]} door="/api/edit" {t} {cover} add={(p) => void add(p)} drop={(id) => { pages = pages.filter((x) => x.id !== id); if (chosen === id) chosen = ''; }}
  onclose={() => (adding = '')} />{/if}
<svelte:window onpointermove={move} onpointerup={up} onpointercancel={up} />
<Sheet title={t('pagesTitle')} {t} {dirty} {onclose} {onback} {busy} save={async () => { if (!dirty || (await store())) (onback ?? onclose)(); }}>
  <div class="row" class:upright={isUpright(shape)} class:busy={held?.moving} bind:this={row} use:dragArea={() => !!held?.moving} onpointerdown={down} role="list">
    {#each pages as p, i (p.id)}
      <div class="slot" role="listitem" animate:flip={{ duration: 180 }}>
        <button class="page" class:hole={flying === p} data-page={p.id} aria-pressed={chosen === p.id} onclick={() => choose(p.id)} onkeydown={(e) => key(e, i)}>{@render look(p)}</button>
      </div>
    {/each}
  </div>
  <div class="foot">
    {#if page}
      {@const Icon = pageIcon(page, shape.form)}
      <span class="name"><button class="face" aria-label={t('pageIcon')} title={t('pageIcon')} onclick={() => (looking = true)}><Icon size="1.3em" /></button><input maxlength="30" aria-label={t('name')} value={page.name} placeholder={pageName({ ...page, name: '' }, t)} oninput={(e) => rename(page.id, e.currentTarget.value)} /></span>
      <button class="soft" disabled={busy} onclick={() => open(page.id)}><Pencil size="1.2em" />{t('pageEdit')}</button>
      <button class="soft" disabled={busy} onclick={() => keep(page)}><Bookmark size="1.2em" />{t('pgKeep')}</button>
      <button class="soft" data-restore disabled={busy} aria-label={t('rsTitle')} title={t('rsTitle')} onclick={() => (basing = true)}><Restore size="1.2em" /></button>
      <button class="soft out" disabled={pages.length === 1} onclick={() => drop(page.id)}><Trash size="1.2em" />{t('pageDrop')}</button>
    {:else}
      <button class="soft" onclick={() => (adding = 'how')}><Plus size="1.2em" />{t('pagesAdd')}</button><button class="soft" onclick={() => away('designs')}><Wand size="1.2em" />{t('designChoose')}</button>{#if (pcs.now?.list.filter((p) => p.own).length ?? 0) > 1}<button class="soft" data-copy onclick={() => away('copy')}><Copies size="1.2em" />{t('copyFrom')}</button>{/if}<button class="soft" data-restore onclick={() => (basing = true)}><Restore size="1.2em" />{t('rsGo')}</button><span class="hint" class:quiet={bin.on || bin.undo}>{t('pagesHold')}</span>
    {/if}
  </div>
</Sheet>

{#if basing}<RestoreSheet inside pages={whole(pages)} {page} {system} {shape} lang={live.settings?.lang ?? 'es'} {t} {busy} go={(x) => void based(x)} onclose={() => (basing = false)} />{/if}
{#snippet look(p: Page)}
  {@const Icon = pageIcon(p, shape.form)}
  <Mini page={p} {shape} {t} {cover} />
  <span class="who"><Icon size="1.2em" /><span>{pageName(p, t)}</span></span>
{/snippet}

{#if held?.moving && flying}<div class="page flying" class:upright={isUpright(shape)} style="width:{held.w}px;transform:translate({held.x - held.gx}px,{held.y - held.gy}px) rotate(-3deg) scale({near ? .35 : 1});transform-origin:{held.gx}px {held.gy}px">{@render look(flying)}</div>{/if}

<style>
  .quiet { visibility: hidden; }
  .row { flex: 1; min-height: 0; display: flex; align-items: center; gap: 14px; overflow-x: auto; overscroll-behavior: contain; scrollbar-width: none; margin: 0 -18px; padding: 6px 18px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .row::-webkit-scrollbar { display: none; }
  .slot { flex: none; width: clamp(12rem, 36vw, 21rem); }
  .row.upright .slot { width: clamp(9.5rem, 44vw, 17rem); }
  .page { width: 100%; display: flex; flex-direction: column; gap: 8px; padding: 6px; border: 2px solid transparent; border-radius: calc(18px * var(--round)); background: none; color: var(--text); font: inherit; }
  .page > :global(.mini) { width: 100%; box-sizing: border-box; aspect-ratio: 16 / 9.5; border: 1px solid var(--line); border-radius: calc(13px * var(--round)); }
  .upright .page > :global(.mini), .page.upright > :global(.mini) { aspect-ratio: 10 / 15; }
  .page[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .page.hole { border: 2px dashed var(--accent); }
  .page.hole > :global(*) { visibility: hidden; }
  .flying { position: fixed; left: 0; top: 0; z-index: 36; box-sizing: border-box; pointer-events: none; border-color: var(--accent); background: var(--card); box-shadow: 0 18px 40px rgb(0 0 0 / .5); }
  .who { display: flex; align-items: center; justify-content: center; gap: 7px; min-width: 0; font-size: .95rem; }
  .who > :global(svg) { color: var(--accent); flex: none; }
  .who span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .foot { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-height: 46px; }
  .name { flex: 1; min-width: 12rem; display: flex; align-items: center; gap: 8px; padding: 0 14px; border: 1px solid var(--line); border-radius: var(--pill); }
  .face { flex: none; width: 40px; height: 40px; margin-left: -8px; display: grid; place-items: center; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); }
  input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--text); font: inherit; min-height: 44px; }
  input::placeholder { color: var(--text); opacity: 1; }
  .foot .out { color: var(--danger); }
  .hint { color: var(--muted); font-size: .9rem; flex: 1; min-width: 12rem; }
</style>

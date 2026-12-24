<script lang="ts">
  import { teach } from './tips.svelte.ts';
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { From, Offer } from '../../shared/actions.ts';
  import { readyParts, readyFor, type ReadyId } from '../../shared/readygroups.ts';
  import type { FoundApp } from '../../shared/search.ts';
  import type { System } from '../../shared/systems.ts';
  import type { Lang, PanelButton, PanelGroup } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { bin, clearUndo, offerUndo } from './bin.svelte.ts';
  import ButtonGallery from './ButtonGallery.svelte';
  import ButtonLook from './ButtonLook.svelte';
  import type { T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import type { SampleState } from './live.svelte.ts';
  import Popup from './Popup.svelte';
  import { moveTo, sortable } from './sortable.ts';
  import { siteOfOffer } from './offers.ts';
  import { siteFor } from './sites.svelte.ts';
  import Tile from './Tile.svelte';

  /**
   * The groups and their buttons with room for everything: dragged into order, onto another group or to the bin; touched to change how they
   * look; and a gallery to add more. Nothing changes until Done, and what a new button does is said by the PC (shared/actions.ts), never here.
   */
  interface Props { groups: PanelGroup[]; start: string; /** Straight to the gallery. */ adding?: boolean; /** Without a PC: whose apps it offers. */ sample?: SampleState | null; lang: Lang; t: T; say: (text: string) => void; onclose: () => void }
  let { groups, start, adding = false, sample = null, lang, t, say, onclose }: Props = $props();
  /** `src`: its picture. `own`: the picture of its app, while it shows another icon. `from`: only what was added here. */
  type Item = PanelButton & { src: string; own: string; from?: From; key?: string };
  interface Mine { id: string; name: string; apps?: string[]; buttons: Item[]; ready?: ReadyId; fresh?: boolean }
  const newId = () => crypto.randomUUID();
  const picture = (b: PanelButton) => (b.image ? `/api/icon?b=${encodeURIComponent(b.id)}&v=${b.image}` : '');
  const items = (all: PanelGroup[]): Mine[] => (all.length ? all.map((g) => ({ ...g, buttons: g.buttons.map((b) => ({ ...b, src: picture(b), own: picture(b) })) })) : [{ id: newId(), name: t('galFirstGroup'), buttons: [], fresh: true }]);
  let first = $state.raw(untrack(() => items(groups)));
  let list = $state.raw(untrack(() => first));
  let on = $state(untrack(() => start));
  let over = $state(''), busy = $state(false);
  let view = $state<'' | 'gallery' | 'look'>(untrack(() => (adding ? 'gallery' : '')));
  let chosen = $state(''), naming = $state('');
  const group = $derived(list.find((g) => g.id === on) ?? list[0]);
  const item = $derived(group.buttons.find((b) => b.id === chosen));
  const dirty = $derived(list !== first && JSON.stringify(list) !== JSON.stringify(first));
  onDestroy(clearUndo);
  function show(to: typeof view) { clearUndo(); view = to; naming = ''; }

  // ---- What this PC has, asked at once so it is there when the gallery opens ----
  let apps = $state.raw<FoundApp[] | null>(null), system = $state<System>('windows');
  const pc = $derived(sample?.pcs.find((p) => p.id === sample.pc));
  $effect(() => {
    void sample?.pc;
    let last = true;
    apps = null;
    void api<{ system: System }>('GET', '/api/pc-system').then((r) => { if (last) system = r.system; }, () => {});
    void api<{ list: FoundApp[] }>('GET', '/api/search/apps').then((r) => { if (last) apps = r.list; }, () => { if (last) apps = []; });
    return () => { last = false; };
  });
  // Another PC brings the buttons of its system.
  let pcWas = untrack(() => sample?.pc), groupsWas = untrack(() => groups);
  $effect(() => {
    const next = groups, now = sample?.pc;
    untrack(() => { if (now !== pcWas && next !== groupsWas) { pcWas = now; first = list = items(next); on = first[0].id; } groupsWas = next; });
  });
  async function otherPc(id: string) {
    if (id === sample?.pc || (dirty && !(await store()))) return;
    await api('POST', '/api/edit/pc', { id }).catch(() => say(t('actionFailed')));
  }

  // It never gets shorter while it is open: what is under the finger stays there.
  let tall = $state(0), most = $state(0);
  $effect(() => { if (tall > most) most = tall; });

  const withButtons = (id: string, to: (b: Item[]) => Item[]) => list.map((g) => (g.id === id ? { ...g, buttons: to(g.buttons) } : g));
  /** Everything as it was, for the way back. */
  function gone(text: string, next: Mine[]) {
    const was = crossed?.list ?? lifted ?? list, at = crossed?.on ?? group.id;
    crossed = lifted = null;
    list = next;
    offerUndo(text, t('undo'), () => { list = was; on = at; });
  }
  function dropGroup(id: string) {
    const g = list.find((x) => x.id === id)!, i = list.indexOf(g), current = group.id;
    gone(t(g.buttons.length === 1 ? 'binGroupOne' : 'binGroup', { name: g.name, n: String(g.buttons.length) }), list.filter((x) => x !== g));
    if (id === current) on = list[Math.min(i, list.length - 1)].id;
  }
  const dropButton = (id: string) => gone(t('binGone', { name: group.buttons.find((b) => b.id === id)!.name }), withButtons(group.id, (l) => l.filter((b) => b.id !== id)));
  const full = (g: Mine, more = 1) => { if (g.buttons.length + more <= 60) return false; say(t('buttonTooMany')); return true; };
  function pass(id: string, to: string) {
    const b = group.buttons.find((x) => x.id === id)!, into = list.find((g) => g.id === to)!;
    if (full(into)) return;
    gone(t('binMoved', { name: b.name, group: into.name }), withButtons(group.id, (l) => l.filter((x) => x !== b)).map((g) => (g.id === to ? { ...g, buttons: [...g.buttons, b] } : g)));
  }

  /** Taken to another group without letting go: how everything was, and what to say once it is left there. */
  let lifted: Mine[] | null = null;
  let crossed: { list: Mine[]; on: string; name: string } | null = null;
  function enter(id: string, to: string) {
    const b = group.buttons.find((x) => x.id === id), into = list.find((g) => g.id === to);
    if (!b || !into || full(into)) return false;
    crossed ??= { list: lifted ?? list, on: group.id, name: b.name };
    list = withButtons(group.id, (l) => l.filter((x) => x !== b)).map((g) => (g.id === to ? { ...g, buttons: [...g.buttons, b] } : g));
    on = to;
    return true;
  }
  function arrived() {
    const was = crossed; crossed = lifted = null;
    if (was && was.on !== group.id) offerUndo(t('binMoved', { name: was.name, group: group.name }), t('undo'), () => { list = was.list; on = was.on; });
  }
  function turnBack() { if (crossed) ({ list, on } = crossed); else if (lifted) list = lifted; crossed = lifted = null; }

  // ---- Adding ----
  const appIcon = (target: string) => `/api/search/icon?target=${encodeURIComponent(target)}`;
  /** The same thing, from before or just added: by what it is made from, or by how the gallery calls it. */
  const same = (b: Item, o: Offer) => (b.key ? b.key === o.key : b.name === o.name && (o.icon === 'app' ? !!b.image : b.icon === o.icon));
  const has = (o: Offer) => group.buttons.some((b) => same(b, o));
  function made(o: Offer): Item {
    const src = 'target' in o.from ? appIcon(o.from.target) : '';
    return { id: newId(), name: o.name, icon: o.icon, ...(o.color && { color: o.color }), confirm: o.confirm, image: '', src, own: src, site: siteOfOffer(o.from), from: o.from, key: o.key };
  }
  function toggle(o: Offer) {
    if (has(o)) list = withButtons(group.id, (l) => l.filter((b) => !same(b, o)));
    else if (!full(group)) list = withButtons(group.id, (l) => [...l, made(o)]);
  }
  function addGroup(g: Mine) {
    if (list.length >= 20) { say(t('galGroupsFull')); return; }
    list = [...list, g]; on = g.id;
  }
  function addReady(which: ReadyId) {
    const g = readyFor(system).find((x) => x.id === which)!;
    addGroup({ id: newId(), name: g[lang], ready: which, fresh: true, buttons: readyParts(which, system).map((p) => ({ ...made({ key: `a:${which}.${p.n}`, name: p[lang], icon: p.icon, color: p.color, words: '', confirm: false, from: { action: `${which}.${p.n}` } }) })) });
    say(t('galGroupAdded', { name: g[lang] }));
  }
  function newGroup() { const id = newId(); addGroup({ id, name: t('newGroup'), buttons: [], fresh: true }); if (on === id) naming = id; }
  const rename = (name: string) => (list = list.map((g) => (g.id === naming ? { ...g, name } : g)));
  function named() { if (!list.find((g) => g.id === naming)?.name.trim()) rename(first.find((g) => g.id === naming)?.name ?? t('newGroup')); naming = ''; }

  // ---- How one looks ----
  function change(to: { name?: string; icon?: string; color?: string | null; confirm?: boolean }) {
    list = withButtons(group.id, (l) => l.map((b) => {
      if (b.id !== chosen) return b;
      const { color, ...rest } = { ...b, ...to };
      return { ...rest, src: rest.icon === 'app' ? b.own : '', ...(color && { color }) } as Item;
    }));
  }
  function move(to: string) { const b = item!; if (full(list.find((g) => g.id === to)!)) return; list = withButtons(group.id, (l) => l.filter((x) => x !== b)).map((g) => (g.id === to ? { ...g, buttons: [...g.buttons, b] } : g)); on = to; }
  function copy() {
    const b = item!;
    if (full(group)) return;
    const next: Item = { ...b, id: newId(), key: undefined, from: b.from ?? { copy: b.id } };
    list = withButtons(group.id, (l) => l.flatMap((x) => (x === b ? [x, next] : [x])));
    chosen = next.id;
    say(t('galCopied', { name: b.name }));
  }
  function remove() { const id = chosen; show(''); dropButton(id); }

  // ---- Done ----
  const was = $derived(new Map(first.flatMap((g) => g.buttons).map((b) => [b.id, b])));
  async function store(): Promise<boolean> {
    if (busy) return false;
    busy = true;
    const kept = new Set(list.map((g) => g.id)), all = list.flatMap((g) => g.buttons), placed = new Set(all.map((b) => b.id));
    const fallen = [...was.keys()].filter((id) => !placed.has(id));
    const looks = all.filter((b) => { const x = was.get(b.id); return !x || x.name !== b.name || x.icon !== b.icon || x.color !== b.color || x.confirm !== b.confirm; });
    const body = {
      groups: list.map((g) => ({ id: g.id, ...((g.fresh || g.name !== first.find((x) => x.id === g.id)?.name) && { name: g.name.trim() }), ...(g.ready && { ready: g.ready }), buttons: g.buttons.map((b) => b.id) })),
      gone: { groups: first.filter((g) => !g.fresh && !kept.has(g.id)).map((g) => g.id), buttons: fallen },
      ...(looks.length && { set: Object.fromEntries(looks.map((b) => [b.id, { name: b.name.trim() || was.get(b.id)?.name || '?', icon: b.icon, ...(b.color && { color: b.color }), confirm: b.confirm, ...(b.from && { from: b.from }) }])) }),
    };
    const ok = await api('POST', '/api/order', body).then(() => true, () => false);
    say(ok ? `✓ ${t('orderSaved')}` : t('saveFailed'));
    busy = false;
    return ok;
  }
  async function done() { if (!dirty || (await store())) onclose(); }
  onMount(() => teach('buttons'));
</script>

<svelte:window onresize={() => (most = 0)} />
<!-- This window stays while another opens over it, the same size: changing one for the other would blink. -->
<Popup wide firm tall {dirty} {t} title={t('buttonsSort')} closeLabel={t('close')} {onclose}>
  {#snippet tools()}<button class="soft" onclick={onclose}>{t('cancel')}</button><button class="go" disabled={busy} onclick={done}>{t('done')}</button>{/snippet}
  {#if sample}{@render whose()}{/if}
  {#if naming}
    <!-- svelte-ignore a11y_autofocus -->
    <form class="tabs" onsubmit={(e) => { e.preventDefault(); named(); }}><input class="naming" autofocus aria-label={t('groupName')} placeholder={t('groupName')} maxlength="40" value={group.name} onfocus={(e) => e.currentTarget.select()} oninput={(e) => rename(e.currentTarget.value)} onblur={named} /></form>
  {:else}
  <div class="tabs" use:sortable={{ move: (a, b) => (list = moveTo(list, (g) => g.id, a, b)), drop: dropGroup, drops: () => list.length > 1, touch: true }}>
    {#each list as g (g.id)}
      <button class="tab" class:over={over === g.id} data-sort={g.id} data-into={g.id === group.id ? undefined : g.id} aria-pressed={g.id === group.id} onclick={() => { if (g.id === group.id) naming = g.id; else on = g.id; }}>{#if g.apps?.length || g.ready}<Bolt size="1em" />{/if}{g.name}<small>{g.buttons.length}</small></button>
    {/each}
    <button class="tab more" onclick={newGroup}><Plus size="1em" />{t('group')}</button>
  </div>
  {/if}
  <div class="keys" style:--here={`"${t('dropHere')}"`} bind:clientHeight={tall} style:min-height={most ? `${most}px` : null} use:sortable={{ move: (a, b) => { lifted ??= list; list = withButtons(group.id, (l) => moveTo(l, (x) => x.id, a, b)); }, drop: dropButton, done: arrived, stop: turnBack, into: { over: (to) => (over = to), drop: pass, open: enter }, touch: true }}>
      {#each group.buttons as b (b.id)}<Tile name={b.name} id={b.id} sort={b.id} color={b.color} image={b.src} site={siteFor(b.icon, b.site)} icon={iconOf(b.icon)} onclick={() => { chosen = b.id; show('look'); }} />{/each}
      <button class="add" onclick={() => show('gallery')}><span><Plus size="1.5em" /></span>{t('galAddShort')}</button>
    </div>
  {#snippet foot()}<span class="hint" class:quiet={bin.on || bin.undo}>{t('buttonsSortHelp')}</span>{/snippet}
</Popup>
{#if view === 'gallery'}
  <ButtonGallery {system} {lang} {t} group={group.name} {apps} {appIcon} mine={group.buttons.map((b) => ({ ...b, fresh: !!b.from }))} count={list.flatMap((g) => g.buttons).filter((b) => b.from).length} {has} {toggle} {addReady} {busy} before={sample ? whose : undefined} onback={() => show('')} {done} />
{:else if view === 'look' && item}
  <ButtonLook b={item} groups={list} group={group.id} {t} {busy} {change} {move} {copy} {remove} onback={() => show('')} {done} />
{/if}

{#snippet whose()}
  {#if sample?.pcs.length}<div class="tabs pcs">{#each sample.pcs as p (p.id)}<button class="tab" aria-pressed={p.id === sample.pc} onclick={() => otherPc(p.id)}>{p.name}</button>{/each}{#if pc?.at}<small>{t('aloneListOf', { date: new Date(pc.at).toLocaleDateString(lang, { day: 'numeric', month: 'long' }) })}</small>{/if}</div>{/if}
  {#if view === 'gallery' && apps && !apps.length}<small class="note">{pc ? t('aloneNoList', { name: pc.name }) : t('aloneNoPc')}</small>{/if}
{/snippet}

<style>
  .keys :global(.held.held) { opacity: 1 !important; position: relative; outline: 2px dashed var(--accent); outline-offset: -3px; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .keys :global(.held.held > *) { visibility: hidden; }
  .keys :global(.held.held)::after { content: var(--here); position: absolute; inset: 0; display: grid; place-items: center; color: var(--accent); font-size: .85rem; font-weight: 600; }
  .over.over { background: linear-gradient(var(--accent), var(--accent)) no-repeat 0 0 / 0 100%, color-mix(in srgb, var(--accent) 24%, transparent); animation: open .55s linear forwards; }
  @keyframes open { to { background-size: 100% 100%, auto; } }
  /* The finger that opened this is still down: Android would select the words that appear under it. */
  :global(.pop:has(.keys [data-sort])) { user-select: none; -webkit-user-select: none; }
  .soft, .go { flex: none; min-height: 42px; border: 0; border-radius: var(--pill); padding: 6px 18px; font: inherit; font-weight: 600; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .go { background: var(--accent); color: var(--on-accent); }
  .go:disabled { opacity: .5; }
  .tabs { flex: none; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 3px; }
  .tab { flex: none; display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 6px 16px; border: 1.5px solid transparent; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; white-space: nowrap;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
  .tab small { color: var(--muted); font-size: .8rem; }
  .tab[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .tab.over { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
  .tab.over small { color: inherit; }
  .keys { flex: none; box-sizing: border-box; min-height: 9.5rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(5.4rem, 1fr)); align-content: start; gap: 12px 6px; padding-top: 4px; --tile: 3.6rem; --name: .8rem;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  /* Lying down, two rows of icons fit with nothing to slide. */
  @media (max-height: 27rem) { .keys { min-height: 8.9rem; gap: 4px 6px; padding-top: 0; --tile: 2.7rem; --name: .75rem; } .hint { min-height: 20px; font-size: .8rem; } }
  /* The X does the same. */
  @media (max-width: 34rem) { .soft { display: none; } }
  .more { border: 1.5px dashed var(--line); background: none; color: var(--muted); }
  .pcs { align-items: center; } .pcs small, .note { color: var(--muted); font-size: .85rem; white-space: nowrap; } .note { white-space: normal; }
  .naming { flex: 1; min-width: 0; min-height: 40px; box-sizing: border-box; border: 1.5px solid var(--accent); border-radius: var(--pill); padding: 5px 16px; background: none; color: var(--text); font: inherit; outline: 0; }
  .add { min-width: 0; padding: 2px 0; border: 0; background: none; display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--accent); font: inherit; font-size: var(--name); font-weight: 600; }
  .add span { width: var(--tile); aspect-ratio: 1; box-sizing: border-box; display: grid; place-items: center; border: 2px dashed color-mix(in srgb, var(--accent) 65%, transparent); border-radius: var(--icon); }
  .hint { flex: 1; min-height: 40px; display: grid; place-items: center; text-align: center; color: var(--muted); font-size: .85rem; line-height: 1.25; }
  .quiet { visibility: hidden; }
</style>

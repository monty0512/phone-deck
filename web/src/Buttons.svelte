<script lang="ts">
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Grid from '@tabler/icons-svelte/icons/layout-grid';
  import Pin from '@tabler/icons-svelte/icons/pin';
  import Pinned from '@tabler/icons-svelte/icons/pinned-filled';
  import { onMount, untrack } from 'svelte';
  import { AutoGroup } from '../../shared/autogroups.ts';
  import type { PanelButton, PanelGroup, RunResult, Snapshot } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import Popup from './Popup.svelte';
  import Setup from './Setup.svelte';
  import { tap } from './signal.ts';
  import { longPress, moveTo, sortable } from './sortable.ts';
  import Tile from './Tile.svelte';
  import { fitTiles } from './tilefit.ts';
  import { colorFor, gradient } from './tiles.ts';

  /** One button, or the groups of buttons with a tab for each. */
  interface Props {
    id: string; single: boolean; title: string; source: string; s: Snapshot; groups: PanelGroup[]; t: T; armed: string;
    /** True on the second tap. The first one asks for it. */
    sure: (key: string) => boolean;
    act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>;
    say: (text: string) => void;
  }
  let { id, single, title, source, s, groups, t, armed, sure, act, say }: Props = $props();

  // Every widget keeps the group someone left in it, and whether it stays there.
  const kept = (key: string) => { try { return localStorage[key] as string | undefined; } catch { return undefined; } };
  const keep = (key: string, value: string) => { try { localStorage[key] = value; } catch { /* private browsing */ } };
  let chosen = $state(untrack(() => kept(`group:${id}`) ?? kept('group') ?? ''));
  let pinned = $state(untrack(() => kept(`groupPin:${id}`) === '1'));
  let busy = $state('');
  let folders = $state(false);
  const group = $derived(groups.find((g) => g.id === (source || chosen)) ?? groups[0]);
  const one = $derived(groups.flatMap((g) => g.buttons).find((b) => b.id === source));
  const tabs = $derived(!source && groups.length > 1);
  const automatic = $derived(tabs && groups.some((g) => g.apps?.length));

  function choose(to: string) {
    if (arranging) void finish();
    chosen = to;
    folders = false;
    keep(`group:${id}`, to);
  }

  // The group of the program in front comes by itself, unless this widget is pinned.
  let auto = new AutoGroup();
  $effect(() => {
    const front = s.watch?.front ?? '', all = groups;
    void s.t;
    untrack(() => {
      if (single || !automatic || pinned || arranging) return;
      const to = auto.next(all, front, group?.id ?? '');
      if (to) chosen = to;
    });
  });
  function pin() {
    pinned = !pinned;
    auto = new AutoGroup();
    keep(`groupPin:${id}`, pinned ? '1' : '');
    if (pinned) keep(`group:${id}`, group.id);
    say(t(pinned ? 'groupPinned' : 'groupFree'));
  }

  // With more groups than fit, the row slides and a button shows all of them.
  let row = $state<HTMLElement>();
  let over = $state(false);
  function measure() { if (row) over = row.scrollWidth > row.clientWidth + 2; }
  $effect(() => { void groups; if (!row) return; const o = new ResizeObserver(measure); o.observe(row); measure(); return () => o.disconnect(); });
  $effect(() => {
    const on = group?.id;
    if (!row || !on) return;
    const tab = row.querySelector<HTMLElement>(`[data-tab="${CSS.escape(on)}"]`);
    if (tab) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  });
  onMount(() => { const timer = setTimeout(measure, 300); return () => clearTimeout(timer); });

  // Holding a button puts the group in order mode: drag, then Done.
  let arranging = $state(false);
  let order = $state.raw<PanelButton[] | null>(null);
  const shown = $derived(order ?? group?.buttons ?? []);
  // The saved order comes back from the PC; until then the new one stays on screen.
  $effect(() => { void groups; untrack(() => { if (!arranging) order = null; }); });
  async function finish() {
    arranging = false;
    if (!order || !group) return;
    const r = await act('/api/order', { group: group.id, buttons: order.map((b) => b.id) });
    if (r) say(`✓ ${t('orderSaved')}`);
    else order = null;
  }

  async function press(b: PanelButton) {
    if (arranging || busy || (b.confirm && !sure(b.id))) return;
    busy = b.id;
    const r = await act<RunResult>('/api/button', { id: b.id });
    busy = '';
    if (r) say(r.ok ? `✓ ${b.name}` : r.why === 'access' ? t('macAccess') : r.why === 'no-app' ? t('noSuchApp', { name: b.name }) : t('buttonFailed', { name: b.name, n: String(r.step) }));
  }
  const picture = (b: PanelButton) => (b.image ? `/api/icon?b=${encodeURIComponent(b.id)}&v=${b.image}` : '');
</script>

{#snippet pad(b: PanelButton, name: string)}
  <Tile {name} id={b.id} sort={b.id} color={b.color} image={picture(b)} icon={iconOf(b.icon)} busy={busy === b.id} armed={armed === b.id} onclick={() => press(b)} />
{/snippet}

{#if single}
  {#if one}<div class="keys one" style:--tile="5.5rem">{@render pad(one, title || one.name)}</div>
  {:else}<span class="label"><Grid size="1.1em" />{title || t('w_button')}</span><Setup text={t(source && groups.length ? 'otherSystem' : 'pickButton')} section="layout" {t} />{/if}
{:else}
  {#if tabs}
    {#if title}<span class="label"><Grid size="1.1em" />{title}</span>{/if}
    <div class="switch">
      <div class="tabs" class:over role="tablist" aria-label={t('group')} bind:this={row}>
        {#each groups as g (g.id)}
          <button class="tab" role="tab" data-tab={g.id} aria-selected={g.id === group.id} onclick={() => { tap(); choose(g.id); }}>{#if g.apps?.length}<Bolt size="1em" />{/if}{g.name}</button>
        {/each}
      </div>
      {#if automatic}<button class="tool" class:on={pinned} aria-pressed={pinned} aria-label={t('groupPin')} title={t('groupPin')} onclick={pin}>{#if pinned}<Pinned size="1.2em" />{:else}<Pin size="1.2em" />{/if}</button>{/if}
      {#if over}<button class="tool" aria-label={t('allGroups')} title={t('allGroups')} aria-haspopup="dialog" onclick={() => (folders = true)}><Grid size="1.2em" /></button>{/if}
    </div>
  {:else}
    <span class="label split"><span class="label"><Grid size="1.1em" />{title || t('quick')}</span>{#if group}<span>{group.name}</span>{/if}</span>
  {/if}
  {#if group?.buttons.length}
    {#if arranging}<div class="arrange"><span>{t('dragToSort')}</span><button onclick={finish}>{t('done')}</button></div>{/if}
    <div class="keys home" class:arranging use:fitTiles use:longPress={() => (arranging = true)} use:sortable={{ move: (a, b) => (order = moveTo(shown, (x) => x.id, a, b)), touch: true, off: !arranging }}>
      {#each shown as b (b.id)}
        {@render pad(b, b.name)}
      {/each}
    </div>
  {:else}<Setup text={t('noButtons')} section="buttons" {t} />{/if}
{/if}

{#if folders}
  <Popup wide title={t('allGroups')} closeLabel={t('close')} onclose={() => (folders = false)}>
    <div class="folders">
      {#each groups as g (g.id)}
        <button class="folder" aria-current={g.id === group?.id ? 'true' : undefined} onclick={() => { tap(); choose(g.id); }}>
          <span class="box" aria-hidden="true">
            {#each g.buttons.slice(0, 9) as b (b.id)}
              {@const Icon = iconOf(b.icon)}
              <i style:background={b.image && !b.color ? 'color-mix(in srgb, var(--text) 10%, transparent)' : gradient(b.color ?? colorFor(b.id))}>{#if b.image}<img src={picture(b)} alt="" />{:else}<Icon />{/if}</i>
            {/each}
          </span>
          <span class="name">{#if g.apps?.length}<Bolt size=".95em" />{/if}{g.name}</span>
        </button>
      {/each}
    </div>
  </Popup>
{/if}

<style>
  .switch { display: flex; align-items: center; gap: 4px; flex: none; min-width: 0; }
  .tabs { flex: 1; min-width: 0; position: relative; display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
  .tabs::-webkit-scrollbar { display: none; }
  /* Only a row that slides keeps the finger from turning the page. */
  .tabs.over { overscroll-behavior-x: contain; mask-image: linear-gradient(90deg, #000 calc(100% - 22px), transparent); }
  .tab { flex: none; display: flex; align-items: center; gap: 5px; border: 0; border-radius: 999px; padding: 6px 13px; background: none; color: var(--muted); font: inherit; font-size: .88rem; font-weight: 550; white-space: nowrap; touch-action: manipulation; }
  .tab[aria-selected='true'] { background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  .tool { flex: none; width: 42px; display: grid; place-items: center; border: 0; border-radius: 12px; padding: 6px 0; background: none; color: var(--muted); }
  .tool.on { color: var(--accent); }
  .folders { display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 14px 10px; padding: 4px 2px; }
  .folder { display: flex; flex-direction: column; align-items: center; gap: 7px; border: 0; background: none; color: var(--text); font: inherit; padding: 4px; min-width: 0; }
  .box { width: 5.6rem; aspect-ratio: 1; border-radius: 24%; padding: 9px; display: grid; grid-template-columns: repeat(3, 1fr); grid-auto-rows: 1fr; grid-template-rows: repeat(3, 1fr); gap: 5px; background: color-mix(in srgb, var(--text) 13%, transparent); }
  .folder[aria-current] .box { outline: 2.5px solid var(--accent); outline-offset: 2px; }
  .folder[aria-current] .name { color: var(--accent); }
  .box i { border-radius: 26%; display: grid; place-items: center; overflow: hidden; color: #fff; min-width: 0; min-height: 0; }
  .box img { width: 82%; height: 82%; object-fit: contain; }
  .box :global(svg) { width: 62%; height: 62%; }
  .folder .name { max-width: 100%; display: flex; align-items: center; gap: 4px; font-size: .85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .keys { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; overscroll-behavior-y: contain; display: grid; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  /* Home-screen icons: four across on a phone, more on wider screens, each the same size. */
  .keys.home { grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr)); grid-auto-rows: auto; align-content: space-evenly; justify-items: center; gap: 10px 6px; }
  /* No room for names: hidden from sight (still read aloud), the icons bigger instead. */
  .keys.home:global(.bare) { gap: 6px; }
  .keys.home:global(.bare) :global(.name) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .keys.one { grid-template-columns: minmax(0, 1fr); grid-auto-rows: 1fr; place-items: center; container-type: size; }
  .arranging :global(.tile) { touch-action: none; animation: wiggle .3s ease-in-out infinite alternate; }
  .arranging :global(.tile:nth-child(2n)) { animation-delay: -.15s; }
  .arranging :global(.held) { animation: none; transform: scale(1.1); }
  @keyframes wiggle { from { transform: rotate(-1.2deg); } to { transform: rotate(1.2deg); } }
  @media (prefers-reduced-motion: reduce) { .arranging :global(.tile) { animation: none; } }
  .arrange { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: color-mix(in srgb, var(--accent) 16%, transparent);
    color: var(--accent); border-radius: calc(var(--radius) * .6); padding: 4px 6px 4px 10px; font-size: .85rem; }
  .arrange button { background: var(--accent); color: var(--bg); border: 0; border-radius: calc(var(--radius) * .5); padding: 6px 14px; font-weight: 600; }
</style>

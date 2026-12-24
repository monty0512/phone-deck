<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Wand from '@tabler/icons-svelte/icons/wand';
  import World from '@tabler/icons-svelte/icons/world';
  import type { Snippet } from 'svelte';
  import { offers, readyOffers, type ActionSection, type Offer } from '../../shared/actions.ts';
  import { readyFor, type ReadyId } from '../../shared/readygroups.ts';
  import type { FoundApp } from '../../shared/search.ts';
  import type { System } from '../../shared/systems.ts';
  import type { Lang } from '../../shared/types.ts';
  import { appOffer, findOffers, forYou, siteOfOffer, webOffer } from './offers.ts';
  import type { Key, T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import Popup from './Popup.svelte';
  import { siteFor } from './sites.svelte.ts';
  import Tile from './Tile.svelte';

  /** Everything a button can be, in sections and with a search: a tap adds it to the group, another takes it out. The same on the phone and on the PC. */
  interface Props {
    system: System; lang: Lang; t: T; group: string;
    /** null while the PC is still telling them. */
    apps: FoundApp[] | null; appIcon: (target: string) => string;
    /** The group as it is, with what was just added marked. */
    mine: { id: string; name: string; icon: string; color?: string; src: string; site?: string; fresh?: boolean }[]; count: number;
    has: (o: Offer) => boolean; toggle: (o: Offer) => void; addReady: (which: ReadyId) => void;
    onback: () => void; done: () => void; busy?: boolean; /** Before the sections: which PC's apps. */ before?: Snippet; /** Only on the PC: a button of one's own. */ own?: () => void;
  }
  let { system, lang, t, group, apps, appIcon, mine, count, has, toggle, addReady, onback, done, busy = false, before, own }: Props = $props();

  type Tab = 'you' | 'apps' | ActionSection | 'ready';
  const tabs: [Tab, Key][] = [['you', 'galYou'], ['apps', 'galApps'], ['sound', 'galSound'], ['pc', 'galPc'], ['keys', 'galKeys'], ['webs', 'galWebs'], ['ready', 'readyGroups']];
  let tab = $state<Tab>('you'), query = $state(''), page = $state(''), pageBad = $state(false);
  const readyList = $derived(readyFor(system));
  let which = $state<ReadyId>('browser');
  const ready = $derived(readyList.find((g) => g.id === which) ?? readyList[0]);
  const appOffers = $derived([...(apps ?? [])].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 300).map(appOffer));
  const seeking = $derived(!!query.trim());
  const shown = $derived(seeking ? findOffers(query, appOffers, (['sound', 'pc', 'keys', 'webs'] as const).flatMap((s) => offers(s, system, lang)), readyList.flatMap((g) => readyOffers(g.id, system, lang)))
    : tab === 'you' ? forYou(appOffers, system, lang) : tab === 'apps' ? appOffers : tab === 'ready' ? readyOffers(ready.id, system, lang) : offers(tab, system, lang));
  // Another section starts from its top.
  let body = $state<HTMLElement>(), strip = $state<HTMLElement>();
  $effect(() => { void tab; void which; body?.scrollTo({ top: 0 }); });
  // What was just added is in sight.
  $effect(() => { if (mine.length && count) strip?.scrollTo({ left: strip.scrollWidth }); });
  const picture = (o: Offer) => ('target' in o.from ? appIcon(o.from.target) : '');
  function addPage() {
    const o = webOffer(page);
    pageBad = !o;
    if (o) { if (!has(o)) toggle(o); page = ''; }
  }
</script>

<Popup wide firm tall title={t('galAdd')} closeLabel={t('back')} onclose={onback} {onback}>
  {#snippet lead()}<label class="find"><Lens size="1.15em" /><input type="search" maxlength="80" placeholder={t('galFind')} bind:value={query} /></label>{/snippet}
  {#snippet tools()}<button class="go" disabled={busy} onclick={done}>{t('done')}{count ? ` · ${count}` : ''}</button>{/snippet}
  {#if !seeking}
    <div class="pills" class:wrap={own}>{#each tabs as [id, name] (id)}<button aria-pressed={tab === id} onclick={() => (tab = id)}>{t(name)}</button>{/each}{#if own}<button class="own" onclick={own}><Plus size="1em" />{t('galOwn')}</button>{/if}</div>
  {/if}
  <div class="all" bind:this={body}>
    {#if !seeking && tab === 'ready'}
      <div class="pills soft">{#each readyList as g (g.id)}{@const Icon = iconOf(g.icon)}<button aria-pressed={ready.id === g.id} onclick={() => (which = g.id)}><Icon size="1.05em" />{g[lang]}</button>{/each}</div>
      <button class="whole" onclick={() => addReady(ready.id)}><Wand size="1.1em" />{t('galWhole', { name: ready[lang] })}</button>
    {:else if !seeking && tab === 'webs'}
      <form class="page" onsubmit={(e) => { e.preventDefault(); addPage(); }}><World size="1.15em" /><input aria-label={t('galPage')} inputmode="url" autocapitalize="off" autocomplete="off" maxlength="500" placeholder={t('galPageHint')} aria-invalid={pageBad} bind:value={page} oninput={() => (pageBad = false)} /><button disabled={!page.trim()}>{t('galAddShort')}</button></form>
      {#if pageBad}<p role="alert">{t('galPageBad')}</p>{/if}
    {/if}
    {#if tab === 'apps' && !seeking && before}{@render before()}{/if}
    <div class="offers">
      {#each shown as o (o.key)}
        {@const mineToo = has(o)}
        <div class="offer" class:on={mineToo}><Tile name={o.name} id={o.key} color={o.color} image={picture(o)} site={siteFor(o.icon, siteOfOffer(o.from))} icon={iconOf(o.icon)} pressed={mineToo} onclick={() => toggle(o)} />{#if mineToo}<i><Check size="1em" stroke={3} /></i>{/if}</div>
      {/each}
    </div>
    {#if !shown.length && (seeking || tab !== 'apps')}<p>{t('galNothing')}</p>
    {:else if !apps && (seeking || tab === 'apps' || tab === 'you')}<p>{t('galReading')}</p>
    {:else if tab === 'apps' && !seeking && apps && !apps.length && !before}<p>{t('galNoApps')}</p>{/if}
    {#if !own && (seeking ? shown.length < 4 : tab === 'keys')}<p>{t('galMoreOnPc')}</p>{/if}
  </div>
  {#snippet foot()}
    <b class="to">{t('galIn', { group })}</b>
    <div class="strip" bind:this={strip}>{#each mine as b (b.id)}<span class:fresh={b.fresh} title={b.name}><Tile name={b.name} id={b.id} color={b.color} image={b.src} site={siteFor(b.icon, b.site)} icon={iconOf(b.icon)} onclick={() => {}} /></span>{:else}<small>{t('galEmpty')}</small>{/each}</div>
  {/snippet}
</Popup>

<style>
  .find { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; padding: 0 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); }
  .find input, .page input { flex: 1; min-width: 0; min-height: 42px; border: 0; outline: 0; background: none; color: var(--text); font: inherit; padding: 0; }
  .find:focus-within, .page:focus-within { outline: 1.5px solid var(--accent); }
  .go { flex: none; min-height: 42px; border: 0; border-radius: var(--pill); padding: 6px 18px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; white-space: nowrap; }
  .go:disabled { opacity: .5; }
  .pills { flex: none; display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .pills button { flex: none; display: flex; align-items: center; gap: 6px; min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 15px; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; font-size: .92rem; white-space: nowrap; outline-offset: -2px; }
  .pills button:not(:focus-visible) { outline: 0; }
  .pills.wrap { flex-wrap: wrap; }
  .pills [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  .pills .own { border: 1.5px dashed var(--line); background: none; }
  .soft button { min-height: 38px; background: none; border: 1px solid var(--line); }
  .all { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: flex; flex-direction: column; gap: 10px; }
  .whole { flex: none; align-self: flex-start; display: flex; align-items: center; gap: 8px; min-height: 42px; border: 0; border-radius: var(--pill); padding: 6px 18px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; }
  .page { flex: none; display: flex; align-items: center; gap: 9px; padding: 0 5px 0 14px; margin: 2px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); }
  .page button { flex: none; min-height: 34px; border: 0; border-radius: var(--pill); padding: 4px 16px; background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font: inherit; font-weight: 600; }
  .page button:disabled { opacity: .45; }
  .offers { flex: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(5.4rem, 1fr)); gap: 10px 6px; padding: 5px 0; --tile: 3.1rem; --name: .76rem; }
  .offer { position: relative; min-width: 0; display: grid; justify-items: center; }
  .offer :global(.tile .name) { white-space: normal; text-align: center; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .offer.on :global(.square) { outline: 2.5px solid var(--accent); outline-offset: 2px; }
  .offer i { position: absolute; top: -4px; left: calc(50% + 1rem); width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; background: var(--accent); color: var(--on-accent); font-size: .85rem; pointer-events: none; }
  p { margin: 0; color: var(--muted); font-size: .88rem; }
  .to { flex: none; max-width: 9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .88rem; font-weight: 600; }
  .strip { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; min-height: 40px; overflow-x: auto; scrollbar-width: none; padding: 3px; --tile: 2.1rem; pointer-events: auto; }
  .strip span { flex: none; } .strip :global(.name) { display: none; } .strip :global(.tile) { pointer-events: none; }
  .strip .fresh :global(.square) { outline: 2px solid var(--accent); outline-offset: 2px; }
  .strip small { color: var(--muted); }
  @media (max-height: 27rem) { .offers { --tile: 2.75rem; --name: .74rem; } .pills button { min-height: 36px; } }
</style>

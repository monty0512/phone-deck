<script lang="ts">
  import Blank from '@tabler/icons-svelte/icons/square-dashed';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import More from '@tabler/icons-svelte/icons/layout-grid';
  import { defaultPages, pageIcons, type Page, type PageIcon } from '../../shared/layout.ts';
  import { addedPage, workPage } from '../../shared/readypages.ts';
  import type { T } from './i18n.ts';
  import { isUpright, pageName, type Shape } from './layout.ts';
  import Mini from './Mini.svelte';
  import { chosenIcon, pageIcon } from './pageicons.ts';
  import Popup from './Popup.svelte';
  import { nextName } from './screens.ts';
  import { sideways } from './sideways.ts';

  /** A section made in one window: what it starts with, its name and icon, and how it will look. The same on the phone and on the PC. */
  interface Props { pages: Page[]; shape: Shape; t: T; /** An empty one, with the grid of its screen. */ blank: () => Page; add: (p: Page, empty: boolean) => void; /** All the ready-made ones. */ ready: () => void; onclose: () => void }
  let { pages, shape, t, blank, add, ready, onclose }: Props = $props();
  const base = defaultPages(), of = (id: string) => base.find((p) => p.id === id)!;
  const starts = [of('music'), of('games'), workPage(), of('myday')];
  const empty = (() => blank())();
  /** 'blank', the id of a start, or 'copy' with the section in `model`. */
  let from = $state('blank'), model = $state(''), name = $state(''), icon = $state<PageIcon>(), icons = $state(false);
  const mine = $derived(pages.filter((p) => p[shape.form].length));
  const source = $derived(from === 'copy' ? pages.find((p) => p.id === model) ?? mine[0] : starts.find((p) => p.id === from));
  const taken = $derived(pages.map((p) => pageName(p, t)));
  const free = (n: string) => (taken.includes(n) ? nextName(n, taken) : n);
  /** What it is called while nothing is written. */
  const usual = $derived(free(source ? pageName(source, t) : t('newPage')));
  const page = $derived.by<Page>(() => {
    const said = name.trim();
    if (!source) return { ...empty, name: said || usual, icon };
    // One of the panel's own that is not there yet keeps its id, and with it its name in any language.
    if (from !== 'copy' && !pages.some((p) => p.id === source.id)) return { ...source, name: said, ...(icon && { icon }) };
    return { ...source, name: said || usual, icon: icon ?? source.icon };
  });
  const Icon = $derived(pageIcon(page, shape.form));
  const make = () => add(source && page.id === source.id && pages.some((p) => p.id === source.id) ? addedPage(page, crypto.randomUUID()) : page, !source);
  const pick = (id: string) => { from = id; if (id === 'copy') model ||= mine[0].id; };
</script>

<Popup wide title={t('nsTitle')} closeLabel={t('close')} {onclose}>
  <div class="new" class:upright={isUpright(shape)}>
    <div class="set">
      <div class="top"><small>{t('nsStart')}</small><button class="all" data-way="ready" onclick={ready}><More size="1.1em" />{t('nsAll')}</button></div>
      <div class="starts">
        <button data-way="blank" aria-pressed={from === 'blank'} onclick={() => pick('blank')}><Blank size="1.4em" />{t('nsBlank')}</button>
        {#each starts as p (p.id)}{@const I = pageIcon(p, shape.form)}<button data-way={p.id} aria-pressed={from === p.id} onclick={() => pick(p.id)}><I size="1.4em" />{pageName(p, t)}</button>{/each}
        <button data-way="copy" disabled={!mine.length} aria-pressed={from === 'copy'} onclick={() => pick('copy')}><Copy size="1.4em" />{t('nsCopy')}</button>
      </div>
      {#if from === 'copy'}<div class="chips" use:sideways={model}>{#each mine as p (p.id)}<button aria-pressed={source?.id === p.id} onclick={() => (model = p.id)}>{pageName(p, t)}</button>{/each}</div>{/if}
      <div class="name"><button class="face" aria-label={t('pageIcon')} title={t('pageIcon')} aria-expanded={icons} onclick={() => (icons = !icons)}><Icon size="1.4em" /></button><input maxlength="30" aria-label={t('name')} placeholder={usual} bind:value={name} /></div>
      {#if icons}<div class="chips icons" role="group" aria-label={t('pageIcon')} use:sideways={icon ?? ''}>{#each pageIcons as id (id)}{@const I = chosenIcon[id]}<button data-icon={id} aria-label={`${t('pageIcon')} ${pageIcons.indexOf(id) + 1}`} aria-pressed={icon === id} onclick={() => (icon = icon === id ? undefined : id)}><I size="1.3em" /></button>{/each}</div>
      {:else}<small class="hint">{t('nsIcon')}</small>{/if}
    </div>
    <div class="see">
      <small>{t('nsSee')}</small>
      {#if source}<Mini {page} {shape} {t} />{:else}<span class="none">{t('nsEmpty')}</span>{/if}
    </div>
  </div>
  {#snippet foot()}<div class="end"><button class="go" data-done onclick={make}>{t('nsGo')}</button></div>{/snippet}
</Popup>

<style>
  .new { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 18px; align-items: start; }
  .set, .see { min-width: 0; display: flex; flex-direction: column; gap: 9px; }
  button { border: 0; font: inherit; color: var(--text); background: color-mix(in srgb, var(--text) 9%, transparent); }
  small { color: var(--muted); font-size: .86rem; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .all { display: flex; align-items: center; gap: 6px; min-height: 32px; padding: 2px 12px; border-radius: var(--pill); font-size: .86rem; }
  .starts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .starts button { min-height: 62px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; padding: 6px; border: 1px solid var(--line); border-radius: calc(13px * var(--round)); font-size: .92rem; }
  .starts button > :global(svg) { color: var(--muted); }
  .starts button:disabled { opacity: .45; }
  .starts [aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 20%, transparent); box-shadow: inset 0 0 0 1px var(--accent); }
  .starts [aria-pressed='true'] > :global(svg) { color: var(--accent); }
  .chips { display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .chips button { flex: none; min-height: 38px; padding: 4px 14px; border-radius: var(--pill); white-space: nowrap; }
  .chips.icons button { width: 44px; min-height: 44px; padding: 0; display: grid; place-items: center; border-radius: calc(12px * var(--round)); }
  .chips [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .name { display: flex; gap: 8px; }
  .face { flex: none; width: 46px; height: 46px; padding: 0; display: grid; place-items: center; border-radius: calc(13px * var(--round)); background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  input { flex: 1; min-width: 0; min-height: 46px; box-sizing: border-box; padding: 0 16px; border: 1px solid var(--line); border-radius: var(--pill); background: none; color: var(--text); font: inherit; }
  input::placeholder { color: var(--muted); opacity: 1; }
  .see > :global(.mini), .none { box-sizing: border-box; width: 100%; aspect-ratio: 16 / 8.4; border: 1px solid var(--line); }
  .upright .see > :global(.mini), .upright .none { width: 60%; margin: 0 auto; aspect-ratio: 10 / 13; }
  .none { display: grid; place-items: center; padding: 12px; border-style: dashed; border-radius: calc(10px * var(--round)); color: var(--muted); font-size: .9rem; text-align: center; }
  .end { flex: 1; display: flex; justify-content: flex-end; }
  .go { min-width: min(100%, 14rem); min-height: 44px; padding: 6px 24px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; }
  @media (max-height: 440px) { .hint { display: none; } .starts button { min-height: 52px; gap: 2px; padding: 4px; } .set, .see { gap: 7px; } }
  @media (max-width: 640px) { .go { width: 100%; } .new { grid-template-columns: minmax(0, 1fr); } .upright .see > :global(.mini), .upright .none { width: 44%; } }
</style>

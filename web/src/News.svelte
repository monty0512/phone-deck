<script lang="ts">
  import NewsIcon from '@tabler/icons-svelte/icons/news';
  import type { Look } from '../../shared/layout.ts';
  import type { T, Key } from './i18n.ts';
  import { openHere, openOnPc, proxied } from './net.ts';
  import { lockedNow } from './screenlock.svelte.ts';
  import { iconOf, loadSection, type Item, type NewsChoice, type Section } from './newsfeed.ts';
  import { colorFor, gradient } from './tiles.ts';
  import Check from '@tabler/icons-svelte/icons/check';
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Popup from './Popup.svelte';
  import { putBack, recall } from './keptback.ts';
  import Offline from './Offline.svelte';

  /**
   * News with their pictures, by sections: a front page with the top story large and the rest in a column (''),
   * cards that slide ('cards') or almost only pictures ('mosaic'). Without room for the tabs, the topic is changed from its name
   * over the first picture; a very small widget shows one story at a time, and slides.
   */
  interface Props { title: string; choice: NewsChoice; look: Look; feeds: string; lang: string; now: number; t: T; say: (text: string) => void }
  let { title, choice, look, feeds, lang, now, t, say }: Props = $props();

  const feedList = $derived(feeds.split(/\s+/).filter((x) => /^https:\/\//.test(x)).slice(0, 8));
  const tabs = $derived.by(() => {
    const list = choice.sections.filter((s) => s !== 'mine');
    return feedList.length ? [...list, 'mine' as const] : list;
  });
  let tab = $state<Section | null>(null);
  const current = $derived(tab && tabs.includes(tab) ? tab : tabs[0]);
  let stories = $state.raw<Record<string, { items: Item[]; at: number; failed: boolean; /** When these stories were read. */ read: number }>>({});
  let broken = $state<Record<string, boolean>>({});
  const off = $derived(choice.off.join(' '));
  const keyOf = (section: Section) => `${section}:${lang}:${section === 'mine' ? feedList.join(' ') : off}`;

  async function load(section: Section, force = false) {
    const key = keyOf(section), had = stories[key];
    if (!force && had && Date.now() - had.at < 15 * 60_000) return;
    let items: Item[] = [], failed = false;
    try { items = await loadSection(section, lang, feedList, off ? off.split(' ') : []); } catch { failed = true; }
    // Nothing (or an error) is asked again in 30 s instead of waiting for the next refresh.
    const empty = failed || !items.length;
    const old = items.length ? null : recall<Item[]>('newsKept', key);
    if (items.length) putBack('newsKept', key, items.slice(0, 20));
    stories = { ...stories, [key]: { items: items.length ? items : had?.items.length ? had.items : failed && old ? old.data : [], at: empty ? Date.now() - 14.5 * 60_000 : Date.now(), failed, read: items.length ? Date.now() : had?.read || old?.at || 0 } };
    if (empty) setTimeout(() => { if (current === section) void load(section); }, 31_000);
  }
  $effect(() => {
    const section = current;
    void off; void feedList;
    if (!section) return;
    void load(section);
    const timer = setInterval(() => void load(section, true), 15 * 60_000);
    return () => clearInterval(timer);
  });
  const shown = $derived(current ? stories[keyOf(current)] : undefined);
  const picture = (i: Item) => (i.image && !broken[i.image] ? i.image : '');
  // The large place is for the newest story that has a picture.
  const lead = $derived(shown?.items.find((i) => picture(i)) ?? shown?.items[0] ?? null);
  const rest = $derived(shown?.items.filter((i) => i !== lead) ?? []);
  // Another tab starts from its first story.
  let slide = $state<HTMLElement>(), single = $state<HTMLElement>(), choosing = $state(false);
  $effect(() => { void current; slide?.scrollTo({ left: 0, top: 0 }); single?.scrollTo({ left: 0 }); });

  const ago = (at: number) => { if (!at) return ''; const m = Math.round((now - at) / 60_000); return m < 60 ? t('minAgo', { n: String(Math.max(1, m)) }) : m < 1440 ? t('hAgo', { n: String(Math.round(m / 60)) }) : new Date(at).toLocaleDateString(lang); };
  async function open(link: string) {
    if (choice.here) { if (lockedNow()) say(t('lockBlocksApps')); else openHere(link); return; }
    say(await openOnPc(link) ? t('openedOnPc') : t('actionFailed'));
  }
</script>

{#snippet photo(i: Item)}
  <!-- Without a picture: the outlet's icon on a colour of its own, never a hole. -->
  {#if picture(i)}<img class="photo" src={proxied(i.image)} alt="" loading="lazy" onerror={() => (broken[i.image] = true)} />
  {:else}<span class="photo none" style:background={gradient(colorFor(i.site || i.from))}>{#if i.site && !broken[i.site]}<img src={proxied(iconOf(i.site))} alt="" onerror={() => (broken[i.site] = true)} />{:else}<NewsIcon size="1.6em" />{/if}</span>{/if}
{/snippet}
{#snippet from(i: Item)}<small>{i.from}{i.when ? ` · ${ago(i.when)}` : ''}</small>{/snippet}
{#snippet over(i: Item, big = false)}
  <button class="over" class:big onclick={() => open(i.link)}>{@render photo(i)}<span class="cap"><b>{i.title}</b>{@render from(i)}</span></button>
{/snippet}

<div class="box">
  <div class="news">
    <div class="top">
      <span class="label"><NewsIcon size="1.1em" /><span class="name-text">{title || t('w_news')}</span></span>
      <div class="tabs" role="tablist">
        {#each tabs as s (s)}<button role="tab" aria-selected={s === current} onclick={() => (tab = s)}>{t(`news_${s}` as Key)}</button>{/each}
      </div>
    </div>
    {#if !shown}<span class="note">{t('loading')}</span>
    {:else if !shown.items.length || !lead}{#if shown.failed}<Offline {now} {lang} {t} again={() => load(current, true)} />{:else}<span class="note">{t('newsEmpty')}</span>{/if}
    {:else}
      {#if shown.failed}<Offline at={shown.read} {now} {lang} {t} again={() => load(current, true)} />{/if}
      <div class="one" bind:this={single}>{#each [lead, ...rest].slice(0, 12) as i (i.link)}{@render over(i, true)}{/each}</div>
      {#if tabs.length > 1}<button class="topic" aria-haspopup="dialog" aria-label="{t('newsTopic')}: {t(`news_${current}` as Key)}" onclick={() => (choosing = true)}><span>{t(`news_${current}` as Key)}</span><Down size="1em" /></button>{/if}
      {#if look === 'cards'}
        <div class="slide cards" bind:this={slide}>
          {#each [lead, ...rest] as i (i.link)}
            <button class="card" onclick={() => open(i.link)}>{@render photo(i)}<span class="words"><b>{i.title}</b>{@render from(i)}</span></button>
          {/each}
        </div>
      {:else if look === 'mosaic'}
        <div class="slide mosaic" bind:this={slide}>{#each [lead, ...rest] as i, n (i.link)}{@render over(i, n === 0)}{/each}</div>
      {:else}
        <div class="cover">
          {@render over(lead, true)}
          <div class="rest" bind:this={slide}>
            {#each rest as i (i.link)}<button class="line" onclick={() => open(i.link)}>{@render photo(i)}<span class="words"><b>{i.title}</b>{@render from(i)}</span></button>{/each}
          </div>
        </div>
      {/if}
    {/if}
  </div>
</div>
{#if choosing}<Popup title={t('newsTopic')} closeLabel={t('close')} onclose={() => (choosing = false)}>
  <div class="topics">{#each tabs as s (s)}<button aria-pressed={s === current} onclick={() => { tab = s; choosing = false; }}>{t(`news_${s}` as Key)}{#if s === current}<Check size="1.1em" />{/if}</button>{/each}</div>
</Popup>{/if}

<style>
  .box { flex: 1; min-height: 0; display: flex; container: news / size; }
  .news { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .top { display: flex; align-items: center; gap: 10px; flex: none; min-width: 0; }
  .tabs { display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; min-width: 0; flex: 1; }
  .tabs.tabs button { min-height: 30px; flex: none; border: 1px solid var(--line); background: none; color: var(--muted); border-radius: var(--pill); padding: 3px 12px; font: inherit; font-size: .8rem; }
  .tabs.tabs button[aria-selected='true'] { color: var(--accent); border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  button { min-width: 0; min-height: 0; border: 0; background: none; color: var(--text); font: inherit; text-align: left; padding: 0; }
  .photo { display: block; object-fit: cover; min-width: 0; min-height: 0; background: color-mix(in srgb, var(--text) 8%, transparent); }
  .none { display: grid; place-items: center; color: #fff; }
  .none img { width: 32px; height: 32px; border-radius: 7px; }
  b { font-weight: 600; line-height: 1.24; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  small { display: block; color: var(--muted); font-size: .74rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .words { min-width: 0; display: flex; flex-direction: column; gap: 3px; }

  /* A picture with its words on it. */
  .over { position: relative; overflow: hidden; border-radius: calc(14px * var(--round)); display: block; }
  .over .photo { position: absolute; inset: 0; width: 100%; height: 100%; }
  .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 2.6rem 12px 9px; display: flex; flex-direction: column; gap: 3px; color: #fff; background: linear-gradient(transparent, rgb(0 0 0 / .62) 38%, rgb(0 0 0 / .84)); }
  .cap b { font-size: .86rem; -webkit-line-clamp: 3; line-clamp: 3; }
  .cap small { color: rgb(255 255 255 / .82); }
  .big .cap b { font-size: clamp(.95rem, 6cqmin, 1.4rem); }

  .cover { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 12px; }
  .rest { min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; display: flex; flex-direction: column; gap: 9px; }
  .line { flex: none; display: flex; align-items: center; gap: 10px; }
  .line .photo { flex: none; width: 5rem; height: 3.5rem; border-radius: calc(10px * var(--round)); }
  .line b { font-size: .86rem; }

  .slide { flex: 1; min-height: 0; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x proximity; scrollbar-width: none; display: grid; grid-auto-flow: column; gap: 10px; }
  .slide > * { scroll-snap-align: start; }
  .cards { grid-auto-columns: clamp(11rem, 30cqw, 17rem); }
  .card { display: flex; flex-direction: column; overflow: hidden; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 7%, transparent); }
  .card .photo { flex: 1; width: 100%; }
  .card .words { flex: none; padding: 8px 11px 10px; }
  .card b { font-size: .9rem; -webkit-line-clamp: 3; line-clamp: 3; }
  .mosaic { grid-template-rows: repeat(2, minmax(0, 1fr)); grid-auto-columns: clamp(9rem, 25cqw, 15rem); }
  .mosaic > :global(.big) { grid-area: span 2 / span 2; }
  .mosaic .over:not(.big) .cap { padding-top: 1.5rem; }
  .mosaic .over:not(.big) .cap b { font-size: .82rem; -webkit-line-clamp: 2; line-clamp: 2; }

  .one { display: none; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scrollbar-width: none; gap: 10px; }
  .one > :global(*) { scroll-snap-align: start; scroll-snap-stop: always; }
  .topic.topic { display: none; position: absolute; z-index: 1; left: 7px; top: 7px; max-width: calc(100% - 14px); min-height: 0; align-items: center; gap: 4px; padding: 3px 8px 3px 11px; border-radius: var(--pill); background: rgb(12 8 18 / .78); color: #fff; font-size: .78rem; font-weight: 600; line-height: 1.4; }
  .topic::before { content: ''; position: absolute; inset: -7px -9px -9px -7px; }
  .topic span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .topics { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 8px; padding-bottom: 2px; }
  .topics button { min-height: 46px; display: flex; align-items: center; justify-content: space-between; padding: 6px 14px; border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--text) 9%, transparent); }
  .topics [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); font-weight: 600; }
  /* Upright: the large one on top. */
  @container news (max-width: 27rem) and (min-height: 17rem) { .cover { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 5fr) minmax(0, 6fr); } .name-text { display: none; } .cards { grid-auto-columns: min(74cqw, 16rem); } .mosaic { grid-auto-columns: 44cqw; } }
  @container news (max-width: 27rem) and (min-height: 27rem) { .cards { grid-template-rows: repeat(2, minmax(0, 1fr)); } .mosaic { grid-template-rows: repeat(3, minmax(0, 1fr)); } .mosaic > :global(.big) { grid-area: span 1 / span 2; } }
  @container news (max-width: 27rem) and (min-height: 17rem) and (max-height: 27rem) { .mosaic { grid-auto-columns: 30cqw; } }
  /* Side by side in half the width of the screen. */
  @container news (max-width: 27rem) and (max-height: 17rem) { .name-text { display: none; } .cover { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 9px; } .cards { grid-auto-columns: 44cqw; } .mosaic { grid-auto-columns: 27cqw; }
    .line { gap: 8px; } .line .photo { width: 3.1rem; height: 2.5rem; } .line b { font-size: .78rem; } .line small { display: none; } .card .words { padding: 6px 9px 7px; } .card b { font-size: .8rem; -webkit-line-clamp: 2; line-clamp: 2; } }
  /* Low: no row of tabs, and three stories in the list. */
  @container news (max-height: 11rem) { .top { display: none; } .topic.topic { display: inline-flex; } .cap { padding-top: 1.6rem; } .big .cap b { font-size: clamp(.82rem, 9cqmin, 1.1rem); -webkit-line-clamp: 2; line-clamp: 2; }
    .rest { gap: 6px; } .line.line { height: calc((100cqh - 12px) / 3); min-height: 0; } .line .photo { width: 2.8rem; height: 100%; } .line b { font-size: clamp(.68rem, 11.5cqh, .84rem); line-height: 1.16; } .line small { display: none; }
    .card b { font-size: .8rem; -webkit-line-clamp: 2; line-clamp: 2; } .card .words { padding: 5px 9px 6px; } .card small { display: none; }
    .mosaic .over:not(.big) .cap { padding: 1.1rem 8px 5px; } .mosaic .over:not(.big) .cap b { font-size: .74rem; } .mosaic .over:not(.big) small { display: none; } }
  /* No room for more than one story: they slide. */
  @container news (max-width: 17rem) { .one.one { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: 100%; } .cover, .slide { display: none; } .name-text { display: none; } }
  @container news (max-height: 5rem) { .cover, .slide { display: none; } .one.one { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: min(100%, 20rem); } .big .cap b { -webkit-line-clamp: 1; line-clamp: 1; } .big .cap small { display: none; } .topic.topic { padding-block: 1px; } }
  @container news (max-width: 11rem) and (max-height: 5rem) { .topic.topic { display: none; } .big .cap b { -webkit-line-clamp: 2; line-clamp: 2; } }
</style>

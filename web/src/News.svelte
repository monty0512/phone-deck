<script lang="ts">
  import NewsIcon from '@tabler/icons-svelte/icons/news';
  import type { T, Key } from './i18n.ts';
  import { openHere, openOnPc, proxied } from './net.ts';
  import { lockedNow } from './screenlock.svelte.ts';
  import { chosenSections, iconOf, loadSection, type Item, type Section } from './newsfeed.ts';

  /**
   * News laid out like Google News: tabs of Google News sections (and the person's own feeds), the top story
   * large with the same story in other outlets, and the rest in a column with their pictures.
   */
  interface Props { title: string; sectionsText: string; feeds: string; lang: string; onPc: boolean; now: number; t: T; say: (text: string) => void }
  let { title, sectionsText, feeds, lang, onPc, now, t, say }: Props = $props();

  const feedList = $derived(feeds.split(/\s+/).filter((x) => /^https:\/\//.test(x)).slice(0, 8));
  const tabs = $derived.by(() => {
    const list = chosenSections(sectionsText).filter((s) => s !== 'mine');
    return feedList.length ? [...list, 'mine' as const] : list;
  });
  let tab = $state<Section | null>(null);
  const current = $derived(tab && tabs.includes(tab) ? tab : tabs[0]);
  let stories = $state<Record<string, { items: Item[]; at: number; failed: boolean }>>({});
  let broken = $state<Record<string, boolean>>({});

  async function load(section: Section, force = false) {
    const key = `${section}:${lang}:${feedList.join(' ')}`;
    const had = stories[key];
    if (!force && had && Date.now() - had.at < 15 * 60_000) return;
    let items: Item[] = [], failed = false;
    try { items = await loadSection(section, lang, feedList); } catch { failed = true; }
    // Nothing (or an error) is asked again in 30 s instead of waiting for the next refresh.
    const empty = failed || !items.length;
    stories[key] = { items: items.length ? items : had?.items ?? [], at: empty ? Date.now() - 14.5 * 60_000 : Date.now(), failed };
    if (empty) setTimeout(() => { if (current === section) void load(section); }, 31_000);
  }
  $effect(() => {
    const section = current;
    if (!section) return;
    void load(section);
    const timer = setInterval(() => void load(section, true), 15 * 60_000);
    return () => clearInterval(timer);
  });
  const shown = $derived(current ? stories[`${current}:${lang}:${feedList.join(' ')}`] : undefined);
  const lead = $derived(shown?.items.find((i) => i.image && !broken[i.image]) ?? shown?.items[0] ?? null);
  // With no other outlets for the top story, its column takes the next stories, so it never stands half empty.
  const under = $derived(lead && !lead.related.length ? (shown?.items.filter((i) => i !== lead).slice(0, 2) ?? []) : []);
  const rest = $derived(shown?.items.filter((i) => i !== lead && !under.includes(i)) ?? []);

  const ago = (at: number) => { if (!at) return ''; const m = Math.round((now - at) / 60_000); return m < 60 ? t('minAgo', { n: String(Math.max(1, m)) }) : m < 1440 ? t('hAgo', { n: String(Math.round(m / 60)) }) : new Date(at).toLocaleDateString(lang); };
  async function open(link: string) {
    if (!onPc) { if (lockedNow()) say(t('lockBlocksApps')); else openHere(link); return; }
    say(await openOnPc(link) ? t('openedOnPc') : t('actionFailed'));
  }
  const picture = (i: Item) => (i.image && !broken[i.image] ? i.image : '');
</script>

<div class="box">
  <div class="news">
    <div class="top">
      <span class="label"><NewsIcon size="1.1em" /><span class="name-text">{title || t('w_news')}</span></span>
      <div class="tabs" role="tablist">
        {#each tabs as s (s)}<button role="tab" aria-selected={s === current} onclick={() => (tab = s)}>{t(`news_${s}` as Key)}</button>{/each}
      </div>
    </div>
    {#if !shown}<span class="note">{t('loading')}</span>
    {:else if !shown.items.length}<span class="note">{shown.failed ? t('newsFailed') : t('newsEmpty')}</span>
    {:else}
      <div class="grid">
        {#if lead}
          <div class="lead">
            <button class="story" onclick={() => open(lead.link)}>
              {#if picture(lead)}<img class="photo" src={proxied(lead.image)} alt="" onerror={() => (broken[lead.image] = true)} />{/if}
              <span class="text">
                <b>{lead.title}</b>
                <small class="from">{#if lead.site}<img class="icon" src={proxied(iconOf(lead.site))} alt="" />{/if}{lead.from}{lead.when ? ` · ${ago(lead.when)}` : ''}</small>
              </span>
            </button>
            {#if lead.related.length}
              <div class="related">
                {#each lead.related as r (r.link)}<button onclick={() => open(r.link)}><span>{r.title}</span><small>{r.from}</small></button>{/each}
                {#if lead.coverage}<button class="coverage" onclick={() => open(lead.coverage)}>{t('newsCoverage')} ›</button>{/if}
              </div>
            {/if}
            {#each under as i (i.link)}
              <button class="under" onclick={() => open(i.link)}>
                {#if picture(i)}<img class="thumb" src={proxied(i.image)} alt="" loading="lazy" onerror={() => (broken[i.image] = true)} />{/if}
                <span class="text"><span class="title">{i.title}</span><small class="from">{#if i.site}<img class="icon" src={proxied(iconOf(i.site))} alt="" />{/if}{i.from}{i.when ? ` · ${ago(i.when)}` : ''}</small></span>
              </button>
            {/each}
          </div>
        {/if}
        <div class="rest">
          {#each rest as i (i.link)}
            <button class="line" onclick={() => open(i.link)}>
              <span class="text"><span class="title">{i.title}</span><small class="from">{#if i.site}<img class="icon" src={proxied(iconOf(i.site))} alt="" />{/if}{i.from}{i.when ? ` · ${ago(i.when)}` : ''}</small></span>
              {#if picture(i)}<img class="thumb" src={proxied(i.image)} alt="" loading="lazy" onerror={() => (broken[i.image] = true)} />{/if}
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: news / size; }
  .news { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .top { display: flex; align-items: center; gap: 10px; flex: none; min-width: 0; }
  .tabs { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; min-width: 0; flex: 1; }
  .tabs.tabs button { min-height: 0; flex: none; border: 1px solid var(--line); background: none; color: var(--muted); border-radius: 999px; padding: 2px 9px; font: inherit; font-size: .74rem; }
  .tabs button[aria-selected='true'] { color: var(--accent); border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 10px; }
  button { min-height: 0; border: 0; background: none; color: var(--text); font: inherit; text-align: left; padding: 0; }
  .lead { min-height: 0; display: flex; flex-direction: column; gap: 6px; overflow: hidden; }
  .story { display: flex; gap: 10px; flex: 0 1 auto; min-height: 0; }
  .story:has(.photo) { flex: 1; }
  .under { display: flex; gap: 8px; align-items: center; border-top: 1px solid var(--line) !important; padding-top: 6px !important; flex: none; }
  .under .title { font-size: .86rem; font-weight: 600; }
  .photo { width: 46%; height: 100%; max-height: 11rem; object-fit: cover; border-radius: 10px; flex: none; background: color-mix(in srgb, var(--text) 8%, transparent); }
  .text { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .story b { font-weight: 650; font-size: clamp(.88rem, 4.6cqmin, 1.15rem); line-height: 1.22; display: -webkit-box; -webkit-line-clamp: 4; line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
  .from { color: var(--muted); font-size: .7rem; display: flex; align-items: center; gap: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .icon { width: 14px; height: 14px; border-radius: 3px; flex: none; }
  .related { display: flex; flex-direction: column; gap: 3px; border-top: 1px solid var(--line); padding-top: 5px; flex: none; }
  .related button { display: flex; flex-direction: column; font-size: .76rem; }
  .related span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .related small { color: var(--muted); font-size: .66rem; }
  .coverage { color: var(--accent) !important; font-size: .74rem !important; }
  .rest { min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; display: flex; flex-direction: column; scrollbar-width: none; }
  .line { display: flex; gap: 8px; align-items: center; justify-content: space-between; padding: 5px 0 !important; border-top: 1px solid var(--line) !important; }
  .line:first-child { border-top: 0 !important; padding-top: 0 !important; }
  .title { font-size: .8rem; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .thumb { width: 3.4rem; height: 2.6rem; object-fit: cover; border-radius: 7px; flex: none; }
  /* Narrow or short: one column of stories, the top one included. */
  @container news (max-width: 24rem) { .grid { grid-template-columns: minmax(0, 1fr); } .lead { display: none; } .name-text { display: none; } }
  @container news (max-height: 9rem) { .related, .under { display: none; } .photo { max-height: none; } }
</style>

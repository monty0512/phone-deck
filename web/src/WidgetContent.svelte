<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import type { WindowInfo } from '../../shared/desk.ts';
  import type { Placed } from '../../shared/layout.ts';
  import { api } from './api.ts';
  import { appOf, sourceOf } from './appview.ts';
  import { native as phoneApp } from './dictation.ts';
  import type { Key, T } from './i18n.ts';
  import { appOf as soundOf, appSource } from './knob.ts';
  import { outletsOf, readNews, sections, switchNews, writeNews, type NewsChoice } from './newsfeed.ts';
  import { defaultServices, services } from './services.ts';
  import { defaultLeagues, leagues } from './sports.ts';
  import { languages, pairOf } from './translate.ts';

  /** What a widget shows: whatever each one lets be chosen. The same on the phone and on the PC. */
  interface Props {
    w: Placed; t: T; lang: string; groups: { id: string; name: string; buttons: { id: string; name: string }[] }[]; disks: string[];
    /** The apps with sound now. */ sounds?: { id: string; name: string }[];
    /** On the phone the folder of the PC is not chosen. */ onphone?: boolean; /** Of one that has several tabs, the one in sight. */ part?: string; edit: (patch: Partial<Placed>, key?: string) => void;
  }
  let { w, t, lang, groups, disks, sounds = [], onphone = false, part = '', edit }: Props = $props();

  const feedSuggestions: [string, string][] = [
    ['BBC Mundo', 'https://feeds.bbci.co.uk/mundo/rss.xml'], ['El País', 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada'],
    ['Xataka', 'https://www.xataka.com/feedburner.xml'], ['The Verge', 'https://www.theverge.com/rss/index.xml'],
    ['3DJuegos', 'https://www.3djuegos.com/feedburner.xml'], ['IGN', 'https://feeds.feedburner.com/ign/all'],
  ];
  let albums = $state<{ id: string; name: string; count: number }[] | 'permission' | null>(null);
  function loadAlbums() {
    if (!phoneApp?.albums) return;
    const got = JSON.parse(phoneApp.albums());
    albums = Array.isArray(got) ? got : 'permission';
  }
  /** The apps open on the PC, once each. */
  let open = $state.raw<[string, string][] | null>(null);
  $effect(() => { if (w.type === 'app' || w.type === 'windows') void api<{ list: WindowInfo[] | null }>('GET', '/api/windows').then((r) => { open = [...new Map((r.list ?? []).map((x): [string, string] => [sourceOf(x), x.app]))]; }, () => {}); });
  const fromPhone = $derived(w.source.startsWith('phone:'));
  $effect(() => { if (w.type !== 'frame') return; if (fromPhone && !albums) loadAlbums(); addEventListener('phonedeck-photos', loadAlbums); return () => removeEventListener('phonedeck-photos', loadAlbums); });
  const putNews = (n: NewsChoice) => edit({ look: w.look === 'here' ? '' : w.look, source: writeNews(n) });
</script>

{#snippet chips(label: string, options: [string, string][], on: (id: string) => boolean, pick: (id: string) => void, many = false, off: (id: string) => boolean = () => false)}
  <div class="field">{#if label}<span>{label}</span>{/if}<div class="ticks">{#each options as [id, name] (id)}<button type="button" aria-pressed={on(id)} disabled={off(id)} onclick={() => pick(id)}><span>{name}</span>{#if on(id)}<Check size="1.1em" />{:else if many}<Plus size="1.1em" />{/if}</button>{/each}</div></div>
{/snippet}
{#snippet several(label: Key, options: [string, string][], usual: string[], most: number)}
  {@const chosen = w.source.split(',').filter(Boolean)}
  {@const on = chosen.length ? chosen : usual}
  {@render chips(t(label), options, (id) => on.includes(id), (id) => edit({ source: (on.includes(id) ? on.filter((x) => x !== id) : [...on, id]).join(',') }), true, (id) => !on.includes(id) && on.length >= most)}
{/snippet}
{#snippet one(label: string, options: [string, string][])}{@render chips(label, options, (id) => w.source === id, (id) => edit({ source: id }))}{/snippet}

<div class="content">
  {#if w.type === 'button'}{#each groups as g (g.id)}{@render one(g.name, g.buttons.map((b) => [b.id, b.name]))}{/each}
  {:else if w.type === 'buttons'}{@render one(t('whichGroup'), [['', t('allGroups')], ...groups.map((g): [string, string] => [g.id, g.name])])}
  {:else if w.type === 'disk'}{@render one(t('whichDisk'), [['', t('mainDisk')], ...disks.map((d): [string, string] => [d, d])])}
  {:else if w.type === 'knob'}
    {@const mine = soundOf(w.source)}{@const list = mine && !sounds.some((a) => a.id === mine.id || a.name === mine.name) ? [mine, ...sounds] : sounds}
    {@render chips(t('knobWhat'), [['', t('masterVolume')], ['mic', t('mic')], ['light', t('brightness')], ...list.map((a): [string, string] => [appSource(a.id, a.name), a.name])], (id) => w.source === id || !!mine && soundOf(id)?.name === mine.name, (id) => edit({ source: id }))}
    <small>{t('knobHelp')}</small>
  {:else if w.type === 'temp'}{@render one(t('miniTemp'), [['', t('miniAuto')], ['cpu', 'CPU'], ['gpu', 'GPU']])}
  {:else if w.type === 'clock'}
    {@render chips(t('hours'), [['', t('hoursAuto')], ['12', t('h12')], ['24', t('h24')]], (id) => w.hours === id, (id) => edit({ hours: id as Placed['hours'] }))}
    <label class="row"><span>{t('showSeconds')}</span><input type="checkbox" role="switch" checked={w.seconds} onchange={(e) => edit({ seconds: e.currentTarget.checked })} /></label>
  {:else if w.type === 'chat'}
    <label class="field"><span>{t('chatChannel')}</span><input maxlength="60" value={w.source} placeholder="mi_canal" autocapitalize="off" autocomplete="off" spellcheck="false" oninput={(e) => edit({ source: e.currentTarget.value }, 'source')} /></label>
  {:else if w.type === 'discord'}<small>{t('discordHelp')}</small>
  {:else if w.type === 'speed'}<small>{t('speedHelp')}</small>
  {:else if w.type === 'app' || w.type === 'windows'}<small>{t('appHelp')}</small>
    {#if open}{@render one(t('winPin'), [['', t('winNone')], ...(w.source && !open.some((x) => x[0] === w.source) ? [[w.source, appOf(w.source).name] as [string, string]] : []), ...open])}{/if}
  {:else if w.type === 'capture'}<small>{t('captureHelp')}</small>
  {:else if w.type === 'parcels'}<small>{t('parcelHelp')}</small>
  {:else if w.type === 'status'}{@render several('statusWhich', services.map((s) => [s.id, s.name]), defaultServices, 12)}
  {:else if w.type === 'sports'}
    {@render several('sportsLeagues', leagues.filter((l) => l.sport !== 'panda').map((l) => [l.id, l.name]), defaultLeagues, 8)}
    <small>{t('sportsHelp')}</small>
  {:else if w.type === 'news'}
    {@const c = readNews(w)}
    {#if part === 'topics'}
    {@render chips('', sections.map((s) => [s, t(`news_${s}` as Key)]), (s) => c.sections.includes(s as never), (s) => putNews(switchNews(c, { section: s as never }, lang)), true)}
    {:else if part === 'outlets'}
    {@render chips('', outletsOf(lang).map((o) => [o.id, o.name]), (o) => !c.off.includes(o), (o) => putNews(switchNews(c, { outlet: o }, lang)), true)}
    {:else}
    <label class="row"><span>{t('newsHere')}</span><input type="checkbox" role="switch" checked={c.here} onchange={(e) => putNews({ ...c, here: e.currentTarget.checked })} /></label>
    <label class="field"><span>{t('newsFeeds')}</span><textarea rows="3" maxlength="2000" value={w.text} placeholder="https://…/rss.xml" oninput={(e) => edit({ text: e.currentTarget.value }, 'text')}></textarea></label>
    {@render chips(t('newsSuggest'), feedSuggestions.map(([name, url]) => [url, name]), (url) => w.text.includes(url), (url) => edit({ text: w.text.includes(url) ? w.text.split(/\s+/).filter((x) => x && x !== url).join('\n') : [w.text.trim(), url].filter(Boolean).join('\n') }), true)}
    {/if}
  {:else if w.type === 'home'}
    <label class="field"><span>{t('homeButtons')}</span><textarea rows="4" maxlength="400" value={w.text} placeholder={`${t('homeLights')}\n${t('homeTv')}\n${t('homeAir')}`} oninput={(e) => edit({ text: e.currentTarget.value }, 'text')}></textarea></label>
    <small>{t('homeHelp')}</small>
  {:else if w.type === 'house'}<small>{t('houseWhat')}</small>{#if onphone !== false}<button type="button" class="try" onclick={() => dispatchEvent(new Event('house-open'))}>{t('houseChoose')}</button>{/if}
  {:else if w.type === 'translator'}
    {@const pair = pairOf(w.source)}
    {@render chips(t('translateFrom'), languages.map((l) => [l.code, l.name]), (c) => pair[0].code === c, (c) => edit({ source: `${c}>${pair[1].code}` }))}
    {@render chips(t('translateTo'), languages.map((l) => [l.code, l.name]), (c) => pair[1].code === c, (c) => edit({ source: `${pair[0].code}>${c}` }))}
    <small>{t('translateHelp')}</small>
  {:else if w.type === 'frame'}
    {@render chips(t('frameFrom'), [['pc', t('framePc')], ['phone', t('framePhone')]], (id) => (id === 'phone') === fromPhone, (id) => { edit({ source: id === 'phone' ? 'phone:' : 'pc:' }); if (id === 'phone') loadAlbums(); })}
    {#if fromPhone}
      {#if !phoneApp?.albums}<small>{t('frameAppOnly')}</small>
      {:else if albums === 'permission'}<small>{t('framePermission')}</small><button type="button" class="try" onclick={loadAlbums}>{t('frameRetry')}</button>
      {:else}{@render one(t('frameAlbum'), (albums ?? []).map((a) => [`phone:${a.id}`, `${a.name} (${a.count})`]))}{/if}
    {:else if onphone}<small>{t('framePcOnly')}</small>
    {:else}
      <label class="field"><span>{t('frameFolder')}</span><input maxlength="190" value={w.source.replace(/^pc:/, '')} placeholder="%USERPROFILE%\iCloudPhotos" autocomplete="off" spellcheck="false" oninput={(e) => edit({ source: `pc:${e.currentTarget.value}` }, 'source')} /></label>
      <small>{t('frameFolderHelp')}</small>
    {/if}
  {:else if w.type === 'lyrics' || w.type === 'player'}
    <label class="row"><span>{t('lyricsOn')}</span><input type="checkbox" role="switch" checked={w.source === 'on'} onchange={(e) => edit({ source: e.currentTarget.checked ? 'on' : '' })} /></label>
    <small>{t('lyricsHelp')}</small>
  {:else if w.type === 'note'}
    <label class="field"><span>{t('text')}</span><textarea rows="4" maxlength="2000" value={w.text} oninput={(e) => edit({ text: e.currentTarget.value }, 'text')}></textarea></label>
  {/if}
</div>

<style>
  .content { flex: 1 1 100%; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
  .field { display: flex; flex-direction: column; gap: 6px; font-size: .9rem; min-width: 0; }
  .field > span:first-child { color: var(--muted); }
  input:not([type]), textarea { min-height: 42px; width: 100%; box-sizing: border-box; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); padding: 8px 12px; background: color-mix(in srgb, var(--text) 6%, transparent); color: var(--text); font: inherit; }
  textarea { resize: vertical; }
  .try { flex: none; min-height: 38px; border: 0; border-radius: var(--pill); padding: 5px 14px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .9rem; }
  .ticks { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(9.2rem, calc(50% - 4px)), 1fr)); gap: 7px; }
  .ticks button { min-width: 0; min-height: 42px; border: 0; border-radius: calc(12px * var(--round)); padding: 6px 9px 6px 11px; display: flex; align-items: center; justify-content: space-between; gap: 4px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .86rem; line-height: 1.15; text-align: left; }
  .ticks button > span { min-width: 0; overflow-wrap: anywhere; }
  .ticks button > :global(svg) { flex: none; color: var(--muted); }
  .ticks button:not(:focus-visible) { outline: 0; }
  .ticks [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); font-weight: 600; }
  .ticks [aria-pressed='true'] > :global(svg) { color: var(--accent); }
  .ticks button:disabled { opacity: .45; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 14px; max-width: 24rem; }
  .try { align-self: flex-start; }
  small { color: var(--muted); }
</style>

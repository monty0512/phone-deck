<script lang="ts">
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import StarOn from '@tabler/icons-svelte/icons/star-filled';
  import { leagueOf, teamOf, type Fan } from '../../shared/fans.ts';
  import type { Settings } from '../../shared/types.ts';
  import Close from './Close.svelte';
  import { credit, isEsport } from './esports.ts';
  import { followed, type SportsAt, type SportsTab } from './fans.svelte.ts';
  import FansSheet from './FansSheet.svelte';
  import FanCard from './FanCard.svelte';
  import FanPage from './FanPage.svelte';
  import type { Key, T } from './i18n.ts';
  import LeagueTable from './LeagueTable.svelte';
  import MatchCard from './MatchCard.svelte';
  import MatchFull from './MatchFull.svelte';
  import MatchRow from './MatchRow.svelte';
  import { agenda, chief, leagueById, matches, ranks, read, summaryOf, tells } from './matches.svelte.ts';
  import { openOnPc, proxied } from './net.ts';
  import Offline from './Offline.svelte';
  import { sideways } from './sideways.ts';
  import { arrange, cupName, groups, newsUrl, readNews, wordOf, type Group, type Headline, type League, type Match, type Summary } from './sports.ts';

  /** Sports on the whole screen, like the clock and the music: what is on today, whoever is followed one by one, the tables and the news. */
  interface Props { at: SportsAt; settings: Settings; /** The leagues chosen in the widgets. */ leagues: League[]; now: number; t: T; say: (text: string) => void; onclose: () => void }
  let { at, settings, leagues, now, t, say, onclose }: Props = $props();
  const lang = $derived(settings.lang), fans = $derived(followed.of(settings.fans ?? []));
  const tabs: [SportsTab, Key][] = [['today', 'spToday'], ['mine', 'spTeams'], ['table', 'spTables'], ['news', 'spNews']];
  // svelte-ignore state_referenced_locally
  let tab = $state<SportsTab>(at.tab ?? (at.fan ? 'mine' : 'today')), who = $state(at.fan ?? ''), id = $state(at.league ?? '');
  let choosing = $state(''), from_ = $state(''), full = $state.raw<Match | null>(null);

  /** Those of whoever is followed first, and the ones of the widgets. */
  const seen = $derived([...new Map([...(id ? [leagueById(id)] : []), ...fans.map((f) => leagueById(leagueOf(f))), ...leagues].filter((l): l is League => !!l).map((l) => [l.id, l])).values()].slice(0, 10));

  // ---- Today ----
  // Their scoreboards are asked for only while they are on show, and few: ESPN shuts the door on whoever asks too much.
  const asked = $derived(seen.slice(0, 6).map((l) => l.id).join());
  $effect(() => { if (tab === 'today' && asked) return matches.show(asked.split(',')); });
  const boards = $derived(asked.split(',').filter(Boolean).map((x) => matches.board(x)));
  const known = $derived(boards.some(Boolean) || fans.some((f) => matches.of(f)));
  const failed = $derived(boards.length > 0 && boards.every((b) => b?.failed) && fans.every((f) => matches.failed(f)));
  const near = (m: Match) => m.state === 'in' || (m.state === 'pre' ? m.when > now - 3 * 3600_000 && m.when < now + 7 * 864e5 : now - m.when < 2 * 864e5);
  const every = $derived(agenda([...fans.map((f) => matches.of(f)), ...boards.map((b) => b?.list ?? [])]).filter(near));
  const parts = $derived(groups.filter((g) => every.some((m) => m.league.group === g)));
  let part = $state<Group | ''>('');
  const list = $derived(part && parts.includes(part) ? every.filter((m) => m.league.group === part) : every);
  const whose = (m: Match | null) => (m ? fans.find((f) => matches.plays(f, m)) : undefined);
  const big = $derived(chief(list.filter((m) => whose(m)), now) ?? chief(list, now));
  const rest = $derived(arrange(list.filter((m) => m !== big)).sort((a, b) => Number(b.state === 'in') - Number(a.state === 'in')).slice(0, 40));
  /** How it goes, besides its score: once a minute while it is on. */
  let story = $state.raw<{ id: string; s: Summary } | null>(null);
  const minute = $derived(Math.floor(now / 60_000));
  $effect(() => { void minute; const m = big; if (tab !== 'today' || m?.state !== 'in' || !tells(m) || isEsport(m.league)) return; let off = false; void summaryOf(m, lang, t).then((s) => { if (!off) story = { id: m.id, s }; }, () => { /* the score is enough */ }); return () => { off = true; }; });
  const told = $derived(big && story?.id === big.id ? story.s : null);
  const ball = $derived(told?.stats.find((x) => /%$|^\d+([.,]\d+)?$/.test(x.home) && /posesi|possession/i.test(x.label)));
  const goals = $derived((big?.plays ?? []).filter((p) => p.kind === 'goal' || p.kind === 'red').slice(-3));

  // ---- Whoever is followed ----
  const one = $derived(fans.find((f) => f.id === who));
  const save = (next: Fan[]) => followed.save(next, () => say(t('actionFailed')));
  /** One step back each time: from the table of one to them, and from one of them to the rest. Opened at one of them, there is nothing behind. */
  function shut() { if (one) { if (at.fan) onclose(); else { who = ''; tab = 'mine'; } } else if (from_) { who = from_; from_ = ''; } else onclose(); }

  // ---- Tables and news, by league ----
  const tables = $derived.by(() => { const l = seen.filter(ranks); return l.length ? l : leagues.filter(ranks); });
  const papers = $derived(seen.filter((l) => !isEsport(l)));
  const from = $derived(tab === 'table' ? tables : papers), league = $derived(from.find((l) => l.id === id) ?? from[0]);
  const mine = $derived(new Set(fans.filter((f) => leagueById(leagueOf(f))?.sport === league?.sport).map(teamOf)));
  let news = $state.raw<Record<string, Headline[] | 'failed'>>({});
  $effect(() => {
    const l = league;
    if (tab === 'news' && l && !news[l.id]) read(newsUrl(l, lang), 10 * 60_000).then((d) => (news = { ...news, [l.id]: readNews(l, d) })).catch(() => (news = { ...news, [l.id]: 'failed' }));
  });

  const onTop = () => !document.querySelector('body > .back, body > .matchfull');
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && onTop()) shut(); }} />
<div class="sportsapp" role="dialog" aria-modal="true" aria-label={t('w_sports')}>
  {#if one}
    {#key one.id}<FanPage fan={one} {fans} {lang} {now} {t} {say} {save} go={(x) => (who = x)} show={(m) => (full = m)} table={(l) => { from_ = one.id; who = ''; id = l; tab = 'table'; }} choose={() => (choosing = leagueOf(one))} onclose={shut} />{/key}
  {:else}
  <header>
    <b class="title"><Ball size="1.35em" /><span>{t('w_sports')}</span></b>
    <div class="tabs" role="tablist" use:sideways={tab}>{#each tabs as [x, key] (x)}<button role="tab" data-tab={x} aria-selected={tab === x} onclick={() => { tab = x; from_ = ''; }}>{t(key)}</button>{/each}</div>
    <button class="lens" aria-label={t('spFind')} title={t('spFind')} onclick={() => (choosing = '*')}><Lens size="1.3em" /></button>
    <Close label={t('close')} onclick={shut} />
  </header>

  {#if tab === 'today'}
    <div class="today">
      <div class="large">
        {#if big}
          <div class="what"><span>{big.part || cupName(big.league, lang)}</span>{#if big.state === 'in'}<b>{t('liveNow')}</b>{/if}</div>
          <div class="card"><MatchCard m={big} fan={whose(big)} list={whose(big) ? matches.of(whose(big)!) ?? [] : []} {lang} {now} {t} open={() => (full = big)} /></div>
          {#if goals.length}<div class="goals">{#each goals as p, i (i)}<span class:red={p.kind === 'red'}><b>{p.minute}</b> {p.who}</span>{/each}</div>{/if}
          {#if ball}<div class="ball"><b>{ball.home}</b><span><small>{ball.label}</small><i style:--w="{parseFloat(ball.home)}%"></i></span><b>{ball.away}</b></div>{/if}
          <button class="go" onclick={() => (full = big)}>{t(wordOf(big.league, 'spSeeOne'))}</button>
        {:else if failed}<Offline {now} {lang} {t} again={() => matches.retry(fans)} />
        {:else}<p class="note">{t(known ? 'spNothing' : 'loading')}</p>{/if}
      </div>
      <div class="next">
        {#if parts.length > 1}<div class="chips" use:sideways={part}><button aria-pressed={!part} onclick={() => (part = '')}>{t('spAll')}</button>{#each parts as g (g)}<button aria-pressed={part === g} onclick={() => (part = g)}>{t(`spg_${g}` as Key)}</button>{/each}</div>{/if}
        <div class="list">{#each rest as m (m.id)}<MatchRow {m} {lang} {now} {t} mine={!!whose(m)} part={m.part && !m.home ? '' : m.league.name} open={() => (full = m)} />{:else}{#if known && big}<p class="note">{t('spNoMore')}</p>{/if}{/each}</div>
      </div>
    </div>
  {:else if tab === 'mine'}
    {#if fans.length}
      <div class="mine">
        {#each fans as f (f.id)}<FanCard fan={f} {lang} {now} {t} open={() => (who = f.id)} />{/each}
        <button class="add" onclick={() => (choosing = '*')}><Plus size="1.5em" /><span>{t('spAdd')}</span></button>
      </div>
    {:else}<div class="empty"><StarOn size="2em" /><p class="note">{t('spNobody')}</p><button class="go" onclick={() => (choosing = '*')}>{t('spFollow')}</button></div>{/if}
  {:else}
    {#if from.length > 1}<div class="chips" use:sideways={league?.id}>{#each from as l (l.id)}<button aria-pressed={l.id === league?.id} onclick={() => (id = l.id)}>{l.name}</button>{/each}</div>{/if}
    <div class="page">
      {#if !league}<p class="note">{t(tab === 'table' ? 'sportsNoTable' : 'newsEmpty')}</p>
      {:else if tab === 'table'}<LeagueTable {league} {mine} {lang} {t} />
      {:else}
        {@const all = news[league.id]}
        {#if !all}<p class="note">{t('loading')}</p>{:else if all === 'failed' || !all.length}<p class="note">{t('newsEmpty')}</p>
        {:else}<div class="news">{#each all as h (h.link)}<button onclick={async () => say((await openOnPc(h.link)) ? t('openedOnPc') : t('actionFailed'))}>{#if h.image}<img src={proxied(h.image)} alt="" loading="lazy" />{/if}<span>{h.title}</span></button>{/each}</div>{/if}
      {/if}
      {#if league}<small class="credit">{credit(league)}</small>{/if}
    </div>
  {/if}
  {/if}
</div>

{#if choosing}<FansSheet start={choosing === '*' ? '' : choosing} {fans} {lang} {t} {save} {say} onclose={() => (choosing = '')} />{/if}
{#if full}<MatchFull match={full} {lang} {now} {t} onclose={() => (full = null)} />{/if}

<style>
  .sportsapp { position: fixed; inset: 0; z-index: 30; background: var(--backdrop, var(--bg)); color: var(--text); display: flex; flex-direction: column; gap: 10px; overflow: hidden; container: app / size;
    padding: calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 14px) calc(env(safe-area-inset-bottom) + 10px) calc(env(safe-area-inset-left) + 18px); }
  button { border: 0; background: none; color: var(--text); font: inherit; padding: 0; touch-action: manipulation; }
  header { flex: none; display: flex; align-items: center; gap: 10px; }
  .title { flex: none; display: flex; align-items: center; gap: 8px; font-size: 1.1rem; font-weight: 650; } .title > :global(svg) { color: var(--accent); }
  .tabs { flex: 1; min-width: 0; display: flex; justify-content: center; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .tabs button, .chips button { flex: none; min-height: 40px; padding: 4px 16px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); font-size: .92rem; white-space: nowrap; }
  .tabs [aria-selected='true'], .chips [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; outline: 0; }
  .lens { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--text) 10%, transparent); }
  .chips { flex: none; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; } .chips button { min-height: 38px; font-size: .88rem; }
  .today { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
  .large { min-height: 0; display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; border: 1px solid var(--line); border-radius: calc(18px * var(--round)); background: var(--glass, var(--card)); }
  .card { flex: 1; min-height: 0; display: flex; container: sports / size; }
  .card :global(.top) { display: none !important; } .card :global(.match:not(.pre) .count) { font-size: clamp(1.8rem, 27cqmin, 3.4rem); } .card :global(.side > :is(img, i)) { width: clamp(2.6rem, 34cqmin, 4.4rem) !important; height: clamp(2.6rem, 34cqmin, 4.4rem) !important; }
  .card :global(.line .time) { margin: auto; }
  .what { flex: none; display: flex; justify-content: center; align-items: center; gap: 8px; color: var(--muted); font-size: .84rem; } .what span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .what b { flex: none; padding: 1px 9px; border-radius: var(--pill); background: var(--danger); color: #fff; font-size: .74rem; font-weight: 600; }
  .goals { flex: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 14px; color: var(--muted); font-size: .84rem; } .goals b { color: var(--text); font-weight: 600; } .goals .red b { color: var(--danger); }
  .ball { flex: none; display: flex; align-items: center; gap: 10px; font-size: .84rem; font-variant-numeric: tabular-nums; } .ball b { font-weight: 600; } .ball span { flex: 1; text-align: center; color: var(--muted); }
  .ball i { display: block; height: 5px; margin-top: 3px; border-radius: 3px; background: linear-gradient(to right, var(--accent) var(--w), color-mix(in srgb, var(--text) 18%, transparent) 0); }
  .go { flex: none; align-self: center; min-height: 42px; padding: 6px 24px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .next { min-height: 0; display: flex; flex-direction: column; gap: 8px; container: sports / inline-size; }
  .list, .page { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .note { margin: auto; color: var(--muted); text-align: center; } .list .note { margin-top: 24px; }
  .mine { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 11.5rem), 1fr)); grid-auto-rows: 6.6rem; align-content: start; gap: 10px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; border: 1.5px dashed var(--line); border-radius: calc(14px * var(--round)); color: var(--accent); font-size: .92rem; font-weight: 600; } small { display: block; color: var(--muted); font-size: .78rem; }
  .empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; } .empty .note { margin: 0; } .empty > :global(svg) { color: var(--accent); }
  .news { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr)); gap: 12px 18px; }
  .news button { min-height: 62px; display: flex; align-items: center; gap: 12px; text-align: left; font-size: .94rem; line-height: 1.3; } .news img { flex: none; width: 6.4rem; height: 4rem; object-fit: cover; border-radius: calc(10px * var(--round)); }
  .credit { padding: 10px 0 2px; }
  @container app (max-width: 42rem) and (orientation: landscape) { .title span { display: none; } .tabs button { padding: 4px 12px; } }
  @container app (max-width: 28rem) { header { flex-wrap: wrap; } .title { flex: 1; } .tabs { order: 1; flex: 1 0 100%; justify-content: flex-start; } .tabs button { flex: 1 0 auto; padding: 4px 12px; } }
  @container app (orientation: portrait) {
    .today { grid-template: minmax(14rem, 5fr) minmax(0, 7fr) / minmax(0, 1fr); }
  }
  /* Short, like beside a lesson: the match keeps its place and the rest waits. */
  @container app (max-height: 19.9rem) and (orientation: landscape) { .goals { display: none; } }
  @container app (max-height: 17rem) { .goals, .ball { display: none; } .large { padding: 6px 12px; } }
</style>

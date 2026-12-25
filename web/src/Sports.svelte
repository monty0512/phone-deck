<script lang="ts">
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import StarPlus from '@tabler/icons-svelte/icons/star';
  import { leagueOf, maxFans, type Fan } from '../../shared/fans.ts';
  import Badge from './Badge.svelte';
  import { saveSettings } from './edits.ts';
  import FansSheet from './FansSheet.svelte';
  import type { T } from './i18n.ts';
  import MatchCard from './MatchCard.svelte';
  import MatchFull from './MatchFull.svelte';
  import MatchRow from './MatchRow.svelte';
  import { agenda, chief, crestFor, leagueById, matches, pandaKey, rosterOf } from './matches.svelte.ts';
  import { needsKey } from './esports.ts';
  import { arrange, byPerson, chosenLeagues, type League, type Match } from './sports.ts';
  import SportsAll from './SportsAll.svelte';
  import { fanOf } from './teams.ts';

  /**
   * Who someone follows, all of them at the top with a red dot on those playing now; under them one match large, as its moment asks, and
   * the others. Following nobody, the match that matters most now in the leagues chosen.
   */
  interface Props { title: string; leagues: string; teams: string; fans: Fan[]; lang: string; now: number; t: T; say: (text: string) => void }
  let { title, leagues, teams, fans: saved, lang, now, t, say }: Props = $props();
  /** What was just chosen, until the settings come back with it: two quick stars do not undo each other. */
  let chosenNow = $state.raw<Fan[] | null>(null), turn = 0;
  const fans = $derived(chosenNow ?? saved);

  const chosen = $derived(chosenLeagues(leagues));
  let picked = $state(''), choosing = $state(false), all = $state<'' | 'games' | 'table'>(''), full = $state.raw<Match | null>(null);
  const one = $derived(fans.find((f) => f.id === picked) ?? (fans.length === 1 ? fans[0] : undefined));
  // The leagues are read only when nobody is followed: each fan's own matches come by themselves.
  $effect(() => { if (!fans.length) return matches.show(chosen.map((l) => l.id)); });

  const boards = $derived(chosen.map((l) => matches.board(l.id)));
  const known = $derived(fans.length ? fans.some((f) => matches.of(f)) : boards.some(Boolean));
  const failed = $derived(fans.length ? fans.every((f) => matches.failed(f)) : boards.length > 0 && boards.every((b) => b?.failed));
  const list = $derived(fans.length ? agenda((one ? [one] : fans).map((f) => matches.of(f))) : agenda(boards.map((b) => b?.list ?? [])));
  /** Following nobody, a match of the first leagues chosen comes before. */
  const big = $derived.by(() => { if (fans.length) return chief(list, now); const on = boards.map((b) => b?.list.find((m) => m.state === 'in')).find(Boolean); return on ?? chief(list, now); });
  const rest = $derived(arrange(list.filter((m) => m !== big && (m.state === 'in' || (m.state === 'pre' ? m.when > now - 3 * 3600_000 : now - m.when < (one ? 90 : 7) * 864e5)))).slice(0, 14));
  const whose = $derived(big ? one ?? fans.find((f) => matches.plays(f, big)) : undefined);
  /** Those of Counter-Strike and Valorant are followed without a key, but their matches need one. */
  const keyless = $derived(!big && known && !pandaKey.get() && (one ? [one] : fans).some((f) => needsKey(leagueById(leagueOf(f)) ?? chosen[0])));
  const isOn = (f: Fan) => !!matches.of(f)?.some((m) => m.state === 'in');
  /** What "see everything" is about: the league of who is on show, and the others. */
  const seen = $derived.by(() => { const first = big ? leagueById(big.league.id) : undefined, own = (one ? [one] : fans).map((f) => leagueById(leagueOf(f))); return [...new Set([first, ...own, ...chosen].filter((l): l is League => !!l))]; });

  /** One after another: sent at once, an older one could arrive last. */
  let sending: Promise<unknown> = Promise.resolve();
  function save(next: Fan[]) {
    const mine = ++turn;
    chosenNow = next;
    const sent = sending.then(() => (mine === turn ? saveSettings({ fans: next }) : true));
    sending = sent;
    void sent.then((ok) => { if (!ok) say(t('actionFailed')); setTimeout(() => { if (mine === turn) chosenNow = null; }, ok ? 1500 : 0); });
  }
  // Before 0.7 the teams were written by name in each widget: they become favourites once.
  $effect(() => {
    const names = teams.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).slice(0, 10);
    let done = ''; try { done = localStorage.fansFrom ?? ''; } catch { return; }
    if (!names.length || fans.length || done === teams) return;
    try { localStorage.fansFrom = teams; } catch { return; }
    void (async () => {
      const found: Fan[] = [];
      for (const l of chosen) {
        const roster = await rosterOf(l, lang, Date.now()).then((r) => r.flatMap((g) => g.teams)).catch(() => []);
        for (const n of names) { const x = roster.find((y) => y.name.toLowerCase() === n || y.short.toLowerCase() === n) ?? roster.find((y) => y.name.toLowerCase().includes(n)); if (x && !found.some((f) => f.name === x.name)) found.push(fanOf(l, x)); }
      }
      if (found.length) save(found.slice(0, maxFans)); else try { delete localStorage.fansFrom; } catch { /* nothing */ }
    })();
  });
</script>

<div class="box"><div class="sports">
  <div class="top">
    {#if fans.length}
      <div class="who" role="tablist">
        {#if fans.length > 1}<button role="tab" class="all" aria-selected={!one} onclick={() => (picked = '')}>{t('spAll')}</button>{/if}
        {#each fans as f (f.id)}<button role="tab" aria-selected={one === f} aria-label={f.name + (isOn(f) ? `, ${t('liveNow')}` : '')} onclick={() => (picked = f.id)}><Badge name={f.name} logo={crestFor(f)} color={f.color} size="26px" round={byPerson(leagueById(leagueOf(f))?.group ?? 'soccer')} />{#if isOn(f)}<i class="dot"></i>{/if}</button>{/each}
      </div>
    {:else}<span class="label"><Ball size="1.1em" /><span>{title || t('w_sports')}</span></span>{/if}
    <button class="add" aria-label={t('spTeams')} onclick={() => (choosing = true)}><StarPlus size="1.25em" />{#if !fans.length}<span>{t('spFollow')}</span>{/if}</button>
  </div>
  {#if !known}<span class="note">{t('loading')}</span>
  {:else if keyless}<div class="empty"><span class="note">{t('spNeedsKey')}</span><button class="more" onclick={() => (choosing = true)}>{t('spPutKey')}</button></div>
  {:else if !big}<div class="empty"><span class="note">{failed ? t('newsFailed') : t(one ? 'spNoneOf' : 'sportsNone')}</span><button class="more" onclick={() => (all = 'games')}>{t('spSeeAll')}</button></div>
  {:else}
    <div class="now" class:alone={!rest.length}>
      <MatchCard m={big} fan={whose} list={whose ? matches.of(whose) ?? [] : []} {lang} {now} {t} open={() => (full = big)} />
      {#if rest.length}
        <div class="rest"><div class="list">{#each rest as m (m.id)}<MatchRow {m} {lang} {now} {t} open={() => (full = m)} />{/each}</div><button class="more" onclick={() => (all = 'games')}>{t('spSeeAll')}</button></div>
      {/if}
    </div>
  {/if}
</div></div>

{#if all}<SportsAll leagues={seen} {fans} start={all} {lang} {now} {t} {say} show={(m) => (full = m)} onclose={() => (all = '')} />{/if}
{#if choosing}<FansSheet {fans} {lang} {t} {save} {say} onclose={() => (choosing = false)} />{/if}
{#if full}<MatchFull match={full} {lang} {now} {t} onclose={() => (full = null)} />{/if}

<style>
  .box { flex: 1; min-width: 0; min-height: 0; display: flex; container: sports / size; }
  .sports { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  button { min-height: 0; border: 0; background: none; color: var(--text); font: inherit; padding: 0; touch-action: manipulation; }
  .top { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .who { flex: 1; min-width: 0; display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
  .who.who button { flex: none; position: relative; width: 38px; height: 38px; min-height: 0; min-width: 0; display: grid; place-items: center; border-radius: 50%; opacity: .75; }
  .who [aria-selected='true'] { opacity: 1; background: color-mix(in srgb, var(--accent) 24%, transparent); }
  .who.who .all { width: auto; border-radius: var(--pill); padding: 0 13px; font-size: .84rem; font-weight: 600; }
  .dot { position: absolute; top: 2px; right: 2px; width: 10px; height: 10px; border-radius: 50%; background: var(--danger); box-shadow: 0 0 0 2px var(--card); }
  .add { flex: none; min-width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; gap: 6px; border-radius: var(--pill); color: var(--accent); font-size: .84rem; }
  .now { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; } .now.alone { grid-template-columns: minmax(0, 1fr); }
  .now > :global(.match) { container: sportcard / size; }
  .rest { min-height: 0; display: flex; flex-direction: column; } .list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; }
  .more { flex: none; min-height: 36px; color: var(--accent); font-size: .86rem; font-weight: 600; text-align: center; }
  .empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; }
  .top .label { min-width: 0; } .top .label span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .add span { white-space: nowrap; }
  /* Too long a sentence gives way, never the button under it. */
  .empty { min-height: 0; } .empty .note { min-height: 0; overflow: hidden; }
  @container sports (max-width: 15rem) { .add span { display: none; } }
  @container sports (max-width: 30rem) {
    .now { grid-template: minmax(0, 1fr) / minmax(0, 1fr); } .rest { display: none; }
    @container sports (min-height: 21rem) { .now:not(.alone) { grid-template-rows: minmax(9.5rem, .8fr) minmax(0, 1fr); } .rest { display: flex; } }
  }
  /* With little height the row goes, but never the way to choose teams: the star stays at the side. */
  @container sports (max-height: 7.5rem) {
    .top { display: none; }
    @container sports (min-width: 20rem) { .sports { flex-direction: row-reverse; } .top { display: flex; align-items: flex-start; } .top .who, .top .label { display: none; } }
  }
</style>

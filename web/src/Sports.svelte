<script lang="ts">
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import In from '@tabler/icons-svelte/icons/chevron-right';
  import Star from '@tabler/icons-svelte/icons/star';
  import { leagueOf, maxFans, type Fan } from '../../shared/fans.ts';
  import FanCard from './FanCard.svelte';
  import { followed, openSports } from './fans.svelte.ts';
  import FansSheet from './FansSheet.svelte';
  import type { T } from './i18n.ts';
  import MatchCard from './MatchCard.svelte';
  import MatchFull from './MatchFull.svelte';
  import MatchRow from './MatchRow.svelte';
  import { agenda, chief, leagueById, matches, pandaKey, rosterOf } from './matches.svelte.ts';
  import { needsKey } from './esports.ts';
  import { arrange, chosenLeagues, wordOf, type Match } from './sports.ts';
  import Offline from './Offline.svelte';
  import TeamFacts from './TeamFacts.svelte';
  import { fanOf } from './teams.ts';

  /**
   * A card for each one followed, with what matters of them now, and the one whose match matters most large beside them. A card opens all
   * there is about them, and the title the whole of Sports. Following nobody, the match that matters most now in the leagues chosen.
   */
  interface Props { title: string; leagues: string; teams: string; fans: Fan[]; lang: string; now: number; t: T; say: (text: string) => void }
  let { title, leagues, teams, fans: saved, lang, now, t, say }: Props = $props();
  const fans = $derived(followed.of(saved));

  const chosen = $derived(chosenLeagues(leagues));
  let choosing = $state(''), full = $state.raw<Match | null>(null);
  const one = $derived(fans.length === 1 ? fans[0] : undefined);
  // The leagues are read only when nobody is followed: each fan's own matches come by themselves.
  $effect(() => { if (!fans.length) return matches.show(chosen.map((l) => l.id)); });

  const boards = $derived(chosen.map((l) => matches.board(l.id)));
  const known = $derived(fans.length ? fans.some((f) => matches.of(f)) : boards.some(Boolean));
  const failed = $derived(fans.length ? fans.every((f) => matches.failed(f)) : boards.length > 0 && boards.every((b) => b?.failed));
  /** The oldest hour of what is on show, when some of it could not be read again. */
  const stale = $derived.by(() => { const at = fans.length ? (one ? [one] : fans).filter((f) => matches.failed(f)).map((f) => matches.read(f)) : failed ? boards.map((b) => b?.read ?? 0) : []; return Math.min(...at.filter(Boolean), Infinity); });
  const list = $derived(fans.length ? agenda((one ? [one] : fans).map((f) => matches.of(f))) : agenda(boards.map((b) => b?.list ?? [])));
  /** Following nobody, a match of the first leagues chosen comes before. */
  const big = $derived.by(() => { if (fans.length) return chief(list, now); const on = boards.map((b) => b?.list.find((m) => m.state === 'in')).find(Boolean); return on ?? chief(list, now); });
  const rest = $derived(arrange(list.filter((m) => m !== big && (m.state === 'in' || (m.state === 'pre' ? m.when > now - 3 * 3600_000 : now - m.when < (one ? 90 : 7) * 864e5)))).slice(0, 14));
  const whose = $derived(big ? one ?? fans.find((f) => matches.plays(f, big)) : undefined);
  /** Those of Counter-Strike and Valorant are followed without a key, but their matches need one. */
  const keyless = $derived(!big && known && !pandaKey.get() && (one ? [one] : fans).some((f) => needsKey(leagueById(leagueOf(f)) ?? chosen[0])));
  const isOn = (f: Fan) => !!matches.of(f)?.some((m) => m.state === 'in');
  /** The one large at the side; the others keep their order, with those playing first. */
  const chosenOne = $derived(whose ?? fans[0]);
  const cards = $derived([...fans].sort((a, b) => Number(isOn(b)) - Number(isOn(a))));
  const lastGoal = $derived(big?.state === 'in' ? big.plays.filter((p) => p.kind === 'goal').at(-1) : undefined);
  const openFan = (f: Fan) => { if (!pandaKey.get() && needsKey(leagueById(leagueOf(f)) ?? chosen[0])) choosing = leagueOf(f); else openSports({ fan: f.id }); };
  const save = (next: Fan[]) => followed.save(next, () => say(t('actionFailed')));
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
    <button class="title" aria-label={t('spOpen')} onclick={() => openSports()}><Ball size="1.15em" /><span>{title || t('w_sports')}</span><In size="1em" /></button>
    <button class="add" aria-label={t('spFollow')} onclick={() => (choosing = '*')}><Star size="1.15em" /><span>{t('spFollow')}</span></button>
  </div>
  {#if !known}<span class="note">{t('loading')}</span>
  {:else if keyless && one}<div class="empty"><span class="note">{t('spNeedsKey')}</span><button class="more" onclick={() => openFan(one)}>{t('spPutKey')}</button></div>
  {:else if !big && failed}<Offline {now} {lang} {t} again={() => matches.retry(fans)} />
  {:else if !big && fans.length < 2}<div class="empty"><span class="note">{t(one ? wordOf(leagueById(leagueOf(one)), 'spNoneOf') : 'sportsNone')}</span><button class="more" onclick={() => (one ? openFan(one) : openSports())}>{t(one ? 'spOpenOne' : 'spOpen', { name: one?.short || one?.name || '' })}</button></div>
  {:else}
    {#if stale < Infinity}<Offline at={stale} {now} {lang} {t} again={() => matches.retry(fans)} />{/if}
    {#if fans.length > 1}
      <div class="cards" class:bare={!big}>
        {#if big}<div class="big" class:live={big.state === 'in'} data-big={whose?.id}><MatchCard m={big} fan={whose} list={whose ? matches.of(whose) ?? [] : []} {lang} {now} {t} open={() => (whose ? openFan(whose) : (full = big))} />{#if lastGoal}<small class="goal">{t('spLastGoal', { who: lastGoal.who, at: lastGoal.minute })}</small>{/if}</div>{/if}
        <div class="small" class:few={fans.length < 4}>{#each cards as f (f.id)}<FanCard fan={f} twin={!!big && f === chosenOne} {lang} {now} {t} open={() => openFan(f)} />{/each}</div>
      </div>
    {:else if big}
      <div class="now" class:alone={!one && !rest.length}>
        <MatchCard m={big} fan={whose} list={whose ? matches.of(whose) ?? [] : []} told={!!one} {lang} {now} {t} open={() => (one ? openFan(one) : (full = big))} />
        {#if one}<div class="rest"><TeamFacts fan={one} {list} {big} {lang} {now} {t} show={(m) => (full = m)} table={() => openSports({ tab: 'table', league: leagueOf(one) })} /></div>
        {:else if rest.length}<div class="rest"><div class="list">{#each rest as m (m.id)}<MatchRow {m} {lang} {now} {t} open={() => (full = m)} />{/each}</div></div>{/if}
      </div>
    {/if}
  {/if}
</div></div>

{#if choosing}<FansSheet start={choosing === '*' ? '' : choosing} {fans} {lang} {t} {save} {say} onclose={() => (choosing = '')} />{/if}
{#if full}<MatchFull match={full} {lang} {now} {t} onclose={() => (full = null)} />{/if}

<style>
  .box { flex: 1; min-width: 0; min-height: 0; display: flex; container: sports / size; }
  .sports { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  button { min-height: 0; border: 0; background: none; color: var(--text); font: inherit; padding: 0; touch-action: manipulation; }
  .top { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .title.title { flex: 0 1 auto; min-width: 0; min-height: 38px; display: flex; align-items: center; gap: 7px; font-size: .95rem; font-weight: 600; } .title span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .title > :global(svg) { flex: none; } .title > :global(svg:first-child) { color: var(--accent); } .title > :global(svg:last-child) { color: var(--muted); margin-left: -3px; }
  .add { flex: none; min-width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; gap: 6px; color: var(--accent); font-size: .84rem; } .add span { white-space: nowrap; }
  .cards { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 2fr); gap: 10px; } .cards.bare { grid-template-columns: minmax(0, 1fr); }
  .big { min-width: 0; min-height: 0; box-sizing: border-box; display: flex; flex-direction: column; padding: 8px 12px; border: 1.5px solid transparent; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); } .big.live { border-color: var(--danger); } .big :global(.line) { display: none; } .big :global(.count) { font-size: clamp(1.3rem, 13cqmin, 3.4rem); } .big :global(.pre .count) { font-size: clamp(1rem, 7cqmin, 1.7rem); }
  .goal { flex: none; color: var(--muted); font-size: .8rem; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .small { min-width: 0; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.6rem), 1fr)); grid-auto-rows: minmax(5.1rem, 1fr); gap: 10px; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; border-radius: calc(14px * var(--round)); }
  .small > :global(.twin) { display: none; }
  .now { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; } .now.alone { grid-template-columns: minmax(0, 1fr); }
  .now > :global(.match) { container: sportcard / size; }
  .rest { min-width: 0; min-height: 0; display: flex; flex-direction: column; } .rest > :global(.facts) { flex: 1; } .list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; }
  .more { flex: none; min-height: 36px; color: var(--accent); font-size: .86rem; font-weight: 600; text-align: center; }
  .empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; }
  /* Too long a sentence gives way, never the button under it. */
  .empty { min-height: 0; } .empty .note { min-height: 0; overflow: hidden; }
  /* Tall: two by two, never as thin columns. */
  @container sports (min-width: 30.01rem) and (min-height: 18rem) { .small { grid-template-columns: repeat(2, minmax(0, 1fr)); } .small.few { grid-template-columns: minmax(0, 1fr); } }
  @container sports (max-width: 24rem) { .add span { display: none; } }
  @container sports (max-width: 30rem) {
    .now { grid-template: minmax(0, 1fr) / minmax(0, 1fr); } .rest { display: none; }
    /* No room for a large one and the others: all of them the same. */
    .cards.cards { grid-template-columns: minmax(0, 1fr); } .cards:not(.bare) .big { display: none; } .small { grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.4rem), 1fr)); } .small > :global(.twin) { display: flex; }
    @container sports (min-height: 21rem) { .cards.cards:not(.bare) { grid-template-rows: minmax(9.5rem, .9fr) minmax(0, 1fr); } .cards:not(.bare) .big { display: flex; } .small > :global(.twin) { display: none; } .now:not(.alone) { grid-template-rows: minmax(9.5rem, .8fr) minmax(0, 1fr); } .rest { display: flex; } }
  }
  /* With little height the row goes, but never the way to choose teams: the star stays at the side. */
  @container sports (max-height: 7.5rem) {
    .top { display: none; } .cards.cards { grid-template: minmax(0, 1fr) / minmax(0, 1fr); } .cards:not(.bare) .big { display: flex; padding: 2px 8px; border-color: transparent; background: none; } .goal, .cards:not(.bare) .small { display: none; }
    @container sports (min-width: 20rem) { .sports { flex-direction: row-reverse; } .top { display: flex; align-items: flex-start; } .top .title, .add span { display: none; } }
    @container sports (min-width: 34rem) { .cards:not(.bare) { grid-template-columns: minmax(0, 1.2fr) minmax(0, 2fr); } .cards:not(.bare) .small { display: grid; grid-auto-rows: 100%; } }
  }
</style>

<script lang="ts">
  import { leagueOf, teamOf, type Fan } from '../../shared/fans.ts';
  import Badge from './Badge.svelte';
  import { needsKey } from './esports.ts';
  import { saidOf } from './fancard.ts';
  import type { T } from './i18n.ts';
  import { crestFor, leagueById, matches, pandaKey, read } from './matches.svelte.ts';
  import { byPerson, readTable, tableUrl } from './sports.ts';

  /** Someone followed, on a card: who it is and the one thing worth knowing now. */
  interface Props { fan: Fan; lang: string; now: number; t: T; /** It is also the large one: here only where that one is not. */ twin?: boolean; open: () => void }
  let { fan, lang, now, t, twin = false, open }: Props = $props();
  const id = $derived(teamOf(fan)), league = $derived(leagueById(leagueOf(fan))), list = $derived(matches.of(fan));
  // The place in the championship is what a driver is known by; the table is the same for all of them and is kept an hour.
  let place = $state(0);
  $effect(() => {
    const l = league, who = id;
    if (l?.sport !== 'racing') { place = 0; return; }
    let off = false;
    void read(tableUrl(l), 60 * 60_000).then((d) => { const r = readTable(l, d, lang).groups.flatMap((g) => g.rows).find((x) => x.id === who); if (!off) place = Number(r?.pos) || 0; }).catch(() => { /* The race is enough. */ });
    return () => { off = true; };
  });
  const locked = $derived(!!league && needsKey(league) && !pandaKey.get());
  const said = $derived(saidOf(id, league, list ?? [], now, lang, t, place));
</script>

<button class="fan {said.look}" class:twin data-fan={fan.id} onclick={open}>
  <span class="who"><Badge name={fan.name} logo={crestFor(fan)} color={fan.color} size="1.9rem" round={byPerson(league?.group ?? 'soccer')} /><b>{fan.short || fan.name}</b>{#if said.minute}<em>{said.minute}</em>{/if}</span>
  <span class="what"><strong>{locked ? t('fcKey') : list ? said.head : t('loading')}</strong><small>{locked ? league?.name : list ? said.sub : ''}</small></span>
</button>

<style>
  .fan.fan { min-width: 0; min-height: 0; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; gap: 2px; padding: 6px 11px; line-height: 1.22; border: 1.5px solid transparent; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; text-align: left; touch-action: manipulation; overflow: hidden; }
  .fan.live { border-color: var(--danger); }
  .who { display: flex; align-items: center; gap: 8px; min-width: 0; } .what { min-width: 0; }
  b, strong, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } b { flex: 1; min-width: 0; font-weight: 600; font-size: .95rem; }
  em { flex: none; padding: 1px 8px; border-radius: var(--pill); background: var(--danger); color: #fff; font-style: normal; font-weight: 600; font-size: .72rem; }
  strong { display: block; font-weight: 600; font-size: .98rem; font-variant-numeric: tabular-nums; } strong::first-letter { text-transform: uppercase; } .live strong { font-size: 1.08rem; }
  .w strong { color: var(--ok); } .l strong { color: var(--danger); } small { display: block; color: var(--muted); font-size: .8rem; }
</style>

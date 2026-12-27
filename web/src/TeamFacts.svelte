<script lang="ts">
  import Right from '@tabler/icons-svelte/icons/chevron-right';
  import { leagueOf, teamOf, type Fan } from '../../shared/fans.ts';
  import type { Key, T } from './i18n.ts';
  import { lastFive, leagueById, ranks, read } from './matches.svelte.ts';
  import { readTable, scored, tableUrl, wordOf, type Match } from './sports.ts';
  import { whenOf } from './when.ts';

  /** Beside the large match of a team, how it is doing: what comes next, its last result, its place in the table and how the last ones went. */
  interface Props { fan: Fan; list: Match[]; /** The one already large. */ big: Match; lang: string; now: number; t: T; show: (m: Match) => void; table: () => void }
  let { fan, list, big, lang, now, t, show, table }: Props = $props();
  const id = $derived(teamOf(fan)), league = $derived(leagueById(leagueOf(fan)));
  const next = $derived(big.state === 'pre' ? undefined : list.find((m) => m.state === 'pre' && m.when > now));
  const last = $derived(list.filter((m) => m.state === 'post' && !m.off && m.id !== big.id).at(-1));
  const five = $derived(lastFive(list, id)), mark = $derived(last && !last.title ? lastFive([last], id)[0] : undefined);
  const rival = (m: Match) => m.title || `${t('sportsVs')} ${(m.home?.id === id ? m.away : m.home)?.short ?? ''}`;
  /** The score with the team's own first. */
  const score = (m: Match) => { const [a, b] = m.home?.id === id ? [m.home, m.away] : [m.away, m.home]; const p = (m.order?.findIndex((x) => x.id === id) ?? -1) + 1; return p ? `P${p}` : scored(m) && a?.score ? `${a.score} – ${b?.score}` : ''; };
  let place = $state.raw<{ of: string; pos: number | string; all: number; points: string } | null>(null);
  $effect(() => {
    const l = league, who = id, of = fan.id;
    if (!l || !ranks(l) || place?.of === of) return;
    let off = false;
    void read(tableUrl(l), 60 * 60_000).then((d) => {
      const all = readTable(l, d, lang), g = all.groups.find((x) => x.rows.some((r) => r.id === who)), r = g?.rows.find((x) => x.id === who);
      if (!off) place = g && r ? { of, pos: r.pos, all: g.rows.length, points: `${r.cols.at(-1)} ${all.columns.at(-1)}` } : null;
    }).catch(() => { /* The rest is still worth showing. */ });
    return () => { off = true; };
  });
  const letter = (r: 'w' | 'l' | 'd') => t(({ w: 'fmWin', d: 'fmDraw', l: 'fmLoss' } as const)[r]);
</script>

<div class="facts">
  <div class="list">
    {#if next}<button class="fact" data-fact="next" onclick={() => show(next)}><small>{t(wordOf(league, 'spNextMatch'))}</small><span><b>{rival(next)}</b><em>{whenOf(next, now, lang, t)}</em></span></button>{/if}
    {#if last}<button class="fact" data-fact="last" onclick={() => show(last)}><small>{t(wordOf(league, 'spLastOne') as Key)}</small><span>{#if mark}<i class={mark}>{letter(mark)}</i>{/if}<b>{[score(last), rival(last)].filter(Boolean).join(' ')}</b><em>{new Date(last.when).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</em></span></button>{/if}
    <div class="pair">
      {#if place?.of === fan.id}<button class="fact" data-fact="place" onclick={table}><small>{t('sportsTab_table')}</small><span><b>{t('spPlaceOf', { p: lang === 'en' ? `#${place.pos}` : `${place.pos}.º`, n: String(place.all) })}</b><em>{place.points}</em><Right size="1.1em" /></span></button>{/if}
      {#if five.length > 1}<div class="fact" data-fact="form"><small>{t('spForm')}</small><span class="run">{#each five as r, i (i)}<i class={r}>{letter(r)}</i>{/each}</span></div>{/if}
    </div>
  </div>
</div>

<style>
  button { border: 0; background: none; color: var(--text); font: inherit; padding: 0; touch-action: manipulation; }
  .facts { min-height: 0; min-width: 0; display: flex; flex-direction: column; }
  .list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; display: flex; flex-direction: column; justify-content: safe center; }
  .fact.fact { flex: none; width: 100%; min-height: 44px; display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 5px 0; text-align: left; border-radius: 0; border-bottom: 1px solid var(--line); } .fact:last-child { border-bottom: 0; }
  small, em { color: var(--muted); font-size: .78rem; font-style: normal; white-space: nowrap; }
  span { display: flex; align-items: center; gap: 7px; min-width: 0; } b { flex: 1; min-width: 0; font-weight: 600; font-size: .95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  i { flex: none; width: 1.45em; height: 1.45em; display: grid; place-items: center; border-radius: 50%; font-style: normal; font-size: .74rem; font-weight: 700; color: #10131a; } .w { background: var(--ok); } .l { background: var(--danger); } .d { background: var(--muted); }
  .pair { flex: none; display: flex; gap: 14px; } .pair .fact { border: 0; } .pair [data-fact='place'] { flex: 1; min-width: 0; } .pair [data-fact='form'] { width: auto; }
  .run { gap: 5px; }
</style>

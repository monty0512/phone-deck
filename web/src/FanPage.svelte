<script lang="ts">
  import Bell from '@tabler/icons-svelte/icons/bell';
  import BellOn from '@tabler/icons-svelte/icons/bell-ringing';
  import Prev from '@tabler/icons-svelte/icons/chevron-left';
  import Next from '@tabler/icons-svelte/icons/chevron-right';
  import TableIcon from '@tabler/icons-svelte/icons/table';
  import X from '@tabler/icons-svelte/icons/x';
  import { leagueOf, teamOf, type Fan } from '../../shared/fans.ts';
  import Badge from './Badge.svelte';
  import { isEsport, needsKey } from './esports.ts';
  import { matters, ownScore, rivalOf } from './fancard.ts';
  import FanBells from './FanBells.svelte';
  import type { T } from './i18n.ts';
  import MatchCard from './MatchCard.svelte';
  import { crestFor, lastFive, leagueById, matches, pandaKey, ranks, read } from './matches.svelte.ts';
  import { sideways } from './sideways.ts';
  import { byPerson, cupName, isFriendly, readTable, tableUrl, wordOf, type League, type Match, type Table } from './sports.ts';
  import { whenOf } from './when.ts';

  /** One who is followed, on the whole screen and with their colour: how the last ones went, what is on or comes next, and what follows it with the place in each table. The arrows go to the others. */
  interface Props { fan: Fan; fans: Fan[]; lang: string; now: number; t: T; say: (text: string) => void; save: (fans: Fan[]) => void; go: (id: string) => void; show: (m: Match) => void; table: (league: string) => void; /** To put the key their matches need. */ choose: () => void; onclose: () => void }
  let { fan, fans, lang, now, t, say, save, go, show, table, choose, onclose }: Props = $props();
  const id = $derived(teamOf(fan)), read_ = $derived(matches.of(fan)), all = $derived(read_ ?? []), league = $derived(leagueById(leagueOf(fan)));
  const nameOf = (m: Match) => (isEsport(m.league) ? m.part?.split(' · ')[0] || m.league.name : cupName(m.league, lang));
  /** Those with more matches first. */
  const cups = $derived([...all.reduce((by, m) => by.set(nameOf(m), (by.get(nameOf(m)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([x]) => x));
  let cup = $state(''), bells = $state(false);
  const list = $derived(cup && cups.includes(cup) ? all.filter((m) => nameOf(m) === cup) : all);
  const next = $derived(list.filter((m) => m.state === 'in' || (m.state === 'pre' && m.when > now - 3 * 3600_000)).sort((a, b) => Number(b.state === 'in') - Number(a.state === 'in') || Number(!!a.off) - Number(!!b.off) || a.when - b.when));
  const done = $derived(list.filter((m) => m.state === 'post').sort((a, b) => b.when - a.when)), five = $derived(lastFive(list, id));
  /** With nothing ahead, the last one is large. */
  const big = $derived(next[0] ?? matters(list, now)), later = $derived(next.filter((m) => m !== big).slice(0, 20));

  // Its place in each table: one after another, and few, so as not to ask for too much at once.
  const ranked = $derived.by(() => {
    if (!league || !ranks(league)) return [];
    if (league.sport === 'racing') return [league];
    const by = new Map<string, League>();
    for (const m of [...all].reverse()) if (!isFriendly(m.league) && !by.has(m.league.league)) by.set(m.league.league, m.league);
    return [...by.values()].slice(0, 5);
  });
  let tables = $state.raw<Record<string, Table | null>>({});
  const wanted = $derived(ranked.map((l) => l.id).join());
  $effect(() => {
    if (!wanted) return;
    let off = false;
    void (async () => {
      for (const l of ranked) {
        if (off) return;
        if (tables[l.id] !== undefined) continue;
        const got = await read(tableUrl(l), 60 * 60_000).then((d) => readTable(l, d, lang)).catch(() => null);
        if (!off) tables = { ...tables, [l.id]: got };
      }
    })();
    return () => { off = true; };
  });
  const places = $derived(ranked.flatMap((l) => {
    for (const g of tables[l.id]?.groups ?? []) { const r = g.rows.find((x) => x.id === id); if (r) return [{ l, name: cupName(l, lang), pos: lang === 'en' ? `#${r.pos}` : `${r.pos}.º`, points: `${r.cols.at(-1)} ${tables[l.id]!.columns.at(-1)}` }]; }
    return [];
  }));
  const first = $derived(places.find((p) => p.l.id === league?.id) ?? places[0]);
  /** Won and lost in a whole career, where it is told. */
  const record = $derived(all.map((m) => (m.home?.id === id ? m.home : m.away?.id === id ? m.away : null)?.record).filter(Boolean).at(-1));
  const about = $derived([first ? t('fpPlace', { p: first.pos, l: first.name }) : league?.sport === 'soccer' ? '' : league?.name, first?.points, record && `${t('spRecord')} ${record}`].filter(Boolean).join(' · '));
  const at = $derived(fans.findIndex((f) => f.id === fan.id));
  const turn = (by: number) => { if (fans.length > 1) go(fans[(at + by + fans.length) % fans.length].id); };
  const who = (m: Match) => m.title || rivalOf(m, id)?.short || rivalOf(m, id)?.name || '';
  const looks = (m: Match) => (m.title || m.off ? '' : lastFive([m], id)[0] ?? '');
  const locked = $derived(!!league && needsKey(league) && !pandaKey.get());
  const onTop = () => !document.querySelector('body > .back, body > .matchfull');
</script>

<svelte:window onkeydown={(e) => { if (onTop() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) turn(e.key === 'ArrowLeft' ? -1 : 1); }} />
<div class="fanpage" data-who={fan.id}>
  <header style:--fan={fan.color || 'var(--accent)'}>
    {#if fans.length > 1}<button class="round" data-turn="-1" aria-label={t('fpPrev')} onclick={() => turn(-1)}><Prev size="1.35em" /></button>{/if}
    <Badge name={fan.name} logo={crestFor(fan)} color={fan.color} size="2.9rem" round={byPerson(league?.group ?? 'soccer')} />
    <div class="name"><b>{fan.name}</b><span>{#if about}<small>{about}</small>{/if}{#if five.length}<span class="five" aria-label={t('sportsForm')}>{#each five as r, i (i)}<i class={r}></i>{/each}</span>{/if}</span></div>
    <button class="round" data-bells aria-label={t('spAlertsOf', { name: fan.name })} onclick={() => (bells = true)}>{#if fan.start || fan.goals || fan.end}<BellOn size="1.25em" />{:else}<Bell size="1.25em" />{/if}</button>
    {#if fans.length > 1}<button class="round" data-turn="1" aria-label={t('fpNext')} onclick={() => turn(1)}><Next size="1.35em" /></button>{/if}
    <button class="round close" aria-label={t('close')} onclick={onclose}><X size="1.25em" /></button>
  </header>
  {#if cups.length > 1}<div class="chips" use:sideways={cup}><button aria-pressed={!cup} onclick={() => (cup = '')}>{t('spAll')}</button>{#each cups as x (x)}<button aria-pressed={cup === x} onclick={() => (cup = x)}>{x}</button>{/each}</div>{/if}
  {#if locked}<div class="alone"><p>{t('spNeedsKey')}</p><button class="go" onclick={choose}>{t('spPutKey')}</button></div>
  {:else if !read_}<div class="alone"><p>{t('loading')}</p></div>
  {:else}
  <div class="cols">
    <section class="past">
      <h3>{t(wordOf(league, 'spResults'))}</h3>
      <div class="list">{#each done.slice(0, 40) as m (m.id)}<button class="one" onclick={() => show(m)}><span><b>{who(m)}</b><small>{whenOf(m, now, lang, t)}{#if !cup && cups.length > 1}{' · '}{nameOf(m)}{/if}</small></span><strong class={looks(m)}>{m.off ? '' : ownScore(m, id) || (looks(m) ? t(({ w: 'fmWin', l: 'fmLoss', d: 'fmDraw' } as const)[looks(m) as 'w']) : '')}</strong></button>{:else}<p>{t(wordOf(league, 'fpNoPast'))}</p>{/each}</div>
    </section>
    <section class="now" class:live={big?.state === 'in'}>
      <h3>{t(big?.state === 'in' ? 'fpNow' : big && big.state === 'post' ? wordOf(league, 'spLastOne') : wordOf(league, 'spNextMatch'))}</h3>
      {#if big}
        <div class="card"><MatchCard m={big} {fan} list={all} {lang} {now} {t} open={() => show(big)} /></div>
        <button class="go" data-see onclick={() => show(big)}>{t(wordOf(big.league, 'spSeeOne'))}</button>
      {:else}<p class="none">{t('spNoNext')}</p>{/if}
    </section>
    <section class="then">
      <h3>{t('fpThen')}</h3>
      <div class="list">
        {#each later as m (m.id)}<button class="one" onclick={() => show(m)}><span><b>{who(m)}</b><small class="when">{whenOf(m, now, lang, t)}{#if !cup && cups.length > 1}{' · '}{nameOf(m)}{/if}</small></span></button>{:else}<p>{t('spNoMore')}</p>{/each}
      </div>
      {#each places as p (p.l.id)}<button class="place" data-place={p.l.id} onclick={() => table(p.l.id)}><TableIcon size="1.15em" /><span>{p.name}</span><b>{p.pos}</b><small>{p.points}</small></button>{/each}
    </section>
  </div>
  {/if}
</div>
{#if bells}<FanBells {fan} {fans} {t} {save} {say} onclose={() => (bells = false)} />{/if}

<style>
  button { border: 0; background: none; color: var(--text); font: inherit; padding: 0; touch-action: manipulation; }
  .fanpage { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; container: fan / size; }
  header { flex: none; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: calc(18px * var(--round)); background: color-mix(in srgb, var(--fan) 52%, #0b0d12); color: #fff; }
  .round { flex: none; width: 42px; height: 42px; display: grid; place-items: center; border-radius: 50%; background: rgb(0 0 0 / .32); color: #fff; }
  .name { flex: 1; min-width: 0; } .name b { display: block; font-size: 1.2rem; font-weight: 650; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .name > span { display: flex; align-items: center; gap: 10px; min-width: 0; } .name small { min-width: 0; color: #e6ebf3; font-size: .84rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .five { flex: none; display: flex; gap: 4px; } .five i { width: 10px; height: 10px; border-radius: 50%; box-shadow: 0 0 0 1px rgb(0 0 0 / .3); } i.w { background: var(--ok); } i.l { background: var(--danger); } i.d { background: #c3c8d2; }
  .chips { flex: none; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; } .chips button { flex: none; min-height: 36px; padding: 3px 15px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); font-size: .88rem; white-space: nowrap; } .chips [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; outline: 0; }
  .cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr); gap: 10px; }
  section { min-width: 0; min-height: 0; box-sizing: border-box; display: flex; flex-direction: column; padding: 9px 13px; border: 1.5px solid transparent; border-radius: calc(16px * var(--round)); background: color-mix(in srgb, var(--text) 7%, transparent); } .live { border-color: var(--danger); }
  h3 { flex: none; margin: 0 0 2px; font-size: .84rem; font-weight: 500; color: var(--muted); } p { margin: 8px 0; color: var(--muted); font-size: .92rem; } .none { margin: auto; }
  .list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .one { width: 100%; min-height: 46px; display: flex; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 1px solid var(--line); text-align: left; } .one span { flex: 1; min-width: 0; } .one b, .one small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .one b { font-weight: 600; font-size: .94rem; } small { color: var(--muted); font-size: .78rem; } .one small::first-letter { text-transform: uppercase; }
  strong { flex: none; font-weight: 650; font-variant-numeric: tabular-nums; } strong.w { color: var(--ok); } strong.l { color: var(--danger); }
  .card { flex: 1; min-height: 0; display: flex; container: sports / size; } .card :global(.part) { max-width: 100%; } .card :global(.live) { display: none; } .card :global(.match:not(.pre) .count) { font-size: clamp(1.6rem, 24cqmin, 3.2rem); }
  .go { flex: none; align-self: stretch; min-height: 42px; margin-top: 6px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .place { flex: none; width: 100%; min-height: 40px; display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); text-align: left; font-size: .88rem; } .place > :global(svg) { flex: none; color: var(--accent); } .place span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .place b { font-weight: 650; }
  .alone { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; } .alone .go { align-self: center; padding: 6px 24px; }
  @container fan (orientation: portrait) {
    .cols { grid-template: minmax(15rem, 5fr) minmax(0, 6fr) / minmax(0, 1fr) minmax(0, 1fr); } .now { grid-column: 1 / -1; order: -1; } .then { order: 0; } .past { order: 1; }
    @container fan (max-width: 30rem) { section { padding: 8px 10px; } .place small { display: none; } header { flex-wrap: wrap; gap: 8px; } .name { flex: 1 0 45%; } header > [data-turn] { order: 1; flex: 1; height: 38px; border-radius: var(--pill); } }
  }
  /* Short, like beside a lesson. */
  @container fan (max-height: 15rem) { .chips { display: none; } }
</style>

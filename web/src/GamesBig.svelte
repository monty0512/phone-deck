<script lang="ts">
  import { flushSync, untrack } from 'svelte';
  import PlayIcon from '@tabler/icons-svelte/icons/player-play-filled';
  import type { Look } from '../../shared/layout.ts';
  import type { Game } from '../../shared/types.ts';
  import GameCover from './GameCover.svelte';
  import { lastPlayed, storeInfo } from './games.svelte.ts';
  import type { T } from './i18n.ts';
  import { longPress } from './sortable.ts';

  /** The other styles of the library: one game large with the rest below, covers that grow in the middle, or a row for each. */
  interface Props { look: Look; games: Game[]; running: string | null; /** Says which store each is from. */ mark: boolean; /** The first one is the last that was played. */ latest: boolean; t: T; lang: string; onopen: (g: Game) => void; onhold: (g: Game) => void }
  let { look, games, running, mark, latest, t, lang, onopen, onhold }: Props = $props();

  const time = (g: Game) => (!g.minutes ? '' : g.minutes < 60 ? `${Math.round(g.minutes)} min` : `${Math.round(g.minutes / 60)} h`);
  function when(g: Game): string {
    const at = lastPlayed(g);
    if (!at) return '';
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000), say = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    const text = days < 7 ? say.format(-Math.max(0, days), 'day') : days < 30 ? say.format(-Math.round(days / 7), 'week') : days < 365 ? say.format(-Math.round(days / 30), 'month') : say.format(-Math.round(days / 365), 'year');
    return text.slice(0, 1).toUpperCase() + text.slice(1);
  }
  const about = (g: Game, store = false) => [store ? storeInfo[g.store].name : '', g.id === running ? t('playingNow') : when(g), time(g)].filter(Boolean).join(' · ');

  // The carousel has no end: the first game starts in the middle, with the next ones at its right and the last ones at its left, and
  // each time it stops, the covers farthest behind go to the other side. A few games are repeated until there are enough to go on swiping.
  const all = $derived(games.length < 2 ? games.map((g) => ({ g, key: g.id })) : Array.from({ length: Math.max(1, Math.ceil(26 / games.length)) }, (_, n) => games.map((g) => ({ g, key: `${n} ${g.id}` }))).flat());
  const half = $derived(Math.floor(all.length / 2));
  let start = $state(0);
  const round = $derived(all.map((_, i) => all[(((i - half + start) % all.length) + all.length) % all.length]));
  const order = $derived(games.map((g) => g.id).join('|'));
  let rail = $state<HTMLElement>(), at = $state(0), width = $state(0), height = $state(0);
  const widest = $derived(width * (width < 400 ? 0.56 : 0.4));
  const cover = $derived(Math.max(48, Math.min(height * (2 / 3), widest)));
  const step = $derived(cover * 0.86);
  /** Where each cover really is on the page, so a size still changing cannot leave another one in the middle. */
  const spot = (i: number) => { const x = rail?.querySelectorAll<HTMLElement>('.slot')[i]; return x && rail ? x.offsetLeft + x.offsetWidth / 2 - rail.clientWidth / 2 : 0; };
  const centre = (i: number, how: ScrollBehavior) => rail?.scrollTo({ left: spot(i), behavior: how });
  let placed = false, held = false, finger = false, rest = 0, sorted = '';
  $effect(() => {
    void order; void width; void step; void rail;
    // Only another list starts again: with another size the one in the middle stays there.
    const same = sorted === order, i = same ? untrack(() => at) : half; let id = 0, left = 20;
    sorted = order; placed = false; if (!same) { start = 0; at = half; } clearTimeout(rest);
    // While the page is still taking shape a place given at once may be lost: it is looked at for some frames more.
    const settle = () => {
      if (!placed) at = i;
      if (rail && width && Math.abs(rail.scrollLeft - spot(i)) > 2) centre(i, 'instant');
      if (--left > 0 && !held) id = requestAnimationFrame(settle); else { placed = true; if (i !== half) rest = window.setTimeout(turn, 160); }
    };
    held = false; id = requestAnimationFrame(settle);
    return () => { cancelAnimationFrame(id); clearTimeout(rest); };
  });
  function moved() {
    if (!rail || !placed) return;
    const one = spot(1) - spot(0) || 1;
    at = Math.max(0, Math.min(round.length - 1, Math.round((rail.scrollLeft - spot(0)) / one)));
    clearTimeout(rest); rest = window.setTimeout(turn, 160);
  }
  /** At rest: the one in the middle stays where it is seen, and there are as many covers at each side of it again. */
  function turn() {
    if (finger || !rail || all.length < 2 || at === half) return;
    if (Math.abs(rail.scrollLeft - spot(at)) > 2) { rest = window.setTimeout(turn, 160); return; }
    flushSync(() => { start = (start + at - half) % all.length; at = half; });
    centre(half, 'instant');
  }
  const lift = () => { finger = false; clearTimeout(rest); rest = window.setTimeout(turn, 160); };
  const hold = () => (held = placed = true);
  function touch(i: number) { if (i === at) onopen(round[i].g); else { hold(); centre(i, 'smooth'); } }

  // As many whole rows as fit, never one cut in half.
  let listH = $state(0);
  const row = $derived.by(() => { const n = Math.max(1, Math.floor((listH + 6) / 54)); return Math.min(100, (listH - 6 * (n - 1)) / n); });
</script>

{#if look === 'featured' && games[0]}
  {@const g = games[0]}
  <div class="back"><GameCover game={g} bare wide /></div>
  <div class="featured">
    <div class="first">
      <span class="muted">{g.id === running ? t('playingNow') : latest && lastPlayed(g) ? t('gmLast') : storeInfo[g.store].name}</span>
      <b class="name">{g.name}</b>
      <span class="muted">{[when(g), g.minutes ? t('gmTotal', { n: time(g) }) : ''].filter(Boolean).join(' · ')}</span>
      <button class="go" use:longPress={() => onhold(g)} onclick={() => onopen(g)}><PlayIcon size="1em" />{t('gmPlay')}</button>
    </div>
    {#if games.length > 1}<div class="rest">{#each games.slice(1) as x (x.id)}<button class="box" class:on={x.id === running} aria-label={x.name} title={x.name} use:longPress={() => onhold(x)} onclick={() => onopen(x)}><GameCover game={x} {mark} /></button>{/each}</div>{/if}
  </div>
{:else if look === 'carousel'}
  <div class="carousel">
    <div class="rail" role="group" bind:this={rail} bind:clientWidth={width} bind:clientHeight={height} onscroll={moved} onpointerdown={hold} ontouchstart={() => (finger = true)} ontouchend={lift} ontouchcancel={lift} style:max-height="{widest ? widest * 1.5 : 999}px" style:--w="{cover}px" style:--step="{step}px">
      {#each round as { g, key }, i (key)}
        <span class="slot" style:z-index={9 - Math.min(9, Math.abs(i - at))}><button class="box d{Math.min(3, Math.abs(i - at))}" class:on={g.id === running} aria-label={g.name} title={g.name} use:longPress={() => onhold(g)} onclick={() => touch(i)}><GameCover game={g} {mark} /></button></span>
      {/each}
    </div>
    {#if round[at]}<div class="said"><b>{round[at].g.name}</b><span class="muted">{about(round[at].g)}</span></div>{/if}
  </div>
{:else if look === 'list'}
  <div class="list" bind:clientHeight={listH} style:--row="{row}px">
    {#each games as g (g.id)}
      <button class="box row" class:on={g.id === running} title={g.name} use:longPress={() => onhold(g)} onclick={() => onopen(g)}>
        <span class="pic"><GameCover game={g} bare /></span>
        <span class="words"><b>{g.name}</b><small>{[mark ? storeInfo[g.store].name : '', g.id === running ? t('playingNow') : when(g)].filter(Boolean).join(' · ')}</small></span>
        <span class="hours">{time(g)}</span><span class="play"><PlayIcon size="1.1em" /></span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .muted { color: var(--muted); }
  .box.box { min-height: 0; padding: 0; border: 0; border-radius: calc(10px * var(--round)); overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; }
  .box.on { outline: 2px solid var(--accent); outline-offset: -2px; }

  /* Its picture fills the card; what is said of it goes over a darker side, or a darker foot when it is tall. */
  .back { position: absolute; z-index: 0; inset: 0; border-radius: inherit; overflow: hidden; }
  .back::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgb(8 6 14 / .92) 30%, rgb(8 6 14 / .35)), linear-gradient(transparent 40%, rgb(8 6 14 / .8)); }
  .featured { position: relative; z-index: 1; flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
  .first { min-height: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 3px; font-size: clamp(.75rem, 4cqmin, .95rem); text-shadow: 0 1px 3px rgb(0 0 0 / .6); }
  .name { max-width: 100%; font-size: clamp(1.1rem, 9cqmin, 2.1rem); font-weight: 650; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .go.go { flex: none; margin-top: 6px; min-height: 40px; display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: var(--pill); padding: 6px 20px; font: inherit; font-size: .95rem; font-weight: 600; background: var(--accent); color: var(--on-accent, var(--bg)); text-shadow: none; }
  .rest { flex: 0 1 clamp(3.4rem, 34cqh, 8rem); min-height: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .rest .box { flex: none; height: 100%; aspect-ratio: 2 / 3; }
  @container games (max-aspect-ratio: 1) {
    .back::after { background: linear-gradient(rgb(8 6 14 / .55), transparent 25%, rgb(8 6 14 / .75) 55%, rgb(8 6 14 / .95)); }
    .featured { justify-content: flex-end; gap: 14px; }
    .rest { flex-basis: 26cqh; }
  }
  /* Low: the rest beside it. */
  @container games (max-height: 13rem) and (min-aspect-ratio: 1) {
    .featured { flex-direction: row; align-items: stretch; }
    .first { flex: 0 1 52%; min-width: 0; justify-content: center; } .rest { flex: 1; min-width: 0; }
    .first > .muted:first-child { display: none; } .go.go { min-height: 32px; margin-top: 3px; padding: 3px 16px; font-size: .85rem; } .name { -webkit-line-clamp: 1; line-clamp: 1; }
  }

  .carousel { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 6px; }
  .rail { position: relative; flex: 1; min-height: 0; display: flex; align-items: center; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; scroll-snap-type: x mandatory; }
  .rail::before, .rail::after { content: ''; flex: 0 0 calc(50% - var(--step) / 2); }
  .slot { position: relative; flex: 0 0 var(--step); height: 100%; display: grid; place-items: center; scroll-snap-align: center; }
  .slot .box { width: var(--w); aspect-ratio: 2 / 3; margin: 0 calc((var(--step) - var(--w)) / 2); transform: scale(.62); opacity: .5; transition: transform .18s, opacity .18s; box-shadow: 0 4px 12px rgb(0 0 0 / .3); }
  .slot .d0 { transform: none; opacity: 1; outline: 2px solid var(--accent); outline-offset: -2px; }
  .slot .d1 { transform: scale(.82); opacity: .85; } .slot .d2 { transform: scale(.7); opacity: .65; }
  .said { --name: clamp(.95rem, 6cqmin, 1.4rem); flex: none; height: calc(var(--name) * 1.4); line-height: 1.3; display: flex; justify-content: center; align-items: baseline; gap: 8px; min-width: 0; white-space: nowrap; font-size: clamp(.75rem, 4cqmin, .95rem); }
  .said b { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-size: var(--name); font-weight: 650; }
  @container games (max-width: 20rem) { .said { height: calc(var(--name) * 1.3 + clamp(.75rem, 4cqmin, .95rem) * 1.4); flex-direction: column; align-items: center; gap: 0; } .said b { max-width: 100%; } }

  .list { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr)); grid-auto-rows: var(--row); align-content: start; gap: 6px 10px; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; }
  .row.row { display: flex; align-items: center; gap: 10px; padding: 5px 12px 5px 5px; text-align: left; }
  .pic { flex: none; height: min(100%, 2.9rem); aspect-ratio: 1; border-radius: calc(7px * var(--round)); overflow: hidden; }
  .words { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .words b, .words small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .words b { font-size: .95rem; font-weight: 600; } .words small { color: var(--muted); font-size: .78rem; }
  .hours { flex: none; color: var(--muted); font-size: .85rem; font-variant-numeric: tabular-nums; }
  .play { flex: none; display: grid; color: var(--accent); }
  @container games (max-width: 15rem) { .play, .hours { display: none; } }
</style>

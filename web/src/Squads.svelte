<script lang="ts">
  import Star from '@tabler/icons-svelte/icons/star';
  import type { T } from './i18n.ts';
  import Face from './Face.svelte';
  import { proxied } from './net.ts';
  import type { Match, Player, Squad } from './sports.ts';

  /** Everybody of both teams and, in the middle, whoever is touched: their picture and what they did. */
  interface Props { m: Match; home: Squad; away: Squad; t: T; start?: { p: Player; side: 'home' | 'away' } | null; /** With who each played: as a list with their numbers. */ rows?: boolean; /** Someone's picture, when it has to be asked for. */ photoOf?: (p: Player) => Promise<string> }
  let { m, home, away, t, start = null, rows = false, photoOf }: Props = $props();
  const did = (p: Player) => p.stats.reduce((n, s) => n + (parseFloat(s.value) || 0), 0);
  // svelte-ignore state_referenced_locally
  let chosen = $state.raw(start);
  const one = $derived.by(() => {
    const again = chosen && (chosen.side === 'home' ? home : away).players.find((p) => p.id === chosen!.p.id);
    if (again) return { p: again, side: chosen!.side };
    // Without having touched anyone, who did the most.
    const all = [...home.players.map((p) => ({ p, side: 'home' as const })), ...away.players.map((p) => ({ p, side: 'away' as const }))].filter((x) => x.p.stats.length);
    return rows ? null : all.sort((a, b) => did(b.p) - did(a.p))[0] ?? null;
  });
  let got = $state.raw<Record<string, string>>({});
  $effect(() => { const p = one?.p; if (p && photoOf && !p.photo && got[p.id] === undefined) void photoOf(p).then((x) => (got = { ...got, [p.id]: x })).catch(() => (got = { ...got, [p.id]: '' })); });
</script>

{#snippet team(side: 'home' | 'away', s: Squad)}
  <div class="team {side}">
    <div class="name"><b>{m[side]?.short}</b><small>{s.formation}</small></div>
    {#if rows}
      {#each s.players as p (p.id)}<button class="row" aria-pressed={one?.p === p} onclick={() => (chosen = one?.p === p ? null : { p, side })}>{#if p.hero?.image}<img src={proxied(p.hero.image)} alt="" loading="lazy" />{:else}<Face {p} color={m[side]?.color} size="28px" />{/if}<span class="who">{p.name}{#if p.hero}<small>{p.hero.name}</small>{/if}</span><span>{p.kda}</span><small>{p.gold}</small></button>{/each}
    {:else}
      {#each [true, false] as first (first)}
        {@const list = s.players.filter((p) => p.starter === first)}
        {#if list.length}{#if !first}<small class="subs">{t('spSubs')}</small>{/if}
          <div class="faces">{#each list as p (p.id)}<button aria-pressed={one?.p === p} onclick={() => (chosen = { p, side })}><Face {p} color={m[side]?.color} /><span>{p.short}</span></button>{/each}</div>{/if}
      {/each}
    {/if}
  </div>
{/snippet}

<div class="squads" class:alone={!one}>
  {@render team('home', home)}
  {#if one}
    <div class="one" aria-live="polite">
      <Face p={{ ...one.p, photo: one.p.photo || got[one.p.id] || '' }} color={m[one.side]?.color} size="clamp(3.6rem, 19vh, 7rem)" />
      <b>{one.p.name}</b><small>{[one.p.number, one.p.pos, one.p.hero?.name, m[one.side]?.short].filter(Boolean).join(' · ')}</small>
      {#if one.p.stats.length || one.p.kda}<div class="did">{#if one.p.kda}<span><b>{one.p.kda}</b>K/D/A</span>{/if}{#each one.p.stats as s (s.label)}<span><b>{s.value}</b>{s.label}</span>{/each}</div>{/if}
      {#if one.p.items?.length}<div class="items">{#each one.p.items as x, i (i)}<img src={proxied(x)} alt="" loading="lazy" />{/each}</div>{/if}
    </div>
  {/if}
  {@render team('away', away)}
</div>

<style>
  .squads { width: 100%; flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, .9fr) minmax(0, 1fr); gap: 10px; } .alone { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .team, .one { min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; border-radius: calc(14px * var(--round)); background: var(--glass, var(--card)); padding: 9px 11px; }
  .name { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 6px; } b { font-weight: 600; } small { color: var(--muted); font-size: .8rem; }
  .faces { display: grid; grid-template-columns: repeat(auto-fill, minmax(4.2rem, 1fr)); gap: 8px 4px; } .subs { display: block; margin: 10px 0 6px; }
  button { border: 0; background: none; color: inherit; font: inherit; touch-action: manipulation; }
  .faces button { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 4px 2px; border-radius: 10px; font-size: .76rem; } .faces span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 24%, transparent); }
  .row { width: 100%; min-height: 40px; display: grid; grid-template-columns: 28px minmax(0, 1fr) auto 3.2em; align-items: center; gap: 9px; padding: 3px 5px; border-radius: 9px; text-align: left; font-size: .92rem; } .row img { width: 28px; height: 28px; object-fit: cover; border-radius: 6px; } .row > small { text-align: right; }
  .who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.15; } .who small { display: block; font-size: .74rem; }
  .one { display: flex; flex-direction: column; align-items: center; justify-content: safe center; gap: 5px; text-align: center; } .one > b { font-size: 1.1rem; }
  .did { width: 100%; display: grid; grid-template-columns: repeat(auto-fit, minmax(3.7rem, 1fr)); gap: 7px 4px; margin-top: 6px; font-size: .76rem; color: var(--muted); } .did b { display: block; font-size: 1.02rem; color: var(--text); overflow-wrap: anywhere; }
  .items { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; margin-top: 4px; } .items img { width: 28px; height: 28px; object-fit: cover; border-radius: 5px; }
  @media (orientation: portrait) { .squads { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr); } .alone { grid-template-rows: minmax(0, 1fr); } .one { grid-area: 1 / 1 / 2 / 3; max-height: 34vh; justify-content: flex-start; }
    .row { grid-template-columns: 24px minmax(0, 1fr) auto; gap: 6px; font-size: .84rem; } .row > small { display: none; } .row img { width: 24px; height: 24px; } }
</style>

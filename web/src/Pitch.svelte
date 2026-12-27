<script lang="ts">
  import type { T } from './i18n.ts';
  import Face from './Face.svelte';
  import { linesOf, type Match, type Player, type Squad } from './sports.ts';

  /** Both teams on the pitch as they started, each on its half. A tap on someone tells what they did. */
  interface Props { m: Match; home: Squad; away: Squad; t: T; pick: (p: Player, side: 'home' | 'away') => void }
  let { m, home, away, t, pick }: Props = $props();
  const spots = $derived((['home', 'away'] as const).flatMap((side) => (linesOf(side === 'home' ? home : away) ?? []).flatMap((line, i, all) => line.map((p, k) => {
    const x = 6 + i * (38 / Math.max(1, all.length - 1)), y = (k + 1) * (100 / (line.length + 1));
    // Each looks at the other: the left of one is at the top, that of the other at the bottom.
    return { p, side, x: side === 'home' ? x : 100 - x, y: side === 'home' ? y : 100 - y };
  }))));
</script>

<div class="pitch" role="group" aria-label={t('sportsPane_lineups')}>
  <span class="half"></span><span class="ring"></span>
  {#each spots as { p, side, x, y } (side + p.id)}<button aria-label={p.name} style:left="{x}%" style:top="{y}%" onclick={() => pick(p, side)}><Face p={{ ...p, photo: '' }} color={m[side]?.color} size="var(--dot)" /></button>{/each}
</div>

<style>
  .pitch { --dot: clamp(18px, 5.4vh, 30px); position: relative; align-self: center; width: 100%; aspect-ratio: 1.4; max-height: 100%; border-radius: 12px; background: #1f4a35; overflow: hidden; }
  .half { position: absolute; left: 50%; top: 0; bottom: 0; border-left: 1px solid #5d8a73; } .ring { position: absolute; left: 50%; top: 50%; width: 22%; aspect-ratio: 1; border: 1px solid #5d8a73; border-radius: 50%; translate: -50% -50%; }
  button { position: absolute; translate: -50% -50%; padding: 5px; border: 0; background: none; touch-action: manipulation; } button :global(i) { box-shadow: 0 0 0 1.5px #ffffffb0; }
  @media (orientation: portrait) { .pitch { max-height: none; } }
</style>

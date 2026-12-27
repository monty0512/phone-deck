<script lang="ts">
  import { untrack } from 'svelte';
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import Badge from './Badge.svelte';
  import type { T } from './i18n.ts';
  import { hasGoals, line } from './matches.svelte.ts';
  import type { Match, Side } from './sports.ts';
  import { tap } from './signal.ts';
  import { textOn } from './theme.ts';
  import { whenOf } from './when.ts';

  /** The score of whoever is followed, at the top while they play. Several take turns, and a goal shows for a while. */
  interface Props { list: Match[]; now: number; lang: string; t: T; open: (m: Match) => void; /** Held: the whole of the sports. */ hold: () => void }
  let { list, now, lang, t, open, hold }: Props = $props();
  // A tap opens the match and holding it opens Sports, without the first one coming after.
  let timer: ReturnType<typeof setTimeout> | undefined, held = false;
  const down = () => { held = false; clearTimeout(timer); timer = setTimeout(() => { held = true; tap(); hold(); }, 500); };
  const up = () => clearTimeout(timer);
  let goal = $state<{ id: string; by: string; until: number } | null>(null);
  const seen = new Map<string, [number, number]>();
  $effect(() => {
    for (const m of list) {
      const is: [number, number] = [Number(m.home!.score) || 0, Number(m.away!.score) || 0], was = seen.get(m.id);
      seen.set(m.id, is);
      if (was && hasGoals(m.league) && is[0] + is[1] > was[0] + was[1]) { const by = is[0] > was[0] ? m.home! : m.away!; untrack(() => { goal = { id: m.id, by: by.color, until: Date.now() + 7000 }; }); }
    }
  });
  const scorer = $derived(goal && now < goal.until ? list.find((m) => m.id === goal!.id) : undefined);
  const m = $derived(scorer ?? list[Math.floor(now / 8000) % list.length]);
  const tint = $derived(scorer && goal?.by ? goal.by : '');
</script>

{#snippet crest(s: Side)}<Badge name={s.name} logo={s.logo} color={s.color} size="1.35em" />{/snippet}
<button class="score" class:goal={!!scorer} style:background={tint || undefined} style:color={tint ? textOn(tint) : undefined} aria-label="{scorer ? `${t('spGoal')} ` : ''}{line(m)}" onpointerdown={down} onpointerup={up} onpointercancel={up} onpointerleave={up} oncontextmenu={(e) => e.preventDefault()} onclick={() => { if (!held) open(m); held = false; }}>
  {#if scorer}<Ball size="1.15em" /><span class="word">{t('spGoal')}</span>{/if}
  {@render crest(m.home!)}<b>{m.home!.score} – {m.away!.score}</b>{@render crest(m.away!)}
  {#if !scorer}<span class="min">{whenOf(m, now, lang, t)}</span>{/if}
  {#if list.length > 1 && !scorer}<span class="turns" aria-hidden="true">{#each list.slice(0, 5) as x (x.id)}<i class:on={x === m}></i>{/each}</span>{/if}
</button>

<style>
  .score { position: relative; flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; min-height: 30px; margin: -4px 0 -4px 6px; padding: 3px 11px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-size: .85rem; white-space: nowrap; transition: background .3s; }
  .score::before { content: ''; position: absolute; inset: -7px 0; }
  .score.goal { background: var(--accent); color: var(--on-accent); }
  .score > :global(svg) { flex: none; }
  /* Over the colour of its own team a crest would be lost. */
  .goal > :global(img), .goal > :global(i) { box-shadow: 0 0 0 1.5px currentColor; border-radius: 50%; }
  b { font-weight: 600; font-variant-numeric: tabular-nums; }
  .word { font-weight: 600; }
  .min { min-width: 0; max-width: 7em; overflow: hidden; text-overflow: ellipsis; color: var(--danger); font-size: .92em; }
  @media (max-width: 360px) { .score { padding: 3px 5px; gap: 3px; font-size: .8rem; } }
  .turns { flex: none; display: flex; gap: 3px; } .turns i { width: 4px; height: 4px; border-radius: 50%; background: currentColor; opacity: .35; } .turns i.on { opacity: 1; }
  /* Upright: the crests and the score. */
  @media (max-width: 480px) { .score { flex: none; margin-left: 0; padding: 3px 8px; gap: 4px; } .min, .turns, .word { display: none; } }
</style>

<script lang="ts">
  import Ball from '@tabler/icons-svelte/icons/ball-football';
  import type { Match } from './sports.ts';

  /** The match from its start to now, with each goal and red card where it happened: one side over the line, the other under it. */
  interface Props { m: Match; big?: boolean }
  let { m, big = false }: Props = $props();
  const minute = (x: string) => { const [a, b] = x.split('+').map((n) => parseInt(n, 10)); return (a || 0) + (b || 0); };
  const end = $derived(Math.max(90, ...m.plays.map((p) => minute(p.minute))));
  const at = $derived(m.state === 'in' ? Math.min(end, /\d/.test(m.detail) ? minute(m.detail) : end) : end);
</script>

<div class="time" class:big>
  <span class="line"><i style:width="{(at / end) * 100}%"></i></span>
  {#each m.plays as p, i (i)}
    <span class="mark {p.side}" style:left="{Math.min(97, Math.max(3, (minute(p.minute) / end) * 100))}%" title="{p.who} {p.minute}">{#if p.kind === 'red'}<i class="red"></i>{:else}<Ball size="1em" />{/if}{#if big}<small>{p.minute}</small>{/if}</span>
  {/each}
</div>
{#if big}<div class="who">{#each ['home', 'away'] as s (s)}<span>{#each m.plays.filter((p) => p.side === s) as p, i (i)}<span class:sent={p.kind === 'red'}>{p.who} {p.minute}</span>{/each}</span>{/each}</div>{/if}

<style>
  .time { position: relative; width: min(100%, 30rem); height: 34px; font-size: .9rem; }
  .line { position: absolute; left: 0; right: 0; top: 50%; height: 3px; margin-top: -1.5px; border-radius: 2px; background: color-mix(in srgb, var(--text) 16%, transparent); }
  .line i { display: block; height: 100%; border-radius: 2px; background: var(--accent); }
  .mark { position: absolute; translate: -50% 0; display: flex; flex-direction: column; align-items: center; line-height: 1; }
  .mark.home, .mark:not(.away) { bottom: calc(50% + 2px); } .mark.away { bottom: auto; top: calc(50% + 2px); flex-direction: column-reverse; }
  .red { width: .6em; height: .85em; border-radius: 2px; background: var(--danger); }
  .big.time { height: 74px; width: min(100%, 44rem); font-size: 1.15rem; } small { font-size: .72rem; color: var(--muted); }
  .who { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; width: min(100%, 44rem); font-size: .92rem; color: var(--muted); }
  .who > span { display: flex; flex-wrap: wrap; gap: 2px 12px; } .who > span:first-child { justify-content: flex-end; }
  .sent { color: var(--danger); }
</style>

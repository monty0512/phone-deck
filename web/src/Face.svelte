<script lang="ts">
  import { proxied } from './net.ts';
  import { initials } from './teams.ts';
  import type { Player } from './sports.ts';

  /** Who plays, by their picture; without one, their number or their letters over the colour of the team. */
  interface Props { p: Pick<Player, 'name' | 'photo' | 'number'>; color?: string; size?: string }
  let { p, color = '', size = '2.4em' }: Props = $props();
  let broken = $state('');
</script>

{#if p.photo && broken !== p.photo}<img src={proxied(p.photo)} alt="" loading="lazy" style:width={size} style:height={size} style:background={color || undefined} onerror={() => (broken = p.photo)} />
{:else}<i style:width={size} style:height={size} style:background={color || undefined}><span style:font-size="calc({size} * .4)">{p.number || initials(p.name)}</span></i>{/if}

<style>
  img, i { flex: none; border-radius: 50%; background: #48484a; } img { display: block; object-fit: cover; object-position: top; }
  i { display: grid; place-items: center; font-style: normal; font-weight: 600; line-height: 1; color: #fff; text-shadow: 0 0 2px #000, 0 0 2px #000; }
</style>

<script lang="ts">
  import { siteOf } from './crests.ts';
  import { proxied } from './net.ts';
  import { crestAt } from './sites.svelte.ts';
  import { initials } from './teams.ts';

  /** A crest, a flag or a face; without a picture, the first letters over its colour. */
  interface Props { name: string; logo?: string; color?: string; size?: string; round?: boolean }
  let { name, logo = '', color = '', size = '1.3em', round = false }: Props = $props();
  let broken = $state('');
  /** A team known only by its site shows the icon of that site. */
  const site = $derived(siteOf(logo)), src = $derived(site ? crestAt(site) ?? '' : logo && proxied(logo));
</script>

{#if src && broken !== logo}<img class:round {src} alt="" loading="lazy" style:width={size} style:height={size} onerror={() => (broken = logo)} />
{:else}<i class="round" style:width={size} style:height={size} style:background={color || undefined} class:own={!!color}><span style:font-size="calc({size} * .42)">{initials(name)}</span></i>{/if}

<style>
  img { object-fit: contain; flex: none; display: block; }
  img.round { object-fit: cover; object-position: top; border-radius: 50%; background: color-mix(in srgb, var(--text) 12%, transparent); }
  i { flex: none; display: grid; place-items: center; border-radius: 50%; font-style: normal; font-weight: 600; line-height: 1; background: color-mix(in srgb, var(--text) 14%, transparent); color: var(--text); }
  i.own { color: #fff; text-shadow: 0 0 2px #000; }
</style>

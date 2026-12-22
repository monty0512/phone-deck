<script lang="ts">
  import type Bolt from '@tabler/icons-svelte/icons/bolt';
  import { tap } from './signal.ts';
  import { colorFor, glyphOn, gradient, iconBackground } from './tiles.ts';

  /** One icon of a phone's home screen: a rounded square with the name under it. */
  interface Props {
    name: string; id: string; image?: string; icon?: typeof Bolt; color?: string;
    busy?: boolean; armed?: boolean; live?: boolean; sort?: string; onclick: () => void;
  }
  let { name, id, image: picture = '', icon: Icon, color, busy = false, armed = false, live = false, sort, onclick }: Props = $props();

  // An app without an icon of its own shows its first letter.
  let missing = $state('');
  const image = $derived(picture === missing ? '' : picture);
  let look = $state<{ full: boolean; bg: string } | null>(null);
  // A colour someone chose always wins; an app icon otherwise picks its own background.
  const background = $derived(color ? (color === 'white' ? '#fff' : gradient(color)) : image ? (look?.bg ?? 'transparent') : gradient(colorFor(id)));
  const ink = $derived(glyphOn(color ?? (image ? 'black' : colorFor(id))));
</script>

<button class="tile" data-sort={sort} class:busy class:armed class:live onclick={() => { tap(); onclick(); }}>
  <span class="square" class:full={look?.full && !color} style:background={background} style:color={ink}>
    {#if image}<img src={image} alt="" onload={(e) => (look = iconBackground(e.currentTarget as HTMLImageElement))} onerror={() => (missing = picture)} />{:else if picture}<b class="letter">{[...name.trim()][0]?.toUpperCase() ?? ''}</b>{:else if Icon}<Icon />{/if}
  </span>
  <span class="name">{name}</span>
</button>

<style>
  .tile { background: none; border: 0; padding: 2px 0; min-width: 0; max-width: 100%; min-height: 0 !important; display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--text);
    touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .square { width: var(--tile, 3.7rem); aspect-ratio: 1; border-radius: 23%; display: grid; place-items: center; overflow: hidden; position: relative;
    box-shadow: 0 2px 8px rgb(0 0 0 / .35); transition: transform .14s ease, filter .14s ease; }
  /* The soft shine of a phone icon. */
  .square::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 .5px rgb(255 255 255 / .16);
    background: linear-gradient(180deg, rgb(255 255 255 / .12), transparent 45%); pointer-events: none; }
  .square :global(svg) { width: 52%; height: 52%; stroke-width: 1.8; }
  img { width: 74%; height: 74%; object-fit: contain; }
  /* An icon that brings its own square: a little smaller, on its own colour, so its picture keeps the margin the others have. */
  .full img { width: 84%; height: 84%; object-fit: contain; border-radius: 20%; }
  .letter { font-size: calc(var(--tile, 3.7rem) * .46); font-weight: 600; line-height: 1; }
  .name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--name, .78rem); font-weight: 500; }
  .tile:active .square { transform: scale(.88); filter: brightness(1.15); }
  .busy .square { filter: brightness(.7); }
  .armed .square { outline: 2.5px solid var(--warn); outline-offset: 2px; }
  .armed .name { color: var(--warn); }
  .live .square { outline: 2.5px solid var(--danger); outline-offset: 2px; }
</style>

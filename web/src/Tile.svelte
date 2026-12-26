<script lang="ts" module>
  type Look = { full: boolean; bg: string };
  const looks = new Map<string, Look>();
</script>

<script lang="ts">
  import type Bolt from '@tabler/icons-svelte/icons/bolt';
  import { logoOf, plates } from './sites.svelte.ts';
  import { tap } from './signal.ts';
  import { colorFor, glyphOn, gradient, iconBackground } from './tiles.ts';

  /** One icon of a phone's home screen: a rounded square with the name under it. */
  interface Props {
    name: string; id: string; image?: string; /** The web page whose logo it shows. */ site?: string; icon?: typeof Bolt; color?: string;
    busy?: boolean; armed?: boolean; /** In a list to choose from. */ pressed?: boolean; live?: boolean; sort?: string; onclick: () => void;
  }
  let { name, id, image: own = '', site = '', icon: Icon, color: chosen, busy = false, armed = false, live = false, pressed, sort, onclick }: Props = $props();

  // An app without an icon of its own shows its first letter.
  let missing = $state('');
  const logo = $derived(site ? logoOf(site) : null);
  // A page without a logo that can be used shows its letter; a logo keeps its own colours.
  const picture = $derived(own || logo || (logo === '' && !chosen ? 'none' : ''));
  const color = $derived(logo && !own ? undefined : chosen);
  const image = $derived(picture === missing || picture === 'none' ? '' : picture);
  // Known from before, so it is painted once and not first without its background.
  let read = $state<{ of: string; look: Look } | null>(null);
  /** One that was there before anyone listened is read too, and one that never comes is asked for again. */
  function seen(node: HTMLImageElement) {
    let again = 0;
    const look = () => {
      if (!node.classList.contains('unread')) return;
      if (node.complete && node.naturalWidth) node.dispatchEvent(new Event('load'));
      else if (!node.complete && again++ < 2) { node.src = node.src; timer = setTimeout(look, 4000); }
    };
    let timer = setTimeout(look, 1200);
    return { destroy: () => clearTimeout(timer) };
  }
  const look = $derived(read?.of === image ? read.look : (looks.get(image) ?? null));
  // A colour someone chose always wins; an app icon otherwise picks its own background.
  const background = $derived(color ? (color === 'white' ? '#fff' : gradient(color)) : image ? (plates[own ? '' : site] ?? look?.bg ?? 'transparent') : gradient(colorFor(id)));
  const ink = $derived(glyphOn(color ?? (image ? 'black' : colorFor(id))));
</script>

<button class="tile" data-sort={sort} aria-pressed={pressed} class:busy class:armed class:live onclick={() => { tap(); onclick(); }}>
  <span class="square" class:full={look?.full && !color} style:background={background} style:color={ink}>
    {#if image}<img src={image} alt="" use:seen class:unread={!look} onload={(e) => { const l = looks.get(image) ?? iconBackground(e.currentTarget as HTMLImageElement); looks.set(image, l); read = { of: image, look: l }; }} onerror={() => (missing = picture)} />{:else if picture}<b class="letter">{[...name.trim()][0]?.toUpperCase() ?? ''}</b>{:else if Icon}<Icon />{/if}
  </span>
  <span class="name">{name}</span>
</button>

<style>
  .tile { background: none; border: 0; padding: 2px 0; min-width: 0; max-width: 100%; min-height: 0 !important; display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--text);
    touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .square { width: var(--tile, 3.7rem); aspect-ratio: 1; border-radius: var(--icon); display: grid; place-items: center; overflow: hidden; position: relative;
    box-shadow: 0 2px 8px rgb(0 0 0 / .35); transition: transform .14s ease, filter .14s ease; }
  /* The soft shine of a phone icon. */
  .square::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 .5px rgb(255 255 255 / .16);
    background: linear-gradient(180deg, rgb(255 255 255 / .12), transparent 45%); pointer-events: none; }
  .square :global(svg) { width: 52%; height: 52%; stroke-width: 1.8; }
  img { width: 74%; height: 74%; object-fit: contain; }
  .unread { visibility: hidden; }
  /* An icon that brings its own square: a little smaller, on its own colour, so its picture keeps the margin the others have. */
  .full img { width: 84%; height: 84%; object-fit: contain; border-radius: var(--icon); }
  .letter { font-size: calc(var(--tile, 3.7rem) * .46); font-weight: 600; line-height: 1; }
  .name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--name, .78rem); font-weight: 500; }
  .tile.tile[aria-pressed] { outline: 0; box-shadow: none; }
  .tile:active .square { transform: scale(.88); filter: brightness(1.15); }
  .busy .square { filter: brightness(.7); }
  .armed .square { outline: 2.5px solid var(--warn); outline-offset: 2px; }
  .armed .name { color: var(--warn); }
  .live .square { outline: 2.5px solid var(--danger); outline-offset: 2px; }
</style>

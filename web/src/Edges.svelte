<script lang="ts">
  /** The sides of the chosen widget that are being pulled light up, whole; at rest there is only its thin outline. `--u` is how much a pixel is where it is drawn small. */
  let { way = '' }: { /** 'n', 's', 'w', 'e' or two of them. */ way?: string } = $props();
</script>

<span class="edges" aria-hidden="true">{#each ['n', 's', 'w', 'e'] as side (side)}<i class="edge {side}" class:lit={way.includes(side)}></i>{/each}</span>

<style>
  .edges { position: absolute; z-index: 2; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
  .edge { --thick: calc(6 * var(--u, 1px)); position: absolute; background: var(--accent); opacity: 0; transition: opacity .12s; }
  .lit { opacity: 1; }
  .n, .s { left: 0; right: 0; height: var(--thick); } .w, .e { top: 0; bottom: 0; width: var(--thick); }
  .n { top: 0; } .s { bottom: 0; } .w { left: 0; } .e { right: 0; }
</style>

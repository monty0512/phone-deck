<script lang="ts">
  import { cellSizes, cellsFor, type CellSize } from './cells.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';
  import { screen } from './screen.svelte.ts';
  import { tap } from './signal.ts';

  /** How this screen is divided: worked out from its own size, and three sizes of cell to choose from. */
  interface Props { t: T; onclose: () => void }
  let { t, onclose }: Props = $props();
  let picked = $state<CellSize>(screen.size);
  const names = { large: 'cellsLarge', normal: 'cellsNormal', small: 'cellsSmall' } as const;
  /** The columns and rows as it is held now. */
  const grid = (size: CellSize) => { const c = cellsFor(screen.long, screen.short, size, screen.text); return screen.upright ? [c[2], c[3]] : [c[0], c[1]]; };
  /** Only those that are different on this screen, as it is held. */
  const choices = $derived(cellSizes.filter((s) => s === 'normal' || s === picked || grid(s).join() !== grid('normal').join()));
  const ratio = devicePixelRatio || 1;
  const pixels = $derived((screen.upright ? [screen.short, screen.long] : [screen.long, screen.short]).map((v) => Math.round(v * ratio)).join(' × '));
  function done() { screen.choose(picked); onclose(); }
</script>

<Popup wide title={t('screenYours')} closeLabel={t('close')} {onclose}>
  <p>{t('screenMeasured', { size: pixels })}</p>
  <div class="sizes" class:upright={screen.upright} role="radiogroup" aria-label={t('cellsSize')}>
    {#each choices as size (size)}
      {@const [cols, rows] = grid(size)}
      <button role="radio" aria-checked={picked === size} onclick={() => { picked = size; tap(); }}>
        <span class="cells" aria-hidden="true" style:aspect-ratio={screen.upright ? screen.short / screen.long : screen.long / screen.short} style:grid-template="repeat({rows}, minmax(0, 1fr)) / repeat({cols}, minmax(0, 1fr))">{#each Array(cols * rows) as _, i (i)}<i></i>{/each}</span>
        <b>{t(names[size])}</b><small>{cols} × {rows}</small>
      </button>
    {/each}
  </div>
  {#snippet foot()}<small class="note">{t('screenLater')}</small><button class="go" onclick={done}>{t('done')}</button>{/snippet}
</Popup>

<style>
  p { margin: 0; color: var(--muted); font-size: .92rem; }
  .sizes { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
  .sizes button { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px; border: 2px solid var(--line); border-radius: calc(16px * var(--round)); background: none; color: var(--text); font: inherit; }
  .sizes button[aria-checked='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .cells { width: 100%; display: grid; gap: 2px; margin-bottom: 4px; }
  .upright .cells { width: min(100%, 6.5rem); }
  i { border-radius: 2px; background: color-mix(in srgb, var(--text) 22%, transparent); }
  [aria-checked='true'] i { background: color-mix(in srgb, var(--accent) 75%, transparent); }
  small { color: var(--muted); font-size: .88rem; }
  @media (max-width: 34rem) { .sizes { gap: 6px; } .sizes button { padding: 8px 4px; } .sizes b { font-size: .86rem; } }
  .note { flex: 1 1 12rem; }
  .go { min-height: 44px; margin-left: auto; padding: 6px 26px; border: 0; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; }
</style>

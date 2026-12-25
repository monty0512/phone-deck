<script lang="ts">
  import { untrack } from 'svelte';
  import { tap } from './signal.ts';

  /** One column of numbers that turns under the finger, like those of a phone's clock. */
  interface Props { options: string[]; value: number; label: string; unit?: string; onpick: (i: number) => void }
  let { options, value, label, unit = '', onpick }: Props = $props();
  const high = 40;
  let root = $state<HTMLElement>(), at = $state(untrack(() => value)), quiet = false, rest: ReturnType<typeof setTimeout>;
  // Moved from outside it follows; moved by the finger it already is there.
  $effect(() => { const v = value; if (root && v !== untrack(() => at) || root && Math.round(root.scrollTop / high) !== v) { quiet = true; at = v; root!.scrollTop = v * high; } });
  function turned() {
    const i = Math.max(0, Math.min(options.length - 1, Math.round(root!.scrollTop / high)));
    if (i !== at) { at = i; if (!quiet) tap(); }
    clearTimeout(rest);
    rest = setTimeout(() => { if (!quiet && i !== value) onpick(i); quiet = false; }, 90);
  }
  function go(i: number) { if (i < 0 || i >= options.length) return; root!.scrollTo({ top: i * high, behavior: 'smooth' }); }
  function key(e: KeyboardEvent) { const by = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key]; if (by) { e.preventDefault(); const i = Math.max(0, Math.min(options.length - 1, value + by)); onpick(i); } }
</script>

<div class="wheel">
  <div class="turn" bind:this={root} role="slider" tabindex="0" aria-label={label} aria-valuemin="0" aria-valuemax={options.length - 1} aria-valuenow={value} aria-valuetext={options[value]} onscroll={turned} onkeydown={key}>
    {#each options as o, i (i)}<span class:on={i === at} role="presentation" onclick={() => go(i)}>{o}</span>{/each}
  </div>
  {#if unit}<small>{unit}</small>{/if}
</div>

<style>
  .wheel { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .turn { height: 120px; width: 3.4rem; overflow-y: auto; scroll-snap-type: y mandatory; scrollbar-width: none; overscroll-behavior: contain; outline: 0; border-radius: 10px;
    mask-image: linear-gradient(transparent, #000 34%, #000 66%, transparent); -webkit-mask-image: linear-gradient(transparent, #000 34%, #000 66%, transparent); }
  .turn::-webkit-scrollbar { display: none; }
  .turn:focus-visible { box-shadow: 0 0 0 2px #ff9f0a; }
  .turn::before, .turn::after { content: ''; display: block; height: 40px; }
  span { height: 40px; display: grid; place-items: center; scroll-snap-align: center; font-size: 1.45rem; font-weight: 300; color: #8e8e93; font-variant-numeric: tabular-nums; cursor: pointer; user-select: none; -webkit-user-select: none; }
  .on { color: #fff; font-size: 1.7rem; }
  small { color: #8e8e93; font-size: .95rem; }
</style>

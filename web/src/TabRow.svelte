<script lang="ts" generics="K extends string">
  import type Pages from '@tabler/icons-svelte/icons/tags';
  /** The parts of a window, side by side; with no room for all they slide. */
  interface Props { tabs: readonly (readonly [K, string])[]; at: K; label: string; pick: (id: K) => void; /** With one for each they share the whole width, and where they do not fit only the chosen one says its name. */ icons?: Partial<Record<string, typeof Pages>> }
  let { tabs, at, label, pick, icons }: Props = $props();
  let wide = $state(0);
  const brief = $derived(!!icons && wide > 0 && wide < tabs.length * (Math.max(...tabs.map(([, w]) => w.length)) * 8.6 + 52));
  let row = $state<HTMLElement>();
  // The chosen one is always whole in sight.
  $effect(() => { const e = at && row?.querySelector<HTMLElement>('[aria-selected="true"]'); if (e && row) row.scrollLeft = e.offsetLeft - row.offsetLeft - (row.clientWidth - e.offsetWidth) / 2; });
</script>

<div class="tabrow" class:even={icons} class:brief bind:clientWidth={wide} bind:this={row} role="tablist" aria-label={label}>{#each tabs as [id, word] (id)}<button type="button" role="tab" data-tab={id} aria-selected={at === id} aria-label={brief && at !== id ? word : undefined} title={brief ? word : undefined} onclick={() => pick(id)}>{#if icons?.[id]}{@const Icon = icons[id]!}<Icon size="1.2em" />{/if}{#if !brief || at === id}<span>{word}</span>{/if}</button>{/each}</div>

<style>
  .tabrow { flex: none; display: flex; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  button { flex: none; min-height: 40px; padding: 5px 15px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; font-size: .92rem; white-space: nowrap; }
  button[aria-selected='true'] { background: color-mix(in srgb, var(--accent) 28%, transparent); color: var(--accent); font-weight: 600; }
  .even { gap: 3px; padding: 4px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); }
  .even button { flex: 1 1 0; min-width: 0; min-height: 40px; display: flex; align-items: center; justify-content: center; gap: 7px; padding: 4px 8px; background: none; }
  .even span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .even button > :global(svg) { flex: none; }
  .brief button[aria-selected='true'] { flex: 1 0 auto; padding: 4px 16px; }
  .even button[aria-selected='true'] { background: var(--accent); color: var(--on-accent); }
  button:not(:focus-visible) { outline: 0; }
</style>

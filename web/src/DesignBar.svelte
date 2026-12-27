<script lang="ts" module>
  import type { All } from './systems.ts';
  export interface Card { id: string; name: string; Icon: typeof All; /** Whose design it shows, when it has none of its own. */ like: string; own: boolean; here?: boolean; /** Of a PC: whether it is connected, or when it last was. */ when?: string }
</script>

<script lang="ts">
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import { tick } from 'svelte';
  import type { T } from './i18n.ts';
  import { sideways } from './sideways.ts';

  /** Every design in sight: that of each computer this phone knows, or of each device of this PC. The one being changed is marked. */
  let { cards, at, t, pick, rename }: { cards: Card[]; at: string; t: T; pick: (id: string) => void; /** Its name can be changed right there. */ rename?: (id: string, name: string) => void } = $props();
  let naming = $state(''), name = $state(''), field = $state<HTMLInputElement>();
  async function ask(c: Card) { naming = c.id; name = c.name; await tick(); field?.focus(); field?.select(); }
  function named(e: Event) { e.preventDefault(); const id = naming; naming = ''; if (cards.find((c) => c.id === id)?.name !== name.trim()) rename!(id, name.trim()); }
</script>

<div class="designs" role="group" aria-label={t('dbTitle')} use:sideways={at}>
  {#each cards as c (c.id)}
    {#if naming && naming === c.id}
      <form class="one naming" onsubmit={named}>
        <c.Icon size="1.35em" />
        <input bind:this={field} bind:value={name} maxlength="24" autocomplete="off" aria-label={t('name')} onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); naming = ''; } }} />
        <button type="button" onclick={() => (naming = '')}>{t('cancel')}</button><button class="go">{t('save')}</button>
      </form>
    {:else}
      <div class="one" class:on={c.id === at}>
        <button class="main" data-design={c.id || 'all'} aria-pressed={c.id === at} onclick={() => pick(c.id)}>
          <c.Icon size="1.35em" />
          <span><b>{c.name}</b><small>{#if c.id === at}<em>{t('dbEditing')}</em>{/if}{#if c.here}<i></i>{/if}{#if c.when}{c.when}{:else if c.id !== at}{#if !c.id}{t('dbGeneral')}{:else if c.own}{t('dbOwn')}{:else}{t('dbLike', { name: c.like })}{/if}{/if}</small></span>
        </button>
        {#if rename}<button class="pen" data-rename={c.id} aria-label="{t('sizeRename')}: {c.name}" title={t('sizeRename')} onclick={() => ask(c)}><Pencil size="1.2em" /></button>{/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .designs { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .one { flex: 1 1 0; min-width: 13rem; max-width: 32rem; box-sizing: border-box; display: flex; align-items: center; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--card); color: var(--text); }
  button { border: 0; background: none; color: var(--text); font: inherit; }
  .main { flex: 1; min-width: 0; min-height: 56px; display: flex; align-items: center; gap: 10px; padding: 8px 12px; text-align: left; }
  .main.main, .pen.pen { border: 0; background: none; box-shadow: none; }
  /* The whole card is marked already. */
  .main.main:not(:focus-visible) { outline: 0; } .main:focus-visible, .pen:focus-visible { outline-offset: -3px; }
  .main > :global(svg), .naming > :global(svg) { flex: none; color: var(--muted); }
  .pen { flex: none; width: 46px; align-self: stretch; padding: 0; display: grid; place-items: center; color: var(--muted); }
  .pen:hover, .on .pen { color: var(--text); }
  span { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
  b { max-width: 100%; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { max-width: 100%; display: flex; align-items: center; gap: 6px; color: var(--muted); font-size: .8rem; overflow: hidden; white-space: nowrap; }
  .on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: color-mix(in srgb, var(--accent) 16%, var(--card)); }
  .on .main > :global(svg) { color: var(--accent); }
  em { padding: 0 8px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-style: normal; font-weight: 600; }
  i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--ok); }
  .naming { flex: 2 0 min(24rem, 100%); gap: 8px; padding: 7px 8px 7px 12px; border-color: var(--accent); }
  .naming input { flex: 1; min-width: 0; min-height: 40px; box-sizing: border-box; border: 1px solid var(--line); border-radius: var(--pill); padding: 4px 14px; background: none; color: var(--text); font: inherit; }
  .naming button { flex: none; min-height: 40px; border-radius: var(--pill); padding: 4px 14px; background: color-mix(in srgb, var(--text) 10%, transparent); font-weight: 600; }
  .naming .go { background: var(--accent); color: var(--on-accent); }
</style>

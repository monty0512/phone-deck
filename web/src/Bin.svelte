<script lang="ts">
  import Trash from '@tabler/icons-svelte/icons/trash';
  import type { BinState } from './bin.svelte.ts';

  let { bin }: { bin: BinState } = $props();
</script>

<div class="bin" class:mid={bin.whole} class:on={bin.on} class:near={bin.near} aria-hidden="true"><Trash size="1.5rem" /></div>
<div class="say" class:mid={bin.whole} class:on={bin.near} aria-hidden="true">{document.documentElement.lang === 'en' ? 'Let go to delete' : 'Suelta para borrar'}</div>
<div class="undo" class:on={bin.undo} role="status">{#if bin.undo}<span>{bin.undo.text}</span><button onclick={bin.undo.back}>{bin.undo.label}</button>{/if}</div>

<style>
  .bin { position: fixed; z-index: 61; left: 50%; bottom: calc(9px + env(safe-area-inset-bottom)); width: 46px; height: 46px; margin-left: -23px; display: grid; place-items: center; border-radius: 50%; box-sizing: border-box;
    background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--danger); color: var(--danger); box-shadow: 0 6px 20px rgb(0 0 0 / .4); pointer-events: none;
    opacity: 0; transform: translateY(70px); transition: transform .18s ease-out, opacity .18s; }
  .bin.on { opacity: 1; transform: none; }
  .bin.near { transform: translateY(-8px) scale(1.45); background: var(--danger); color: #fff; }
  /* For a section: away from the foot, where it is dragged along. */
  .bin.mid { bottom: auto; top: calc(42% - 23px); transform: scale(.4); }
  .bin.mid.on { transform: none; }
  .bin.mid.near { transform: scale(1.45); }
  .say { position: fixed; z-index: 61; left: 50%; bottom: calc(82px + env(safe-area-inset-bottom)); transform: translateX(-50%); padding: 6px 16px; border-radius: var(--pill); background: var(--danger); color: #fff; font-size: .9rem; font-weight: 600; white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity .15s; }
  .say.mid { bottom: auto; top: calc(42% - 84px); }
  .say.on { opacity: 1; }
  .undo { position: fixed; z-index: 71; left: 50%; bottom: calc(14px + env(safe-area-inset-bottom)); transform: translateX(-50%); display: none; align-items: center; gap: 14px; max-width: calc(100vw - 28px); box-sizing: border-box; padding: 5px 6px 5px 18px;
    border-radius: var(--pill); background: var(--text); color: var(--bg); box-shadow: 0 8px 24px rgb(0 0 0 / .4); font-size: .95rem; }
  .undo.on { display: flex; }
  .undo span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .undo button { flex: none; min-height: 40px; padding: 6px 18px; border: 0; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; }
  @media (prefers-reduced-motion: reduce) { .bin { transition: none; } }
</style>

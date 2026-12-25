<script lang="ts">
  import type { Snippet } from 'svelte';
  import Back from '@tabler/icons-svelte/icons/arrow-left';
  import Close from './Close.svelte';
  import { Leaving } from './leaving.svelte.ts';
  import type { T } from './i18n.ts';

  /** A window over the panel: dims the rest, closes with its X, the back of the screen, a tap outside or Escape. */
  interface Props { title: string; closeLabel: string; wide?: boolean; /** For a whole section of the settings. */ huge?: boolean; /** As tall as it may be, so it does not change with what it shows. */ tall?: boolean; /** A tap outside does not close it. */ firm?: boolean; /** With changes not saved: it asks before closing, with these words. */ dirty?: boolean; t?: T; onclose: () => void; /** One step back inside the window: an arrow takes the place of the X. */ onback?: () => void;
    children: Snippet; tools?: Snippet; /** In place of the title. */ lead?: Snippet; /** Stays in sight under what slides. */ foot?: Snippet; /** A picture that fills the window, under everything. */ behind?: Snippet }
  let { title, closeLabel, wide = false, huge = false, tall = false, firm = false, dirty = false, t, onclose, onback, children, tools, lead, foot, behind }: Props = $props();
  const leaving = new Leaving(() => !onback && dirty && !!t, () => (onback ?? onclose)());

  /** Moves the window to the page itself, so no widget's own clipping or movement can hold it. */
  let place = $state<HTMLElement>();
  function portal(node: HTMLElement) {
    document.body.append(node);
    // Nothing behind it moves while it is open: Android 11 blinks when a movement ends, like that of the button that opened it.
    document.documentElement.classList.add('covered');
    return { destroy: () => { node.remove(); if (!document.querySelector('body > .back')) document.documentElement.classList.remove('covered'); } };
  }
  /** With one window over another, Escape and Back are for the one on top. */
  const onTop = () => !!place && [...document.querySelectorAll('body > .back')].at(-1) === place && !document.querySelector('body > .matchfull');
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && onTop()) leaving.back(); };
</script>

<svelte:window onkeydown={key} />
<div class="back" bind:this={place} use:portal role="presentation" onpointerdown={(e) => { if (!firm && e.target === e.currentTarget) leaving.leave(); }}>
  <div class="pop" class:wide class:huge class:tall class:picture={behind} role="dialog" aria-modal="true" aria-label={title}>
    {@render behind?.()}
    <div class="head">
      {#if onback}<button class="step" aria-label={closeLabel} onclick={leaving.leave}><Back size="1.3em" /></button>{/if}
      {#if lead}<div class="lead">{@render lead()}</div>{:else}<b>{title}</b>{/if}
      {@render tools?.()}
      {#if !onback}<Close label={closeLabel} onclick={leaving.leave} />{/if}
    </div>
    {#if leaving.asking && t}
      <div class="ask" role="alert"><span>{t('loseAsk')}</span><button onclick={leaving.stay}>{t('loseStay')}</button><button class="drop" onclick={leaving.drop}>{t('loseYes')}</button></div>
    {/if}
    <div class="body">{@render children()}</div>
    {#if foot}<div class="foot">{@render foot()}</div>{/if}
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; z-index: 40; background: rgb(0 0 0 / .5); display: flex; align-items: center; justify-content: center;
    padding: var(--around);
    color: var(--text); font-family: inherit; }
  /* Over another window: that one already dims the rest. */
  :global(body > .back) ~ .back { background: none; }
  .pop { width: min(30rem, 100%); max-height: 100%; min-height: 0; display: flex; flex-direction: column; gap: 8px; padding: 10px 10px 14px 16px;
    background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(var(--radius, calc(16px * var(--round))) * 1.1);
    box-shadow: 0 14px 40px rgb(0 0 0 / .5); }
  .pop.wide { width: min(44rem, 100%); }
  .pop.huge { width: min(74rem, 100%); }
  .pop.tall { height: min(34rem, 100%); }
  .picture { position: relative; overflow: hidden; color: #fff; --text: #fff; --muted: #dfe6f0; }
  .picture > .head, .picture > .body { position: relative; }
  .picture .head b { font-size: 1.15rem; text-shadow: 0 1px 3px rgb(0 0 0 / .4); }
  .head { display: flex; align-items: center; gap: 10px; flex: none; }
  .head b { flex: 1; min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .step { flex: none; width: 44px; height: 44px; margin-left: -8px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--text); }
  .lead { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; }
  .ask, .foot { flex: none; flex-wrap: wrap; margin-right: 6px; display: flex; align-items: center; gap: 8px; }
  .ask { flex-wrap: wrap; justify-content: flex-end; padding: 8px 8px 8px 14px; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--warn) 18%, transparent); }
  .ask span { flex: 1 1 auto; }
  .ask button { min-height: 40px; border: 0; border-radius: var(--pill); padding: 6px 16px; background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .ask .drop { background: var(--danger); color: var(--bg); }
  .body { flex: 1; min-height: 0; padding-right: 6px; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 10px; }
  .pop :global(input[role='switch']) { appearance: none; flex: none; position: relative; width: 50px; height: 30px; margin: 0; border-radius: 15px; background: color-mix(in srgb, var(--text) 28%, transparent); transition: background .15s; }
  .pop :global(input[role='switch']::after) { content: ''; position: absolute; top: 4px; left: 4px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / .4); transition: left .15s; }
  .pop :global(input[role='switch']:checked) { background: var(--accent); }
  .pop :global(input[role='switch']:checked::after) { left: 24px; }
  :global(html.covered .panel), :global(html.covered .panel *), :global(html.covered .panel *::before), :global(html.covered .panel *::after) { transition: none !important; animation-play-state: paused !important; }
  .pop :global(.tile .square), .pop :global(button) { transition: none; }
  /* No entrance: Android 11 loses the window's background for a frame or two when a movement of it ends, and all is seen through it. */
</style>

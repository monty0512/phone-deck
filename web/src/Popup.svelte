<script lang="ts">
  import type { Snippet } from 'svelte';
  import Back from '@tabler/icons-svelte/icons/arrow-left';
  import Close from './Close.svelte';
  import LeaveAsk from './LeaveAsk.svelte';
  import { Leaving } from './leaving.svelte.ts';
  import type { T } from './i18n.ts';

  /** A window over the panel: dims the rest, closes with its X, the back of the screen, a tap outside or Escape. */
  interface Props { title: string; closeLabel: string; wide?: boolean; /** To edit something: large, with what it is above and what can be changed under it. */ edit?: boolean; /** For a whole section of the settings. */ huge?: boolean; /** As tall as it may be, so it does not change with what it shows. */ tall?: boolean; /** A tap outside does not close it. */ firm?: boolean; /** With changes not saved: it asks before closing, with these words. */ dirty?: boolean; t?: T; onclose: () => void; /** One step back inside the window: an arrow takes the place of the X, unless it has `both`. */ onback?: () => void; both?: boolean;
    children: Snippet; tools?: Snippet; /** In place of the title. */ lead?: Snippet; /** Stays in sight under what slides. */ foot?: Snippet; /** A picture that fills the window, under everything. */ behind?: Snippet; /** What it does is kept: Cancel at the left and Save at the right, and nothing else to close it with. */ save?: () => void; busy?: boolean; /** Closes it with a word in place of the X. */ ready?: string; /** Beside Save. */ saves?: string; /** Colours of its own, for one opened over a screen that has them. */ vars?: string }
  let { title, closeLabel, wide = false, edit = false, huge = false, tall = false, firm = false, dirty = false, t, onclose, onback, both = false, children, tools, lead, foot, behind, save, busy = false, saves = '', ready = '', vars }: Props = $props();
  const leaving = new Leaving(() => (!onback || both) && dirty && !!t, () => (onback ?? onclose)());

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
<div class="back" bind:this={place} use:portal style={vars} role="presentation" onpointerdown={(e) => { if (!firm && e.target === e.currentTarget) leaving.leave(); }}>
  <div class="pop" class:wide class:edit class:huge class:tall class:picture={behind} role="dialog" aria-modal="true" aria-label={title}>
    {@render behind?.()}
    <div class="head" class:pair={save}>
      {#if save && t}<button type="button" class="soft" data-cancel onclick={leaving.leave}>{t('cancel')}</button>{#if lead}<div class="lead">{@render lead()}</div>{:else}<b>{title}</b>{/if}<button type="button" class="go" data-done disabled={busy} onclick={save}>{t('save')}{saves}</button>
      {:else}
      {#if onback}<button class="step" aria-label={both && t ? t('back') : closeLabel} onclick={leaving.leave}><Back size="1.3em" /></button>{/if}
      {#if lead}<div class="lead">{@render lead()}</div>{:else}<b>{title}</b>{/if}
      {@render tools?.()}
      {#if ready}<button type="button" class="ready" data-ready onclick={() => leaving.go(onclose)}>{ready}</button>{:else if !onback || both}<Close label={closeLabel} onclick={() => leaving.go(onclose)} />{/if}{/if}
    </div>
    {#if leaving.asking && t}<LeaveAsk {leaving} {t} />{/if}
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
  .pop.edit { width: min(60rem, 100%); }
  .pop.edit.tall { height: min(46rem, 100%); }
  .pop.huge { width: min(74rem, 100%); }
  .pop.tall { height: min(34rem, 100%); }
  /* The bar at its side comes and goes with what it shows: its room is always kept. */
  .pop.tall .body { scrollbar-gutter: stable; }
  .picture { position: relative; overflow: hidden; color: #fff; --text: #fff; --muted: #dfe6f0; }
  .picture > .head, .picture > .body { position: relative; }
  .picture .head b { font-size: 1.15rem; text-shadow: 0 1px 3px rgb(0 0 0 / .4); }
  .head { display: flex; align-items: center; gap: 10px; flex: none; }
  .head b { flex: 1; min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Between two buttons on a narrow phone the name takes two lines before it is cut. */
  @media (max-width: 34rem) { .pair { gap: 8px; } .pair b { white-space: normal; line-height: 1.15; text-align: center; font-size: .95rem; } }
  .pair { min-height: 44px; margin-left: -6px; }
  .pair > b { text-align: center; } .pair .lead { justify-content: center; }
  .pair > button { flex: none; min-height: 42px; border: 0; border-radius: var(--pill); padding: 6px 18px; font: inherit; font-weight: 600; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .pair > .go { background: var(--accent); color: var(--on-accent); } .pair > button:disabled { opacity: .45; }
  .ready { flex: none; min-height: 42px; margin-right: 6px; padding: 6px 20px; border: 0; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 600; touch-action: manipulation; }
  .step { flex: none; width: 44px; height: 44px; margin-left: -8px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--text); }
  .lead { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; }
  .foot { flex: none; flex-wrap: wrap; margin-right: 6px; display: flex; align-items: center; gap: 8px; }
  .body { flex: 1; min-height: 0; padding-right: 6px; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 10px; }
  .pop :global(input[role='switch']) { appearance: none; flex: none; position: relative; width: 50px; height: 30px; margin: 0; border-radius: 15px; background: color-mix(in srgb, var(--text) 28%, transparent); transition: background .15s; }
  .pop :global(input[role='switch']::after) { content: ''; position: absolute; top: 4px; left: 4px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / .4); transition: left .15s; }
  .pop :global(input[role='switch']:checked) { background: var(--accent); }
  .pop :global(input[role='switch']:checked::after) { left: 24px; }
  :global(html.covered .panel), :global(html.covered .panel *:not(.wheeled)), :global(html.covered .panel *::before), :global(html.covered .panel *::after) { transition: none !important; animation-play-state: paused !important; }
  .pop :global(.tile .square), .pop :global(button) { transition: none; }
  /* With the keyboard open on a phone lying down there is little left: all of it is for the window. */
  @media (max-height: 240px) { .back { padding: 0; } .pop, .pop.tall { height: 100%; gap: 2px; padding-block: 4px 0; border-width: 0; border-radius: 0; } }
  /* No entrance: Android 11 loses the window's background for a frame or two when a movement of it ends, and all is seen through it. */
</style>

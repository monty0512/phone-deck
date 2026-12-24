<script lang="ts">
  import type { T } from './i18n.ts';
  import { skipTips, tips, tipText, understood } from './tips.svelte.ts';

  /** A bubble that points at one thing, with the rest dimmed. */
  let { t }: { t: T } = $props();
  let wide = $state(0), tall = $state(0), w = $state(0), h = $state(0);
  let hole = $state.raw<{ x: number; y: number; w: number; h: number } | null>(null);

  function portal(node: HTMLElement) { document.body.append(node); return { destroy: () => node.remove() }; }
  // It follows what it points at: the page may turn, slide or change under it.
  $effect(() => {
    const el = tips.at;
    let frame = 0;
    const look = () => {
      const r = el?.isConnected ? el.getBoundingClientRect() : null, m = 5;
      const x = r ? Math.max(3, r.left - m) : 0, y = r ? Math.max(3, r.top - m) : 0;
      const to = r && r.width ? { x, y, w: Math.min(innerWidth - 3, r.right + m) - x, h: Math.min(innerHeight - 3, r.bottom + m) - y } : null;
      if (to?.x !== hole?.x || to?.y !== hole?.y || to?.w !== hole?.w || to?.h !== hole?.h) hole = to;
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  });
  /** On the side with room for it: under, over, or beside. */
  const place = $derived.by(() => {
    const gap = 14, edge = 10, keep = (v: number, most: number) => Math.max(edge, Math.min(v, most - edge));
    if (!hole) return { x: (wide - w) / 2, y: (tall - h) / 2, side: '', ax: 0, ay: 0 };
    const cx = hole.x + hole.w / 2, cy = hole.y + hole.h / 2, x = keep(cx - w / 2, wide - w), y = keep(cy - h / 2, tall - h);
    const ax = Math.max(18, Math.min(w - 18, cx - x)), ay = Math.max(18, Math.min(h - 18, cy - y));
    if (hole.y + hole.h + gap + h + edge <= tall) return { x, y: hole.y + hole.h + gap, side: 'under', ax, ay: 0 };
    if (hole.y - gap - h >= edge) return { x, y: hole.y - gap - h, side: 'over', ax, ay: h };
    if (hole.x + hole.w + gap + w + edge <= wide) return { x: hole.x + hole.w + gap, y, side: 'right', ax: 0, ay };
    if (hole.x - gap - w >= edge) return { x: hole.x - gap - w, y, side: 'left', ax: w, ay };
    return { x, y: tall - h - edge, side: '', ax: 0, ay: 0 };
  });
  const focus = (node: HTMLElement) => node.focus({ preventScroll: true });
</script>

<svelte:window bind:innerWidth={wide} bind:innerHeight={tall} onkeydowncapture={(e) => { if (e.key === 'Escape' && tips.now) { e.stopImmediatePropagation(); understood(); } }} />
{#if tips.now}
  {#key tips.now}
    <div class="teach" use:portal role="dialog" aria-modal="true" aria-labelledby="tip-text">
      {#if hole}<div class="hole" style="left:{hole.x}px;top:{hole.y}px;width:{hole.w}px;height:{hole.h}px"></div>{:else}<div class="all"></div>{/if}
      <div class="bubble" bind:offsetWidth={w} bind:offsetHeight={h} style="left:{place.x}px;top:{place.y}px">
        {#if place.side}<i style="left:{place.ax - 7}px;top:{place.ay - 7}px"></i>{/if}
        <p id="tip-text">{t(tipText(tips.now))}</p>
        <div><button onclick={skipTips}>{t('tipSkip')}</button><button class="go" use:focus onclick={understood}>{t('tipOk')}</button></div>
      </div>
    </div>
  {/key}
{/if}

<style>
  .teach { position: fixed; inset: 0; z-index: 80; overflow: hidden; color: var(--text); font-family: inherit; }
  .hole { position: absolute; border-radius: calc(16px * var(--round)); outline: 2.5px solid var(--accent); box-shadow: 0 0 0 200vmax rgb(0 0 0 / .62); }
  .all { position: absolute; inset: 0; background: rgb(0 0 0 / .62); }
  .bubble { position: absolute; width: max-content; max-width: min(21rem, calc(100vw - 20px)); box-sizing: border-box; padding: 14px 16px 12px; border-radius: calc(18px * var(--round)); background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--accent); box-shadow: 0 12px 34px rgb(0 0 0 / .5); }
  .bubble i { position: absolute; width: 14px; height: 14px; transform: rotate(45deg); background: var(--accent); z-index: -1; }
  p { margin: 0 0 10px; font-size: .98rem; line-height: 1.38; }
  .bubble div { display: flex; justify-content: flex-end; gap: 8px; }
  button { min-height: 44px; border: 0; border-radius: var(--pill); padding: 6px 18px; font: inherit; font-weight: 600; background: none; color: var(--muted); }
  .go { background: var(--accent); color: var(--on-accent); }
</style>

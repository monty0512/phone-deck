<script lang="ts">
  import { fitView, heightOf, isWhole, least, type View } from './appview.ts';
  import type { T } from './i18n.ts';
  import LiveView from './LiveView.svelte';
  import Popup from './Popup.svelte';

  /** The whole window with a frame over it, of the widget's own shape: what is inside is what the widget shows. */
  interface Props { id: string; name: string; view: View | null; /** The shape of the widget. */ box: number; t: T; done: (v: View | null) => void; onclose: () => void }
  let { id, name, view, box, t, done, onclose }: Props = $props();
  let app = $state(0), width = $state(0), height = $state(0);
  /** Until it is touched, the piece it had; or one in the middle, to have something to hold. */
  let mine = $state.raw<View | null>(null);
  const first = $derived.by(() => { if (view) return fitView(view, app, box); const w = Math.min(1, box / app) * .65; return fitView({ x: (1 - w) / 2, y: (1 - w * app / box) / 2, w }, app, box); });
  const v = $derived(mine ?? first), h = $derived(app ? heightOf(v, app, box) : 0);
  /** Where the picture of the window is, inside its place. */
  const area = $derived.by(() => { const w = Math.min(width, height * app); return { w, h: app ? w / app : 0, x: (width - w) / 2, y: (height - (app ? w / app : 0)) / 2 }; });

  let from: { id: number; x: number; y: number; v: View; size: boolean } | null = null;
  function down(e: PointerEvent, size: boolean) {
    if (from || e.button > 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    from = { id: e.pointerId, x: e.clientX, y: e.clientY, v, size };
  }
  function move(e: PointerEvent) {
    if (from?.id !== e.pointerId) return;
    const dx = (e.clientX - from.x) / area.w, dy = (e.clientY - from.y) / area.h, o = from.v;
    if (!from.size) { mine = fitView({ ...o, x: o.x + dx, y: o.y + dy }, app, box); return; }
    // The corner follows the finger; the opposite one stays, so it grows only as far as the window goes.
    const grown = Math.max(dx, dy * box / app), most = Math.min(1 - o.x, (1 - o.y) * box / app);
    mine = fitView({ ...o, w: Math.max(least, Math.min(most, o.w + grown)) }, app, box);
  }
  const up = (e: PointerEvent) => { if (from?.id === e.pointerId) from = null; };
  function key(e: KeyboardEvent) {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    if (dx || dy) { e.preventDefault(); mine = fitView({ ...v, x: v.x + dx * .03, y: v.y + dy * .03 }, app, box); }
  }
</script>

<Popup wide tall title={name} closeLabel={t('close')} {onclose}>
  <div class="all" bind:clientWidth={width} bind:clientHeight={height}>
    <LiveView {id} view={null} still label={name} onshape={(a) => (app = a)} />
    {#if app}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div class="frame" role="group" tabindex="0" aria-label={t('appZoneHelp')} style:left="{area.x + v.x * area.w}px" style:top="{area.y + v.y * area.h}px" style:width="{v.w * area.w}px" style:height="{h * area.h}px"
        onpointerdown={(e) => down(e, false)} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key}>
        <i role="presentation" onpointerdown={(e) => down(e, true)} onpointermove={move} onpointerup={up} onpointercancel={up}></i>
      </div>
    {/if}
  </div>
  {#snippet foot()}<small>{t('appZoneHelp')}</small><button onclick={() => done(null)}>{t('appAll')}</button><button class="go" disabled={!app} onclick={() => done(isWhole(v, app, box) ? null : v)}>{t('done')}</button>{/snippet}
</Popup>

<style>
  .all { position: relative; flex: 1; min-height: 6rem; overflow: hidden; border-radius: calc(10px * var(--round)); background: color-mix(in srgb, var(--text) 6%, transparent); touch-action: none; }
  .frame { position: absolute; box-sizing: border-box; border: 3px solid var(--accent); border-radius: 8px; box-shadow: 0 0 0 100vmax rgb(0 0 0 / .5); touch-action: none; cursor: move; }
  i { position: absolute; right: -24px; bottom: -24px; width: 48px; height: 48px; display: grid; place-items: center; touch-action: none; cursor: nwse-resize; }
  i::after { content: ''; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); border: 3px solid #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .5); }
  small { flex: 1 1 11rem; color: var(--muted); font-size: .85rem; }
  button { min-height: 44px; padding: 6px 18px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 12%, transparent); color: var(--text); font: inherit; font-weight: 600; }
  .go { background: var(--accent); color: var(--on-accent); }
</style>

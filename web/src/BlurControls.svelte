<script lang="ts">
  import Across from '@tabler/icons-svelte/icons/arrow-right';
  import Alert from '@tabler/icons-svelte/icons/alert-triangle';
  import Centre from '@tabler/icons-svelte/icons/circle-dot';
  import Diagonal from '@tabler/icons-svelte/icons/arrow-down-right';
  import Down from '@tabler/icons-svelte/icons/arrow-down';
  import Star from '@tabler/icons-svelte/icons/star-filled';
  import Wand from '@tabler/icons-svelte/icons/wand';
  import type { Blur, CustomTheme } from '../../shared/types.ts';
  import { accents, contrast, fromHsl, inks, reads, solids, surprise, toHsl } from './blur.ts';
  import type { Key, T } from './i18n.ts';

  /** The colours, the direction and the cards of a blurred theme. On the panel it stays low, so the result can be seen above. */
  interface Props { theme: CustomTheme; t: T; change: (next: CustomTheme) => void }
  let { theme, t, change }: Props = $props();
  const blur = $derived(theme.blur!);
  /** Which colour is being changed: one of the three behind, or 3 for the accent. */
  let at = $state(1);
  const color = $derived(at === 3 ? theme.accent : blur.colors[at]);
  // A grey has no hue of its own: the slider keeps the last one.
  let hue = $state(0);
  $effect(() => { const [h, s] = toHsl(color); if (s > 0.03) hue = h; });
  const light = $derived(Math.round(toHsl(color)[2] * 100));

  const put = (b: Blur, accent = theme.accent) => change({ ...theme, blur: b, accent, ...solids(b) });
  function paint(c: string) {
    if (at === 3) put(blur, c);
    else put({ ...blur, colors: blur.colors.map((x, i) => (i === at ? c : x)) as Blur['colors'] });
  }
  const tone = (h: number) => { hue = h; const [, s, l] = toHsl(color); paint(fromHsl(h, Math.max(s, 0.45), Math.min(0.92, Math.max(0.08, l)))); };
  const shine = (l: number) => { const [, s] = toHsl(color); paint(fromHsl(hue, s, l / 100)); };
  const ways: [Blur['way'], Key, typeof Down][] = [['diagonal', 'bl_diagonal', Diagonal], ['across', 'bl_across', Across], ['down', 'bl_down', Down], ['centre', 'bl_centre', Centre]];
</script>

<div class="blur">
  <div class="line">
    <span class="who" role="group" aria-label={t('bl_colors')}>
      {#each blur.colors as c, i}<button class="dot" aria-pressed={at === i} aria-label="{t('bl_color')} {i + 1}" style:background={c} onclick={() => (at = i)}></button>{/each}
      <button class="dot star" aria-pressed={at === 3} aria-label={t('th_accent')} style:background={theme.accent} style:color={contrast(theme.accent, '#10131a') > 4.5 ? '#10131a' : '#fff'} onclick={() => (at = 3)}><Star size="1.1em" /></button>
    </span>
    <span class="inks">{#each at === 3 ? accents : inks as c (c)}<button class="ink" aria-pressed={c === color} aria-label="{t('bl_color')} {c}" style:background={c} onclick={() => paint(c)}></button>{/each}</span>
  </div>
  <div class="line">
    <label><span>{t('bl_tone')}</span><input class="hue" type="range" min="0" max="359" step="1" value={hue} oninput={(e) => tone(Number(e.currentTarget.value))} /></label>
    <label><span>{t('bl_light')}</span><input type="range" min="4" max="96" step="1" value={light} style:--track="linear-gradient(to right, #000, {fromHsl(hue, Math.max(0.5, toHsl(color)[1]), 0.5)}, #fff)" oninput={(e) => shine(Number(e.currentTarget.value))} /></label>
  </div>
  <div class="line">
    <span class="who">{#each ways as [way, key, Icon] (way)}<button class="way" aria-pressed={blur.way === way} aria-label={t(key)} title={t(key)} onclick={() => put({ ...blur, way })}><Icon size="1.2em" /></button>{/each}</span>
    <label><span>{t('th_card')}</span><input type="range" min="-75" max="75" step="1" value={blur.glass} style:--track="linear-gradient(to right, #fff, {blur.colors[1]}, #0c0a18)" oninput={(e) => put({ ...blur, glass: Number(e.currentTarget.value) })} /></label>
    <button class="way any" onclick={() => { const s = surprise(); put(s.blur, s.accent); }}><Wand size="1.2em" />{t('bl_any')}</button>
  </div>
  {#if !reads(blur, theme.accent)}<p role="status"><Alert size="1.1em" />{t('bl_dim')}</p>{/if}
</div>

<style>
  .blur { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-width: 0; }
  .who { flex: none; display: flex; align-items: center; gap: 8px; }
  button { min-height: 0; padding: 0; color: var(--text); font: inherit; }
  .dot { width: 42px; height: 42px; flex: none; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--text) 45%, transparent); display: grid; place-items: center; }
  .dot[aria-pressed='true'] { outline: 3px solid var(--text); outline-offset: 1px; }
  .star { margin-left: 8px; }
  .inks { flex: 1 1 9rem; min-width: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 4px; touch-action: pan-x; }
  .ink { width: 36px; height: 36px; flex: none; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--text) 35%, transparent); }
  .ink[aria-pressed='true'] { outline: 2px solid var(--text); outline-offset: 1px; }
  label { flex: 1 1 9.5rem; min-width: 0; display: flex; align-items: center; gap: 10px; font-size: .9rem; }
  label span { flex: none; }
  input { appearance: none; flex: 1; min-width: 0; width: 100%; height: 40px; margin: 0; background: none; touch-action: none; }
  input::-webkit-slider-runnable-track { height: 14px; border-radius: 7px; background: var(--track); border: 1px solid color-mix(in srgb, var(--text) 30%, transparent); }
  input::-moz-range-track { height: 14px; border-radius: 7px; background: var(--track); }
  input::-webkit-slider-thumb { appearance: none; width: 26px; height: 26px; margin-top: -7px; border-radius: 50%; background: #fff; border: 1px solid rgb(0 0 0 / .3); box-shadow: 0 1px 4px rgb(0 0 0 / .5); }
  .hue { --track: linear-gradient(to right, #e33, #dd3, #3c4, #3cc, #44e, #d3d, #e33); }
  .way { width: 42px; height: 40px; flex: none; display: grid; place-items: center; border: 1.5px solid transparent; border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--text) 10%, transparent); }
  .way[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 28%, transparent); }
  .any { width: auto; display: flex; align-items: center; gap: 6px; padding: 0 14px; font-size: .92rem; font-weight: 600; }
  p { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--warn); font-size: .88rem; }
  @media (max-width: 34rem) { .line { flex-wrap: wrap; } .inks { flex-basis: 100%; } label { flex-basis: 40%; } .any { flex: 1; justify-content: center; } }
</style>

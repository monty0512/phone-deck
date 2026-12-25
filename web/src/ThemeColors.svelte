<script lang="ts">
  import Across from '@tabler/icons-svelte/icons/arrow-right';
  import Alert from '@tabler/icons-svelte/icons/alert-triangle';
  import Centre from '@tabler/icons-svelte/icons/circle-dot';
  import Diagonal from '@tabler/icons-svelte/icons/arrow-down-right';
  import Down from '@tabler/icons-svelte/icons/arrow-down';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Star from '@tabler/icons-svelte/icons/star-filled';
  import Wand from '@tabler/icons-svelte/icons/wand';
  import type { Snippet } from 'svelte';
  import type { Blur, CustomTheme } from '../../shared/types.ts';
  import { accents, contrast, fromHsl, inks, reads, solids, surprise, toHsl } from './blur.ts';
  import type { Key, T } from './i18n.ts';
  import { accentsFor, behind } from './palette.ts';

  /** The colours of a theme: plain ones, those of a blurred background with its direction, or the accent and the cards over a picture. */
  interface Props { theme: CustomTheme; t: T; change: (next: CustomTheme) => void; /** The bright colours of its picture. */ vivid?: string[]; /** What goes under the accent, over a picture. */ children?: Snippet }
  let { theme, t, change, vivid = [], children }: Props = $props();
  const blur = $derived(theme.blur), seen = $derived(theme.blur && behind(theme.blur, theme.photo));
  type Plain = 'bg' | 'card' | 'text';
  const plain: [Plain, Key][] = [['bg', 'th_bg'], ['card', 'th_card'], ['text', 'th_text']];
  /** Which colour is being changed: one of the three first, or 3 for the accent. */
  let picked = $state(1);
  const at = $derived(theme.photo ? 3 : picked);
  const three = $derived(blur ? blur.colors : plain.map(([k]) => theme[k]));
  const color = $derived(at === 3 ? theme.accent : three[at]);
  // A grey has no hue of its own: the slider keeps the last one.
  let hue = $state(0);
  $effect(() => { const [h, s] = toHsl(color); if (s > 0.03) hue = h; });
  const light = $derived(Math.round(toHsl(color)[2] * 100));

  const put = (b: Blur, accent = theme.accent) => change({ ...theme, blur: b, accent, ...solids(behind(b, theme.photo)) });
  function paint(c: string) {
    if (at === 3) change({ ...theme, accent: c });
    else if (blur) put({ ...blur, colors: blur.colors.map((x, i) => (i === at ? c : x)) as Blur['colors'] });
    else change({ ...theme, [plain[at][0]]: c });
  }
  const tone = (h: number) => { hue = h; const [, s, l] = toHsl(color); paint(fromHsl(h, Math.max(s, 0.45), Math.min(0.92, Math.max(0.08, l)))); };
  const shine = (l: number) => { const [, s] = toHsl(color); paint(fromHsl(hue, s, l / 100)); };
  const ways: [Blur['way'], Key, typeof Down][] = [['diagonal', 'bl_diagonal', Diagonal], ['across', 'bl_across', Across], ['down', 'bl_down', Down], ['centre', 'bl_centre', Centre]];
  const plains = ['#000000', '#0f1115', '#1a1d24', '#1b1c1e', '#071a26', '#0f2939', '#14110c', '#0a0713', '#06110c', '#ffffff', '#eef0f4', '#f3ede1', '#fffaf1', '#eee9f8'];
  const list = $derived(at === 3 ? (theme.photo ? accentsFor(seen!, vivid) : accents) : blur ? inks : plains);
  const legible = $derived(seen ? reads(seen, theme.accent) : contrast(theme.text, theme.card) >= 4.5 && contrast(theme.text, theme.bg) >= 3 && contrast(theme.accent, theme.card) >= 2.5);
</script>

<div class="tints">
  {#if !theme.photo}
    <div class="line">
      <span class="who" role="group" aria-label={t('bl_colors')}>
        {#each three as c, i}<button class="part" data-part={i} aria-pressed={at === i} aria-label={blur ? `${t('bl_color')} ${i + 1}` : t(plain[i][1])} onclick={() => (picked = i)}><i style:background={c}></i>{#if !blur}<span>{t(plain[i][1])}</span>{/if}</button>{/each}
        <button class="part" data-part="3" aria-pressed={at === 3} aria-label={t('th_accent')} onclick={() => (picked = 3)}><i style:background={theme.accent} style:color={contrast(theme.accent, '#10131a') > 4.5 ? '#10131a' : '#fff'}><Star size="1em" /></i><span>{t('th_accent')}</span></button>
      </span>
      {#if blur}<button class="way any" onclick={() => { const s = surprise(); put(s.blur, s.accent); }}><Wand size="1.2em" />{t('bl_any')}</button>{/if}
    </div>
  {/if}
  <div class="row"><!-- With a picture there is only the accent to choose here. -->
  {#if theme.photo}<b class="of">{t('th_accent')}</b>{/if}<span class="inks" class:all={theme.photo}>{#each list as c (c)}<button class="ink" aria-pressed={c === color} aria-label="{t('bl_color')} {c}" style:background={c} onclick={() => paint(c)}></button>{/each}<label class="ink any-ink" title={t('colorOwn')}><Plus size="1em" /><input type="color" aria-label={t('colorOwn')} value={color} oninput={(e) => paint(e.currentTarget.value)} /></label></span></div>
  {@render children?.()}
  <div class="line">
    <label><span>{t('bl_tone')}</span><input class="hue" type="range" min="0" max="359" step="1" value={hue} oninput={(e) => tone(Number(e.currentTarget.value))} /></label>
    <label><span>{t('bl_light')}</span><input type="range" min="0" max="100" step="1" value={light} style:--track="linear-gradient(to right, #000, {fromHsl(hue, Math.max(0.5, toHsl(color)[1]), 0.5)}, #fff)" oninput={(e) => shine(Number(e.currentTarget.value))} /></label>
  </div>
  {#if blur}
    <div class="line">
      {#if !theme.photo}<span class="who">{#each ways as [way, key, Icon] (way)}<button class="way" aria-pressed={blur.way === way} aria-label={t(key)} title={t(key)} onclick={() => put({ ...blur, way })}><Icon size="1.2em" /></button>{/each}</span>{/if}
      <label><span>{t('th_card')}</span><input type="range" min="-75" max="75" step="1" value={blur.glass} style:--track="linear-gradient(to right, #fff, {blur.colors[1]}, #0c0a18)" oninput={(e) => put({ ...blur, glass: Number(e.currentTarget.value) })} /></label>
    </div>
  {/if}
  {#if !legible}<p role="status"><Alert size="1.1em" />{t('bl_dim')}</p>{/if}
</div>

<style>
  .tints { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-width: 0; }
  .who { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  button { min-height: 0; padding: 0; color: var(--text); font: inherit; }
  .part { min-height: 40px; display: flex; align-items: center; gap: 7px; border: 1.5px solid transparent; border-radius: var(--pill); padding: 3px 5px; background: none; font-size: .88rem; }
  .part i { width: 30px; height: 30px; flex: none; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--text) 40%, transparent); display: grid; place-items: center; }
  .part span { margin-right: 6px; }
  .part[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 20%, transparent); }
  .of { font-size: .9rem; font-weight: 600; }
  .row { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .inks { flex: none; min-width: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 4px; touch-action: pan-x; }
  .ink { width: 36px; height: 36px; flex: none; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--text) 35%, transparent); }
  /* Those of a picture are few: every one is in sight, however narrow it is. */
  .inks.all { flex: 1; gap: clamp(5px, 1.2vw, 8px); } .all .ink { flex: 0 1 36px; min-width: 0; height: auto; aspect-ratio: 1; }
  .any-ink { flex: none; position: relative; display: grid; place-items: center; border-style: dashed; color: var(--muted); }
  .any-ink input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .ink[aria-pressed='true'] { outline: 2px solid var(--text); outline-offset: 1px; }
  label:not(.ink) { flex: 1 1 9.5rem; min-width: 0; display: flex; align-items: center; gap: 10px; font-size: .9rem; }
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
</style>

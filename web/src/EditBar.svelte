<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Sizes from '@tabler/icons-svelte/icons/resize';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Chart from '@tabler/icons-svelte/icons/chart-donut-3';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import StackIcon from '@tabler/icons-svelte/icons/stack-2';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import type { Snippet } from 'svelte';
  import type { Look, Placed } from '../../shared/layout.ts';
  import type { Key, T } from './i18n.ts';
  import { spanOf, tallOf, type Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import SizeGrid from './SizeGrid.svelte';
  import SizePicker from './SizePicker.svelte';
  import { widgetName } from './library.ts';
  import LookPick from './LookPick.svelte';
  import { looksOf } from './looks.ts';
  import { isMini } from './layout.ts';
  import Popup from './Popup.svelte';
  import WidgetContent from './WidgetContent.svelte';

  /** Everything about the widget chosen, in one line: the same on the phone and on the PC. What each button has opens over it. */
  export type Panel = '' | 'size' | 'look' | 'color' | 'content' | 'stack';
  interface Props {
    live: Live; now: number;
    w: Placed; /** Itself, or the one that shows in a stack. */ focus: Placed; shape: Shape; most: number; t: T; lang: string;
    groups: { id: string; name: string; buttons: { id: string; name: string }[] }[]; disks: string[];
    open: Panel; onopen: (p: Panel) => void; onphone?: boolean;
    edit: (patch: Partial<Placed>, key?: string) => void; look: (look: Look) => void; size: (cols: number, rows: number) => void;
    stack: () => void; double: () => void; remove: () => void; done?: () => void;
    parts: Snippet; /** Beside the sizes. */ places?: Snippet;
  }
  let { live, now, w, focus, shape, most, t, lang, groups, disks, open, onopen, onphone = false, edit, look, size, stack, double, remove, done, parts, places }: Props = $props();

  const cols = $derived(spanOf(w, shape)), rows = $derived(tallOf(w, shape));
  /** What the finger is on, before it is let go. */
  let trying = $state.raw<[number, number] | null>(null);
  const backs = ['', '#111318', '#23262e', '#16324a', '#143d33', '#4a1f2d', '#3a2458', '#5a3412', '#f4eee3', '#ffffff'];
  const accents = ['', '#5b8cff', '#38c6d9', '#3ecf8e', '#f5a524', '#ff6b6b', '#ff4fae', '#a98bff'];
  const toggle = (p: Panel) => onopen(open === p ? '' : p);
  const name = $derived(focus.title || widgetName(focus.type, t));
  /** Made small it shows one thing alone, with no styles to choose. */
  const styled = $derived(looksOf(focus.type).length > 0 && !isMini({ ...focus, w: w.w, h: w.h, narrow: w.narrow, up: w.up }, shape));
</script>

{#snippet dots(label: Key, key: 'background' | 'accent', list: string[])}
  <em>{t(label)}</em>
  {#each list as c (c)}<button type="button" class="dot" class:auto={!c} aria-label={c || t('themeColor')} title={c || t('themeColor')} aria-pressed={focus[key] === c} style:background={c || (key === 'accent' ? 'var(--accent)' : 'var(--card)')} onclick={() => edit({ [key]: c, ...(key === 'background' && { plain: false }) })}></button>{/each}
  <label class="dot own" title={t('otherColor')} style:background={focus[key] && !list.includes(focus[key]) ? focus[key] : null}><input type="color" aria-label={t('otherColor')} value={focus[key] || '#5b8cff'} oninput={(e) => edit({ [key]: e.currentTarget.value }, key)} />{#if !focus[key] || list.includes(focus[key])}+{/if}</label>
{/snippet}
{#snippet stepper(label: Key, value: number, low: number, high: number, set: (n: number) => void)}
  <span class="step"><span>{t(label)}</span><button type="button" aria-label="{t(label)} −" disabled={value <= low} onclick={() => set(value - 1)}>−</button><b>{value}</b><button type="button" aria-label="{t(label)} +" disabled={value >= high} onclick={() => set(value + 1)}>+</button></span>
{/snippet}
{#snippet content()}<WidgetContent w={focus} {t} {lang} {groups} {disks} {onphone} {edit} />{/snippet}

<div class="edits" class:onphone>
  {#if open === 'content' && onphone}<Popup wide title="{t('editContent')} · {name}" closeLabel={t('close')} onclose={() => onopen('')}>{@render content()}</Popup>
  {:else if open === 'size' && onphone}<SizePicker {w} name={w.title || widgetName(w.type, t)} {cols} {rows} {shape} {most} {live} {now} {t} onpick={(c, r) => { if (c !== cols || r !== rows) size(c, r); }} onclose={() => onopen('')} />
  {:else if open}
    <div class="drawer" class:full={open === 'content'}>
      {#if open === 'size'}
        <div class="cells"><SizeGrid cols={trying?.[0] ?? cols} rows={trying?.[1] ?? rows} columns={shape.columns} {most} {t} onpick={(c, r) => (trying = [c, r])} ondone={(c, r) => { trying = null; if (c !== cols || r !== rows) size(c, r); }} /></div>
        {@render stepper('columnsOf', cols, 1, shape.columns, (n) => size(n, rows))}
        {@render stepper('rowsOf', rows, 1, most, (n) => size(cols, n))}
        {@render places?.()}
      {:else if open === 'look'}<LookPick w={focus} {t} onpick={look} />
      {:else if open === 'color'}
        <button type="button" class="pill" aria-pressed={focus.plain} onclick={() => edit({ plain: !focus.plain, background: '' })}>{t('plain')}</button>
        {@render dots('colorBack', 'background', backs)}
        {@render dots('colorAccent', 'accent', accents)}
      {:else if open === 'stack'}{@render parts()}
      {:else}{@render content()}{/if}
    </div>
  {/if}
  <div class="line">
    {#if !onphone}<b class="who">{name}</b>{/if}
    <button type="button" class="act" aria-pressed={open === 'size'} onclick={() => toggle('size')}><Sizes size="1.2em" />{t('editSize')}</button>
    {#if styled}<button type="button" class="act" aria-pressed={open === 'look'} onclick={() => toggle('look')}><Chart size="1.2em" />{t('look')}</button>{/if}
    <button type="button" class="act" aria-pressed={open === 'color'} onclick={() => toggle('color')}><Palette size="1.2em" />{t('color')}</button>
    {#if focus.type !== 'stack'}<button type="button" class="act" aria-pressed={open === 'content'} onclick={() => toggle('content')}><Pencil size="1.2em" />{t('editContent')}</button>{/if}
    <button type="button" class="act" title={w.type === 'stack' ? undefined : t('makeStackHelp')} aria-pressed={open === 'stack'} onclick={() => (w.type === 'stack' ? toggle('stack') : stack())}><StackIcon size="1.2em" />{t(w.type === 'stack' ? 'w_stack' : 'makeStack')}</button>
    <button type="button" class="act" title={onphone ? undefined : `${t('duplicate')} (Ctrl+D)`} onclick={double}><Copy size="1.2em" />{t('duplicate')}</button>
    <button type="button" class="act out" onclick={remove}><Trash size="1.2em" />{t('remove')}</button>
    {#if done}<button type="button" class="act go" onclick={done}><Check size="1.2em" />{t('done')}</button>{/if}
  </div>
</div>

<style>
  .edits { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .line, .drawer { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .edits:not(.onphone) :is(.line, .drawer) { flex-wrap: wrap; }
  .onphone .line, .onphone .drawer { overflow-x: auto; scrollbar-width: none; padding: 2px 14px; }
  .edits:not(.onphone) .full { max-height: 40vh; overflow-y: auto; }
  .cells { flex: none; width: 15rem; }
  .who { margin-right: 6px; white-space: nowrap; font-weight: 600; }
  .act, .pill { flex: none; min-height: 40px; border: 0; border-radius: var(--pill); padding: 6px 15px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-weight: 600; white-space: nowrap; }
  .edits:not(.onphone) .act { min-height: 36px; font-size: .92rem; }
  .act:not(:focus-visible), .pill:not(:focus-visible) { outline: 0; }
  .act[aria-pressed='true'], .pill[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .pill { min-width: 46px; }
  .act.out { color: var(--danger); }
  .act.go { background: var(--accent); color: var(--on-accent); }
  .onphone .act { padding: 6px 13px; }
  .onphone .line { gap: 6px; }
  /* Always in sight, over what slides. */
  .onphone .go { margin-left: auto; position: sticky; right: 0; box-shadow: 0 0 0 5px var(--bg), 14px 0 0 5px var(--bg); }
  .step { flex: none; display: flex; align-items: center; gap: 2px; margin-left: 8px; font-size: .92rem; }
  .step > span { color: var(--muted); margin-right: 4px; }
  .step b { min-width: 1.4em; text-align: center; }
  .step button { width: 40px; height: 40px; min-height: 0; padding: 0; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-size: 1.2rem; }
  button:disabled { opacity: .4; }
  em { flex: none; font-style: normal; color: var(--muted); font-size: .88rem; margin-left: 10px; }
  .dot { flex: none; position: relative; width: 36px; height: 36px; min-height: 0; padding: 0; border-radius: 50%; border: 2px solid var(--line); display: grid; place-items: center; color: var(--muted); }
  .dot.auto, .dot.own { border-style: dashed; }
  .dot[aria-pressed='true'] { outline: 3px solid var(--accent); outline-offset: 1px; }
  .own input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
</style>

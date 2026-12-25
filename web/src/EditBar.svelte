<script lang="ts">
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Adjust from '@tabler/icons-svelte/icons/adjustments-horizontal';
  import StackIcon from '@tabler/icons-svelte/icons/stack-2';
  import X from '@tabler/icons-svelte/icons/x';
  import type { Snippet } from 'svelte';
  import type { Look, Placed } from '../../shared/layout.ts';
  import Customize from './Customize.svelte';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import { widgetName } from './library.ts';
  import './editbar.css';

  /** What can be done with the widget chosen: the same three buttons on the phone and on the PC. Its size is also pulled from its corners, and it is moved or thrown away by holding it. */
  export type Panel = '' | 'content' | 'stack';
  interface Props {
    live: Live; now: number;
    w: Placed; /** Itself, or the one that shows in a stack. */ focus: Placed; shape: Shape; most: number; t: T; lang: string;
    groups: { id: string; name: string; buttons: { id: string; name: string }[] }[]; disks: string[];
    open: Panel; onopen: (p: Panel) => void; onphone?: boolean;
    edit: (patch: Partial<Placed>, key?: string) => void; look: (look: Look) => void;
    /** Its page and how its size changes there: see Customize. */ list: Placed[]; plan: (from: Placed[], cols: number, rows: number) => { list: Placed[]; alone: boolean }; place: (list: Placed[]) => void;
    double: () => void; /** Waiting for the other one to be touched. */ joining: boolean; onjoin: (on: boolean) => void; /** One from the gallery, instead of one on the page. */ fresh: () => void; done: () => void;
    parts: Snippet; /** Under the sizes. */ places?: Snippet;
  }
  let { live, now, w, focus, shape, most, t, lang, groups, disks, open, onopen, onphone = false, edit, look, list, plan, place, double, joining, onjoin, fresh, done, parts, places }: Props = $props();
  const name = $derived(focus.title || widgetName(focus.type, t));
</script>

{#if open === 'content'}<Customize {live} {now} {t} {lang} {w} {focus} {shape} {most} {groups} {disks} {onphone} {edit} {look} {list} {plan} {place} {places} onclose={() => onopen('')} />{/if}
<div class="edits" class:onphone>
  {#if open === 'stack'}<div class="drawer">{@render parts()}</div>{/if}
  <div class="line">
    {#if joining}
      <span class="ask" role="status">{t('joinHint')}</span>
      <button type="button" class="act" onclick={fresh}>{t('joinNew')}</button>
      <button type="button" class="act" onclick={() => onjoin(false)}>{t('cancel')}</button>
    {:else}
      {#if !onphone}<b class="who">{name}</b>{/if}
      <button type="button" class="act go" onclick={() => onopen('content')}><Adjust size="1.2em" />{t('custom')}</button>
      <button type="button" class="act" title={onphone ? undefined : `${t('duplicate')} (Ctrl+D)`} onclick={double}><Copy size="1.2em" />{t('duplicate')}</button>
      {#if w.type === 'stack'}<button type="button" class="act" aria-pressed={open === 'stack'} onclick={() => onopen(open === 'stack' ? '' : 'stack')}><StackIcon size="1.2em" />{t('w_stack')}</button>
      {:else}<button type="button" class="act" data-join title={t('joinHelp')} onclick={() => onjoin(true)}><StackIcon size="1.2em" />{t('joinOther')}</button>{/if}
      <span class="hint">{t(onphone ? 'holdHint' : 'holdHintPc')}</span>
      <button type="button" class="act x" aria-label={t('letGo')} title={t('letGo')} onclick={done}><X size="1.2em" /></button>
    {/if}
  </div>
</div>

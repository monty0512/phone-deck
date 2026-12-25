<script lang="ts">
  import Adjust from '@tabler/icons-svelte/icons/adjustments-horizontal';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Cut from '@tabler/icons-svelte/icons/arrows-split-2';
  import X from '@tabler/icons-svelte/icons/x';
  import type { T } from './i18n.ts';
  import './editbar.css';

  /** What can be done with the section chosen, on the PC: the same bar as that of a widget. The rest is in its window. */
  interface Props { t: T; name: string; /** Nothing in it yet. */ empty: boolean; /** Just done, said for a moment. */ told: string; custom: () => void; double: () => void; /** Only with several screens. */ split?: { word: string; go: () => void }; done: () => void }
  let { t, name, empty, told, custom, double, split, done }: Props = $props();
</script>

<div class="edits" data-section>
  <div class="line">
    <b class="who">{name}</b>
    <button type="button" class="act go" onclick={custom}><Adjust size="1.2em" />{t('custom')}</button>
    {#if !empty}<button type="button" class="act" data-double onclick={double}><Copy size="1.2em" />{t('duplicate')}</button>{/if}
    {#if split}<button type="button" class="act" data-split onclick={split.go}><Cut size="1.2em" />{split.word}</button>{/if}
    <span class="hint" role="status">{told || t(empty ? 'emptyPage' : 'holdHintSection')}</span>
    <button type="button" class="act x" aria-label={t('letGo')} title={t('letGo')} onclick={done}><X size="1.2em" /></button>
  </div>
</div>

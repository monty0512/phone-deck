<script lang="ts">
  import Broom from '@tabler/icons-svelte/icons/trash';
  import Checklist from '@tabler/icons-svelte/icons/checklist';
  import Mic from '@tabler/icons-svelte/icons/microphone';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Square from '@tabler/icons-svelte/icons/square';
  import Checked from '@tabler/icons-svelte/icons/square-check';
  import X from '@tabler/icons-svelte/icons/x';
  import type { Note } from '../../shared/desk.ts';
  import type { Lang } from '../../shared/types.ts';
  import { canListen, listen } from './dictation.ts';
  import type { T } from './i18n.ts';
  import './desk.css';

  interface Props { title: string; notes: Note[]; lang: Lang; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; /** With little room: opens it whole. */ more?: () => void }
  let { title, notes, lang, t, act, say, more }: Props = $props();

  // Small: what is left to do, as much as fits, and how many more there are.
  let width = $state(0), tall = $state(0), height = $state(0);
  const little = $derived(!!more && width > 0 && (width < 208 || tall < 170));
  const row = 27;
  const fits = $derived(Math.max(1, Math.floor(height / row)));

  let text = $state('');
  let listening = $state(false);
  // Done ones sink to the bottom, the most recent first in each half.
  const sorted = $derived([...notes].sort((a, b) => Number(a.done) - Number(b.done) || b.at - a.at));
  const shown = $derived(!little || sorted.length <= fits ? sorted : sorted.slice(0, Math.max(1, fits - 1)));
  const done = $derived(notes.filter((n) => n.done).length);

  async function add() {
    const v = text.trim();
    if (!v) return;
    text = '';
    if (!(await act('/api/notes', { op: 'add', text: v }))) text = v;
  }
  const change = (body: object) => act('/api/notes', body);
  function dictate() {
    listening = true;
    listen(lang, (words) => { listening = false; if (words) { text = text.trim() ? `${text.trim()} ${words}` : words; } }, () => { listening = false; say(t('dictationFailed')); });
  }
</script>

<div class="desk" class:little bind:clientWidth={width} bind:clientHeight={tall}>
  <span class="label split"><span class="label"><Checklist size="1.1em" />{title || t('notes')}{#if fits === 1 && shown.length < sorted.length} · {sorted.length}{/if}</span>{#if little}<button class="ghost plus" aria-label={t('addNote')} onclick={more}><Plus size="1.35em" /></button>{:else if done}<button class="chip" aria-label={t('clearDone', { n: String(done) })} onclick={() => change({ op: 'clear' })}><span class="word">{t('clearDone', { n: String(done) })}</span><span class="sign"><Broom size="1.2em" /></span></button>{/if}</span>
  {#if !little}<form class="add" onsubmit={(e) => { e.preventDefault(); void add(); }}>
    <input bind:value={text} maxlength="500" placeholder={t('addNote')} aria-label={t('addNote')} />
    {#if canListen}<button type="button" class="ghost" class:on={listening} aria-label={t('dictate')} onclick={dictate}><Mic size="1.2em" /></button>{/if}
    <button class="ghost" aria-label={t('add')} disabled={!text.trim()}><Plus size="1.2em" /></button>
  </form>{/if}
  <div class="list" bind:clientHeight={height}>
    {#each shown as n (n.id)}
      <div class="item" class:done={n.done}>
        <button class="ghost check" aria-pressed={n.done} aria-label={n.text} onclick={() => change({ op: 'toggle', id: n.id })}>{#if n.done}<Checked size="1.2em" />{:else}<Square size="1.2em" />{/if}</button>
        <span class="grow">{n.text}{#if n.from}<small class="from">{n.from}</small>{/if}</span>
        <button class="ghost" aria-label={t('remove')} onclick={() => change({ op: 'remove', id: n.id })}><X size="1em" /></button>
      </div>
    {:else}<span class="note">{t('notesEmpty')}</span>{/each}
    {#if shown.length < sorted.length && fits > 1}<button class="rest" onclick={more}>{t('nMore', { n: String(sorted.length - shown.length) })}</button>{/if}
  </div>
</div>

<style>
  .sign { display: none; }
  @container cell (max-width: 13rem) { .word { display: none; } .sign { display: grid; } .chip.chip { padding: 0; min-width: 40px; justify-content: center; } .add { padding-left: 6px; } }
  .little { gap: 2px; }
  .little .plus.plus { margin: -10px -10px -8px 0; width: 44px; height: 44px; min-height: 0; color: var(--accent); }
  .little .list.list { overflow: hidden; gap: 0; }
  .little .item.item.item { min-height: 0; height: 27px; border: 0; box-sizing: border-box; padding: 0; gap: 6px; }
  .little .item .ghost.ghost { min-height: 0; height: 27px; min-width: 28px; padding: 2px; } .little .item .ghost:last-child, .little .from { display: none; }
  .little .grow.grow { font-size: .84rem; white-space: nowrap; }
  .rest.rest.rest.rest { flex: none; height: 27px; min-height: 0; padding: 0; border: 0; background: none; color: var(--muted); font: inherit; font-size: .8rem; text-align: left; }
  .from { display: block; color: var(--muted); font-size: .76rem; overflow: hidden; text-overflow: ellipsis; }
  .add { display: flex; align-items: center; gap: 4px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); padding: 0 4px 0 10px; background: color-mix(in srgb, var(--text) 4%, transparent); }
  .add input { flex: 1; min-width: 0; border: 0; background: none; color: var(--text); padding: 9px 0; font: inherit; outline: none; }
  .on { color: var(--danger); animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .5; } }
  .check[aria-pressed='true'] { color: var(--ok); }
  .done .grow { text-decoration: line-through; color: var(--muted); }
  .grow { white-space: normal; font-size: .9rem; }
</style>

<script lang="ts">
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Bookmark from '@tabler/icons-svelte/icons/bookmark';
  import Cut from '@tabler/icons-svelte/icons/arrows-split-2';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import type { Snippet } from 'svelte';
  import { pageIcons, type Form, type Page, type PageIcon } from '../../shared/layout.ts';
  import type { T } from './i18n.ts';
  import { pageName } from './layout.ts';
  import { chosenIcon, pageIcon } from './pageicons.ts';
  import Popup from './Popup.svelte';

  /** A section's name and icon, and all else that is done with it. A new one only has those two, and then its empty places. */
  interface Props { t: T; page: Page; form: Form; /** Which of its screens is in view, from 1, and how many it has. */ at?: number; of?: number
    rename: (name: string) => void; icon: (id: PageIcon | undefined) => void; split?: () => void; double?: () => void; keep?: () => void; drop?: () => void; /** What else there is for it. */ more?: Snippet; /** Just made. */ fresh?: boolean; onclose: () => void }
  let { t, page, form, at = 1, of = 1, rename, icon, split, double, keep, drop, more, fresh = false, onclose }: Props = $props();
  const Own = $derived(pageIcon({ ...page, icon: undefined }, form));
  const Now = $derived(pageIcon(page, form));
  const own = $derived(pageName({ ...page, name: '' }, t));
</script>

<Popup title={split && of > 1 ? `${pageName(page, t)} · ${t('screenOf', { n: String(at), m: String(of) })}` : pageName(page, t) || t('newPage')} closeLabel={t('close')} wide {onclose}>
  {#snippet lead()}<div class="seen"><span><Now size="1.5em" /></span><input maxlength="30" aria-label={t('name')} value={page.name} placeholder={own || t('newPage')} oninput={(e) => rename(e.currentTarget.value)} /></div>{/snippet}
  {#if split && of > 1}<button class="act go" data-split onclick={split}><Cut size="1.2em" />{t(at > 1 ? 'splitHere' : 'splitTwo')}</button>{/if}
  <div class="icons" role="group" aria-label={t('pageIcon')} >
    <button class="own" aria-pressed={!page.icon} onclick={() => icon(undefined)}><Own size="1.4em" />{t('pageIconOwn')}</button>
    {#each pageIcons as id (id)}{@const Icon = chosenIcon[id]}<button data-icon={id} aria-label={`${t('pageIcon')} ${pageIcons.indexOf(id) + 1}`} aria-pressed={page.icon === id} onclick={() => icon(id)}><Icon size="1.4em" /></button>{/each}
  </div>
  {#if fresh}<button class="act go" data-done onclick={onclose}>{t('done')}</button>
  {:else if double || keep || drop || more}<div class="acts">
    {#if double}<button class="act" data-double onclick={double}><Copy size="1.15em" />{t('duplicate')}</button>{/if}
    {#if keep}<button class="act" onclick={keep}><Bookmark size="1.15em" />{t('pgKeep')}</button>{/if}
    {@render more?.()}
    {#if drop}<button class="act bad" data-drop onclick={drop}><Trash size="1.15em" />{t('pageDrop')}</button>{/if}
  </div>{/if}
</Popup>

<style>
  button, .acts > :global(button) { border: 0; font: inherit; color: var(--text); background: color-mix(in srgb, var(--text) 9%, transparent); }
  .acts > :global(button), .act { flex: none; min-width: 0; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 6px 18px; border-radius: var(--pill); font-weight: 600; }
  .act.go { background: var(--accent); color: var(--on-accent); }
  .act.bad { color: var(--danger); }
  .seen { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; }
  .seen span { flex: none; width: 46px; height: 46px; display: grid; place-items: center; border-radius: calc(13px * var(--round)); background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  input { flex: 1; min-width: 0; min-height: 44px; box-sizing: border-box; padding: 0 16px; border: 1px solid var(--line); border-radius: var(--pill); background: none; color: var(--text); font: inherit; }
  input::placeholder { color: var(--muted); opacity: 1; }
  .icons { flex: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); gap: 6px; }
  .icons button { width: 100%; height: 46px; padding: 0; display: grid; place-items: center; border-radius: calc(13px * var(--round)); }
  .icons .own { grid-column: span 3; padding: 0 10px; justify-content: center; display: flex; align-items: center; gap: 8px; }
  .icons button:not(:focus-visible) { outline: 0; }
  .icons [aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 26%, transparent); color: var(--accent); }
  .acts { flex: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(11.5rem, 47%), 1fr)); gap: 8px; }
</style>

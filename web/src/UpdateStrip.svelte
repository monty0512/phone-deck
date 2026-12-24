<script lang="ts">
  import Download from '@tabler/icons-svelte/icons/download';
  import { onMount } from 'svelte';
  import { checkEvery, latestOf, newer, releaseApi, releasesUrl } from '../../shared/update.ts';
  import { native } from './dictation.ts';
  import type { T } from './i18n.ts';

  /** Tells that there is a newer Phone Deck. It never installs anything: it opens the page where it is. */
  interface Props { t: T }
  let { t }: Props = $props();
  const mine = __VERSION__;
  type Kept = { at: number; latest: string; hidden: string };
  // The first versions were called 1.0 to 1.2 before they became 0.1 to 0.3: what was kept about those no longer counts.
  const read = (): Kept => { try { if (/"1\.[0-2]\./.test(localStorage.update)) delete localStorage.update; return { at: 0, latest: '', hidden: '', ...JSON.parse(localStorage.update) }; } catch { return { at: 0, latest: '', hidden: '' }; } };
  let kept = $state.raw(read());
  const keep = (patch: Partial<Kept>) => { kept = { ...kept, ...patch }; try { localStorage.update = JSON.stringify(kept); } catch { /* private browsing */ } };
  const shown = $derived(newer(kept.latest, mine) && !(kept.hidden && !newer(kept.latest, kept.hidden)));

  let tried = 0;
  async function check() {
    // After a failure, once an hour.
    if (document.hidden || Date.now() - kept.at < checkEvery || Date.now() - tried < 3600_000) return;
    tried = Date.now();
    try {
      const r = await fetch(`/api/fetch?url=${encodeURIComponent(releaseApi)}`);
      if (r.ok && r.headers.get('X-Status') === '200') keep({ at: Date.now(), latest: latestOf(await r.json()) || kept.latest });
    } catch { /* without internet it waits */ }
  }
  onMount(() => { const first = setTimeout(check, 8000), later = setInterval(check, 60_000); return () => { clearTimeout(first); clearInterval(later); }; });
  const get = () => { if (!native?.browse?.(releasesUrl)) window.open(releasesUrl, '_blank', 'noopener'); };
</script>

{#if shown}
  <div class="update" role="status">
    <Download size="1.25em" />
    <span class="words"><b>{t('updateNew', { v: kept.latest })}</b><small>{t('updateMine', { v: mine })}</small></span>
    <button onclick={() => keep({ hidden: kept.latest })}>{t('updateLater')}</button>
    <button class="get" onclick={get}>{t('updateGet')}</button>
  </div>
{/if}

<style>
  .update { flex: none; display: flex; align-items: center; gap: 10px; margin: 2px 10px 4px; padding: 3px 4px 3px 14px; min-height: 48px; border-radius: calc(var(--radius) * .8); color: var(--accent);
    background: color-mix(in srgb, var(--accent) 16%, var(--card)); border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); }
  .update > :global(svg) { flex: none; }
  .words { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; color: var(--text); }
  .words b { font-weight: 650; }
  small { color: var(--muted); font-size: .85rem; }
  button { flex: none; min-height: 42px; border: 0; border-radius: var(--pill); background: none; color: inherit; font: inherit; font-size: .88rem; font-weight: 600; padding: 0 14px; }
  .get { background: var(--accent); color: var(--on-accent); }
</style>

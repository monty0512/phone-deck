<script lang="ts">
  import Download from '@tabler/icons-svelte/icons/download';
  import { onMount } from 'svelte';
  import type { Lang } from '../../shared/types.ts';
  import { checkEvery, latestOf, newer, newsOf, releaseApi, releasesUrl, saidVersion } from '../../shared/update.ts';
  import { native } from './dictation.ts';
  import type { T } from './i18n.ts';
  import { pcs } from './pcs.svelte.ts';
  import Popup from './Popup.svelte';

  /** A newer Phone Deck: its window comes up once, and then a small button stays. In the app connected by command the app itself looks, downloads and installs; on a PC this only opens the page where it is. */
  interface Props { t: T; lang: Lang; /** Something else is on screen. */ busy: boolean }
  let { t, lang, busy }: Props = $props();
  const mine = __VERSION__;
  type Kept = { at: number; latest: string; hidden: string; es?: string[]; en?: string[] };
  // The first versions were called 1.0 to 1.2 before they became 0.1 to 0.3: what was kept about those no longer counts.
  const read = (): Kept => { try { if (/"1\.[0-2]\./.test(localStorage.update)) delete localStorage.update; return { at: 0, latest: '', hidden: '', ...JSON.parse(localStorage.update) }; } catch { return { at: 0, latest: '', hidden: '' }; } };
  let kept = $state.raw(read());
  const keep = (patch: Partial<Kept>) => { kept = { ...kept, ...patch }; try { localStorage.update = JSON.stringify(kept); } catch { /* private browsing */ } };
  // This page is the app's own: whatever is newer is the app's to say.
  const own = !!native?.newVersion && pcs.options()?.linked === true;
  let offered = $state(own ? native!.newVersion!() : '');
  const latest = $derived(own ? offered : newer(kept.latest, mine) ? saidVersion(kept.latest) : '');
  let open = $state(false);
  $effect(() => { if (!own && latest && kept.hidden !== kept.latest && !busy) { keep({ hidden: kept.latest }); open = true; } });

  let tried = 0;
  async function check() {
    // After a failure, once an hour.
    if (own || document.hidden || Date.now() - kept.at < checkEvery || Date.now() - tried < 3600_000) return;
    tried = Date.now();
    try {
      const r = await fetch(`/api/fetch?url=${encodeURIComponent(releaseApi)}`);
      if (r.ok && r.headers.get('X-Status') === '200') { const a: unknown = await r.json(); keep({ at: Date.now(), latest: latestOf(a) || kept.latest, ...newsOf(a) }); }
    } catch { /* without internet it waits */ }
  }
  onMount(() => { const told = () => { if (own) offered = native!.newVersion!(); }; addEventListener('phonedeck-update', told); const first = setTimeout(check, 8000), later = setInterval(check, 60_000); return () => { removeEventListener('phonedeck-update', told); clearTimeout(first); clearInterval(later); }; });
  const get = () => { if (!native?.browse?.(releasesUrl)) window.open(releasesUrl, '_blank', 'noopener'); };
</script>

{#if latest}
  <button class="new" title={t('updateNew')} aria-label={t('updateChip', { v: latest })} onclick={() => { if (own) native!.showUpdate!(); else open = true; }}><i></i><span>{t('updateChip', { v: latest })}</span></button>
{/if}
{#if open}
  <Popup title={t('updateNew')} closeLabel={t('close')} onclose={() => (open = false)}>
    <div class="body">
      <small>{t('updateMine', { v: latest, m: saidVersion(mine) })}</small>
      {#if kept[lang]?.length}<ul>{#each kept[lang]!.slice(0, 5) as x (x)}<li>{x}</li>{/each}</ul>{/if}
      <small>{t('updateOnPc')}</small>
    </div>
    {#snippet foot()}<div class="acts"><button onclick={() => (open = false)}>{t('updateLater')}</button><button class="get" onclick={() => { open = false; get(); }}><Download size="1.2em" />{t('updateGet')}</button></div>{/snippet}
  </Popup>
{/if}

<style>
  button { border: 0; font: inherit; color: inherit; }
  .new { position: relative; z-index: 1; flex: none; height: 44px; margin: -12px -4px; padding: 0 8px; display: flex; align-items: center; gap: 6px; background: none; font-size: .85rem; white-space: nowrap; }
  .new i { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
  /* Upright only the dot fits. */
  @media (max-width: 640px) { .new { width: 32px; justify-content: center; } .new span { display: none; } }
  .body { display: flex; flex-direction: column; gap: 10px; } small { color: var(--muted); font-size: .88rem; }
  ul { margin: 0; padding: 0 0 0 1.2em; display: flex; flex-direction: column; gap: 6px; } li::marker { color: var(--accent); }
  .acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .acts button { min-height: 46px; display: flex; align-items: center; gap: 8px; padding: 0 18px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); font-weight: 600; }
  .acts .get { background: var(--accent); color: var(--on-accent); }
</style>

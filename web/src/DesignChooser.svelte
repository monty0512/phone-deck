<script lang="ts">
  import Case from '@tabler/icons-svelte/icons/briefcase';
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import Music from '@tabler/icons-svelte/icons/music';
  import News from '@tabler/icons-svelte/icons/news';
  import Check from '@tabler/icons-svelte/icons/check';
  import { compose, focuses, type Focus } from '../../shared/designs.ts';
  import { configure, savePages } from './edits.ts';
  import type { T } from './i18n.ts';
  import { pageName } from './layout.ts';
  import Sheet from './Sheet.svelte';

  /** What the panel is for: one use, several or none, and the pages follow. */
  interface Props { fresh: boolean; t: T; say: (text: string) => void; onclose: () => void; onback?: () => void }
  let { fresh, t, say, onclose, onback }: Props = $props();
  const icons = { work: Case, games: Gamepad, music: Music, daily: News };
  // In the order they are chosen: the first one counts most.
  let chosen = $state.raw<Focus[]>([]);
  let busy = $state(false);
  const toggle = (f: Focus) => { chosen = chosen.includes(f) ? chosen.filter((x) => x !== f) : [...chosen, f]; };
  const result = $derived(compose(chosen).map((p) => pageName(p, t)).join(' · '));
  async function use(picks: Focus[]) {
    busy = true;
    const ok = await savePages(compose(picks));
    busy = false;
    say(ok ? `✓ ${t('designReady')}` : t('actionFailed'));
    if (!ok) return;
    onclose();
    if (!picks.length) configure('editor');
  }
</script>

<Sheet title={t('designAsk')} {t} {onclose} {onback}>
  {#snippet tools()}<span class="hint">{t('designSeveral')}</span>{/snippet}
  <div class="uses">
    {#each focuses as f (f)}
      {@const Icon = icons[f]}{@const at = chosen.indexOf(f)}
      <button class="use" aria-pressed={at >= 0} onclick={() => toggle(f)}><Icon size="2em" /><b>{t(`focus_${f}`)}</b><span>{t(`focus_${f}_help`)}</span>{#if at >= 0}<i>{#if chosen.length > 1}{at + 1}{:else}<Check size="1em" />{/if}</i>{/if}</button>
    {/each}
  </div>
  <p>{chosen.length ? t('designWill', { list: result }) : t(fresh ? 'designNone' : 'designKeeps')}</p>
  <div class="end">
    <button class="soft" disabled={busy} onclick={() => use([])}>{t('designScratch')}</button>
    <span><button class="soft" onclick={() => (chosen = [...focuses])}>{t('designEverything')}</button><button class="go" disabled={busy || !chosen.length} onclick={() => use([...chosen])}>{t('designUse')}</button></span>
  </div>
</Sheet>

<style>
  .hint, p { color: var(--muted); font-size: .92rem; margin: 0; }
  .uses { flex: 1 0 auto; min-height: 8.5rem; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  .use { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 5px; padding: 16px; text-align: left; border: 2px solid var(--line); border-radius: calc(18px * var(--round)); background: var(--glass, var(--card)); color: var(--text); font: inherit; }
  .use > :global(svg) { color: var(--accent); margin-bottom: auto; }
  .use b { font-size: 1.1rem; font-weight: 650; }
  .use span { color: var(--muted); font-size: .86rem; line-height: 1.3; }
  .use[aria-pressed='true'] { border-color: var(--accent); }
  .use i { position: absolute; top: 12px; right: 12px; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); font-style: normal; font-size: .85rem; font-weight: 700; }
  .end { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }
  .end span { display: flex; gap: 10px; }
  @media (orientation: portrait) { .uses { grid-template-columns: 1fr 1fr; } }
</style>

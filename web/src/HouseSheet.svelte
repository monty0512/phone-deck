<script lang="ts">
  import Check from '@tabler/icons-svelte/icons/check';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import { onMount, untrack } from 'svelte';
  import { inside, place, type Page } from '../../shared/layout.ts';
  import type { Thing } from '../../shared/house.ts';
  import { savePages, saveSettings } from './edits.ts';
  import { home } from './house.svelte.ts';
  import { houseIcons } from './houseicons.ts';
  import HouseConnect from './HouseConnect.svelte';
  import type { T } from './i18n.ts';
  import Sheet from './Sheet.svelte';
  import { thingState } from './housewords.ts';

  /** What each person wants to control, room by room, out of all their Home Assistant has. */
  interface Props { chosen: string[]; pages: Page[]; t: T; say: (text: string) => void; onclose: () => void }
  let { chosen, pages, t, say, onclose }: Props = $props();
  let picked = $state(untrack(() => [...chosen])), room = $state('all'), query = $state(''), linking = $state(false), busy = $state(false);
  onMount(() => home.watch());
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const rooms = $derived([...new Set(home.things.map((x) => x.room).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
  const scenes = $derived(home.things.some((x) => x.kind === 'scene')), loose = $derived(rooms.length > 0 && home.things.some((x) => !x.room && x.kind !== 'scene'));
  const chips = $derived<[string, string][]>([['all', t('houseAll')], ...rooms.map((r): [string, string] => [`r:${r}`, r]), ...(scenes ? [['scenes', t('houseScenes')] as [string, string]] : []), ...(loose ? [['none', t('houseNoRoom')] as [string, string]] : [])]);
  const order = ['light', 'switch', 'climate', 'cover', 'lock', 'alarm', 'scene', 'camera', 'media', 'sensor'];
  const shown = $derived(home.things.filter((x) => (room === 'all' || (room === 'scenes' ? x.kind === 'scene' : room === 'none' ? !x.room && x.kind !== 'scene' : x.room === room.slice(2))) && plain(`${x.name} ${x.room}`).includes(plain(query.trim())))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name)));
  function toggle(x: Thing) {
    if (picked.includes(x.id)) picked = picked.filter((id) => id !== x.id);
    else if (picked.length >= 60) say(t('houseMany'));
    else picked = [...picked, x.id];
  }
  const there = $derived(pages.some((p) => inside([...p.phone, ...p.tablet]).some((w) => w.type === 'house')));
  const changed = $derived(picked.join() !== chosen.join());
  async function save() {
    busy = true;
    let ok = await saveSettings({ house: picked });
    const adds = ok && !there && picked.length > 0;
    if (adds) ok = await savePages([...pages, { id: crypto.randomUUID(), name: t('w_house'), icon: 'home', fine: true, phone: [{ ...place('house', 'house', 8, 4), h: 4 }], tablet: [{ ...place('house', 'house', 12, 8), h: 6 }] }]);
    busy = false;
    say(t(!ok ? 'actionFailed' : adds ? 'houseAdded' : 'houseSaved'));
    if (ok) onclose();
  }
</script>

<Sheet title={linking || !home.link?.connected ? t('houseName') : t('housePick')} {t} {onclose} onback={linking ? () => (linking = false) : undefined} dirty={changed && !busy && !linking}>
  {#snippet tools()}{#if home.link?.connected && !linking}
    <button class="soft gear" aria-label={t('houseName')} onclick={() => (linking = true)}><Gear size="1.2em" /></button>
    <button class="go" data-act="house-save" disabled={busy || (!changed && there)} onclick={save}>{t(there ? 'houseSave' : 'houseAdd')}</button>
  {/if}{/snippet}
  {#if linking || (home.link && !home.link.connected)}
    <p class="what">{t('houseWhat')}</p>
    <HouseConnect {t} done={() => { linking = false; void home.fresh(); }} />
  {:else if home.link}
    <div class="bar">
      <input type="search" aria-label={t('houseSearch')} placeholder={t('houseSearch')} bind:value={query} />
      <span class="chips">{#each chips as [id, name] (id)}<button aria-pressed={room === id} onclick={() => (room = id)}>{name}</button>{/each}</span>
    </div>
    {#if home.trouble}<p class="what" role="status">{t(home.trouble === 'bad-token' ? 'house_bad-token' : 'houseLost')}</p>{/if}
    <div class="all">
      {#each shown as x (x.id)}
        {@const Icon = houseIcons[x.kind]} {@const on = picked.includes(x.id)}
        <button class="thing" aria-pressed={on} onclick={() => toggle(x)}>
          <Icon size="1.4em" /><span><b>{x.name}</b><small>{[x.room, thingState(x, t)].filter(Boolean).join(' · ')}</small></span>
          <i class:on>{#if on}<Check size="1.1em" />{:else}<Plus size="1.1em" />{/if}</i>
        </button>
      {:else}{#if home.things.length}<p class="what">{t('houseNone')}</p>{/if}{/each}
    </div>
  {/if}
</Sheet>

<style>
  .what { margin: 0; color: var(--muted); }
  .gear { padding: 0 !important; width: 44px; }
  .bar { position: sticky; top: -4px; z-index: 1; display: flex; align-items: center; gap: 10px; padding: 4px 0; background: var(--bg); }
  input { flex: 0 1 15rem; min-width: 0; min-height: 44px; padding: 6px 14px; border: 1px solid var(--line); border-radius: var(--pill); background: var(--bg); color: var(--text); font: inherit; }
  .chips { flex: 1; min-width: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .chips button { flex: none; min-height: 44px; padding: 6px 16px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; }
  .chips [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .all { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr)); gap: 8px; }
  .thing { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 8px 12px 8px 14px; border: 1px solid var(--line); border-radius: calc(16px * var(--round)); background: var(--glass, var(--card)); color: var(--text); font: inherit; text-align: left; }
  .thing > :global(svg) { flex: none; color: var(--accent); }
  .thing > span { flex: 1; min-width: 0; display: flex; flex-direction: column; } b { font-weight: 550; } b, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } small { color: var(--muted); font-size: .82rem; }
  .thing[aria-pressed='true'] { border-color: var(--accent); }
  i { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--text) 10%, transparent); } i.on { background: var(--accent); color: var(--on-accent); }
  @media (orientation: portrait) { .bar { flex-direction: column; align-items: stretch; } input { flex: none; } .chips { flex: none; } }
</style>

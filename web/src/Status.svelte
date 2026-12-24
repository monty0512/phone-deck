<script lang="ts">
  import Heartbeat from '@tabler/icons-svelte/icons/heartbeat';
  import type { T } from './i18n.ts';
  import { every } from './net.ts';
  import { chosenServices, healthOf, type Health } from './services.ts';

  /** Whether the services someone uses are working, from their official status pages (or whether they answer). */
  interface Props { title: string; text: string; t: T }
  let { title, text, t }: Props = $props();

  const list = $derived(chosenServices(text));
  let health = $state<Record<string, Health>>({});

  $effect(() => {
    const services = list;
    return every(async () => {
      const results = await Promise.all(services.map(async (s) => [s.id, await healthOf(s)] as const));
      health = Object.fromEntries(results);
    }, () => 3 * 60_000);
  });
  const word = (h: Health | undefined) => t(h === 'ok' ? 'statusOk' : h === 'minor' ? 'statusMinor' : h === 'major' ? 'statusMajor' : 'statusUnknown');
  const bad = $derived(list.filter((s) => health[s.id] === 'major' || health[s.id] === 'minor').length);
</script>

<div class="box">
  <div class="status">
    <span class="label"><Heartbeat size="1.1em" />{title || t('w_status')}{#if Object.keys(health).length}<span class="sum" class:bad={bad > 0}>{bad ? t('statusIssues', { n: String(bad) }) : t('statusAllOk')}</span>{/if}</span>
    <div class="rows">
      {#each list as s (s.id)}
        <div class="row"><span class="who">{s.name}</span><span class="state {health[s.id] ?? 'wait'}"><i></i><span class="word">{health[s.id] ? word(health[s.id]) : '…'}</span></span></div>
      {/each}
    </div>
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: status / size; }
  .status { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .sum { margin-left: auto; font-size: .8em; color: var(--ok); }
  .sum.bad { color: var(--warn, #ffd60a); }
  .rows { flex: 1; min-height: 0; display: grid; grid-auto-rows: minmax(1.35rem, 1fr); gap: 2px; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: none; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: clamp(.78rem, 5cqmin, 1rem); }
  .who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .state { display: flex; align-items: center; gap: 6px; color: var(--muted); font-size: .85em; white-space: nowrap; }
  .state i { width: .6em; height: .6em; border-radius: 50%; background: var(--muted); }
  .ok i { background: var(--ok); } .ok { color: var(--ok); }
  .minor i { background: var(--warn, #ffd60a); } .minor { color: var(--warn, #ffd60a); }
  .major i { background: var(--danger); } .major { color: var(--danger); }
  /* Wide: two columns of services. */
  @container status (min-aspect-ratio: 2 / 1) { .rows { grid-template-columns: 1fr 1fr; column-gap: 18px; } }
  @container status (max-width: 11rem) { .word { display: none; } .sum { display: none; } }
</style>

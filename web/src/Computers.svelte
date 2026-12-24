<script lang="ts">
  import Battery from '@tabler/icons-svelte/icons/battery-2';
  import Charging from '@tabler/icons-svelte/icons/battery-charging';
  import Devices from '@tabler/icons-svelte/icons/devices';
  import Dots from '@tabler/icons-svelte/icons/dots-vertical';
  import Lock from '@tabler/icons-svelte/icons/lock';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Heat from '@tabler/icons-svelte/icons/temperature';
  import { onMount } from 'svelte';
  import type { PcView } from '../../shared/desk.ts';
  import type { Snapshot } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import { pcs } from './pcs.svelte.ts';
  import Popup from './Popup.svelte';
  import { whileSeen } from './seen.ts';
  import { systemIcon } from './systems.ts';

  /** Every computer connected, side by side: a tap changes to it, and its three dots lock it or put it to sleep without leaving this one. */
  interface Props { title: string; s: Snapshot; t: T; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, s, t, act, say }: Props = $props();

  let all = $state.raw<PcView[] | null>(null);
  let root = $state<HTMLElement>();
  /** An installed Phone Deck knows only its own computer; there the one on screen is the list. */
  const here = $derived<PcView>({
    id: '', name: s.host, system: /windows/i.test(s.os) ? 'windows' : /mac/i.test(s.os) ? 'mac' : 'linux', viewing: true,
    cpu: s.cpu.pct, mem: s.mem.total ? (s.mem.used / s.mem.total) * 100 : null, temp: s.cpu.temp, battery: s.battery ?? null,
  });
  const list = $derived(all?.length ? all : [here]);
  async function load() { try { all = (await api<{ list: PcView[] }>('GET', '/api/pcs')).list; } catch { /* only this one */ } }
  onMount(() => whileSeen(root!, load, 2500));

  let menu = $state.raw<PcView | null>(null);
  let asking = $state(false);
  async function order(pc: PcView, action: 'lock' | 'suspend') {
    menu = null;
    const r = await (pc.id ? act('/api/pcs', { id: pc.id, action }) : act('/api/system', { action }));
    if (r) say(r.ok ? `✓ ${pc.name}: ${t(action === 'lock' ? 'locked' : 'suspended')}` : t('actionFailed'));
  }
  const add = () => dispatchEvent(new CustomEvent('phonedeck-pcs'));
</script>

{#snippet meter(name: string, v: number | null)}
  <span class="meter"><span class="row"><span>{name}</span><b>{v === null ? '—' : `${Math.round(v)} %`}</b></span><span class="bar"><i style:width="{Math.min(100, v ?? 0)}%" style:background={(v ?? 0) >= 90 ? 'var(--danger)' : 'var(--accent)'}></i></span></span>
{/snippet}

<div class="computers" bind:this={root}>
  <span class="label"><Devices size="1.1em" />{title || t('w_computers')}</span>
  <div class="cards">
    {#each list as pc (pc.id)}
      {@const Icon = systemIcon[pc.system] ?? systemIcon.linux}
      <div class="pc" class:here={pc.viewing}>
        <button class="go" aria-current={pc.viewing ? 'true' : undefined} onclick={() => { if (!pc.viewing) pcs.open(pc.id); }}>
          <span class="head"><Icon size="1.3em" /><b>{pc.name}</b></span>
          <span class="state"><i></i>{t(pc.viewing ? 'pcSeeing' : 'pcTapSee')}</span>
          {@render meter('CPU', pc.cpu)}
          {@render meter(t('memory'), pc.mem)}
          {#if pc.temp !== null || pc.battery}
            <span class="more">
              {#if pc.temp !== null}<span><Heat size="1.1em" />{Math.round(pc.temp)} °C</span>{/if}
              {#if pc.battery}<span class:low={pc.battery.pct <= 15 && !pc.battery.charging}>{#if pc.battery.charging}<Charging size="1.2em" />{:else}<Battery size="1.2em" />{/if}{Math.round(pc.battery.pct)} %</span>{/if}
            </span>
          {/if}
        </button>
        <button class="dots" aria-label={t('pcMenu', { name: pc.name })} aria-haspopup="dialog" onclick={() => { asking = false; menu = pc; }}><Dots size="1.3em" /></button>
      </div>
    {/each}
    {#if pcs.now}<button class="add" onclick={add}><Plus size="1.4em" />{t('pcAddOne')}</button>{/if}
  </div>
</div>

{#if menu}
  {@const pc = menu}
  <Popup title={pc.name} closeLabel={t('close')} onclose={() => (menu = null)}>
    {#if asking}
      <p>{t('pcSuspendAsk', { name: pc.name })}</p>
      <div class="acts"><button onclick={() => (asking = false)}>{t('cancel')}</button><button class="sure" onclick={() => order(pc, 'suspend')}><Moon size="1.2em" />{t('suspend')}</button></div>
    {:else}
      <div class="acts"><button onclick={() => order(pc, 'lock')}><Lock size="1.2em" />{t('lock')}</button><button onclick={() => (asking = true)}><Moon size="1.2em" />{t('suspend')}</button></div>
    {/if}
  </Popup>
{/if}

<style>
  .computers { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
  .cards { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(8.6rem, 100%), 1fr)); grid-auto-rows: minmax(min-content, 1fr); gap: 10px; overflow-y: auto; scrollbar-width: none; overscroll-behavior-y: contain; }
  .pc { position: relative; display: flex; min-width: 0; border: 1.5px solid var(--line); border-radius: calc(var(--radius) * .8); background: color-mix(in srgb, var(--text) 4%, transparent); }
  .pc.here { border-color: var(--accent); }
  .go { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; padding: 10px 12px; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .head { display: flex; align-items: center; gap: 7px; padding-right: 28px; }
  .head b { font-weight: 650; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .head :global(svg) { flex: none; }
  .state { display: flex; align-items: center; gap: 6px; color: var(--muted); font-size: .78rem; white-space: nowrap; overflow: hidden; }
  .state i { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); flex: none; }
  .here .state { color: var(--accent); }
  .meter { display: flex; flex-direction: column; gap: 4px; }
  .row { display: flex; justify-content: space-between; font-size: .8rem; color: var(--muted); }
  .row b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
  .more { display: flex; flex-wrap: wrap; gap: 2px 12px; font-size: .8rem; color: var(--muted); }
  .more span { display: flex; align-items: center; gap: 4px; }
  .low { color: var(--danger); }
  .dots { position: absolute; top: 0; right: 0; width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: var(--muted); padding: 0; }
  .add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 1.5px dashed var(--line); border-radius: calc(var(--radius) * .8); background: none; color: var(--muted); font: inherit; font-size: .88rem; padding: 10px; }
  p { margin: 0; }
  .acts { display: flex; flex-wrap: wrap; gap: 10px; }
  .acts button { flex: 1 1 8rem; min-height: 52px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--line); border-radius: calc(14px * var(--round)); background: none; color: inherit; font: inherit; font-weight: 600; }
  .acts .sure { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  /* Short: the readings side by side, and what matters less goes. */
  @container cell (max-height: 13rem) { .go { gap: 4px; padding: 6px 10px; } .more { display: none; } .state { font-size: .72rem; } }
  @container cell (max-height: 9.5rem) { .state { display: none; } .computers { gap: 6px; } .go { gap: 3px; padding: 4px 10px; } .meter { gap: 2px; } .meter ~ .meter { display: none; } .go { justify-content: space-evenly; }
    /* One computer at a time, whole; the rest by sliding. */
    .cards { grid-auto-rows: 100%; scroll-snap-type: y mandatory; } .cards > * { scroll-snap-align: start; } }
  @container cell (max-width: 13rem) { .state { display: none; } }
  @container cell (max-width: 13rem) and (max-height: 21rem) { .cards { grid-auto-rows: 100%; scroll-snap-type: y mandatory; } .cards > * { scroll-snap-align: start; } }
</style>

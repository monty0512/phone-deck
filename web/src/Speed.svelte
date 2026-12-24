<script lang="ts">
  import Gauge from '@tabler/icons-svelte/icons/gauge';
  import type { SpeedState } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import { every } from './net.ts';

  /** The PC's internet speed: the latest test big, today's tests as bars, a button to measure now. */
  interface Props { title: string; now: number; t: T; say: (text: string) => void }
  let { title, now, t, say }: Props = $props();

  let state = $state<SpeedState | null | undefined>(undefined);
  $effect(() => every(async () => { state = await api<SpeedState | null>('GET', '/api/speed'); }, () => (state?.running ? 2000 : 60_000)));

  const last = $derived(state?.history.at(-1) ?? null);
  const top = $derived(Math.max(1, ...(state?.history ?? []).map((h) => h.down)));
  const ago = (at: number) => { const m = Math.round((now - at) / 60_000); return m < 1 ? t('justNow') : m < 60 ? t('minAgo', { n: String(m) }) : t('hAgo', { n: String(Math.round(m / 60)) }); };
  const fmt = (n: number) => (n >= 100 ? Math.round(n) : n.toFixed(1)).toString();

  async function measure() {
    const r = await api<{ ok: boolean }>('POST', '/api/speed').catch(() => null);
    if (!r?.ok && !state?.running) { say(t('speedFailed')); return; }
    if (state) state = { ...state, running: true };
    say(t('speedRunning'));
  }
</script>

<div class="box">
  <div class="speed">
    <div class="head">
      <span class="label"><Gauge size="1.1em" />{title || t('w_speed')}</span>
      {#if state}<button class="go" disabled={state.running} onclick={measure}>{state.running ? t('measuring') : t('measure')}</button>{/if}
    </div>
    {#if state === undefined}<span class="note">{t('loading')}</span>
    {:else if state === null}<span class="note">{t('windowsOnly')}</span>
    {:else}
      <div class="nums">
        <span><b>{last ? fmt(last.down) : '—'}</b><small>Mbps ↓</small></span>
        <span><b>{last ? fmt(last.up) : '—'}</b><small>Mbps ↑</small></span>
        <span><b>{last ? Math.round(last.ping) : '—'}</b><small>ms</small></span>
      </div>
      <div class="bars" aria-hidden="true">
        {#each state.history as h (h.at)}<i class:latest={h === last} class:low={h.down < top * 0.5} style:height="{Math.max(6, (h.down / top) * 100)}%"></i>{/each}
      </div>
      <div class="foot"><span>{t('speedToday')}</span><span>{state.running ? t('measuring') : last ? ago(last.at) : state.problem ? t('speedFailed') : t('speedNone')}</span></div>
    {/if}
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: speed / size; }
  .speed { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex: none; }
  .go.go { min-height: 0; border: 0; border-radius: var(--pill); padding: 3px 12px; font: inherit; font-size: .8rem; background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
  .go:disabled { opacity: .6; }
  .nums { display: flex; gap: clamp(10px, 5cqw, 28px); align-items: flex-end; flex: none; }
  .nums span { display: flex; align-items: baseline; gap: 4px; }
  .nums b { font-size: clamp(1.1rem, 13cqmin, 2.4rem); font-weight: 650; font-variant-numeric: tabular-nums; line-height: 1; }
  .nums small { color: var(--muted); font-size: clamp(.65rem, 4cqmin, .85rem); }
  .bars { flex: 1; min-height: 0; display: flex; align-items: flex-end; gap: 3px; }
  .bars i { flex: 1; max-width: 22px; border-radius: 3px; background: color-mix(in srgb, var(--ok) 35%, transparent); }
  .bars i.low { background: color-mix(in srgb, var(--warn, #ffd60a) 55%, transparent); }
  .bars i.latest { background: var(--ok); }
  .foot { display: flex; justify-content: space-between; color: var(--muted); font-size: .72rem; flex: none; }
  @container speed (max-height: 6rem) { .bars, .foot { display: none; } }
  @container speed (max-width: 13rem) { .nums { flex-direction: column; align-items: flex-start; gap: 2px; } .bars, .foot { display: none; } }
</style>

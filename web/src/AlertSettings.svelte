<script lang="ts">
  import { aiAlerts, alertLimits, alertWays, fullAlerts, pcAlerts, type AlertKind, type AlertRule } from '../../shared/alerts.ts';
  import type { Settings } from '../../shared/types.ts';
  import { alertIcons } from './alerts.ts';
  import type { Key, T } from './i18n.ts';

  interface Props { s: Settings; t: T; set: (patch: Partial<Settings>) => Promise<unknown>; /** Claude's own alerts instead of the PC's. */ claude?: boolean }
  let { s, t, set, claude = false }: Props = $props();
  const rules = $derived(fullAlerts(s.alerts));
  const units: Record<AlertKind, string> = { gpuTemp: '°C', cpuTemp: '°C', mem: '%', disk: 'GB', net: '', download: '', meeting: 'min', aiDone: '', aiAsk: '', aiLimit: '%', aiReset: '' };
  const change = (kind: AlertKind, patch: Partial<AlertRule>) => set({ alerts: { ...rules, [kind]: { ...rules[kind], ...patch } } });
  function limit(kind: AlertKind, input: HTMLInputElement) {
    const { min, max } = alertLimits[kind]!, n = Math.round(Number(input.value));
    // Out of reach goes to the nearest one that works; something that is no number goes back.
    const next = Number.isFinite(n) && input.value.trim() ? Math.min(max, Math.max(min, n)) : rules[kind].limit;
    input.value = String(next);
    if (next !== rules[kind].limit) void change(kind, { limit: next });
  }
</script>

<div class="card">
  <h2>{t(claude ? 'aiAlerts' : 'alerts')}</h2>
  <p class="muted">{t(claude ? 'aiAlertsHelp' : 'alertsHelp')}</p>
  {#each claude ? aiAlerts : pcAlerts as kind (kind)}
    {@const Icon = alertIcons[kind]}
    {@const r = rules[kind]}
    <div class="alert" class:off={!alertWays.some((w) => r[w])}>
      <Icon size={20} />
      <span class="name"><b>{t(`alert_${kind}` as Key)}</b><small>{t(`alert_${kind}_help` as Key)}</small></span>
      {#if alertLimits[kind]}
        <label class="limit"><input type="number" inputmode="numeric" min={alertLimits[kind]!.min} max={alertLimits[kind]!.max} value={r.limit} aria-label="{t(`alert_${kind}` as Key)}: {t('alertLimit')}" onchange={(e) => limit(kind, e.currentTarget)} />{units[kind]}</label>
      {/if}
      <span class="ways">{#each alertWays as way}<button aria-pressed={r[way]} onclick={() => change(kind, { [way]: !r[way] })}>{t(`alertWay_${way}` as Key)}</button>{/each}</span>
    </div>
  {/each}
  <p class="muted">{t(claude ? 'aiAlertsNote' : 'alertsNote')}</p>
</div>

<style>
  .alert { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 8px 14px; padding: 10px 0; border-top: 1px solid var(--line); }
  .alert > :global(svg) { color: var(--accent); }
  .off > :global(svg), .off .name { opacity: .55; }
  .name small { display: block; color: var(--muted); font-size: .82rem; }
  .limit { display: flex; align-items: center; gap: 6px; color: var(--muted); }
  .limit input { width: 4.6rem; text-align: right; }
  .ways { display: flex; gap: 6px; grid-column: 4; }
  .ways button { padding: 7px 12px; font-size: .85rem; color: var(--muted); }
  .ways [aria-pressed='true'] { outline: 0; border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  @media (max-width: 760px) { .alert { grid-template-columns: auto minmax(0, 1fr) auto; } .ways { grid-column: 2 / -1; } }
</style>

<script lang="ts">
  import { aiAlerts, alertLimits, alertWays, fullAlerts, pcAlerts, type AlertKind, type AlertRule } from '../../shared/alerts.ts';
  import type { Settings } from '../../shared/types.ts';
  import Banner from '@tabler/icons-svelte/icons/layout-navbar';
  import Vibrate from '@tabler/icons-svelte/icons/device-mobile-vibration';
  import Sound from '@tabler/icons-svelte/icons/volume';
  import { alertIcons } from './alerts.ts';
  import type { Key, T } from './i18n.ts';
  import Told from './Told.svelte';

  interface Props { s: Settings; t: T; set: (patch: Partial<Settings>) => Promise<unknown>; /** Claude's own alerts instead of the PC's. */ claude?: boolean }
  let { s, t, set, claude = false }: Props = $props();
  const rules = $derived(fullAlerts(s.alerts));
  const faces = { banner: Banner, vibrate: Vibrate, sound: Sound } as const;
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

<section class="card">
  <Told title={t(claude ? 'aiAlerts' : 'alertsEach')} {t} text={[t(claude ? 'aiAlertsHelp' : 'alertsHelp'), t(claude ? 'aiAlertsNote' : 'alertsNote')]}>
    <span class="key">{#each alertWays as way (way)}{@const Way = faces[way]}<span><Way size={16} />{t(`alertWay_${way}` as Key)}</span>{/each}</span>
  </Told>
  <div class="tiles">
  {#each claude ? aiAlerts : pcAlerts as kind (kind)}
    {@const Icon = alertIcons[kind]}
    {@const r = rules[kind]}
    {@const name = t(`alert_${kind}` as Key)}
    <div class="alert" class:off={!alertWays.some((w) => r[w])}>
      <span class="face"><Icon size={18} /></span>
      <span class="name"><b>{name}</b><small>{t(`alert_${kind}_help` as Key)}</small></span>
      {#if alertLimits[kind]}
        <label class="limit"><input type="number" inputmode="numeric" min={alertLimits[kind]!.min} max={alertLimits[kind]!.max} value={r.limit} aria-label="{name}: {t('alertLimit')}" onchange={(e) => limit(kind, e.currentTarget)} />{units[kind]}</label>
      {/if}
      <span class="ways">{#each alertWays as way (way)}{@const Way = faces[way]}{@const says = t(`alertWay_${way}` as Key)}<button data-way={way} aria-pressed={r[way]} aria-label="{name}: {says}" title={says} onclick={() => change(kind, { [way]: !r[way] })}><Way size={18} /></button>{/each}</span>
    </div>
  {/each}
  </div>
</section>

<style>
  .card { gap: 0; padding: 10px 16px; }
  .key { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-left: auto; color: var(--muted); font-size: .82rem; } .key > span { display: flex; align-items: center; gap: 5px; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 25rem), 1fr)); gap: 0 28px; }
  .alert { display: flex; align-items: center; gap: 8px 12px; min-height: 54px; padding: 6px 0; border-top: 1px solid var(--line); }
  .face { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: calc(9px * var(--round)); background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); }
  .off .face { background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--muted); }
  .off .name { color: var(--muted); }
  .name { flex: 1; min-width: 0; line-height: 1.25; }
  .name small { display: block; color: var(--muted); font-size: .78rem; }
  .limit { flex: none; display: flex; align-items: center; gap: 5px; color: var(--muted); font-size: .88rem; }
  .limit input { width: 3.9rem; padding: 6px 8px; text-align: right; }
  .ways { flex: none; display: flex; gap: 5px; }
  .ways button { display: grid; place-items: center; width: 38px; height: 36px; padding: 0; color: var(--muted); }
  .ways [aria-pressed='true'] { outline: 0; border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  @media (max-width: 520px) { .alert { flex-wrap: wrap; } .name { flex-basis: 60%; } .ways { margin-left: auto; } }
</style>

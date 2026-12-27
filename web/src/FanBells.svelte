<script lang="ts">
  import { leagueOf, type Fan } from '../../shared/fans.ts';
  import { clocks } from './clocks.svelte.ts';
  import { isEsport, needsKey } from './esports.ts';
  import type { Key, T } from './i18n.ts';
  import { hasGoals, leagueById } from './matches.svelte.ts';
  import Popup from './Popup.svelte';
  import { wordOf } from './sports.ts';

  /** What one who is followed warns about, and whether they go on the calendar. */
  interface Props { fan: Fan; fans: Fan[]; t: T; save: (fans: Fan[]) => void; say: (text: string) => void; onclose: () => void }
  let { fan, fans, t, save, say, onclose }: Props = $props();
  const l = $derived(leagueById(leagueOf(fan)));
  const bells = $derived((['start', 'goals', 'end'] as const).filter((b) => (b === 'goals' ? hasGoals(l) : b === 'end' ? !(l && isEsport(l)) || needsKey(l) : true)));
  const change = (to: Partial<Fan>) => save(fans.map((f) => (f.id === fan.id ? { ...f, ...to } : f)));
</script>

<Popup title={t('spAlertsOf', { name: fan.name })} closeLabel={t('close')} {onclose}>
  <div class="bells">
    {#each bells as b (b)}<label><span>{t(`spBell_${b}` as Key)}</span><input type="checkbox" role="switch" checked={fan[b]} onchange={(e) => change({ [b]: e.currentTarget.checked })} /></label>{/each}
    <label><span>{t('spCalendar')}</span><input type="checkbox" role="switch" checked={fan.cal} onchange={(e) => { const on = e.currentTarget.checked; change({ cal: on }); say(t(wordOf(l, on ? 'spCalOn' : 'spCalOff'))); }} /></label>
  </div>
  <small>{t(clocks.always ? 'spBellHelp' : 'spBellHere')}</small>
  <button class="off" onclick={() => { onclose(); save(fans.filter((x) => x.id !== fan.id)); }}>{t('spUnfollow')}</button>
</Popup>

<style>
  label { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; font-size: .96rem; }
  small { color: var(--muted); font-size: .8rem; }
  .off { flex: none; align-self: flex-start; min-height: 42px; padding: 6px 18px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--danger); font: inherit; font-weight: 600; touch-action: manipulation; }
</style>

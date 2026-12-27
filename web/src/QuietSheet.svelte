<script lang="ts">
  import Alarm from '@tabler/icons-svelte/icons/alarm';
  import Game from '@tabler/icons-svelte/icons/device-gamepad-2';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Phone from '@tabler/icons-svelte/icons/phone';
  import Screen from '@tabler/icons-svelte/icons/device-desktop';
  import Video from '@tabler/icons-svelte/icons/video';
  import { tomorrow, type Quiet, type Why } from '../../shared/quiet.ts';
  import type { Lang } from '../../shared/types.ts';
  import { saveSettings } from './edits.ts';
  import type { T } from './i18n.ts';
  import Popup from './Popup.svelte';

  /** Not to be disturbed: for how long, when it starts by itself and what still gets through. */
  interface Props { quiet: Quiet; why: Why; now: number; lang: Lang; t: T; say: (text: string) => void; onclose: () => void; onback?: () => void }
  let { quiet, why, now, lang, t, say, onclose, onback }: Props = $props();
  // Shown at once; what the PC answers comes with the settings.
  let trial = $state<Partial<Quiet>>({});
  const q = $derived({ ...quiet, ...trial });
  async function set(patch: Partial<Quiet>) {
    const next = { ...q, ...patch };
    trial = { ...trial, ...patch };
    if (!(await saveSettings({ quiet: next }))) { trial = {}; say(t('actionFailed')); }
  }
  let chosen = $state('');
  const byHand = $derived(q.until < 0 || q.until > now);
  const spans = [['half', 'quiet30', () => Date.now() + 30 * 60_000], ['hour', 'quiet60', () => Date.now() + 3600_000], ['tomorrow', 'quietTomorrow', () => tomorrow(new Date(), q.to)], ['always', 'quietAlways', () => -1]] as const;
  const on = (id: string) => byHand && (q.until < 0 ? id === 'always' : id === chosen);
  const pick = (id: string, at: () => number) => { if (on(id)) { chosen = ''; void set({ until: 0 }); } else { chosen = id; void set({ until: at() }); } };
  const hour = (ms: number) => new Date(ms).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const told = $derived(byHand ? (q.until < 0 ? t('quietOnAlways') : t('quietUntil', { at: hour(q.until) })) : why && why !== 'hand' ? t(`quietWhy_${why}`) : t('quietOff'));
</script>

<Popup wide title={t('quiet')} closeLabel={t('close')} {t} {onclose} {onback} both>
  <p class="state" class:on={byHand || !!why} role="status"><Moon size="1.2em" /><span>{told}</span>{#if byHand}<button data-act="quiet-off" onclick={() => { chosen = ''; void set({ until: 0 }); }}>{t('quietStop')}</button>{/if}</p>
  <div class="spans">{#each spans as [id, key, at] (id)}<button data-span={id} aria-pressed={on(id)} onclick={() => pick(id, at)}>{t(key)}</button>{/each}</div>
  <div class="two">
    <section>
      <h3>{t('quietAuto')}</h3>
      <label><Game size="1.2em" /><span>{t('quietGame')}</span><input type="checkbox" role="switch" checked={q.game} onchange={(e) => set({ game: e.currentTarget.checked })} /></label>
      <label><Video size="1.2em" /><span>{t('quietMeeting')}</span><input type="checkbox" role="switch" checked={q.meeting} onchange={(e) => set({ meeting: e.currentTarget.checked })} /></label>
      <label><Moon size="1.2em" /><span>{t('quietNight')}</span><input type="checkbox" role="switch" checked={q.night} onchange={(e) => set({ night: e.currentTarget.checked })} /></label>
      {#if q.night}<div class="hours"><input type="time" aria-label={t('quietFrom')} value={q.from} onchange={(e) => e.currentTarget.value && set({ from: e.currentTarget.value })} />–<input type="time" aria-label={t('quietTo')} value={q.to} onchange={(e) => e.currentTarget.value && set({ to: e.currentTarget.value })} /></div>{/if}
    </section>
    <section>
      <h3>{t('quietLets')}</h3>
      <label class="fixed"><Alarm size="1.2em" /><span>{t('quietAlarms')}</span><small>{t('quietEver')}</small></label>
      <label><Phone size="1.2em" /><span>{t('quietCalls')}</span><input type="checkbox" role="switch" checked={q.calls} onchange={(e) => set({ calls: e.currentTarget.checked })} /></label>
      <label><Screen size="1.2em" /><span>{t('quietPc')}</span><input type="checkbox" role="switch" checked={q.pc} onchange={(e) => set({ pc: e.currentTarget.checked })} /></label>
    </section>
  </div>
</Popup>

<style>
  .state { display: flex; align-items: center; gap: 10px; margin: 0; min-height: 40px; color: var(--muted); font-size: .95rem; } .state > :global(svg) { flex: none; } .state span { flex: 1; min-width: 0; } .on { color: var(--accent); }
  button { font: inherit; border: 0; color: var(--text); background: color-mix(in srgb, var(--text) 9%, transparent); border-radius: var(--pill); min-height: 44px; padding: 6px 14px; }
  .state button { min-height: 40px; }
  .spans { display: flex; gap: 8px; } .spans button { flex: 1 1 0; min-width: 0; line-height: 1.15; }
  .spans [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
  h3 { margin: 4px 0; font-size: .85rem; font-weight: 600; color: var(--muted); }
  label { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: .95rem; line-height: 1.2; } label > :global(svg) { flex: none; color: var(--muted); } label span { flex: 1; min-width: 0; } small { color: var(--muted); font-size: .82rem; }
  input[type='checkbox'] { appearance: none; flex: none; position: relative; width: 46px; height: 28px; margin: 0; border-radius: 14px; background: color-mix(in srgb, var(--text) 28%, transparent); }
  input[type='checkbox']::after { content: ''; position: absolute; top: 4px; left: 4px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left .15s; }
  input:checked { background: var(--accent); } input:checked::after { left: 22px; }
  .hours { display: flex; align-items: center; gap: 8px; color: var(--muted); } input[type='time'] { flex: 1; min-width: 0; min-height: 44px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--bg); color: var(--text); font: inherit; padding: 4px 10px; }
  @media (orientation: portrait) { .two { grid-template-columns: minmax(0, 1fr); gap: 8px; } .spans { display: grid; grid-template-columns: 1fr 1fr; } }
</style>

<script lang="ts">
  import ClockPower from '@tabler/icons-svelte/icons/clock-stop';
  import type { Timer, TimerAction } from '../../shared/desk.ts';
  import type { Lang } from '../../shared/types.ts';
  import type { Key, T } from './i18n.ts';
  import './desk.css';

  interface Props { title: string; timer: Timer | null; lang: Lang; now: number; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void; sure: (key: string) => boolean }
  let { title, timer, lang, now, t, act, say, sure }: Props = $props();

  let action = $state<TimerAction>('suspend');
  const choices: [number | null, Key][] = [[15, 'min15'], [30, 'min30'], [60, 'hour1'], [120, 'hour2'], [null, 'afterMusic']];
  const left = $derived(timer?.at ? Math.max(0, timer.at - now) : 0);
  const clock = (ms: number) => { const s = Math.ceil(ms / 1000), two = (n: number) => String(n).padStart(2, '0'); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };

  async function start(minutes: number | null) {
    if (action === 'shutdown' && !sure('timer-shutdown')) return;
    const r = await act<{ timer: Timer }>('/api/timer', { action, minutes, afterMedia: minutes === null });
    if (r) say(`✓ ${t(`timer_${action}` as Key)}`);
  }
  const cancel = () => act('/api/timer', { cancel: true });
</script>

<div class="desk">
  <span class="label"><ClockPower size="1.1em" />{title || t('shutdownTimer')}</span>
  {#if timer}
    <div class="big">
      {#if timer.at}<b>{clock(left)}</b>{:else}<b class="music">♪</b>{/if}
      <small class="small">{timer.afterMedia && !timer.at ? t('timerAfterMusic', { action: t(`timer_${timer.action}` as Key) }) : t('timerAt', { action: t(`timer_${timer.action}` as Key), time: new Date(timer.at!).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' }) })}</small>
    </div>
    <button class="primary" onclick={cancel}>{t('cancel')}</button>
  {:else}
    <div class="chips row">{#each ['suspend', 'shutdown', 'lock'] as const as a}<button class="chip" aria-pressed={action === a} onclick={() => (action = a)}>{t(`timer_${a}` as Key)}</button>{/each}</div>
    <div class="chips row">{#each choices.filter(([m]) => m) as [m, k]}<button class="chip" onclick={() => start(m)}>{t(k)}</button>{/each}</div>
    <div class="chips row"><button class="chip" onclick={() => start(null)}>♪ {t('afterMusic')}</button></div>
  {/if}
</div>

<style>
  .big { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; text-align: center; }
  .big b { font-size: 2.1rem; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: .02em; }
  .music { animation: beat 1.6s ease-in-out infinite; }
  @keyframes beat { 50% { transform: scale(1.12); } }
  /* Every choice visible: each row shares the widget's width, and a long name takes two lines. */
  .chips.row { display: flex; flex-wrap: nowrap; gap: 6px; flex: 1 1 0; min-height: 0; max-height: 3.4rem; }
  .chips.row .chip.chip { flex: 1 1 0; min-width: 0; min-height: 0; padding: 4px 6px; justify-content: center; text-align: center;
    white-space: nowrap; line-height: 1.1; font-size: clamp(.78rem, 5cqmin, 1rem); }
  @container cell (max-width: 13rem) { .chips.row { gap: 4px; } .chips.row .chip.chip { padding: 4px 2px; font-size: .72rem; letter-spacing: -.01em; } }
</style>

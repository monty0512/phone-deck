<script lang="ts" module>
  const minutes = { focus: 25, rest: 5 };
  type State = { mode: 'focus' | 'rest'; endsAt: number | null; left: number };
  const fresh = (mode: State['mode']): State => ({ mode, endsAt: null, left: minutes[mode] * 60_000 });

  // Kept on the device, so reloading the panel does not lose the timer.
  function load(): State {
    try {
      const s = JSON.parse(localStorage.pomodoro);
      if (s.mode in minutes && Number.isFinite(s.left)) return s;
    } catch { /* first use */ }
    return fresh('focus');
  }
  // One timer, however many pages show it.
  const shared = $state({ timer: load() });
</script>

<script lang="ts">
  import Pause from '@tabler/icons-svelte/icons/player-pause';
  import Play from '@tabler/icons-svelte/icons/player-play';
  import Again from '@tabler/icons-svelte/icons/rotate';
  import Clock from '@tabler/icons-svelte/icons/clock-play';
  import { onMount } from 'svelte';
  import type { T } from './i18n.ts';

  let { title, t, now }: { title: string; t: T; now: number } = $props();
  $effect(() => { localStorage.pomodoro = JSON.stringify(shared.timer); });

  const left = $derived(shared.timer.endsAt === null ? shared.timer.left : Math.max(0, shared.timer.endsAt - now));
  const clock = $derived(`${Math.floor(Math.ceil(left / 1000) / 60)}:${String(Math.ceil(left / 1000) % 60).padStart(2, '0')}`);
  $effect(() => { if (shared.timer.endsAt !== null && left === 0) shared.timer = fresh(shared.timer.mode === 'focus' ? 'rest' : 'focus'); });

  // A button on the Control page can start it.
  function begin() { if (shared.timer.endsAt === null) shared.timer = { ...fresh('focus'), endsAt: Date.now() + minutes.focus * 60_000 }; }

  onMount(() => { addEventListener('pomodoro', begin); return () => removeEventListener('pomodoro', begin); });

  function toggle() {
    shared.timer = shared.timer.endsAt === null ? { ...shared.timer, endsAt: Date.now() + shared.timer.left } : { ...shared.timer, endsAt: null, left };
  }
</script>

<span class="label"><Clock size="1.1em" />{title || t('pomodoro')} · {t(shared.timer.mode)}</span>
<span class="value">{clock}</span>
<div class="bar"><i style:width="{100 - (left / (minutes[shared.timer.mode] * 60_000)) * 100}%" style:background="var(--ok)"></i></div>
<div class="actions">
  <button onclick={toggle} aria-label={t(shared.timer.endsAt === null ? 'start' : 'pause')}><span class="long">{t(shared.timer.endsAt === null ? 'start' : 'pause')}</span><span class="short">{#if shared.timer.endsAt === null}<Play size="1.3em" />{:else}<Pause size="1.3em" />{/if}</span></button>
  <button onclick={() => (shared.timer = fresh('focus'))} aria-label={t('reset')}><span class="long">{t('reset')}</span><span class="short"><Again size="1.3em" /></span></button>
</div>

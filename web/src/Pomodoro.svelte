<script lang="ts">
  import Pause from '@tabler/icons-svelte/icons/player-pause';
  import Play from '@tabler/icons-svelte/icons/player-play';
  import Again from '@tabler/icons-svelte/icons/rotate';
  import Clock from '@tabler/icons-svelte/icons/clock-play';
  import { onMount } from 'svelte';
  import type { T } from './i18n.ts';
  import { pomodoro } from './pomodoro.svelte.ts';

  let { title, t, now }: { title: string; t: T; now: number } = $props();
  $effect(() => pomodoro.tick(now));
  onMount(() => { const begin = () => pomodoro.begin(); addEventListener('pomodoro', begin); return () => removeEventListener('pomodoro', begin); });
  const verb = $derived(t(pomodoro.going ? 'pause' : 'start'));
</script>

<span class="label"><Clock size="1.1em" />{title || t('pomodoro')} · {t(pomodoro.mode)}</span>
<span class="value">{pomodoro.clock(now)}</span>
<div class="bar"><i style:width="{pomodoro.done(now)}%" style:background="var(--ok)"></i></div>
<div class="actions">
  <button onclick={() => pomodoro.toggle()} aria-label={verb}><span class="long">{verb}</span><span class="short">{#if pomodoro.going}<Pause size="1.3em" />{:else}<Play size="1.3em" />{/if}</span></button>
  <button onclick={() => pomodoro.reset()} aria-label={t('reset')}><span class="long">{t('reset')}</span><span class="short"><Again size="1.3em" /></span></button>
</div>

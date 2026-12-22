<script lang="ts">
  import type { Placed } from '../../shared/layout.ts';
  import type { T } from './i18n.ts';
  import type { Live } from './live.svelte.ts';
  import Game from './Game.svelte';
  import { heroOf } from './hero.ts';
  import Media from './Media.svelte';
  import Meeting from './Meeting.svelte';
  import Widget from './Widget.svelte';

  /** The large card of the home page: what matters now, or the time and the weather when nothing does. */
  interface Props { w: Placed; live: Live; t: T; now: number; wide: boolean; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { w, live, t, now, wide, act, say }: Props = $props();
  const s = $derived(live.snap!), settings = $derived(live.settings!);
  const hero = $derived(heroOf(s, live.calendar, now));
</script>

{#if hero === 'meeting'}<Meeting title={w.title} {s} view={live.calendar} notes={live.notes} lang={settings.lang} {t} {now} {act} {say} />
{:else if hero === 'game'}<Game title={w.title} {s} {now} {t} {act} {say} />
{:else if hero === 'music'}<Media {w} {s} {t} {now} {wide} {act} />
{:else}<Widget w={{ ...w, type: 'clock', look: s.weather ? 'sky' : 'full' }} {wide} {s} {settings} history={live.history} {t} {now} onmedia={() => {}} onkill={() => {}} />{/if}

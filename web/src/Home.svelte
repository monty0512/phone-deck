<script lang="ts">
  import { lockedNow } from './screenlock.svelte.ts';
  import HomeIcon from '@tabler/icons-svelte/icons/home';
  import Bulb from '@tabler/icons-svelte/icons/bulb';
  import Tv from '@tabler/icons-svelte/icons/device-tv';
  import Air from '@tabler/icons-svelte/icons/air-conditioning';
  import Door from '@tabler/icons-svelte/icons/door';
  import Camera from '@tabler/icons-svelte/icons/camera';
  import Plug from '@tabler/icons-svelte/icons/plug';
  import Speaker from '@tabler/icons-svelte/icons/device-speaker';
  import Fan from '@tabler/icons-svelte/icons/propeller';
  import Lock from '@tabler/icons-svelte/icons/lock';
  import Temp from '@tabler/icons-svelte/icons/temperature';
  import Robot from '@tabler/icons-svelte/icons/robot';
  import type { T } from './i18n.ts';
  import { native } from './dictation.ts';

  /**
   * Shortcuts to Google Home: Google lets no other app switch devices, so each button opens
   * the Google Home app (its main screen) and the device is one tap away there.
   */
  interface Props { title: string; text: string; t: T; say: (text: string) => void }
  let { title, text, t, say }: Props = $props();

  const icons: [RegExp, typeof Bulb][] = [
    [/luz|luces|l[aá]mpara|foco|light|lamp|bulb/i, Bulb], [/tv|tele|chromecast/i, Tv], [/aire|a\/c|\bac\b|clima|air/i, Air],
    [/puerta|garaje|door|garage/i, Door], [/c[aá]mara|camera|timbre|doorbell/i, Camera], [/enchufe|plug|toma/i, Plug],
    [/parlante|altavoz|bocina|m[uú]sica|speaker|nest|music/i, Speaker], [/ventilador|fan/i, Fan], [/cerradura|lock/i, Lock],
    [/termostato|calefac|thermostat|heat/i, Temp], [/aspiradora|robot|vacuum/i, Robot],
  ];
  const iconOf = (name: string) => icons.find(([re]) => re.test(name))?.[1] ?? HomeIcon;
  const names = $derived.by(() => {
    const list = text.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12);
    return list.length ? list : [t('homeLights'), t('homeTv'), t('homeAir'), t('homeCameras')];
  });

  function open() {
    if (lockedNow()) { say(t('lockBlocksApps')); return; }
    if (native?.openHome) { if (!native.openHome()) say(t('homeMissing')); return; }
    window.open('https://home.google.com/', '_blank', 'noopener');
  }
</script>

<div class="box">
  <div class="home">
    <span class="label"><HomeIcon size="1.1em" />{title || t('w_home')}</span>
    <div class="grid">
      {#each names as name, i (i)}
        {@const Icon = iconOf(name)}
        <button class="key" onclick={open}><Icon size="1.6em" /><span>{name}</span></button>
      {/each}
    </div>
  </div>
</div>

<style>
  .box { flex: 1; min-height: 0; display: flex; container: home / size; }
  .home { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(3.4rem, 1fr)); grid-auto-rows: minmax(0, 1fr); gap: 6px; }
  /* On a tablet nobody else gives it a height. */
  :global(html:not(.phone) .grid:not(.phone)) .box { min-height: 6.5rem; }
  .key.key { min-height: 0; border: 0; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--text);
    font: inherit; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 4px; }
  .key :global(svg) { color: var(--accent); }
  .key span { font-size: .75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
  @container home (max-height: 6rem) { .key span { display: none; } }
  @container home (max-width: 14rem) { .key span { display: none; } .label { display: none; } }
</style>

<script lang="ts">
  import Down from '@tabler/icons-svelte/icons/chevron-down';
  import Gear from '@tabler/icons-svelte/icons/adjustments-horizontal';
  import HouseIcon from '@tabler/icons-svelte/icons/smart-home';
  import Minus from '@tabler/icons-svelte/icons/minus';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Stop from '@tabler/icons-svelte/icons/player-stop';
  import Up from '@tabler/icons-svelte/icons/chevron-up';
  import { onMount } from 'svelte';
  import type { Do, Thing } from '../../shared/house.ts';
  import { home } from './house.svelte.ts';
  import { houseIcons } from './houseicons.ts';
  import { thingState } from './housewords.ts';
  import type { Key, T } from './i18n.ts';
  import Popup from './Popup.svelte';

  /** The things of the house someone chose, each with what can be done with it. What opens a door asks first. */
  interface Props { title: string; chosen: string[]; t: T; say: (text: string) => void }
  let { title, chosen, t, say }: Props = $props();
  onMount(() => home.watch());
  const things = $derived(chosen.flatMap((id) => home.things.find((x) => x.id === id) ?? []));
  const open = () => dispatchEvent(new Event('house-open'));

  let asking = $state.raw<{ x: Thing; ask: Key; d: Do; as: Partial<Thing> } | null>(null), code = $state(''), seen = $state('');
  let tick = $state(Date.now());
  $effect(() => { if (!things.some((x) => x.kind === 'camera')) return; const timer = setInterval(() => { if (!document.hidden) tick = Date.now(); }, seen ? 2000 : 10_000); return () => clearInterval(timer); });

  async function act(d: Do, as: Partial<Thing> = {}) { if (!(await home.act(d, as))) say(t('actionFailed')); }
  function ask(x: Thing, key: Key, service: string, as: Partial<Thing>) { code = ''; asking = { x, ask: key, d: { service, id: x.id }, as }; }
  function yes() { const a = asking!; asking = null; void act({ ...a.d, ...(code && { code }) }, a.as); }
  const domain = (x: Thing) => x.id.split('.')[0];
  function press(x: Thing) {
    if (x.away) return;
    switch (x.kind) {
      case 'light': case 'switch':
        if (domain(x) === 'vacuum') void act({ service: x.on ? 'vacuum.return_to_base' : 'vacuum.start', id: x.id }, { on: !x.on });
        else void act({ service: `${domain(x)}.turn_${x.on ? 'off' : 'on'}`, id: x.id }, { on: !x.on });
        break;
      case 'climate': void act({ service: `climate.turn_${x.on ? 'off' : 'on'}`, id: x.id }, { on: !x.on }); break;
      case 'media': void act({ service: 'media_player.media_play_pause', id: x.id }, { on: !x.on }); break;
      case 'scene': void act({ service: `${domain(x)}.turn_on`, id: x.id }); say(x.name); break;
      case 'lock': ask(x, x.on ? 'houseLockAsk' : 'houseUnlockAsk', x.on ? 'lock.lock' : 'lock.unlock', { on: !x.on }); break;
      case 'alarm': ask(x, x.on ? 'houseDisarmAsk' : 'houseArmAsk', x.on ? 'alarm_control_panel.alarm_disarm' : 'alarm_control_panel.alarm_arm_away', { on: !x.on }); break;
      case 'camera': seen = x.id; break;
      default:
    }
  }
  function move(x: Thing, how: 'open' | 'close' | 'stop') {
    const as = how === 'stop' ? {} : { on: how === 'open' };
    if (x.guarded && how !== 'stop') ask(x, how === 'open' ? 'houseOpenAsk' : 'houseCloseAsk', `cover.${how}_cover`, as);
    else void act({ service: `cover.${how}_cover`, id: x.id }, as);
  }
  /** Several taps in a row are one change. */
  let wanted: Record<string, number> = {}, waits: Record<string, ReturnType<typeof setTimeout>> = {};
  function warm(x: Thing, by: number) {
    const to = Math.min(x.most, Math.max(x.least, Math.round(((wanted[x.id] ?? x.target ?? x.temp ?? 20) + by * x.step) * 10) / 10));
    wanted[x.id] = to;
    home.things = home.things.map((y) => (y.id === x.id ? { ...y, target: to } : y));
    clearTimeout(waits[x.id]);
    waits[x.id] = setTimeout(() => { delete wanted[x.id]; void act({ service: 'climate.set_temperature', id: x.id, temperature: to }, { target: to }); }, 700);
  }
  const bright = (x: Thing, level: number) => (level < 1 ? act({ service: 'light.turn_off', id: x.id }, { on: false, level: 0 }) : act({ service: 'light.turn_on', id: x.id, brightness: level }, { on: true, level }));
  const picture = (id: string) => `/api/house/camera?id=${encodeURIComponent(id)}&t=${tick}`;
  const pressed = (x: Thing) => !['cover', 'sensor'].includes(x.kind);
</script>

<div class="house">
  <span class="label"><HouseIcon size="1.1em" /><span>{title || t('w_house')}</span><button class="pick" aria-label={t('housePick')} onclick={open}><Gear size="1.15em" /></button></span>
  {#if !chosen.length || home.link?.connected === false}
    <button class="none" onclick={open}><HouseIcon size="1.8em" /><span>{t('houseEmpty')}</span></button>
  {:else if home.trouble && !things.length}<button class="none" onclick={open}><span>{t(home.trouble === 'bad-token' ? 'house_bad-token' : 'houseLost')}</span></button>
  {:else}
    <div class="things">
      {#each things as x (x.id)}
        {@const Icon = houseIcons[x.kind]}
        <div class="thing {x.kind}" class:on={x.on && x.kind !== 'sensor'} class:away={x.away} class:lost={!!home.trouble}>
          {#if x.kind === 'camera' && !x.away}<img src={picture(x.id)} alt="" onerror={(e) => ((e.currentTarget as HTMLElement).style.visibility = 'hidden')} onload={(e) => ((e.currentTarget as HTMLElement).style.visibility = '')} />{/if}
          <svelte:element this={pressed(x) ? 'button' : 'div'} class="face" role={pressed(x) ? 'button' : undefined} data-thing={x.id} onclick={pressed(x) ? () => press(x) : undefined}>
            <Icon size="1.45em" /><span><b>{x.name}</b><small>{thingState(x, t)}</small></span>
          </svelte:element>
          {#if x.kind === 'light' && x.level !== null && !x.away}
            <input type="range" min="0" max="100" aria-label="{t('houseBright')}: {x.name}" value={x.on ? x.level : 0} style:--at="{x.on ? x.level : 0}%" oninput={(e) => e.currentTarget.style.setProperty('--at', `${e.currentTarget.value}%`)} onchange={(e) => bright(x, Number(e.currentTarget.value))} />
          {:else if x.kind === 'climate' && !x.away}
            <div class="keys"><button aria-label={t('houseCooler')} onclick={() => warm(x, -1)}><Minus size="1.1em" /></button><b>{x.target === null ? '–' : `${x.target}°`}</b><button aria-label={t('houseWarmer')} onclick={() => warm(x, 1)}><Plus size="1.1em" /></button></div>
          {:else if x.kind === 'cover' && !x.away}
            <div class="keys"><button aria-label={t('houseUp')} onclick={() => move(x, 'open')}><Up size="1.2em" /></button><button aria-label={t('houseStop')} onclick={() => move(x, 'stop')}><Stop size="1.05em" /></button><button aria-label={t('houseDown')} onclick={() => move(x, 'close')}><Down size="1.2em" /></button></div>
          {/if}
        </div>
      {/each}
      <button class="thing also" onclick={open}><Gear size="1.3em" /><span>{t('houseChoose')}</span></button>
    </div>
  {/if}
</div>

{#if asking}
  {@const a = asking}
  <Popup firm title={a.x.name} closeLabel={t('close')} onclose={() => (asking = null)}>
    <p class="sure">{t(a.ask)}</p>
    {#if a.x.kind === 'alarm'}<input class="code" inputmode="numeric" type="password" autocomplete="off" maxlength="12" placeholder={t('houseCode')} bind:value={code} />{/if}
    <div class="yesno"><button onclick={() => (asking = null)}>{t('houseNo')}</button><button class="go" data-act="house-yes" onclick={yes}>{t('houseYes')}</button></div>
  </Popup>
{/if}
{#if seen}<Popup huge title={home.things.find((x) => x.id === seen)?.name ?? ''} closeLabel={t('close')} onclose={() => (seen = '')}><img class="big" src={picture(seen)} alt="" /></Popup>{/if}

<style>
  .house { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 6px; container: house / size; }
  .label > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pick { position: relative; border: 0; background: none; color: var(--muted); padding: 4px; margin: -4px; display: grid; } .pick::after { content: ''; position: absolute; inset: -9px; }
  .none { flex: 1; min-height: 0; border: 0; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--text); font: inherit; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 6px 14px; line-height: 1.2; } .none > :global(svg) { flex: none; color: var(--accent); }
  .things { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; touch-action: pan-y; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(9.6rem, 100%), 1fr)); grid-auto-rows: 6.1rem; gap: 8px; }
  .thing { position: relative; min-width: 0; display: flex; flex-direction: column; overflow: hidden; border-radius: calc(16px * var(--round)); background: color-mix(in srgb, var(--text) 7%, transparent); }
  .thing.on { background: color-mix(in srgb, var(--accent) 24%, transparent); } .lost { opacity: .6; }
  .face { flex: 1; min-height: 0; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 8px 12px; border: 0; background: none; color: var(--text); font: inherit; text-align: left; }
  .face > :global(svg) { flex: none; color: var(--muted); } .on .face > :global(svg) { color: var(--accent); } .away .face { opacity: .5; }
  .face span { min-width: 0; display: flex; flex-direction: column; } .face b { font-weight: 550; font-size: .92rem; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; } small { color: var(--muted); font-size: .82rem; }
  .keys { flex: none; display: flex; align-items: center; gap: 6px; padding: 0 8px 8px; } .keys b { flex: 1; text-align: center; font-weight: 600; }
  .keys button { flex: 1; min-width: 0; height: 40px; display: grid; place-items: center; border: 0; border-radius: calc(11px * var(--round)); background: color-mix(in srgb, var(--text) 11%, transparent); color: var(--text); }
  input[type='range'] { appearance: none; flex: none; width: calc(100% - 20px); height: 30px; margin: 0 10px 8px; border-radius: calc(10px * var(--round)); overflow: hidden; touch-action: pan-y; background: linear-gradient(90deg, var(--accent) var(--at), color-mix(in srgb, var(--text) 13%, transparent) var(--at)); }
  input::-webkit-slider-thumb { appearance: none; width: 14px; height: 30px; background: transparent; }
  .camera img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; } .camera .face { position: relative; align-items: flex-end; color: #fff; text-shadow: 0 1px 3px #000; } .camera .face > :global(svg), .camera small { color: #fff; }
  .big { width: 100%; max-height: 75dvh; object-fit: contain; border-radius: calc(12px * var(--round)); }
  .sure { margin: 0; font-size: 1.1rem; } .code { width: 100%; min-height: 46px; padding: 6px 12px; border: 1px solid var(--line); border-radius: calc(12px * var(--round)); background: var(--bg); color: var(--text); font: inherit; }
  .yesno { display: flex; gap: 10px; } .yesno button { flex: 1; min-height: 50px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-weight: 600; } .yesno .go { background: var(--accent); color: var(--on-accent); }
  .also { display: none; }
  /* Without room for its name, what to show is chosen from a card after the last one. */
  @container house (max-height: 8rem) { .label { display: none; } .also { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 8px; border: 0; color: var(--muted); font: inherit; } }
</style>

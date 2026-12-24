<script lang="ts">
  import { teach } from './tips.svelte.ts';
  import Apple from '@tabler/icons-svelte/icons/brand-apple';
  import Windows from '@tabler/icons-svelte/icons/brand-windows';
  import Terminal from '@tabler/icons-svelte/icons/terminal-2';
  import Check from '@tabler/icons-svelte/icons/check';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Left from '@tabler/icons-svelte/icons/arrow-left';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Shield from '@tabler/icons-svelte/icons/shield-question';
  import Book from '@tabler/icons-svelte/icons/book-2';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Unplug from '@tabler/icons-svelte/icons/plug-connected-x';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Pin from '@tabler/icons-svelte/icons/bookmark';
  import Close from './Close.svelte';
  import { onDestroy, onMount } from 'svelte';
  import { native } from './dictation.ts';
  import type { Key, T } from './i18n.ts';
  import { pcs, type PcEntry } from './pcs.svelte.ts';

  /** Under the name of the PC on screen: every PC (a tap changes to it, one more is added), and what this phone does with its screen. */
  interface Props { t: T; now: number; say: (text: string) => void; /** Starts with the command for one more. */ adding?: boolean; onclose: () => void }
  let { t, now, say, adding: start = false, onclose }: Props = $props();

  let adding = $state(false), wrong = $state(''), back = $state('');
  const systems = [['windows', 'Windows', Windows], ['mac', 'Mac', Apple], ['linux', 'Linux', Terminal]] as const;
  type System = (typeof systems)[number][0];
  let system = $state<System>(systems.find(([id]) => id === localStorage.getItem('pcSystem'))?.[0] ?? 'windows');
  const command = $derived((system === 'windows' ? pcs.now?.command : pcs.now?.shell) ?? '');
  const pick = (id: System) => { system = id; localStorage.setItem('pcSystem', id); };
  const list = $derived(pcs.now?.list ?? []);
  const left = $derived(Math.max(0, Math.floor(((pcs.now?.until ?? 0) - now) / 1000)));
  let known = new Set<string>();
  /** The PC on screen, still only by command. */
  const loose = $derived(list.find((p) => p.id === pcs.now?.viewing && p.state === 'on' && p.kept === false));
  /** The one about to be deleted, and whether its own design goes too. */
  let going = $state.raw<PcEntry | null>(null), design = $state(false);
  function forget() {
    const p = going!;
    pcs.forget(p.id, design);
    say(t('pcForgot', { name: p.name }));
    going = null;
    if (p.id === pcs.now?.viewing) onclose();
  }

  onMount(() => { if (start) add(); });
  onMount(() => { const timer = setInterval(() => pcs.sync(), 1000); return () => clearInterval(timer); });
  onDestroy(() => { if (adding) pcs.addEnd(); });
  // The new one is here: back to the list, where it can be tapped.
  $effect(() => {
    const come = list.find((p) => p.state === 'on' && !known.has(p.id));
    if (!adding || !come) return;
    adding = false;
    say(t('pcJoined', { name: come.name }));
  });

  function add(name = '') {
    known = new Set(list.filter((p) => p.state === 'on').map((p) => p.id));
    back = name;
    wrong = pcs.add();
    adding = true;
  }
  function cancel() { adding = false; pcs.addEnd(); }
  function tap(p: PcEntry) {
    if (p.id === pcs.now?.viewing) return onclose();
    if (p.calling) return;
    if (p.state === 'off' && p.ready) return pcs.call(p);
    if (p.state === 'off') return add(p.name);
    onclose();
    pcs.open(p.id);
  }
  let phone = $state.raw(pcs.options());
  const switches = [['keepOn', 'optKeepOn'], ['dim', 'optDim'], ['autoLock', 'optLock'], ['notices', 'optNotices']] as const;
  const turns = [['auto', 'rotAuto'], ['landscape', 'rotLand'], ['portrait', 'rotPort']] as const;
  const then = (what: () => void) => { onclose(); what(); };
  const about = (p: PcEntry): Key => (p.calling ? 'pcCalling' : p.state === 'off' && p.kept !== undefined ? (p.ready ? 'pcReady' : p.kept ? 'pcAway' : 'pcByCommand') : p.id === pcs.now?.viewing ? (p.state === 'off' ? 'pcOff' : 'pcHere') : p.state === 'on' ? 'pcOn' : p.state === 'saved' ? 'pcSaved' : 'pcOff');
  onMount(() => { if (!adding) teach('pcs'); });
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<div class="back" role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="list" class:two={phone && !adding && !going} role="dialog" aria-modal="true" aria-label={t('pcs')}>
    <div class="head">
      {#if adding || going}<button class="plain" aria-label={t('pcs')} onclick={() => { if (going) going = null; else cancel(); }}><Left size="1.2em" /></button>{/if}
      <b>{going ? t('pcForgetAsk', { name: going.name }) : adding ? back || t('pcAdd') : t('pcs')}</b>{#if phone && !adding && !going}<b class="here">{t('thisPhone')}</b>{/if}
      <Close label={t('close')} onclick={onclose} />
    </div>
    {#if going}
      <p>{t('pcForgetHelp')}</p>
      {#if going.own}<label><span>{t('pcForgetDesign')}</span><input type="checkbox" role="switch" bind:checked={design} /></label>{/if}
      <div class="foot end"><button class="go calm" onclick={() => (going = null)}>{t('cancel')}</button><button class="go drop" onclick={forget}>{t('pcForgetYes')}</button></div>
    {:else if adding}
      {#if wrong}<p class="warn">{t(wrong === 'wifi' ? 'pcWifi' : 'pcBusy')}</p>
      {:else if left > 0 && command}
        <div class="systems">{#each systems as [id, name, Icon]}<button aria-pressed={system === id} onclick={() => pick(id)}><Icon size="1.2em" />{name}</button>{/each}</div>
        {#if back}<p>{t('pcAgain')}</p>{/if}
        <p>{t(system === 'windows' ? 'pcHow' : system === 'mac' ? 'pcHowMac' : 'pcHowLinux')}</p>
        <code>{command}</code>
        <div class="foot"><span>{t('pcLeft', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}</span>
          <button class="go" onclick={() => { native?.copy?.(command); say(t('pcCopied')); }}><Copy size="1.1em" />{t('pcCopy')}</button></div>
      {:else}<p>{t('pcExpired')}</p><button class="go" onclick={() => (wrong = pcs.add())}>{t('pcNewCode')}</button>{/if}
    {:else}
      <div class="col">
      {#each list as p (p.id)}
        {@const here = p.id === pcs.now?.viewing}
        <div class="row" class:here>
          <button class="pc" aria-current={here ? 'true' : undefined} onclick={() => tap(p)}>
            <i class:on={p.state === 'on' || p.ready || p.calling}></i>
            <span class="who"><b>{p.name}</b><small>{t(about(p))}</small></span>
            {#if p.asks && !here}<span class="asks"><Shield size="1.1em" />{t('pcAsks')}</span>{/if}
            {#if here}<Check size="1.2em" />{/if}
          </button>
          <button class="plain bin" aria-label={t('pcForget', { name: p.name })} onclick={() => { going = p; design = false; }}><Trash size="1.15em" /></button>
        </div>
      {/each}
      <button class="add" onclick={() => add()}><Plus size="1.2em" />{t('pcAdd')}</button>
      {#if loose}<button class="add" onclick={() => then(() => pcs.keep(loose.id))}><Pin size="1.2em" />{t('pcKeep')}</button>{/if}
      {#if phone?.linked}
        <button class="add calm" onclick={() => then(() => pcs.settings())}><Gear size="1.2em" />{t('pcSettings')}</button>
        <button class="add calm" onclick={() => then(() => pcs.leave())}><Unplug size="1.2em" />{t('pcLeave')}</button>
      {/if}
      </div>
      {#if phone}
        <div class="col phone">
          <h3>{t('thisPhone')}</h3>
          {#each switches as [key, name] (key)}<label><span>{t(name)}</span><input type="checkbox" role="switch" checked={phone[key]} onchange={(e) => (phone = pcs.setOption(key, e.currentTarget.checked))} /></label>{/each}
          <div class="systems turns" role="group" aria-label={t('optRotation')}>{#each turns as [id, name] (id)}<button aria-pressed={phone.rotation === id} onclick={() => (phone = pcs.setOption('rotation', id))}>{t(name)}</button>{/each}</div>
          <div class="pair"><button class="add calm" onclick={() => then(() => dispatchEvent(new Event('phonedeck-guide')))}><Book size="1.2em" />{t('optGuide')}</button><button class="add calm" onclick={() => then(() => pcs.finder())}><Lens size="1.2em" />{t('optFinder')}</button></div>
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; z-index: 40; background: rgb(0 0 0 / .5); display: flex; align-items: center; justify-content: center; padding: var(--around); }
  .list { width: min(24rem, 100%); max-height: 100%; overflow-y: auto; overscroll-behavior: contain;
    display: flex; flex-direction: column; gap: 4px; padding: 8px; background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(16px * var(--round)); box-shadow: 0 14px 40px rgb(0 0 0 / .5); }
  .col { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .list.two { width: min(44rem, 100%); }
  @media (orientation: landscape) { .list.two { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 0; } .two .head { grid-column: 1 / -1; } .head b.here { display: block; flex: 1.2; padding-left: 14px; } .phone h3 { display: none; } .phone { border-left: 1px solid var(--line); margin-left: 8px; padding-left: 8px; } }
  @media (orientation: portrait) { .phone { border-top: 1px solid var(--line); margin-top: 6px; padding-top: 8px; } }
  h3 { margin: 4px 10px 0; font-size: .85rem; font-weight: 600; color: var(--muted); }
  label { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; padding: 0 10px; }
  input { appearance: none; flex: none; position: relative; width: 46px; height: 28px; margin: 0; border-radius: 14px; background: color-mix(in srgb, var(--text) 28%, transparent); transition: background .15s; }
  input::after { content: ''; position: absolute; top: 4px; left: 4px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left .15s; }
  input:checked { background: var(--accent); }
  input:checked::after { left: 22px; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
  .row { display: flex; align-items: center; border-radius: calc(12px * var(--round)); }
  .row.here { background: color-mix(in srgb, var(--accent) 14%, transparent); }
  button { font: inherit; color: inherit; background: none; border: 0; }
  .pc { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 6px 12px; text-align: left; }
  .here .pc { color: var(--accent); }
  .pc i { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); opacity: .6; flex: none; }
  .pc i.on { background: var(--ok); opacity: 1; }
  .who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .who b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who small { color: var(--muted); font-size: .8rem; }
  .asks { display: flex; align-items: center; gap: 5px; flex: none; color: var(--warn); font-size: .8rem; }
  .plain { min-width: 44px; min-height: 44px; display: grid; place-items: center; color: var(--muted); }
  .add { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 6px 10px; color: var(--accent); }
  .add.calm { color: var(--text); text-align: left; }
  .add.calm > :global(svg) { color: var(--muted); flex: none; }
  .systems.turns { padding: 6px 4px 4px; }
  /* Always in sight, over what slides. */
  .head { position: sticky; top: -8px; z-index: 1; margin: -8px -8px 0; padding: 6px 6px 4px 8px; display: flex; align-items: center; gap: 4px; background: linear-gradient(var(--card), var(--card)), var(--bg); }
  .head b { flex: 1; min-width: 0; padding-left: 10px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .head .plain + b { padding-left: 0; }
  .head b.here { display: none; }
  p { margin: 0; padding: 0 8px; font-size: .9rem; color: var(--muted); }
  .warn { color: var(--warn); padding-bottom: 8px; }
  code { margin: 6px 4px; padding: 14px 8px; border-radius: calc(10px * var(--round)); background: #000; color: #7bd88f; text-align: center; font-size: .95rem; user-select: text; -webkit-user-select: text; overflow-wrap: anywhere; }
  .systems { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 2px 4px 8px; }
  .systems button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; border: 1px solid var(--line); border-radius: calc(10px * var(--round)); font-size: .9rem; }
  .systems [aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .bin { color: var(--danger); }
  .foot.end { justify-content: flex-end; padding-top: 10px; }
  .go.calm { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .go.drop { background: var(--danger); color: #fff; }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 4px 4px 8px; font-size: .85rem; color: var(--muted); }
  .go { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; padding: 8px 16px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; }
</style>

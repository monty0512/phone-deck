<script lang="ts">
  import Apple from '@tabler/icons-svelte/icons/brand-apple';
  import Windows from '@tabler/icons-svelte/icons/brand-windows';
  import Terminal from '@tabler/icons-svelte/icons/terminal-2';
  import Check from '@tabler/icons-svelte/icons/check';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Left from '@tabler/icons-svelte/icons/arrow-left';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Shield from '@tabler/icons-svelte/icons/shield-question';
  import X from '@tabler/icons-svelte/icons/x';
  import { onDestroy, onMount } from 'svelte';
  import { native } from './dictation.ts';
  import type { Key, T } from './i18n.ts';
  import { pcs, type PcEntry } from './pcs.svelte.ts';

  /** Every PC, under the name of the one on screen: a tap changes to it, and one more is added from here too. */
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
    if (p.state === 'off') return add(p.name);
    onclose();
    pcs.open(p.id);
  }
  const about = (p: PcEntry): Key => (p.id === pcs.now?.viewing ? (p.state === 'off' ? 'pcOff' : 'pcHere') : p.state === 'on' ? 'pcOn' : p.state === 'saved' ? 'pcSaved' : 'pcOff');
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<div class="back" role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="list" role="dialog" aria-modal="true" aria-label={t('pcs')}>
    {#if adding}
      <div class="head"><button class="plain" aria-label={t('pcs')} onclick={cancel}><Left size="1.2em" /></button><b>{back || t('pcAdd')}</b></div>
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
      {#each list as p (p.id)}
        {@const here = p.id === pcs.now?.viewing}
        <div class="row" class:here>
          <button class="pc" aria-current={here ? 'true' : undefined} onclick={() => tap(p)}>
            <i class:on={p.state === 'on'}></i>
            <span class="who"><b>{p.name}</b><small>{t(about(p))}</small></span>
            {#if p.asks && !here}<span class="asks"><Shield size="1.1em" />{t('pcAsks')}</span>{/if}
            {#if here}<Check size="1.2em" />{/if}
          </button>
          {#if p.state === 'off' && !here}<button class="plain" aria-label={t('pcForget', { name: p.name })} onclick={() => pcs.forget(p.id)}><X size="1.1em" /></button>{/if}
        </div>
      {/each}
      <button class="add" onclick={() => add()}><Plus size="1.2em" />{t('pcAdd')}</button>
    {/if}
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; z-index: 40; background: rgb(0 0 0 / .35); animation: fade .15s ease; }
  .list { position: absolute; top: calc(env(safe-area-inset-top) + 40px); right: calc(env(safe-area-inset-right) + 10px); width: min(21rem, calc(100vw - 20px)); max-height: calc(100dvh - 54px); overflow-y: auto; overscroll-behavior: contain;
    display: flex; flex-direction: column; gap: 4px; padding: 8px; background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 14px 40px rgb(0 0 0 / .5); animation: drop .18s ease; }
  .row { display: flex; align-items: center; border-radius: 12px; }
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
  .head { display: flex; align-items: center; gap: 4px; }
  p { margin: 0; padding: 0 8px; font-size: .9rem; color: var(--muted); }
  .warn { color: var(--warn); padding-bottom: 8px; }
  code { margin: 6px 4px; padding: 14px 8px; border-radius: 10px; background: #000; color: #7bd88f; text-align: center; font-size: .95rem; user-select: text; -webkit-user-select: text; overflow-wrap: anywhere; }
  .systems { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 2px 4px 8px; }
  .systems button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; border: 1px solid var(--line); border-radius: 10px; font-size: .9rem; }
  .systems [aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 4px 4px 8px; font-size: .85rem; color: var(--muted); }
  .go { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; padding: 8px 16px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-weight: 600; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes drop { from { opacity: 0; transform: translateY(-8px); } }
  @media (prefers-reduced-motion: reduce) { .back, .list { animation: none; } }
</style>

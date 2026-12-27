<script lang="ts">
  import Apple from '@tabler/icons-svelte/icons/brand-apple';
  import Windows from '@tabler/icons-svelte/icons/brand-windows';
  import Terminal from '@tabler/icons-svelte/icons/terminal-2';
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Eye from '@tabler/icons-svelte/icons/eye';
  import Gear from '@tabler/icons-svelte/icons/settings';
  import Dots from '@tabler/icons-svelte/icons/dots';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Loader from '@tabler/icons-svelte/icons/loader-2';
  import Moon from '@tabler/icons-svelte/icons/moon';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Pin from '@tabler/icons-svelte/icons/bookmark';
  import Plug from '@tabler/icons-svelte/icons/plug-connected';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Power from '@tabler/icons-svelte/icons/power';
  import Screen from '@tabler/icons-svelte/icons/device-desktop';
  import Shield from '@tabler/icons-svelte/icons/shield-question';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Unplug from '@tabler/icons-svelte/icons/plug-connected-x';
  import Exit from '@tabler/icons-svelte/icons/logout';
  import X from '@tabler/icons-svelte/icons/x';
  import { onDestroy, onMount, tick } from 'svelte';
  import { Carousel } from './carousel.svelte.ts';
  import { native } from './dictation.ts';
  import { configure } from './edits.ts';
  import type { Key, T } from './i18n.ts';
  import { pcs, type PcEntry } from './pcs.svelte.ts';
  import Popup from './Popup.svelte';

  /** Under the name of the PC on screen: every PC as a card, like the sections, with what can be done with it as it is now. A tap on the one in the middle offers to rename or delete it. */
  interface Props { t: T; now: number; say: (text: string) => void; /** Starts with the command for one more. */ adding?: boolean; onclose: () => void }
  let { t, now, say, adding: start = false, onclose }: Props = $props();

  /** Closing the app disconnects what is connected: it asks once. */
  let leaving = $state(false);
  const on = $derived((pcs.now?.list ?? []).filter((p) => p.state === 'on').length);
  // ---- One more ----
  let adding = $state(false), wrong = $state(''), back = $state('');
  const systems = [['windows', 'Windows', Windows], ['mac', 'Mac', Apple], ['linux', 'Linux', Terminal]] as const;
  type System = (typeof systems)[number][0];
  let system = $state<System>(systems.find(([id]) => id === localStorage.getItem('pcSystem'))?.[0] ?? 'windows');
  const command = $derived((system === 'windows' ? pcs.now?.command : pcs.now?.shell) ?? '');
  const pick = (id: System) => { system = id; localStorage.setItem('pcSystem', id); };
  const left = $derived(Math.max(0, Math.floor(((pcs.now?.until ?? 0) - now) / 1000)));
  let known = new Set<string>();
  function add(name = '') {
    known = new Set(list.filter((p) => p.state === 'on').map((p) => p.id));
    back = name;
    wrong = pcs.add();
    adding = true;
  }
  function cancel() { adding = false; pcs.addEnd(); void tick().then(() => { wheel.centre(first(), false); wheel.look(); }); }
  onDestroy(() => { if (adding) pcs.addEnd(); });
  // The new one is here: back to the cards, where it can be seen.
  $effect(() => {
    const come = list.find((p) => p.state === 'on' && !known.has(p.id));
    if (!adding || !come) return;
    adding = false;
    say(t('pcJoined', { name: come.name }));
  });

  // ---- Each one ----
  const list = $derived(pcs.now?.list ?? []), phone = pcs.options();
  const wheel = new Carousel();
  const first = () => Math.max(0, list.findIndex((p) => p.id === pcs.now?.viewing));
  /** What the card in the middle is asking. */
  let asks = $state<{ id: string; what: 'menu' | 'name' | 'delete' | 'drop' } | null>(null), name = $state(''), design = $state(false);
  const ask = (p: PcEntry, what: 'menu' | 'name' | 'delete' | 'drop' | '') => { asks = what ? { id: p.id, what } : null; };
  onMount(() => {
    if (start) add();
    pcs.picking(true);
    wheel.centre(first(), false); wheel.look();
    const timer = setInterval(() => pcs.sync(), 1000);
    return () => { clearInterval(timer); pcs.picking(false); };
  });
  $effect(() => { void list.length; void tick().then(wheel.look); });

  type Way = 'here' | 'on' | 'calling' | 'waking' | 'ready' | 'asleep' | 'saved' | 'away' | 'loose';
  const wayOf = (p: PcEntry): Way => (p.waking ? 'waking' : p.calling ? 'calling' : p.state === 'on' ? (p.id === pcs.now?.viewing ? 'here' : 'on') : p.ready ? 'ready' : p.wakes && p.kept !== false && pcs.whole ? 'asleep' : p.kept === undefined ? 'saved' : p.kept ? 'away' : 'loose');
  const says: Record<Way, Key> = { here: 'pcHere', on: 'pcOn', calling: 'pcCalling', waking: 'pcWaking', ready: 'pcReady', asleep: 'pcAsleep', saved: 'pcSaved', away: 'pcAway', loose: 'pcByCommand' };
  interface Act { id: string; text: Key; icon: typeof Eye; look?: 'go' | 'drop'; run: (p: PcEntry) => void }
  const seeIt: Act = { id: 'see', text: 'pcSee', icon: Eye, look: 'go', run: (p) => { onclose(); pcs.open(p.id); } }, leaveIt: Act = { id: 'drop', text: 'pcLeave', icon: Unplug, look: 'drop', run: (p) => ask(p, 'drop') };
  const stopIt: Act = { id: 'stop', text: 'cancel', icon: X, run: (p) => pcs.stop(p.id) }, byCommand: Act = { id: 'command', text: 'pcCommand', icon: Plug, look: 'go', run: (p) => add(p.name) };
  /** Only what is of use as it is now. */
  function actsOf(p: PcEntry): Act[] {
    const leaves = pcs.whole || (p.id === pcs.now?.viewing && phone?.linked);
    switch (wayOf(p)) {
      case 'here': return [...(p.kept === false ? [{ id: 'keep', text: 'pcKeepIt', icon: Pin, look: 'go', run: () => { onclose(); pcs.keep(p.id); } } as Act] : []), ...(leaves ? [leaveIt] : [])];
      case 'on': return [seeIt, ...(leaves ? [leaveIt] : [])];
      case 'calling': case 'waking': return pcs.whole ? [stopIt] : [];
      case 'ready': return [{ id: 'join', text: 'pcJoin', icon: Plug, look: 'go', run: (x) => pcs.call(x) }];
      case 'asleep': return [{ id: 'wake', text: p.silent ? 'pcWakeAgain' : 'pcWake', icon: Power, look: 'go', run: (x) => pcs.wake(x.id) }];
      case 'saved': return [seeIt];
      default: return [byCommand];
    }
  }
  function tapped(p: PcEntry, i: number) {
    if (wheel.slid) return;
    if (i !== wheel.at) { asks = null; wheel.centre(i); return; }
    if (asks?.id !== p.id) ask(p, 'menu'); else if (asks.what === 'menu') asks = null;
  }
  async function rename(p: PcEntry) { name = p.name; ask(p, 'name'); await tick(); const f = document.querySelector<HTMLInputElement>('.pc-card input.called-pc'); f?.focus(); f?.select(); }
  function renamed(p: PcEntry) { pcs.rename(p.id, name.trim()); asks = null; }
  function forget(p: PcEntry) {
    pcs.forget(p.id, design);
    say(t('pcForgot', { name: p.name }));
    asks = null;
    if (p.id === pcs.now?.viewing) onclose();
  }
  function drop(p: PcEntry) { asks = null; pcs.drop(p.id); say(t('pcDropped', { name: p.name })); }
  function key(e: KeyboardEvent) {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!by || e.target instanceof HTMLInputElement) return;
    e.preventDefault(); asks = null; wheel.centre(Math.max(0, Math.min(list.length, wheel.at + by)));
  }
</script>

{#snippet press(text: string, Icon: typeof Eye, look: string, id: string, run: () => void, i: number)}
  <button class="act-pc {look}" data-act={id} onclick={(e) => { e.stopPropagation(); if (wheel.slid) return; if (i !== wheel.at) { asks = null; wheel.centre(i); return; } run(); pcs.sync(); }}><Icon size="1.15em" />{text}</button>
{/snippet}

<svelte:window onpointermove={wheel.drag} onpointerup={wheel.up} onpointercancel={wheel.up} onresize={wheel.look} />
<Popup wide title={adding ? back || t('pcAdd') : t('pcs')} closeLabel={t('close')} {onclose} onback={adding ? cancel : undefined}>
  {#if adding}
    <div class="new-pc">
      {#if wrong}<p class="warn">{t(wrong === 'wifi' ? 'pcWifi' : 'pcBusy')}</p>
      {:else if left > 0 && command}
        <div class="systems">{#each systems as [id, label, Icon]}<button aria-pressed={system === id} onclick={() => pick(id)}><Icon size="1.2em" />{label}</button>{/each}</div>
        {#if back}<p>{t('pcAgain')}</p>{/if}
        <p>{t(system === 'windows' ? 'pcHow' : system === 'mac' ? 'pcHowMac' : 'pcHowLinux')}</p>
        <code>{command}</code>
        <div class="until"><span>{t('pcLeft', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}</span>
          <button class="act-pc go" onclick={() => { native?.copy?.(command); say(t('pcCopied')); }}><Copy size="1.1em" />{t('pcCopy')}</button></div>
      {:else}<p>{t('pcExpired')}</p><button class="act-pc go" onclick={() => (wrong = pcs.add())}>{t('pcNewCode')}</button>{/if}
      {#if phone}<button class="act-pc else" data-act="finder" onclick={() => { onclose(); pcs.finder(); }}><Lens size="1.15em" />{t('optFinder')}</button>{/if}
    </div>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
    <div class="wheel pcs-wheel" class:free={wheel.dragging} role="list" bind:this={wheel.row} onscroll={wheel.look} onpointerdown={(e) => wheel.down(e, e.target instanceof HTMLInputElement)} onkeydown={key} onclick={(e) => { if (!(e.target as HTMLElement).closest('.pc-card')) asks = null; }} use:wheel.wheel>
      {#each list as p, i (p.id)}
        {@const way = wayOf(p)}
        {@const what = asks?.id === p.id ? asks.what : ''}
        {@const Icon = p.system === 'mac' ? Apple : p.system === 'linux' ? Terminal : p.system === 'windows' ? Windows : Screen}
        <div class="card" class:mid={i === wheel.at} role="listitem" data-pc={p.id} data-way={way}>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="face pc-card" class:asked={what === 'menu'} onclick={() => tapped(p, i)}>
            {#if i === wheel.at && !what}<button class="dots" data-dots aria-label={t('pcMore', { name: p.name })} onclick={(e) => { e.stopPropagation(); tapped(p, i); }}><Dots size="1.3em" /></button>{/if}
            {#if what === 'name'}
              <label for="called-pc">{t('pcName')}</label>
              <input id="called-pc" class="called-pc" maxlength="24" autocomplete="off" bind:value={name} onclick={(e) => e.stopPropagation()} onkeydown={(e) => { if (e.key === 'Enter') renamed(p); else if (e.key === 'Escape') { e.stopPropagation(); asks = null; } }} />
              <span class="acts-pc">{@render press(t('cancel'), X, '', 'no', () => (asks = null), i)}{@render press(t('save'), Pencil, 'go', 'save', () => renamed(p), i)}</span>
            {:else}
              <button class="who-pc" aria-label="{p.name}: {t('pcCard')}" aria-expanded={what === 'menu'} onclick={(e) => { e.stopPropagation(); tapped(p, i); }}>{#if what !== 'delete' || !p.own}<Icon size="1.7em" />{/if}<b>{p.name}</b></button>
              {#if what === 'delete'}
                <small class="warn">{t('pcForgetAsk', { name: p.name })}</small>
                {#if p.own}<label class="own"><input type="checkbox" bind:checked={design} onclick={(e) => e.stopPropagation()} />{t('pcForgetDesign')}</label>{/if}
                <span class="acts-pc">{@render press(t('cancel'), X, '', 'no', () => (asks = null), i)}{@render press(t('pcForgetYes'), Trash, 'drop', 'yes', () => forget(p), i)}</span>
              {:else if what === 'drop'}
                <small class="warn">{t('pcDropAsk')}</small>
                <span class="acts-pc">{@render press(t('cancel'), X, '', 'no', () => (asks = null), i)}{@render press(t('pcDropYes'), Unplug, 'drop', 'yes', () => drop(p), i)}</span>
              {:else if what === 'menu'}
                <small>{t('pcOutside')}</small>
                <span class="acts-pc">{#if pcs.whole}{@render press(t('pageEdit'), Pencil, '', 'edit', () => void rename(p), i)}{/if}{@render press(t('pcForgetYes'), Trash, 'drop', 'delete', () => { design = false; ask(p, 'delete'); }, i)}
                  {#if phone?.linked && way === 'here'}{@render press(t('pcSettings'), Screen, '', 'on-pc', () => { onclose(); pcs.settings(); }, i)}{/if}</span>
              {:else}
                <small class:good={way === 'here' || way === 'on' || way === 'ready'} class:warn={way === 'waking' || way === 'calling' || p.silent || (p.asks && way !== 'here')} role="status">
                  {#if way === 'waking' || way === 'calling'}<span class="spins"><Loader size="1.1em" /></span>{:else if p.asks && way !== 'here'}<Shield size="1.1em" />{/if}
                  {t(p.asks && way !== 'here' ? 'pcAsks' : p.silent && (way === 'asleep' || way === 'away' || way === 'ready') ? 'pcSilent' : says[way])}</small>
                <span class="acts-pc">{#each actsOf(p) as a (a.id)}{@render press(t(a.text), a.icon, a.look ?? '', a.id, () => a.run(p), i)}{/each}</span>
              {/if}
            {/if}
          </div>
        </div>
      {/each}
      <div class="card" class:mid={wheel.at === list.length} role="listitem"><div class="face"><button class="pc-card more-pc" onclick={() => { if (!wheel.slid) add(); }}><Plus size="1.8em" /><b>{t('pcAdd')}</b></button></div></div>
    </div>
    <div class="under-pcs" class:asks={leaving}>
      {#if leaving}<span class="sure-exit">{t('exitAsk')}</span><button class="act-pc" onclick={() => (leaving = false)}>{t('cancel')}</button><button class="act-pc drop" data-act="exit-yes" onclick={() => pcs.quit()}><Exit size="1.15em" />{t('exit')}</button>
      {:else}
        <button data-act="config" onclick={() => { onclose(); configure('home:pcs'); }}><Gear size="1.25em" /><span>{t('config')}</span></button>
        <button data-act="quiet" onclick={() => { onclose(); dispatchEvent(new Event('quiet-open')); }}><Moon size="1.25em" /><span>{t('quiet')}</span></button>
        {#if pcs.quits}<button class="leaves" data-act="exit" onclick={() => { if (on) leaving = true; else pcs.quit(); }}><Exit size="1.25em" /><span>{t('exitApp')}</span></button>{/if}
      {/if}
    </div>
  {/if}
</Popup>

<style>
  .pcs-wheel { --wide: min(19rem, 74vw); }
  .pc-card { box-sizing: border-box; width: 100%; height: min(12.5rem, 100dvh - 190px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 10px; border: 2px solid var(--line); border-radius: calc(18px * var(--round)); background: var(--bg); color: var(--text); text-align: center; }
  .mid .pc-card { border-color: var(--accent); }
  /* On a phone lying down two buttons go in one line, whatever the letter. */
  @media (max-height: 420px) { .pc-card .acts-pc { gap: 6px; } .pc-card .act-pc { gap: 5px; padding: 6px 10px; font-size: .84rem; } .asked .who-pc > :global(svg), .asked > small { display: none; } }
  /* With the keyboard open on a phone lying down there is only room for the name and its buttons. */
  @media (max-height: 260px) {
    :global(.pop:has(.called-pc) .head), .pcs-wheel:has(.called-pc) ~ .under-pcs, .pc-card:has(.called-pc) label { display: none; }
    .pcs-wheel:has(.called-pc) { --wide: min(36rem, 84vw); }
    .pcs-wheel:has(.called-pc) .pc-card { height: auto; min-height: 0; flex-direction: row; gap: 8px; padding: 6px 10px; }
    .pc-card:has(.called-pc) .acts-pc { flex: none; flex-wrap: nowrap; margin: 0; }
    .pcs-wheel:has(.called-pc) .card:not(.mid) { visibility: hidden; }
  }
  button { font: inherit; color: inherit; }
  .who-pc { max-width: 100%; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 0; border: 0; background: none; }
  .who-pc > :global(svg), .more-pc > :global(svg) { flex: none; color: var(--accent); }
  .who-pc b { max-width: 100%; font-size: 1.12rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .more-pc { gap: 8px; border-style: dashed; background: none; color: var(--accent); }
  .more-pc b { font-weight: 600; }
  small { display: flex; align-items: center; justify-content: center; gap: 6px; font-size: .86rem; line-height: 1.25; color: var(--muted); }
  small.good { color: var(--ok); } .warn.warn { color: var(--warn); }
  .spins { display: flex; animation: spins 1s linear infinite; }
  @keyframes spins { to { transform: rotate(360deg); } }
  .acts-pc { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 8px; }
  .act-pc { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 42px; padding: 6px 15px; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-size: .92rem; font-weight: 600; white-space: nowrap; }
  .act-pc.go { background: var(--accent); color: var(--on-accent); }
  .act-pc.drop { background: color-mix(in srgb, var(--danger) 20%, transparent); color: var(--danger); }
  label { font-size: .86rem; color: var(--muted); }
  .own { display: flex; align-items: center; gap: 8px; min-height: 32px; } .own input { width: 20px; height: 20px; accent-color: var(--accent); }
  .called-pc { box-sizing: border-box; width: 100%; min-height: 44px; padding: 6px 12px; border: 1px solid var(--accent); border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); font: inherit; font-size: 1.05rem; text-align: center; user-select: text; -webkit-user-select: text; }
  .under-pcs { flex: none; display: flex; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); overflow: hidden; } .under-pcs.asks { flex-wrap: wrap; justify-content: center; gap: 8px; background: none; border-radius: 0; }
  .under-pcs:not(.asks) > button { flex: 1; min-width: 0; min-height: 48px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 6px 8px; border: 0; background: none; font-size: .94rem; font-weight: 600; touch-action: manipulation; } .under-pcs:not(.asks) > button + button { border-left: 1px solid var(--line); } .under-pcs button > :global(svg) { flex: none; } .under-pcs > button:not(.leaves):not(.act-pc) > :global(svg) { color: var(--accent); } .leaves { color: var(--danger); }
  @media (max-width: 30rem) { .under-pcs { border-radius: calc(18px * var(--round)); } .under-pcs:not(.asks) > button { flex-direction: column; gap: 3px; min-height: 58px; font-size: .84rem; } }
  .face { position: relative; } .dots { position: absolute; top: 5px; right: 5px; width: 40px; height: 40px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--text) 10%, transparent); touch-action: manipulation; }
  .else { align-self: center; }
  .sure-exit { flex: 1 1 14rem; align-self: center; font-size: .9rem; color: var(--warn); }
  .new-pc { display: flex; flex-direction: column; gap: 8px; }
  p { margin: 0; font-size: .92rem; color: var(--muted); }
  code { padding: 14px 8px; border-radius: calc(10px * var(--round)); background: #000; color: #7bd88f; text-align: center; font-size: .95rem; user-select: text; -webkit-user-select: text; overflow-wrap: anywhere; }
  .systems { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .systems button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; border: 1px solid var(--line); background: none; border-radius: calc(10px * var(--round)); font-size: .9rem; }
  .systems [aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .until { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: .85rem; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) { .spins { animation-duration: 4s; } }
</style>

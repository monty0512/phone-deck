<script lang="ts">
  import X from '@tabler/icons-svelte/icons/x';
  import { onMount, untrack } from 'svelte';
  import { displayModes } from '../../shared/desk.ts';
  import type { Profile, Profiles } from '../../shared/profiles.ts';
  import type { Page } from '../../shared/layout.ts';
  import { builtInThemes, type Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { Key, T } from './i18n.ts';
  import { icons, iconOf } from './icons.ts';
  import { glyphOn, gradient, tileChoices } from './tiles.ts';

  interface Props { profile: Profile; list: Profile[]; pages: Page[]; settings: Settings; t: T; onclose: () => void }
  let { profile, list, pages, settings, t, onclose }: Props = $props();

  type Options = { apps: { name: string; target: string }[]; procs: string[]; outputs: { id: string; name: string; current: boolean }[] };
  let p = $state<Profile>(untrack(() => structuredClone($state.snapshot(profile))));
  let options = $state<Options | null>(null);
  let find = $state('');
  let closing = $state('');
  let problem = $state('');
  let saving = $state(false);
  const isNew = untrack(() => !list.some((x) => x.id === profile.id));

  onMount(() => { void api<Options>('GET', '/api/profiles/options').then((o) => (options = o), () => (options = { apps: [], procs: [], outputs: [] })); });

  /** Moves the sheet to the page's end, so no widget's frame can clip it. */
  function portal(node: HTMLElement) { document.body.append(node); return { destroy: () => node.remove() }; }

  const themes = $derived([...builtInThemes.map((id) => ({ id, name: t(id as Key) })), ...settings.themes.map((c) => ({ id: c.id, name: c.name }))]);
  const found = $derived(find.trim().length < 2 ? [] : (options?.apps ?? []).filter((a) => a.name.toLowerCase().includes(find.trim().toLowerCase()) && !p.open.some((o) => o.target === a.target)).slice(0, 6));

  // Each "change this" switch: off means leave it as it is.
  function flip<K extends 'brightness' | 'volume' | 'mic' | 'output' | 'display' | 'theme' | 'page'>(k: K, value: Profile[K]) { p[k] = (p[k] === null ? value : null) as Profile[K]; }
  const currentOutput = () => { const o = options?.outputs.find((x) => x.current) ?? options?.outputs[0]; return o ? { id: o.id, name: o.name } : null; };

  async function save(next: Profile[]) {
    saving = true;
    problem = '';
    try { await api('POST', '/api/profiles', { list: next }); onclose(); }
    catch { problem = t('profileSaveFailed'); }
    saving = false;
  }
  function done() {
    if (!p.name.trim()) { problem = t('profileNameNeeded'); return; }
    void save(isNew ? [...list, $state.snapshot(p)] : list.map((x) => (x.id === p.id ? $state.snapshot(p) : x)));
  }
  // Like an iOS sheet: pulled down far or fast enough, it closes.
  let drag = $state(0);
  let dragFrom = $state<number | null>(null);
  let dragAt = 0;
  function grab(e: PointerEvent) { if ((e.target as HTMLElement).closest('button')) return; dragFrom = e.clientY; dragAt = performance.now(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
  function pull(e: PointerEvent) { if (dragFrom !== null) drag = Math.max(0, e.clientY - dragFrom); }
  function letGo() {
    if (dragFrom === null) return;
    const fast = drag / Math.max(1, performance.now() - dragAt) > 0.6;
    dragFrom = null;
    if (drag > 120 || (fast && drag > 40)) onclose(); else drag = 0;
  }
  function remove() { if (confirm(t('profileRemoveSure', { name: profile.name }))) void save(list.filter((x) => x.id !== profile.id)); }
</script>

<div class="shade" use:portal role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="sheet" role="dialog" aria-modal="true" aria-label={t(isNew ? 'newProfile' : 'editProfile')} style:transform={drag > 0 ? `translateY(${drag}px)` : undefined} class:dragging={dragFrom !== null}>
    <!-- svelte-ignore a11y_no_static_element_interactions (dragging is a shortcut; the X button closes too) -->
    <header onpointerdown={grab} onpointermove={pull} onpointerup={letGo} onpointercancel={letGo}>
      <i class="grabber" aria-hidden="true"></i>
      <b>{t(isNew ? 'newProfile' : 'editProfile')}</b>
      <button class="ghost" aria-label={t('cancel')} onclick={onclose}><X size="1.2em" /></button>
    </header>
    <div class="body">
      <div class="who">
        {#snippet glyph()}{@const Icon = iconOf(p.icon)}<span class="glyph" style:background={gradient(p.color)} style:color={glyphOn(p.color)}><Icon size="1.5em" /></span>{/snippet}
        {@render glyph()}
        <input bind:value={p.name} maxlength="40" placeholder={t('profileName')} aria-label={t('profileName')} oninput={() => (problem = '')} />
      </div>
      <div class="pick">{#each Object.entries(icons) as [name, Icon]}<button class="ic" aria-label={name} aria-pressed={p.icon === name} onclick={() => (p.icon = name)}><Icon size="1.2em" /></button>{/each}</div>
      <div class="pick">{#each tileChoices as c}<button class="dot" aria-label={c} aria-pressed={p.color === c} style:background={gradient(c)} onclick={() => (p.color = c)}></button>{/each}</div>

      <h4>{t('profileChanges')}</h4>
      <div class="row"><label><input type="checkbox" role="switch" checked={p.brightness !== null} onchange={() => flip('brightness', 80)} />{t('brightness')}</label>
        {#if p.brightness !== null}<input type="range" min="0" max="100" bind:value={p.brightness} style:--p="{p.brightness}%" /><span class="num">{p.brightness}</span>{/if}</div>
      <div class="row"><label><input type="checkbox" role="switch" checked={p.volume !== null} onchange={() => flip('volume', 50)} />{t('masterVolume')}</label>
        {#if p.volume !== null}<input type="range" min="0" max="100" bind:value={p.volume} style:--p="{p.volume}%" /><span class="num">{p.volume}</span>{/if}</div>
      <div class="row"><label><input type="checkbox" role="switch" checked={p.mic !== null} onchange={() => flip('mic', true)} />{t('mic')}</label>
        {#if p.mic !== null}<div class="seg"><button aria-pressed={p.mic} onclick={() => (p.mic = true)}>{t('profileMicOn')}</button><button aria-pressed={!p.mic} onclick={() => (p.mic = false)}>{t('profileMicOff')}</button></div>{/if}</div>
      <div class="row"><label><input type="checkbox" role="switch" checked={p.output !== null} disabled={!p.output && !options?.outputs.length} onchange={() => (p.output = p.output ? null : currentOutput())} />{t('output')}</label>
        {#if p.output}<select value={p.output.id} onchange={(e) => { const o = options?.outputs.find((x) => x.id === e.currentTarget.value); if (o) p.output = { id: o.id, name: o.name }; }}>
          {#if !options?.outputs.some((o) => o.id === p.output?.id)}<option value={p.output.id}>{p.output.name}</option>{/if}
          {#each options?.outputs ?? [] as o}<option value={o.id}>{o.name}</option>{/each}</select>{/if}</div>
      <div class="row"><label><input type="checkbox" role="switch" checked={p.display !== null} onchange={() => flip('display', 'extend')} />{t('step_display')}</label>
        {#if p.display}<select bind:value={p.display}>{#each displayModes as m}<option value={m}>{t(`display_${m}` as Key)}</option>{/each}</select>{/if}</div>
      <div class="row"><label><input type="checkbox" role="switch" checked={p.theme !== null} onchange={() => flip('theme', settings.theme)} />{t('step_theme')}</label>
        {#if p.theme}<select bind:value={p.theme}>{#each themes as th}<option value={th.id}>{th.name}</option>{/each}</select>{/if}</div>

      <h4>{t('profileOpen')}</h4>
      <div class="chips">{#each p.open as a, i}<button class="chip" onclick={() => p.open.splice(i, 1)}>{a.name} <X size=".9em" /></button>{/each}</div>
      {#if p.open.length < 8}
        <input class="find" bind:value={find} placeholder={t(options ? 'profileFindApp' : 'loading')} aria-label={t('profileFindApp')} disabled={!options} />
        {#each found as a}<button class="hit" onclick={() => { p.open.push({ target: a.target, name: a.name }); find = ''; }}>{a.name}</button>{/each}
      {/if}

      <h4>{t('profileClose')}</h4>
      <div class="chips">{#each p.close as name, i}<button class="chip" onclick={() => p.close.splice(i, 1)}>{name} <X size=".9em" /></button>{/each}</div>
      {#if p.close.length < 8}
        <form class="add" onsubmit={(e) => { e.preventDefault(); const v = closing.trim().replace(/\.exe$/i, ''); if (v && /^[^\\/:*?"<>|]+$/.test(v) && !p.close.includes(v)) p.close.push(v); closing = ''; }}>
          <input bind:value={closing} list="pd-procs" maxlength="100" placeholder={t('profileCloseHint')} aria-label={t('profileClose')} />
          <button class="chip">{t('add')}</button>
          <datalist id="pd-procs">{#each options?.procs ?? [] as name}<option value={name}></option>{/each}</datalist>
        </form>
      {/if}
      {#if p.open.length}<label class="row"><input type="checkbox" role="switch" bind:checked={p.closeOnOff} />{t('profileCloseOnOff')}</label>{/if}
      <p class="small">{t('profileRestoreHelp')}</p>
      {#if problem}<p class="problem">{problem}</p>{/if}
    </div>
    <footer>
      {#if !isNew}<button class="chip danger" onclick={remove}>{t('profileDelete')}</button>{/if}
      <span></span>
      <button class="primary" disabled={saving} onclick={done}>{t('save')}</button>
    </footer>
  </div>
</div>

<style>
  .shade { position: fixed; inset: 0; z-index: 40; background: rgb(0 0 0 / .5); display: flex; align-items: flex-end; justify-content: center; animation: fade .2s ease; }
  @keyframes fade { from { opacity: 0; } }
  .sheet { width: min(40rem, 100vw); max-height: min(94vh, 52rem); background: linear-gradient(var(--card), var(--card)), var(--bg); color: var(--text);
    border: 1px solid var(--line); border-radius: 22px 22px 0 0; display: flex; flex-direction: column; animation: rise .25s ease; padding-bottom: env(safe-area-inset-bottom); }
  @keyframes rise { from { transform: translateY(100%); } }
  @media (prefers-reduced-motion: reduce) { .shade, .sheet { animation: none; } }
  header, footer { display: flex; align-items: center; gap: 10px; padding: 14px 16px; }
  header { position: relative; padding-top: 22px; touch-action: none; cursor: grab; }
  .grabber { position: absolute; top: 8px; left: 50%; width: 40px; height: 5px; margin-left: -20px; border-radius: 3px; background: color-mix(in srgb, var(--text) 30%, transparent); }
  .sheet { transition: transform .3s cubic-bezier(.2, .9, .3, 1); }
  .sheet.dragging { transition: none; }
  header b { flex: 1; font-size: 1.05rem; }
  footer { border-top: 1px solid var(--line); }
  footer span { flex: 1; }
  .body { overflow-y: auto; padding: 0 16px 12px; display: flex; flex-direction: column; gap: 10px; overscroll-behavior-y: contain; }
  .body > * { flex: none; }
  h4 { margin: 8px 0 0; font-size: .8rem; color: var(--muted); font-weight: 600; text-transform: none; }
  .who { display: flex; gap: 10px; align-items: center; }
  .glyph { width: 2.8rem; height: 2.8rem; border-radius: 23%; display: grid; place-items: center; flex: none; }
  input:not([type]), .find, .add input { flex: 1; min-width: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--text); padding: 9px 10px; font: inherit; }
  .pick { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .ic { flex: none; width: 2.3rem; height: 2.3rem; border-radius: 10px; border: 1px solid var(--line); background: none; color: var(--text); display: grid; place-items: center; }
  .ic[aria-pressed='true'] { border: 2px solid var(--accent); color: var(--accent); }
  .dot { flex: none; width: 1.9rem; height: 1.9rem; border-radius: 50%; border: 2px solid transparent; }
  .dot[aria-pressed='true'] { border-color: var(--text); }
  .row { display: flex; align-items: center; gap: 10px; min-height: 2.6rem; border-bottom: 1px solid var(--line); }
  .row label, label.row { display: flex; align-items: center; gap: 10px; flex: none; min-width: 9rem; font-size: .92rem; }
  label.row { border: 0; }
  .row select { flex: 1; min-width: 0; background: var(--bg); color: var(--text); border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; }
  input[type='checkbox'] { appearance: none; width: 2.4rem; height: 1.4rem; border-radius: 1rem; background: var(--line); position: relative; flex: none; transition: background .2s; margin: 0; }
  input[type='checkbox']::after { content: ''; position: absolute; top: 3px; left: 3px; width: calc(1.4rem - 6px); height: calc(1.4rem - 6px); border-radius: 50%; background: #fff; transition: transform .2s; }
  input[type='checkbox']:checked { background: var(--accent); }
  input[type='checkbox']:checked::after { transform: translateX(1rem); }
  input[type='range'] { flex: 1; min-width: 0; appearance: none; background: none; height: 2rem; touch-action: pan-y; }
  input[type='range']::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--accent) var(--p), var(--line) var(--p)); }
  input[type='range']::-webkit-slider-thumb { appearance: none; width: 20px; height: 20px; margin-top: -7px; border-radius: 50%; background: var(--accent); }
  .num { width: 2rem; text-align: right; font-variant-numeric: tabular-nums; }
  .seg { display: flex; gap: 4px; }
  .seg button, .chip { border: 0; border-radius: 999px; padding: 7px 12px; font-size: .84rem; background: color-mix(in srgb, var(--text) 8%, transparent); color: var(--text); display: inline-flex; align-items: center; gap: 4px; }
  .seg button[aria-pressed='true'] { background: color-mix(in srgb, var(--accent) 24%, transparent); color: var(--accent); }
  .chip.danger { color: var(--danger); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .hit { text-align: left; background: none; border: 0; border-bottom: 1px solid var(--line); color: var(--text); padding: 9px 4px; }
  .add { display: flex; gap: 6px; }
  .small { color: var(--muted); font-size: .78rem; margin: 4px 0 0; }
  .problem { color: var(--danger); font-size: .85rem; margin: 0; }
  .primary { border: 0; border-radius: 12px; padding: 10px 18px; background: var(--accent); color: #fff; font-weight: 600; }
  .ghost { border: 0; background: none; color: var(--muted); padding: 6px; display: grid; place-items: center; }
</style>

<script lang="ts">
  import Down from '@tabler/icons-svelte/icons/arrow-down';
  import Up from '@tabler/icons-svelte/icons/arrow-up';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Check from '@tabler/icons-svelte/icons/check';
  import BoltIcon from '@tabler/icons-svelte/icons/bolt';
  import Cross from '@tabler/icons-svelte/icons/x';
  import Wand from '@tabler/icons-svelte/icons/wand';
  import { onMount, untrack } from 'svelte';
  import { groupsOf, systems, withGroups, type System } from '../../shared/systems.ts';
  import { readKeys, readyFor, readyGroup, type ReadyId } from '../../shared/readygroups.ts';
  import { maxGroupApps, type Audio, type Button, type Control, type Group, type GroupApp, type Lang, type ObsState, type RunResult, type Step } from '../../shared/types.ts';
  import { api, ApiError } from './api.ts';
  import type { Key, T } from './i18n.ts';
  import { iconOf, icons } from './icons.ts';
  import OpenApps from './OpenApps.svelte';
  import Tile from './Tile.svelte';
  import { systemIcon, systemName } from './systems.ts';
  import { gradient, tileChoices } from './tiles.ts';
  import { moveTo, sortable } from './sortable.ts';

  /** `system`: what the connected PC runs. `all`: the lists of every system, on a phone; an installed Phone Deck has only its own. */
  interface Props { control: Control; system: System; all?: boolean; lang: Lang; t: T; save: (next: Control) => Promise<void>; pages?: { id: string; name: string }[]; themes?: { id: string; name: string }[] }
  let { control, system, all = false, lang, t, save, pages = [], themes = [] }: Props = $props();

  const fresh: { [K in Step['type']]: () => Step } = {
    app: () => ({ type: 'app', target: '', name: '' }),
    url: () => ({ type: 'url', url: 'https://' }),
    keys: () => ({ type: 'keys', keys: '' }),
    command: () => ({ type: 'command', command: '' }),
    audio: () => ({ type: 'audio', target: 'mic', action: 'toggle', volume: 50 }),
    media: () => ({ type: 'media', action: 'toggle' }),
    obs: () => ({ type: 'obs', action: 'scene', scene: '' }),
    webhook: () => ({ type: 'webhook', method: 'POST', url: 'https://', body: '', auth: '' }),
    system: () => ({ type: 'system', action: 'lock' }),
    pomodoro: () => ({ type: 'pomodoro' }),
    wait: () => ({ type: 'wait', seconds: 1 }),
    close: () => ({ type: 'close', name: '' }),
    output: () => ({ type: 'output', id: '', name: '' }),
    brightness: () => ({ type: 'brightness', value: 70 }),
    display: () => ({ type: 'display', mode: 'extend' }),
    theme: () => ({ type: 'theme', theme: 'midnight' }),
    page: () => ({ type: 'page', page: 'home' }),
  };
  const kinds = Object.keys(fresh) as Step['type'][];

  let groupId = $state('');
  let draft = $state<Button | null>(null);
  let isNew = $state(false);
  let message = $state<{ text: string; bad: boolean } | null>(null);
  let busy = $state(false);
  let recording = $state(-1);
  let apps = $state.raw<{ name: string; target: string }[]>([]);
  let audio = $state.raw<Audio | null>(null);
  let procs = $state.raw<string[]>([]);
  let obs = $state.raw<ObsState | null>(null);
  let obsForm = $state({ port: '4455', password: '' });
  let obsMessage = $state<Key | ''>('');

  let tab = $state(untrack(() => system));
  /** The PC's own apps and sounds, and trying things out, only make sense for the system that is connected. */
  const here = $derived(tab === system);
  const known = $derived(groupsOf(control, tab) !== undefined);
  const groups = $derived(groupsOf(control, tab) ?? []);
  const group = $derived(groups.find((g) => g.id === groupId) ?? groups[0]);
  const id = () => crypto.randomUUID();
  const copy = <V,>(v: V): V => JSON.parse(JSON.stringify(v));

  onMount(() => {
    obsForm = { port: String(control.obs.port), password: control.obs.password };
    void api<{ apps: typeof apps; audio: Audio | null; procs?: string[] }>('GET', '/api/admin/options').then((o) => {
      apps = o.apps.sort((a, b) => a.name.localeCompare(b.name));
      audio = o.audio;
      procs = o.procs ?? [];
    }, () => {});
    if (control.obs.enabled) void checkObs();
  });

  /** The server names the bad field, like "groups.0.buttons.2.steps.1.url". */
  function explain(e: unknown) {
    const at = e instanceof ApiError && e.message.startsWith('bad-value:') ? e.message : '';
    const step = /steps\.(\d+)/.exec(at);
    message = { bad: true, text: step ? t('badStep', { n: String(Number(step[1]) + 1) }) : t(at ? 'badButton' : 'saveFailed') };
  }
  async function store(next: Group[], done?: () => void) {
    try { await save(withGroups(control, tab, next)); message = null; done?.(); } catch (e) { explain(e); }
  }
  const withButtons = (buttons: Button[]) => groups.map((g) => (g.id === group.id ? { ...g, buttons } : g));

  async function addGroup() {
    const g = { id: id(), name: t('newGroup'), buttons: [] };
    await store([...groups, g], () => { groupId = g.id; draft = null; });
  }
  // ---- Groups that come made ----
  let ready = $state<ReadyId | ''>('');
  const readyList = $derived(readyFor(tab));
  const offered = $derived(ready ? readyGroup(ready, tab, lang, id) : null);
  async function addReady() {
    const g = offered!;
    await store([...groups, g], () => { groupId = g.id; draft = null; ready = ''; message = { bad: false, text: t('readyAdded', { name: g.name }) }; });
  }
  // ---- The programs that bring a group to the panel ----
  let picking = $state(false);
  const setApps = (apps: GroupApp[]) => store(groups.map((g) => { if (g.id !== group.id) return g; const { apps: _, ...rest } = g; return apps.length ? { ...rest, apps } : rest; }));
  function tie(a: { exe: string; app: string }) { picking = false; void setApps([...(group.apps ?? []), { app: a.exe, name: a.app }]); }

  async function removeGroup() {
    if (group.buttons.length && !confirm(t('removeGroupAsk', { name: group.name }))) return;
    draft = null;
    await store(groups.filter((g) => g.id !== group.id));
  }
  async function renameGroup(input: HTMLInputElement) {
    const name = input.value.trim();
    if (!name) input.value = group.name;
    else if (name !== group.name) await store(groups.map((g) => (g.id === group.id ? { ...g, name } : g)));
  }

  function edit(b: Button | null) {
    isNew = !b;
    draft = b ? copy(b) : { id: id(), name: '', icon: 'bolt', confirm: false, steps: [fresh.app()] };
    message = null;
    recording = -1;
  }
  async function saveDraft() {
    const b = copy(draft!);
    b.name = b.name.trim();
    await store(withButtons(isNew ? [...group.buttons, b] : group.buttons.map((x) => (x.id === b.id ? b : x))), () => {
      draft = null;
      message = { bad: false, text: t('buttonSaved', { name: b.name }) };
    });
  }
  async function removeDraft() {
    if (!confirm(t('removeButtonAsk', { name: draft!.name }))) return;
    const gone = draft!.id;
    await store(withButtons(group.buttons.filter((b) => b.id !== gone)), () => (draft = null));
  }
  // While dragging, the new order shows at once; it is saved when the item is let go.
  let groupOrder = $state.raw<Group[] | null>(null);
  let buttonOrder = $state.raw<Button[] | null>(null);
  const groupsShown = $derived(groupOrder ?? groups);
  const buttonsShown = $derived(buttonOrder ?? group?.buttons ?? []);
  async function sortedGroups() { const next = groupOrder; if (next) await store(next); groupOrder = null; }
  async function sortedButtons() { const next = buttonOrder; if (next) await store(withButtons(next)); buttonOrder = null; }

  async function move(by: number) {
    const list = [...group.buttons], i = list.findIndex((b) => b.id === draft!.id), j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await store(withButtons(list));
  }
  // The apps of this PC: a tap adds one to the group, another takes it out.
  let search = $state('');
  let adding = $state(false);
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const found = $derived(apps.filter((a) => plain(a.name).includes(plain(search.trim()))));
  /** The button that only opens that app. One that does more is not taken out with a tap. */
  const opener = (target: string) => group?.buttons.find((b) => b.steps.length === 1 && b.steps[0].type === 'app' && b.steps[0].target === target);
  async function toggleApp(a: { name: string; target: string }) {
    if (adding) return;
    const has = opener(a.target);
    adding = true;
    await store(withButtons(has ? group.buttons.filter((b) => b.id !== has.id)
      : [...group.buttons, { id: id(), name: a.name.trim().slice(0, 40), icon: 'app', confirm: false, steps: [{ type: 'app', target: a.target, name: a.name.slice(0, 200) }] }]));
    adding = false;
  }

  async function attempt() {
    busy = true;
    message = null;
    try {
      const r = await api<RunResult>('POST', '/api/admin/try', { steps: draft!.steps });
      message = { bad: !r.ok, text: r.ok ? t('tryOk') : t('tryFailed', { n: String(r.step) }) };
    } catch (e) { explain(e); }
    busy = false;
  }

  /** The app whose own icon a button shows. */
  const firstApp = (b: Button) => { const s = b.steps.find((x) => x.type === 'app'); return s?.type === 'app' ? s.target : ''; };
  const appOf = (b: Button) => (b.icon === 'app' ? firstApp(b) : '');
  const draftApp = $derived(draft ? firstApp(draft) : '');
  const iconUrl = (target: string) => `/api/admin/icon?target=${encodeURIComponent(target)}`;

  function moveStep(i: number) { const s = draft!.steps; [s[i - 1], s[i]] = [s[i], s[i - 1]]; }
  function pickApp(step: Extract<Step, { type: 'app' }>, text: string) {
    const app = apps.find((a) => a.name === text);
    step.name = app ? text : '';
    step.target = app ? app.target : text.trim().replace(/^"(.*)"$/, '$1');
    if (app && !draft!.name) draft!.name = text.slice(0, 40);
    // A new button looks like the app it opens.
    if (step.target && draft!.icon === 'bolt') draft!.icon = 'app';
  }

  const codes: Record<string, string> = { ' ': 'space', escape: 'esc', arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', '+': 'plus' };
  function record(e: KeyboardEvent, step: Extract<Step, { type: 'keys' }>) {
    e.preventDefault();
    if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return;
    // The physical key, because Shift and Alt change the character.
    const key = /^(?:Key|Digit)(.)$/.exec(e.code)?.[1].toLowerCase() ?? codes[e.key.toLowerCase()] ?? e.key.toLowerCase();
    step.keys = [e.ctrlKey && 'ctrl', e.shiftKey && 'shift', e.altKey && 'alt', e.metaKey && 'win', key].filter(Boolean).join('+');
    recording = -1;
  }

  async function saveObs(enabled: boolean) {
    const port = Number(obsForm.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) { obsMessage = 'portBad'; return; }
    try {
      await save({ ...control, obs: { enabled, port, password: obsForm.password } });
      obsMessage = '';
      if (enabled) await checkObs();
    } catch { obsMessage = 'saveFailed'; }
  }
  async function checkObs() {
    obsMessage = 'connecting';
    obs = await api<ObsState | null>('POST', '/api/admin/obs', {}).catch(() => null);
    obsMessage = obs?.connected ? 'obsOn' : obs?.problem === 'password' ? 'obsPassword' : 'obsClosed';
  }
</script>

<datalist id="apps">{#each here ? apps : [] as a}<option value={a.name}></option>{/each}</datalist>
<datalist id="procs">{#each procs as p}<option value={p}></option>{/each}</datalist>
<datalist id="scenes">{#each obs?.scenes ?? [] as s}<option value={s}></option>{/each}</datalist>

<div class="card">
  {#if all}
    <div class="systems" role="group" aria-label={t('systemButtons')}>
      {#each systems as x}{@const Icon = systemIcon[x]}<button aria-pressed={tab === x} onclick={() => { tab = x; draft = null; message = null; ready = ''; picking = false; }}><Icon size={18} />{systemName[x]}</button>{/each}
      <small>{t(here ? 'systemHere' : 'systemOther', { name: systemName[tab] })}</small>
    </div>
  {/if}
  {#if !known}<p class="muted">{t('systemFirst', { name: systemName[tab] })}</p>{:else}
  <div class="tabs" use:sortable={{ move: (a, b) => (groupOrder = moveTo(groupsShown, (g) => g.id, a, b)), done: sortedGroups }}>
    {#each groupsShown as g (g.id)}<button data-sort={g.id} title={t('dragToSort')} aria-pressed={g.id === group?.id} onclick={() => { groupId = g.id; draft = null; message = null; ready = ''; picking = false; }}>{#if g.apps?.length}<BoltIcon size={14} />{/if}{g.name}</button>{/each}
    <button class="quiet" onclick={addGroup}><Plus size={16} />{t('group')}</button>
    <button class="quiet" aria-expanded={!!ready} disabled={groups.length >= 20} onclick={() => { ready = ready ? '' : readyList[0].id; draft = null; message = null; }}><Wand size={16} />{t('readyGroups')}</button>
  </div>
  {#if offered}
    <div class="ready">
      <div class="line">{#each readyList as r (r.id)}{@const Icon = iconOf(r.icon)}<button aria-pressed={ready === r.id} onclick={() => (ready = r.id)}><Icon size={16} />{r[lang]}</button>{/each}</div>
      <div class="offer">
        {#each offered.buttons as b (b.id)}
          {@const Icon = iconOf(b.icon)}
          {@const step = b.steps[0]}
          <span><Icon size={18} /><b>{b.name}</b><small>{step.type === 'keys' ? readKeys(step.keys, tab) : t('audio_toggle')}</small></span>
        {/each}
      </div>
      {#if offered.apps}<small>{t('readyApps', { list: [...new Set(offered.apps.map((a) => a.name))].join(', ') })}</small>{/if}
      <div class="line"><button class="primary" onclick={addReady}>{t('readyAdd')}</button><button onclick={() => (ready = '')}>{t('cancel')}</button></div>
    </div>
  {:else if group}
    <div class="line">
      <input aria-label={t('groupName')} maxlength="40" value={group.name} onchange={(e) => renameGroup(e.currentTarget)} />
      <button class="danger" onclick={removeGroup}>{t('removeGroup')}</button>
    </div>
    <div class="line ties">
      <span title={t('groupAppsHelp')}><BoltIcon size={16} />{t('groupApps')}</span>
      {#each group.apps ?? [] as a (a.app)}<span class="tie">{a.name || a.app}<button aria-label="{t('remove')}: {a.name || a.app}" onclick={() => setApps(group.apps!.filter((x) => x.app !== a.app))}><Cross size={14} /></button></span>{/each}
      {#if here && (group.apps?.length ?? 0) < maxGroupApps && !picking}<button class="quiet" onclick={() => (picking = true)}><Plus size={16} />{t('autoAdd')}</button>{/if}
    </div>
    {#if picking}<OpenApps taken={(group.apps ?? []).map((a) => a.app)} {t} pick={tie} onclose={() => (picking = false)} />{/if}
    <div class="grid" use:sortable={{ move: (a, b) => (buttonOrder = moveTo(buttonsShown, (x) => x.id, a, b)), done: sortedButtons }}>
      {#each buttonsShown as b (b.id)}
        {@const Icon = iconOf(b.icon)}
        {@const target = appOf(b)}
        <button class="tile" data-sort={b.id} title={t('dragToSort')} aria-pressed={draft?.id === b.id} onclick={() => edit(b)}>{#if target}<img class="app" src={iconUrl(target)} alt="" />{:else}<Icon size={26} />{/if}<span>{b.name}</span></button>
      {/each}
      <button class="tile quiet" onclick={() => edit(null)}><Plus size={26} /><span>{t('newButton')}</span></button>
    </div>
  {/if}
  {#if message && !draft}<p class:error={message.bad} role="status">{message.text}</p>{/if}
  {/if}
</div>

{#if here && known && group && apps.length && !draft}
  <div class="card">
    <div class="line"><span class="help"><b>{t('appsHere', { name: group.name })}</b><small>{t('appsHereHelp')}</small></span><input type="search" placeholder={t('findApp')} aria-label={t('findApp')} bind:value={search} /></div>
    <div class="grid apps">
      {#each found as a (a.target)}
        {@const has = !!opener(a.target)}
        <button class="tile" aria-pressed={has} disabled={!has && group.buttons.length >= 60} onclick={() => toggleApp(a)}><img class="app" src={iconUrl(a.target)} alt="" loading="lazy" onerror={(e) => ((e.currentTarget as HTMLElement).style.visibility = 'hidden')} /><span>{a.name}</span>{#if has}<i class="has"><Check size={14} /></i>{/if}</button>
      {/each}
    </div>
  </div>
{/if}

{#if draft}
  <form class="card" onsubmit={(e) => { e.preventDefault(); void saveDraft(); }}>
    <h2>{t(isNew ? 'newButton' : 'editButton')}</h2>
    <label class="field"><span>{t('name')}</span><input required maxlength="40" bind:value={draft.name} /></label>
    <div class="field"><span>{t('icon')}</span>
      <div class="icons">
        {#if draftApp}<button type="button" aria-label={t('appIcon')} title={t('appIcon')} aria-pressed={draft.icon === 'app'} onclick={() => (draft!.icon = 'app')}><img class="app small" src={iconUrl(draftApp)} alt="" /></button>{/if}
        {#each Object.entries(icons) as [name, Icon]}<button type="button" aria-label={name} title={name} aria-pressed={draft.icon === name} onclick={() => (draft!.icon = name)}><Icon size={20} /></button>{/each}</div>
    </div>
    <div class="field"><span>{t('tileColor')}</span>
      <div class="look">
        <div class="swatches">
          <button type="button" class="auto" aria-pressed={!draft.color} title={t('tileAuto')} onclick={() => (draft!.color = undefined)}>{t('tileAuto')}</button>
          {#each tileChoices as c}<button type="button" class="swatch" aria-label={t(`color_${c}` as 'color_gray')} title={t(`color_${c}` as 'color_gray')} aria-pressed={draft.color === c} style:background={gradient(c)} onclick={() => (draft!.color = c)}></button>{/each}
        </div>
        <div class="preview"><Tile name={draft.name || '—'} id={draft.id} color={draft.color} image={draft.icon === 'app' && draftApp ? iconUrl(draftApp) : ''} icon={iconOf(draft.icon)} onclick={() => {}} /></div>
      </div>
      <small class="wide">{t('tileColorHelp')}</small>
    </div>
    <div class="field"><span>{t('steps')}</span>
      <div class="steps">
        {#each draft.steps as step, i}
          <div class="step">
            <div class="line">
              <b>{i + 1}</b>
              <select aria-label={t('actionType')} value={step.type} onchange={(e) => (draft!.steps[i] = fresh[e.currentTarget.value as Step['type']]())}>
                {#each kinds as k}<option value={k}>{t(`step_${k}`)}</option>{/each}
              </select>
              {#if i > 0}<button type="button" class="icon" aria-label={t('moveUp')} onclick={() => moveStep(i)}><Up size={18} /></button>{/if}
              {#if draft.steps.length > 1}<button type="button" class="icon" aria-label={t('removeStep')} onclick={() => draft!.steps.splice(i, 1)}><Trash size={18} /></button>{/if}
            </div>
            {#if step.type === 'app'}
              <input list="apps" required placeholder={t('appHint')} aria-label={t('step_app')} value={step.name || step.target} onchange={(e) => pickApp(step, e.currentTarget.value)} />
            {:else if step.type === 'url'}
              <input required aria-label={t('step_url')} bind:value={step.url} />
            {:else if step.type === 'keys'}
              <div class="line">
                <input required placeholder="ctrl+shift+p" aria-label={t('step_keys')} bind:value={step.keys} />
                <button type="button" aria-pressed={recording === i} onclick={() => (recording = recording === i ? -1 : i)} onkeydown={(e) => { if (recording === i) record(e, step); }} onblur={() => { if (recording === i) recording = -1; }}>{t(recording === i ? 'pressKeys' : 'recordKeys')}</button>
              </div>
              <small>{t('keysHelp')}</small>
            {:else if step.type === 'command'}
              <input class="mono" required aria-label={t('step_command')} bind:value={step.command} />
              <small>{t('commandHelp')}</small>
            {:else if step.type === 'audio'}
              <div class="line">
                <select aria-label={t('volume')} bind:value={step.target}>
                  <option value="master">{t('master')}</option><option value="mic">{t('mic')}</option>
                  {#each audio?.apps ?? [] as a}<option value="app:{a.id}">{a.name}</option>{/each}
                  {#if step.target.startsWith('app:') && !audio?.apps.some((a) => `app:${a.id}` === step.target)}<option value={step.target}>{step.target.slice(4)}</option>{/if}
                </select>
                <select aria-label={t('actionType')} bind:value={step.action}>
                  {#each ['toggle', 'mute', 'unmute', 'set'] as const as a}<option value={a}>{t(`audio_${a}`)}</option>{/each}
                </select>
                {#if step.action === 'set'}<input type="number" min="0" max="100" required aria-label={t('volume')} bind:value={step.volume} />%{/if}
              </div>
              <small>{t('audioHelp')}</small>
            {:else if step.type === 'media'}
              <select aria-label={t('step_media')} bind:value={step.action}><option value="toggle">{t('playPause')}</option><option value="next">{t('next')}</option><option value="previous">{t('previous')}</option></select>
            {:else if step.type === 'obs'}
              <div class="line">
                <select aria-label={t('actionType')} bind:value={step.action}><option value="scene">{t('obsScene')}</option><option value="record">{t('obsRecord')}</option></select>
                {#if step.action === 'scene'}<input list="scenes" required placeholder={t('sceneName')} aria-label={t('sceneName')} bind:value={step.scene} />{/if}
              </div>
            {:else if step.type === 'webhook'}
              <div class="line"><select aria-label={t('method')} bind:value={step.method}><option>POST</option><option>GET</option></select><input required aria-label="URL" bind:value={step.url} /></div>
              {#if step.method === 'POST'}<textarea rows="2" class="mono" placeholder={t('bodyHint')} aria-label={t('bodyHint')} bind:value={step.body}></textarea>{/if}
              <input type="password" autocomplete="off" placeholder={t('authHint')} aria-label={t('authHint')} bind:value={step.auth} />
              <small>{t('authHelp')}</small>
            {:else if step.type === 'system'}
              <select aria-label={t('step_system')} bind:value={step.action}><option value="lock">{t('lock')}</option><option value="suspend">{t('suspend')}</option><option value="shutdown">{t('shutdown')}</option></select>
            {:else if step.type === 'close'}
              <input list="procs" required placeholder="Steam" aria-label={t('step_close')} bind:value={step.name} />
              <small>{t('closeHelp')}</small>
            {:else if step.type === 'output'}
              <select required aria-label={t('step_output')} value={step.id} onchange={(e) => { const o = audio?.outputs.find((x) => x.id === e.currentTarget.value); step.id = o?.id ?? ''; step.name = o?.name ?? ''; }}>
                <option value="" disabled>{t('chooseOutput')}</option>
                {#each audio?.outputs ?? [] as o}<option value={o.id}>{o.name}</option>{/each}
                {#if step.id && !audio?.outputs.some((o) => o.id === step.id)}<option value={step.id}>{step.name || step.id}</option>{/if}
              </select>
            {:else if step.type === 'brightness'}
              <div class="line"><input type="range" min="0" max="100" aria-label={t('step_brightness')} bind:value={step.value} /><b>{step.value}%</b></div>
              <small>{t('brightnessHelp')}</small>
            {:else if step.type === 'display'}
              <select aria-label={t('step_display')} bind:value={step.mode}>{#each ['extend', 'clone', 'internal', 'external'] as const as m}<option value={m}>{t(`display_${m}`)}</option>{/each}</select>
            {:else if step.type === 'theme'}
              <select aria-label={t('step_theme')} bind:value={step.theme}>
                <option value="midnight">Midnight</option><option value="light">Light</option><option value="amber">Amber</option>
                {#each themes as th}<option value={th.id}>{th.name}</option>{/each}
              </select>
            {:else if step.type === 'page'}
              <select aria-label={t('step_page')} bind:value={step.page}>
                {#each pages as pg}<option value={pg.id}>{pg.name}</option>{/each}
                {#if !pages.some((pg) => pg.id === step.page)}<option value={step.page}>{step.page}</option>{/if}
              </select>
            {:else if step.type === 'pomodoro'}<small>{t('pomodoroHelp')}</small>
            {:else if step.type === 'wait'}
              <div class="line"><input type="number" min="0.1" max="60" step="0.1" required aria-label={t('seconds')} bind:value={step.seconds} />{t('seconds')}</div>
            {/if}
          </div>
        {/each}
        {#if draft.steps.length < 20}<button type="button" class="quiet" onclick={() => draft!.steps.push(fresh.app())}><Plus size={16} />{t('addStep')}</button>{/if}
      </div>
    </div>
    <label class="row"><span><b>{t('askFirst')}</b><small>{t('askFirstHelp')}</small></span><input type="checkbox" role="switch" bind:checked={draft.confirm} /></label>
    {#if message}<p class:error={message.bad} role="status">{message.text}</p>{/if}
    <div class="line end">
      {#if !isNew}
        <button type="button" class="danger" onclick={removeDraft}>{t('delete')}</button>
        <button type="button" onclick={() => move(-1)}>{t('moveBack')}</button>
        <button type="button" onclick={() => move(1)}>{t('moveOn')}</button>
      {/if}
      <span class="gap"></span>
      <button type="button" onclick={() => (draft = null)}>{t('cancel')}</button>
      {#if here}<button type="button" disabled={busy} onclick={attempt}>{t(busy ? 'trying' : 'try')}</button>{/if}
      <button class="primary">{t('save')}</button>
    </div>
  </form>
{/if}

<div class="card">
  <label class="row"><span><b>{t('obsUse')}</b><small>{t('obsHelp')}</small></span><input type="checkbox" role="switch" checked={control.obs.enabled} onchange={(e) => saveObs(e.currentTarget.checked)} /></label>
  {#if control.obs.enabled}
    <form class="line" onsubmit={(e) => { e.preventDefault(); void saveObs(true); }}>
      <label>{t('port')} <input size="6" inputmode="numeric" bind:value={obsForm.port} /></label>
      <label>{t('password')} <input type="password" autocomplete="off" bind:value={obsForm.password} /></label>
      <button>{t('saveAndTest')}</button>
    </form>
  {/if}
  {#if obsMessage}<p role="status" class:error={obsMessage !== 'obsOn' && obsMessage !== 'connecting'}>{t(obsMessage)}</p>{/if}
</div>
<p class="muted">{t('controlSafety')}</p>

<style>
  .systems { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-bottom: 12px; }
  .systems button { display: inline-flex; align-items: center; gap: 7px; }
  .systems small { margin-left: 4px; }
  .help { display: flex; flex-direction: column; flex: 2 1 14rem; }
  .apps { max-height: 19rem; overflow-y: auto; padding: 2px; }
  .apps .tile { position: relative; cursor: pointer; }
  .has { position: absolute; top: 5px; right: 5px; display: flex; padding: 2px; border-radius: 50%; background: var(--accent); color: #fff; }
  .tabs, .line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .line > input:not([type='number']), .line > select { flex: 1 1 8rem; }
  .line input[type='number'] { width: 5.5rem; }
  .end { border-top: 1px solid var(--line); padding-top: 14px; }
  .gap { flex: 1; }
  .quiet { display: inline-flex; align-items: center; gap: 6px; border-style: dashed; color: var(--muted); }
  .tabs button { display: inline-flex; align-items: center; gap: 5px; }
  .ready { display: flex; flex-direction: column; gap: 12px; padding: 12px; border: 1px solid var(--line); border-radius: calc(var(--radius) * .8); }
  .ready .line button { display: inline-flex; align-items: center; gap: 6px; }
  .ready [aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .offer { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 6px 14px; }
  .offer span { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .offer b { flex: 1; min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .offer small { white-space: nowrap; }
  .ties { font-size: .9rem; color: var(--muted); }
  .ties > span { display: inline-flex; align-items: center; gap: 6px; }
  .tie { padding: 4px 4px 4px 11px; border: 1px solid var(--line); border-radius: 999px; color: var(--text); }
  .tie button { display: flex; padding: 4px; border: 0; background: none; color: var(--muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.6rem, 1fr)); gap: 8px; }
  .tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 5rem; padding: 8px 4px; font-size: .85rem; }
  .tile, .tabs button[data-sort] { cursor: grab; }
  .grid:global(.sorting) .tile, .tabs:global(.sorting) button { cursor: grabbing; }
  .grid :global(.held), .tabs :global(.held) { outline: 1.5px dashed var(--accent); color: var(--accent); }
  .tile span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .field { display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: 12px; align-items: center; }
  .field > span { color: var(--muted); }
  div.field { align-items: start; }
  .icons { display: flex; flex-wrap: wrap; gap: 6px; }
  .icons button { padding: 6px; display: flex; }
  .app { width: 30px; height: 30px; object-fit: contain; }
  .app.small { width: 20px; height: 20px; }
  .look { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
  .swatches { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; min-width: 12rem; }
  .swatch { width: 30px; height: 30px; padding: 0; border-radius: 9px; border: 1px solid var(--line); }
  .swatch[aria-pressed='true'], .auto[aria-pressed='true'] { outline: 2px solid var(--accent); outline-offset: 2px; }
  .auto { padding: 4px 10px; font-size: .85rem; }
  .preview { width: 5.5rem; display: flex; justify-content: center; pointer-events: none; }
  .wide { grid-column: 2; }
  .steps { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
  .step { width: 100%; border: 1px solid var(--line); border-radius: calc(var(--radius) * .7); padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  .step > input, textarea { width: 100%; }
  .icon { padding: 8px; display: flex; }
  small { color: var(--muted); font-size: .82rem; }
  @media (max-width: 640px) { .field { grid-template-columns: minmax(0, 1fr); gap: 6px; } }
</style>

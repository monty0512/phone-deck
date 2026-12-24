<script lang="ts">
  import Download from '@tabler/icons-svelte/icons/download';
  import Edit from '@tabler/icons-svelte/icons/pencil';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import Upload from '@tabler/icons-svelte/icons/upload';
  import { onDestroy } from 'svelte';
  import type { CustomTheme, Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { Key, T } from './i18n.ts';
  import { backdrop, blurred, solids, surprise } from './blur.ts';
  import BlurControls from './BlurControls.svelte';
  import { shownThemes, withoutTheme } from './themes.ts';
  import { themeVars } from './theme.ts';

  interface Props { s: Settings; t: T; set: (patch: Partial<Settings>) => Promise<void> }
  let { s, t, set }: Props = $props();

  const glassOf = (b: { glass: number }) => (b.glass < 0 ? `rgb(255 255 255 / ${-b.glass / 100})` : `rgb(12 10 24 / ${b.glass / 100})`);
  const builtIn: [string, string, string, string][] = [
    ['midnight', '#0f1115', '#1a1d24', '#5b8cff'], ['oled', '#000000', '#0d0d0f', '#e9e9ee'], ['graphite', '#1b1c1e', '#28292c', '#eba65f'], ['ocean', '#071a26', '#0f2939', '#3ecadd'], ['amber', '#14110c', '#1f1a12', '#f5a524'],
    ['neon', '#0a0713', '#161027', '#ff4fae'], ['arcade', '#06110c', '#0d1e16', '#2bff88'], ['light', '#eef0f4', '#ffffff', '#2f6bff'], ['cream', '#f3ede1', '#fffaf1', '#a94c26'], ['pastel', '#eee9f8', '#fbf9ff', '#7152cf'],
    ['cover', 'linear-gradient(125deg,#552040,#92453d 58%,#392a66)', 'rgb(20 10 24 / .42)', '#ffc27a'],
    ...Object.entries(blurred).map(([id, b]): [string, string, string, string] => [id, backdrop(b), glassOf(b), b.accent]),
  ];
  const colors: [keyof CustomTheme & ('bg' | 'card' | 'accent' | 'text'), Key][] = [['bg', 'th_bg'], ['card', 'th_card'], ['accent', 'th_accent'], ['text', 'th_text']];
  const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const newId = () => `c-${crypto.randomUUID().slice(0, 8)}`;

  let draft = $state<CustomTheme | null>(null);
  let problem = $state<Key | ''>('');
  let file = $state<HTMLInputElement>();
  const known = $derived(draft ? s.themes.some((x) => x.id === draft!.id) : false);

  // Every connected panel shows the theme while it is being made.
  let timer: ReturnType<typeof setTimeout>;
  const preview = (theme: CustomTheme | null) => api('POST', '/api/admin/theme-preview', { theme }).catch(() => {});
  $effect(() => {
    const d = draft && $state.snapshot(draft);
    clearTimeout(timer);
    if (d && d.name.trim()) timer = setTimeout(() => preview(d), 250);
  });
  onDestroy(() => { clearTimeout(timer); if (draft) void preview(null); });

  function start(from?: CustomTheme) {
    problem = '';
    draft = from ? { ...from } : { id: newId(), name: t('th_new'), bg: '#101418', card: '#1b2129', accent: '#3ecf8e', text: '#e9edf2', radius: 14, scale: 100 };
  }
  function startBlur() { const { blur, accent } = surprise(); start({ id: newId(), name: t('bl_new'), ...solids(blur), accent, radius: 14, scale: 100, blur }); }
  async function stop() { draft = null; clearTimeout(timer); await preview(null); }
  async function save() {
    if (!draft || !draft.name.trim()) { problem = 'th_noName'; return; }
    const theme = { ...$state.snapshot(draft), name: draft.name.trim() };
    await set({ themes: [...s.themes.filter((x) => x.id !== theme.id), theme], theme: theme.id });
    await stop();
  }
  async function remove() {
    if (!draft || !confirm(t('th_removeAsk', { name: draft.name }))) return;
    const id = draft.id;
    const patch = withoutTheme(s, id);
    if (!patch) { problem = 'themeLast'; return; }
    await set(patch);
    await stop();
  }

  /** A small file anyone can import into their own Phone Deck. */
  function exportTheme() {
    const { name, bg, card, accent, text, radius, scale, blur } = $state.snapshot(draft!);
    const blob = new Blob([JSON.stringify({ deskpilot: 'theme', version: 1, name, bg, card, accent, text, radius, scale, blur }, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${name.trim().replace(/[^\p{L}\p{N} _-]/gu, '') || 'tema'}.deskpilot-theme.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function importTheme(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = '';
    if (!f) return;
    try {
      if (f.size > 10_000) throw new Error();
      const v = JSON.parse(await f.text());
      const whole = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
      if (v?.deskpilot !== 'theme' || typeof v.name !== 'string' || !v.name.trim() || ![v.bg, v.card, v.accent, v.text].every(hex) || !whole(v.radius, 0, 28) || !whole(v.scale, 80, 140)) throw new Error();
      const b = v.blur;
      if (b !== undefined && !(Array.isArray(b?.colors) && b.colors.length === 3 && b.colors.every(hex) && ['diagonal', 'across', 'down', 'centre'].includes(b.way) && whole(b.glass, -80, 80))) throw new Error();
      start({ id: newId(), name: v.name.trim().slice(0, 30), bg: v.bg, card: v.card, accent: v.accent, text: v.text, radius: v.radius, scale: v.scale, ...(b && { blur: { colors: b.colors, way: b.way, glass: b.glass } }) });
    } catch { problem = 'th_badFile'; }
  }
</script>

<!-- Leaving the page (closing the app or the tab) ends a theme on trial, as closing the editor does. -->
<svelte:window onpagehide={() => { if (draft) void preview(null); }} />

<div class="themes">
  {#each builtIn.filter(([id]) => shownThemes(s).includes(id)) as [id, bg, card, accent] (id)}
    <button class="theme" aria-pressed={s.theme === id} onclick={() => set({ theme: id, autoTheme: false })}>
      <span class="sample" style:background={bg}><i style:background={card}></i><i style:background={accent}></i><i style:background={card}></i><i style:background={card}></i></span>{t(id as Key)}
    </button>
  {/each}
  {#if s.hiddenThemes.length}<button onclick={() => set({ hiddenThemes: [] })}>{t('themesRecover', { n: String(s.hiddenThemes.length) })}</button>{/if}
  {#each s.themes as c (c.id)}
    <div class="theme custom" aria-current={s.theme === c.id}>
      <button class="pick" aria-pressed={s.theme === c.id} onclick={() => set({ theme: c.id })}>
        <span class="sample" style:background={c.blur ? backdrop(c.blur) : c.bg} style:border-radius="{Math.min(c.radius, 12)}px"><i style:background={c.blur ? glassOf(c.blur) : c.card}></i><i style:background={c.accent}></i><i style:background={c.blur ? glassOf(c.blur) : c.card}></i><i style:background={c.blur ? glassOf(c.blur) : c.card}></i></span>{c.name}
      </button>
      <button class="edit" aria-label="{t('th_edit')} {c.name}" title={t('th_edit')} onclick={() => start(c)}><Edit size={16} /></button>
    </div>
  {/each}
  {#if s.themes.length < 20}<button class="theme add" onclick={() => start()}><Plus size={22} />{t('th_create')}</button><button class="theme add" onclick={startBlur}><Plus size={22} />{t('bl_create')}</button>{/if}
  <button class="theme add" onclick={() => file?.click()}><Download size={22} />{t('th_import')}</button>
  <input type="file" accept=".json,application/json" hidden bind:this={file} onchange={importTheme} />
</div>
{#if problem && !draft}<p class="error" role="alert">{t(problem)}</p>{/if}

{#if draft}
  <div class="maker">
    <div class="card form">
      <label class="field"><span>{t('name')}</span><input maxlength="30" bind:value={draft.name} oninput={() => (problem = '')} /></label>
      {#if draft.blur}<BlurControls theme={draft} {t} change={(next) => (draft = next)} />
      {:else}{#each colors as [key, label]}
        <label class="row"><span>{t(label)}</span><span class="color"><code>{draft[key]}</code><input type="color" bind:value={draft[key]} /></span></label>
      {/each}{/if}
      <label class="field"><span class="split"><span>{t('th_corners')}</span><span>{draft.radius} px</span></span><input type="range" min="0" max="28" step="1" bind:value={draft.radius} /></label>
      <label class="field"><span class="split"><span>{t('textSize')}</span><span>{draft.scale} %</span></span><input type="range" min="80" max="140" step="5" bind:value={draft.scale} /></label>
      {#if problem}<p class="error" role="alert">{t(problem)}</p>{/if}
      <div class="buttons">
        <button class="primary" onclick={save}>{t('save')}</button>
        <button onclick={exportTheme}><Upload size={16} />{t('th_export')}</button>
        {#if known}<button class="danger" onclick={remove}>{t('remove')}</button>{/if}
        <button onclick={stop}>{t('cancel')}</button>
      </div>
    </div>
    <div class="card">
      <b>{t('th_preview')}</b>
      <div class="mini" style="{Object.entries(themeVars(draft)).map(([k, x]) => `${k}:${x}`).join(';')};font-size:{draft.scale}%">
        <div class="w"><small>CPU</small><span class="ring" style:--p="34"><b>34%</b></span></div>
        <div class="w"><small>RAM</small><span class="bars">{#each [40, 55, 50, 70, 62] as h}<i style:height="{h}%"></i>{/each}</span></div>
        <div class="w wide"><b class="time">19:42</b><small>{t('th_sample')}</small></div>
        <div class="w wide"><small>{t('th_button')}</small><span class="btn">{t('th_button')}</span></div>
      </div>
      <small class="muted">{t('th_live')}</small>
    </div>
  </div>
{/if}

<style>
  .themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: 12px; }
  .theme { padding: 0 0 8px; overflow: hidden; background: var(--card); border-radius: var(--radius); display: flex; flex-direction: column; align-items: center; gap: 8px; min-height: 8.6rem; }
  .theme.custom { position: relative; padding: 0; border: 1px solid var(--line); }
  .theme.custom[aria-current='true'] { border-color: var(--accent); }
  .pick { border: 0; background: none; padding: 0 0 8px; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .edit { position: absolute; top: 6px; right: 6px; padding: 5px; display: flex; background: var(--bg); }
  .add { justify-content: center; color: var(--muted); border-style: dashed; padding: 8px; }
  .sample { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; padding: 10px; height: 84px; width: 100%; }
  .sample i { border-radius: 4px; }
  .maker { display: grid; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); gap: 12px; margin-top: 14px; }
  .form { display: flex; flex-direction: column; gap: 12px; }
  .field { display: flex; flex-direction: column; gap: 5px; }
  .split { display: flex; justify-content: space-between; color: var(--muted); font-size: .88rem; }
  .color { display: flex; align-items: center; gap: 8px; }
  .color code { color: var(--muted); font-size: .8rem; }
  .buttons { display: flex; flex-wrap: wrap; gap: 8px; }
  .buttons button { display: flex; align-items: center; gap: 6px; }
  .mini { background: var(--backdrop, var(--bg)); color: var(--text); border-radius: calc(12px * var(--round)); padding: 10px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; }
  .mini .w { background: var(--glass, var(--card)); border: 1px solid var(--line); border-radius: var(--radius); padding: 10px; display: flex; flex-direction: column; gap: 6px; min-height: 5.5rem; }
  .mini .wide { grid-column: span 2; min-height: 0; }
  .mini small { color: var(--muted); }
  .mini .ring { width: 3.4rem; height: 3.4rem; border-radius: 50%; align-self: center; display: grid; place-items: center;
    background: radial-gradient(var(--card) 58%, transparent 59%), conic-gradient(var(--accent) calc(var(--p) * 1%), var(--line) 0); }
  .mini .ring b { font-size: .8rem; font-weight: 500; }
  .mini .bars { display: flex; align-items: flex-end; gap: 3px; flex: 1; }
  .mini .bars i { flex: 1; background: var(--accent); border-radius: 2px; }
  .mini .time { font-size: 1.8rem; font-weight: 500; }
  .mini .btn { background: var(--accent); color: var(--on-accent); border-radius: calc(var(--radius) * .6); padding: 6px 12px; align-self: flex-start; font-size: .85rem; }
  .muted { color: var(--muted); }
  .error { color: var(--danger); margin-top: 8px; }
</style>

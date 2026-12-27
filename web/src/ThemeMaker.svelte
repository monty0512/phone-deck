<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import Download from '@tabler/icons-svelte/icons/download';
  import Photo from '@tabler/icons-svelte/icons/photo';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import Upload from '@tabler/icons-svelte/icons/upload';
  import type { Page } from '../../shared/layout.ts';
  import type { CustomTheme, Settings } from '../../shared/types.ts';
  import { mix, solids, surprise } from './blur.ts';
  import type { Key, T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import { Live } from './live.svelte.ts';
  import PageView from './PageView.svelte';
  import { accentsFor, behind, fromPicture, type Tones } from './palette.ts';
  import { bareOf, keepData, keepPicture, pictureData, tonesFrom } from './pictures.svelte.ts';
  import Plain from '@tabler/icons-svelte/icons/square';
  import Fade from '@tabler/icons-svelte/icons/blur';
  import TabRow from './TabRow.svelte';
  import Popup from './Popup.svelte';
  import { saveHere } from './savefile.ts';
  import ThemeColors from './ThemeColors.svelte';
  import { readTheme, themeFileMost, writeTheme } from './themefile.ts';
  import { themeVars } from './theme.ts';

  /** Makes or changes a theme, the same on the phone and on the PC: what goes behind, its colours, and the person's own section wearing it. */
  interface Props { settings: Settings; start: CustomTheme; page: Page; shape: Shape; size: [number, number]; /** What the PC says now; without it, this asks by itself. */ live?: Live; t: T; now: number;
    /** False when it could not be kept. */ save: (theme: CustomTheme) => Promise<boolean>; remove?: () => void; /** The connected panels wear it meanwhile. */ show?: (theme: CustomTheme | null) => void; onclose: () => void }
  let { settings: s, start, page, shape, size, live: given, t, now, save, remove, show, onclose }: Props = $props();
  type Kind = 'solid' | 'blur' | 'photo';
  const kindOf = (c: CustomTheme): Kind => (c.photo ? 'photo' : c.blur ? 'blur' : 'solid');
  let theme = $state.raw(untrack(() => start)), kind = $state<Kind>(untrack(() => kindOf(start))), busy = $state(false), problem = $state<Key | ''>(''), done = $state(''), warn = $state(false), sure = $state(false);
  const dirty = $derived(theme !== start);
  const known = $derived(s.themes.some((x) => x.id === theme.id));
  const own = untrack(() => given) ? null : new Live('/api/stream?editor'), live = $derived(given ?? own!);
  onMount(() => { own?.connect(); });

  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => { const c = theme; if (!show || !untrack(() => dirty)) return; clearTimeout(timer); timer = setTimeout(() => show({ ...c, name: c.name.trim() || t('th_new') }), 250); });
  const quiet = () => { clearTimeout(timer); if (dirty) show?.(null); };
  onDestroy(() => { quiet(); own?.close(); });
  $effect(() => { if (!sure) return; const wait = setTimeout(() => (sure = false), 3000); return () => clearTimeout(wait); });
  const change = (next: CustomTheme) => { theme = next; problem = ''; done = ''; };

  // ---- What goes behind: each kind keeps what was done in it while the window is open ----
  const left: Partial<Record<Kind, CustomTheme>> = {};
  /** The picture chosen, also while only its colours are used. */
  let picture = $state(untrack(() => start.photo?.id ?? '')), tones = $state.raw<Tones | null>(null), whole = $state(true);
  $effect(() => { const id = picture; if (id && !untrack(() => tones)) void tonesFrom(id).then((x) => { tones ??= x; }, () => {}); });
  function turn(to: Kind) {
    if (to === kind) return;
    left[kind] = theme; kind = to; problem = ''; done = '';
    const kept = left[to], { blur, photo: _, ...rest } = theme;
    if (kept) { change({ ...kept, name: theme.name, radius: theme.radius, scale: theme.scale }); return; }
    if (to === 'solid') change({ ...rest, ...(blur && { card: mix(solids(blur).card, solids(blur).bg, .15) }) });
    else if (to === 'blur' && !blur) { const x = surprise(); change({ ...rest, blur: x.blur, accent: x.accent, ...solids(x.blur) }); }
    // From a picture, a blurred one starts with its tones.
    else if (to === 'blur') change({ ...rest, blur, ...solids(blur!) });
  }
  let files = $state<HTMLInputElement>(), papers = $state<HTMLInputElement>();
  const first = { blur: 15, dark: 35 };
  async function chosen(e: Event) {
    const input = e.currentTarget as HTMLInputElement, f = input.files?.[0];
    input.value = '';
    if (!f) return;
    busy = true; problem = '';
    try { const id = await keepPicture(f); tones = await tonesFrom(id); picture = id; use(whole); } catch { problem = 'im_bad'; }
    busy = false;
  }
  /** Behind everything, or only its colours. */
  function use(all: boolean) {
    if (!tones || !picture) return;
    whole = all;
    change(fromPicture(theme, tones, all ? { id: picture, ...first, dark: tones.light > .6 ? 48 : first.dark } : null));
  }
  const adjust = (what: 'blur' | 'dark', value: number) => { const photo = { ...theme.photo!, [what]: value }; change({ ...theme, photo, ...solids(behind(theme.blur!, photo)) }); };
  const accents = $derived(kind === 'photo' && tones && theme.blur ? accentsFor(behind(theme.blur, theme.photo), tones.vivid) : []);

  // ---- Files ----
  async function take() {
    warn = false; done = '';
    try {
      const text = writeTheme({ ...theme, name: theme.name.trim() || t('th_new') }, theme.photo ? await pictureData(theme.photo.id) : '');
      const where = await saveHere(`${(theme.name.trim() || t('th_new')).replace(/[^\p{L}\p{N} _-]/gu, '') || 'tema'}.deskpilot-theme.json`, new Blob([text], { type: 'application/json' }));
      done = `✓ ${where || t('pgFileSaved')}`;
    } catch { problem = 'actionFailed'; }
  }
  async function bring(e: Event) {
    const input = e.currentTarget as HTMLInputElement, f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      const got = f.size <= themeFileMost ? readTheme(await f.text()) : null;
      if (!got) throw new Error();
      const { photo, ...plain } = got.theme, next: CustomTheme = { id: theme.id, ...plain, ...(photo && { photo: { ...photo, id: await keepData(got.picture!) } }) };
      tones = null; picture = next.photo?.id ?? ''; whole = true;
      kind = kindOf(next); change(next);
    } catch { problem = 'th_badFile'; }
  }
  async function keep() {
    if (kind === 'photo' && !picture) { problem = 'im_first'; return; }
    busy = true;
    const ok = await save({ ...theme, name: theme.name.trim() || t('th_new') });
    busy = false;
    if (ok) onclose(); else problem = 'actionFailed';
  }
  const vars = $derived(`${Object.entries(themeVars(theme, true)).map(([k, v]) => `${k}:${v}`).join(';')};--scale:${theme.scale / 100}`);
  const kinds: [Kind, Key][] = [['solid', 'th_solid'], ['blur', 'th_blurred'], ['photo', 'th_picture']];
</script>

<svelte:window onpagehide={quiet} />
<Popup title={t(known ? 'th_edit' : 'th_create')} closeLabel={t('close')} edit tall firm {dirty} {t} {onclose}>
  {#snippet lead()}<input class="title" maxlength="30" aria-label={t('name')} placeholder={t('th_new')} value={theme.name} oninput={(e) => change({ ...theme, name: e.currentTarget.value })} />{/snippet}
  {#snippet tools()}
    {#if known && remove}<button class="gone" class:sure disabled={busy} aria-label={t('remove')} title={t('remove')} onclick={() => { if (sure) remove!(); else sure = true; }}><Trash size="1.15em" />{#if sure}{t('bl_sure')}{/if}</button>{/if}
    <button class="keep" disabled={busy} onclick={keep}>{t('save')}</button>
  {/snippet}
  <div class="theme-maker" class:upright={size[1] > size[0]}>
    <div class="seen" data-theme="custom" style={vars}><PageView {page} {shape} {size} {live} {t} {now} /></div>
    <div class="does">
      <TabRow tabs={kinds.map(([id, key]) => [id, t(key)] as const)} icons={{ solid: Plain, blur: Fade, photo: Photo }} at={kind} label={t('th_bg')} pick={turn} />
      {#if problem}<p class="wrong" role="alert">{t(problem)}</p>{/if}
      {#if kind === 'photo'}
        <input type="file" accept="image/*" hidden bind:this={files} onchange={chosen} />
        <!-- The same box holds the picture once there is one, and changes it. -->
        <button class="pick" class:has={picture} disabled={busy} style:background={picture ? bareOf(picture) || undefined : undefined} onclick={() => files?.click()}>
          {#if picture}<span><Photo size="1.25em" />{t(busy ? 'im_busy' : 'im_other')}</span>{:else}<Photo size="1.9em" /><b>{t(busy ? 'im_busy' : 'im_pick')}</b><small>{t('im_note')}</small>{/if}
        </button>
        {#if picture}
          <span class="kinds use" role="group" aria-label={t('im_use')}><button data-use="whole" aria-pressed={!!theme.photo} onclick={() => use(true)}>{t('im_whole')}</button><button data-use="tones" aria-pressed={!theme.photo} onclick={() => use(false)}>{t('im_tones')}</button></span>
          {#if theme.photo}
            <ThemeColors {theme} {t} {change} vivid={tones?.vivid ?? []}><div class="slides"><label class="slide"><span>{t('im_blur')}</span><input type="range" min="0" max="100" value={theme.photo.blur} oninput={(e) => adjust('blur', Number(e.currentTarget.value))} /></label>
            <label class="slide"><span>{t('im_dark')}</span><input type="range" min="0" max="90" value={theme.photo.dark} oninput={(e) => adjust('dark', Number(e.currentTarget.value))} /></label>
            {@render shape2()}</div></ThemeColors>
          {:else}
            <div class="line"><b class="of">{t('th_accent')}</b><span class="dots">{#each accents as c (c)}<button aria-label="{t('th_accent')} {c}" aria-pressed={theme.accent === c} style:background={c} onclick={() => change({ ...theme, accent: c })}></button>{/each}</span></div>
            <small class="muted">{t('im_more')}</small>
          {/if}
        {/if}
      {:else}<ThemeColors {theme} {t} {change} />{/if}
      {#if !(kind === 'photo' && picture && theme.photo)}<div class="slides">{@render shape2()}</div>{/if}
      {#snippet shape2()}<label class="slide"><span>{t('th_corners')}</span><input type="range" min="0" max="28" value={theme.radius} oninput={(e) => change({ ...theme, radius: Number(e.currentTarget.value) })} /></label>
      <label class="slide"><span>{t('textSize')}</span><input type="range" min="80" max="140" step="5" value={theme.scale} oninput={(e) => change({ ...theme, scale: Number(e.currentTarget.value) })} /></label>{/snippet}
      {#if warn}<div class="warn" role="alert"><span>{t('im_export')}</span><button class="act" onclick={() => (warn = false)}>{t('cancel')}</button><button class="act yes" data-yes onclick={take}>{t('th_export')}</button></div>
      {:else}<div class="pair"><button class="act" onclick={() => papers?.click()}><Download size="1.15em" />{t('th_import')}</button><button class="act" onclick={() => (theme.photo ? (warn = true) : void take())}><Upload size="1.15em" />{t('th_export')}</button>{#if done}<small class="muted" role="status">{done}</small>{/if}</div>{/if}
      <input type="file" accept=".json,application/json" hidden bind:this={papers} onchange={bring} />
      {#if show}<small class="muted">{t('th_live')}</small>{/if}
    </div>
  </div>
</Popup>

<style>
  .title { flex: 1; min-width: 0; height: 44px; box-sizing: border-box; border: 0; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 7%, transparent); color: var(--text); font: inherit; font-weight: 650; padding: 0 18px; }
  .title::placeholder { color: var(--muted); }
  .keep, .gone { flex: none; min-height: 44px; border: 0; border-radius: var(--pill); padding: 6px 22px; font: inherit; font-weight: 600; display: flex; align-items: center; gap: 7px; }
  .keep { background: var(--accent); color: var(--on-accent); }
  .gone { padding: 6px 13px; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--danger); }
  .gone.sure { background: var(--danger); color: var(--bg); }
  .theme-maker { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) 17.5rem / minmax(0, 1fr); gap: 12px; }
  @media (max-height: 35rem) { .theme-maker { grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr); gap: 16px; } }
  .seen { min-width: 0; min-height: 0; display: flex; font-size: calc(1rem * var(--scale, 1)); color: var(--text); }
  .does { min-width: 0; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; display: flex; flex-direction: column; gap: 10px; padding: 2px 6px 6px 2px; }
  .does > :global(*) { flex: none; }
  @media (min-height: 35.01rem) and (min-width: 44rem) { .does { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; align-items: center; gap: 12px 18px; } .does > :global(.tabrow), .does > :global(.tints), .does > .warn, .does > .wrong { grid-column: 1 / -1; } }
  .kinds { display: flex; gap: 4px; padding: 4px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 8%, transparent); }
  .kinds button { flex: 1; min-height: 38px; border: 0; border-radius: var(--pill); padding: 4px 12px; background: none; color: var(--text); font: inherit; font-size: .92rem; font-weight: 600; }
  @media (max-width: 27rem) { .kinds { gap: 2px; padding: 3px; } .kinds button { flex: 1 1 auto; min-width: 0; padding: 4px; font-size: min(.84rem, 4.2vw); } }
  .kinds button:not(:focus-visible) { outline: 0; }
  .kinds button[aria-pressed='true'] { background: var(--accent); color: var(--on-accent); }
  .use button { min-height: 32px; padding: 3px 10px; font-size: .86rem; white-space: nowrap; }
  .pick { min-height: 9rem; border: 1.5px dashed color-mix(in srgb, var(--text) 35%, transparent); border-radius: calc(14px * var(--round)); background: none; color: var(--text); font: inherit; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 12px; }
  .pick.has { min-height: 4.9rem; border-color: color-mix(in srgb, var(--text) 60%, transparent); }
  .pick.has span { display: flex; align-items: center; gap: 8px; padding: 8px 18px; border-radius: var(--pill); background: rgb(12 14 20 / .82); color: #fff; font-size: .94rem; font-weight: 600; }
  .pick small, .muted { color: var(--muted); font-size: .84rem; }
  .pair, .warn { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .warn { padding: 8px 8px 8px 14px; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--warn) 18%, transparent); font-size: .92rem; } .warn span { flex: 1 1 12rem; }
  .act { flex: none; min-height: 40px; border: 0; border-radius: var(--pill); padding: 5px 16px; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); font: inherit; font-size: .9rem; font-weight: 600; display: flex; align-items: center; gap: 7px; }
  .act.yes { background: var(--accent); color: var(--on-accent); }
  .slides { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 18px; }
  .slide { min-width: 0; display: flex; flex-direction: column; font-size: .88rem; } .slide span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .slide input { width: 100%; min-width: 0; height: 26px; margin: 0; accent-color: var(--accent); }
  .line { display: flex; align-items: center; gap: 12px; }
  .of { font-size: .9rem; font-weight: 600; }
  .dots { flex: 1; min-width: 0; display: flex; gap: clamp(5px, 1.2vw, 10px); padding: 4px; } .dots button { flex: 0 1 38px; min-width: 0; aspect-ratio: 1; width: 38px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--text) 35%, transparent); padding: 0; }
  .dots button[aria-pressed='true'] { outline: 2.5px solid var(--text); outline-offset: 1px; }
  .wrong { margin: 0; color: var(--danger); font-size: .9rem; }
  button:disabled { opacity: .55; }
  /* On a phone lying down all of it is in sight at once. */
  @media (max-height: 30rem) { .does { gap: 7px; } .kinds { padding: 3px; } .kinds button { min-height: 34px; } .use button { min-height: 30px; } .pick.has { min-height: 3.7rem; padding: 8px; } }
  @media (orientation: portrait) and (max-width: 700px) {
    .theme-maker { grid-template: minmax(0, 5fr) minmax(0, 7fr) / minmax(0, 1fr); gap: 10px; }
    .keep { padding: 6px 16px; }
  }
</style>

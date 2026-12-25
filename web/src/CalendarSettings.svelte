<script lang="ts">
  import { sure } from './sure.ts';
  import Edit from '@tabler/icons-svelte/icons/edit';
  import Refresh from '@tabler/icons-svelte/icons/refresh';
  import Trash from '@tabler/icons-svelte/icons/trash';
  import type { CalendarFeed, CalendarSettings, FeedStatus } from '../../shared/types.ts';
  import type { Key, T } from './i18n.ts';

  interface Props { cal: CalendarSettings; feeds: Record<string, FeedStatus>; t: T; now: number; change: (method: string, path: string, body?: unknown) => Promise<void> }
  let { cal, feeds, t, now, change }: Props = $props();

  const palette = ['#5b8cff', '#f0997b', '#5dcaa5', '#ed93b1', '#fac775', '#afa9ec'];
  /** The feed being written: a new one has an id nobody uses yet. */
  let form = $state<CalendarFeed | null>(null);
  let error = $state<Key | ''>('');
  let busy = $state(false);
  const isNew = $derived(form !== null && !cal.feeds.some((f) => f.id === form!.id));

  const blank = (): CalendarFeed => ({ id: crypto.randomUUID().slice(0, 8), name: '', color: palette[cal.feeds.length % palette.length], url: '' });

  async function save(next: CalendarSettings) {
    error = '';
    busy = true;
    try { await change('PUT', '/api/admin/calendar', next); return true; } catch { error = 'saveFailed'; return false; } finally { busy = false; }
  }
  async function keep() {
    if (!form) return;
    const f = { ...form, name: form.name.trim(), url: form.url.trim() };
    if (!f.name) { error = 'cal_noName'; return; }
    if (!/^(https?|webcal):\/\/\S+$/i.test(f.url)) { error = 'cal_badUrl'; return; }
    const list = isNew ? [...cal.feeds, f] : cal.feeds.map((x) => (x.id === f.id ? f : x));
    if (await save({ ...cal, feeds: list })) form = null;
  }
  async function remove(f: CalendarFeed) {
    if (await sure(t, t('cal_removeAsk', { name: f.name }))) void save({ ...cal, feeds: cal.feeds.filter((x) => x.id !== f.id) });
  }
  async function refresh() {
    busy = true;
    try { await change('POST', '/api/admin/calendar/refresh'); } catch { error = 'saveFailed'; } finally { busy = false; }
  }

  /** Where the calendar comes from, without the secret part of the address. */
  function host(url: string) {
    try { return new URL(url.replace(/^webcal:/i, 'https:')).hostname; } catch { return url.slice(0, 30); }
  }
  function status(id: string): { text: string; bad: boolean } {
    const s = feeds[id];
    if (!s) return { text: t('cal_waiting'), bad: false };
    if (s.error) return { text: t(`cal_err_${s.error.startsWith('http-') ? 'http' : s.error}` as Key, { code: s.error.slice(5) }), bad: true };
    const min = Math.max(0, Math.round((now - s.at) / 60_000));
    return { text: `${(s.events === 1 ? t('cal_eventOne') : t('cal_events', { n: String(s.events) }))} · ${min ? t('cal_ago', { n: String(min) }) : t('cal_justNow')}`, bad: false };
  }
</script>

{#snippet colorPicker(value: string, pick: (c: string) => void)}
  <span class="swatches" role="radiogroup" aria-label={t('color')}>
    {#each palette as c}
      <button type="button" class="swatch" role="radio" aria-checked={value === c} aria-label={c} style:background={c} onclick={() => pick(c)}></button>
    {/each}
    <input type="color" aria-label={t('otherColor')} {value} oninput={(e) => pick(e.currentTarget.value)} />
  </span>
{/snippet}

{#if error}<p class="error" role="alert">{t(error)}</p>{/if}
<div class="card">
  <div class="row">
    <span><h2>{t('cal_title')}</h2><small class="muted">{t('cal_help')}</small></span>
    {#if cal.feeds.length}<button onclick={refresh} disabled={busy}><Refresh size={16} />{t('cal_refresh')}</button>{/if}
  </div>

  {#each cal.feeds as f (f.id)}
    {#if form?.id === f.id}
      {@render editor()}
    {:else}
      {@const st = status(f.id)}
      <div class="feed">
        <i class="dot" style:background={f.color}></i>
        <span class="what"><b>{f.name}</b><small class:error={st.bad}>{host(f.url)} · {st.text}</small></span>
        <button aria-label={t('th_edit')} onclick={() => (form = { ...f })}><Edit size={16} /></button>
        <button class="danger" aria-label={t('remove')} onclick={() => remove(f)}><Trash size={16} /></button>
      </div>
    {/if}
  {/each}

  {#if form && isNew}
    {@render editor()}
  {:else if !form}
    <button class="primary" onclick={() => (form = blank())}>{t('cal_add')}</button>
  {/if}
  <details class="muted">
    <summary>{t('cal_where')}</summary>
    <p>{t('cal_google')}</p>
    <p>{t('cal_outlook')}</p>
    <p>{t('cal_icloud')}</p>
  </details>
</div>

<div class="card">
  <label class="row"><b>{t('cal_weekStart')}</b>
    <select value={String(cal.weekStart)} onchange={(e) => save({ ...cal, weekStart: e.currentTarget.value === '0' ? 0 : 1 })}>
      <option value="1">{t('monday')}</option><option value="0">{t('sunday')}</option>
    </select>
  </label>
  <label class="row"><span><b>{t('cal_join')}</b><small>{t('cal_joinHelp')}</small></span><input type="checkbox" role="switch" checked={cal.join} onchange={(e) => save({ ...cal, join: e.currentTarget.checked })} /></label>
</div>

{#snippet editor()}
  {#if form}
    <form class="edit" onsubmit={(e) => { e.preventDefault(); void keep(); }}>
      <div class="fields">
        <input aria-label={t('cal_name')} placeholder={t('cal_name')} maxlength="40" bind:value={form.name} />
        <input aria-label={t('cal_url')} placeholder="https://calendar.google.com/…/basic.ics" type="url" autocomplete="off" spellcheck="false" bind:value={form.url} />
      </div>
      <div class="row">
        {@render colorPicker(form.color, (c) => { if (form) form.color = c; })}
        <span class="inline">
          <button type="button" onclick={() => { form = null; error = ''; }}>{t('cancel')}</button>
          <button class="primary" disabled={busy}>{t(isNew ? 'cal_addIt' : 'save')}</button>
        </span>
      </div>
    </form>
  {/if}
{/snippet}

<style>
  .feed { display: flex; align-items: center; gap: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
  .dot { width: 14px; height: 14px; border-radius: 50%; flex: none; }
  .what { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .what small { color: var(--muted); font-size: .8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .what small.error { color: var(--danger, #ff6b6b); }
  .edit { display: flex; flex-direction: column; gap: 10px; padding-top: 12px; border-top: 1px solid var(--line); }
  .fields { display: grid; grid-template-columns: minmax(8rem, 1fr) 3fr; gap: 8px; }
  @media (max-width: 600px) { .fields { grid-template-columns: 1fr; } }
  .swatches { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .swatch { width: 24px; height: 24px; border-radius: 50%; padding: 0; border: 2px solid transparent; min-width: 0; }
  .swatch[aria-checked='true'] { border-color: var(--text); }
  input[type='color'] { width: 30px; height: 26px; padding: 0; border: 0; background: none; }
  .inline { display: flex; align-items: center; gap: 8px; }
  h2 { margin: 0; }
  .row > span:first-child { display: flex; flex-direction: column; gap: 2px; }
  details p { margin: 6px 0 0; }
  button { white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; flex: none; }
</style>

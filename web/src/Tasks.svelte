<script lang="ts">
  import X from '@tabler/icons-svelte/icons/x';
  import { onMount } from 'svelte';
  import type { Lang, OpenApp, Proc, Tasks } from '../../shared/types.ts';
  import { api } from './api.ts';
  import { bytes } from './format.ts';
  import type { Key, T } from './i18n.ts';

  interface Props {
    title: string; lang: Lang; t: T; now: number;
    act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>;
    say: (text: string) => void;
    /** Asks before ending a process for good, then ends it. */
    onkill: (p: Proc) => void;
  }
  let { title, lang, t, now, act, say, onkill }: Props = $props();

  /** All the processes of one program, as one line: Brave's eighteen are one Brave. */
  interface Group { id: string; name: string; icon: string; procs: Proc[]; cpu: number; mem: number; app: OpenApp | null }

  let data = $state.raw<Tasks | null>(null);
  let failed = $state(false);
  let sort = $state<'cpu' | 'mem'>('cpu');
  let shown = $state(40);
  let open = $state<string | null>(null);
  /** Apps asked to close, and when: if one is still open a few seconds later, it can be forced. */
  let closing = $state.raw(new Map<number, number>());
  let root = $state<HTMLElement>();

  const groups = $derived.by(() => {
    if (!data) return [];
    const byPid = new Map(data.apps.map((a) => [a.pid, a]));
    const out = new Map<string, Group>();
    for (const p of data.procs) {
      const id = p.name.toLowerCase();
      const g = out.get(id) ?? { id, name: p.name, icon: '', procs: [], cpu: 0, mem: 0, app: null };
      g.procs.push(p); g.cpu += p.cpu; g.mem += p.mem;
      const app = byPid.get(p.pid);
      if (app && !g.app) { g.app = app; g.name = app.name; g.icon = app.icon; }
      out.set(id, g);
    }
    // Apps with a window whose process the list did not reach still get a line.
    const listed = new Set([...out.values()].map((g) => g.app?.pid));
    for (const a of data.apps) if (!listed.has(a.pid)) out.set(`app:${a.pid}`, { id: `app:${a.pid}`, name: a.name, icon: a.icon, procs: [], cpu: 0, mem: 0, app: a });
    const list = [...out.values()];
    // While a finger is on the list, or a line is open, the lines keep their places: a tap lands where it was aimed.
    if (still && placed.length) {
      const at = new Map(placed.map((id, i) => [id, i]));
      return list.sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9));
    }
    return list.sort((a, b) => (sort === 'cpu' ? b.cpu - a.cpu || b.mem - a.mem : b.mem - a.mem));
  });
  let placed: string[] = [];
  let touched = $state(0);
  const still = $derived(open !== null || now - touched < 4000);
  $effect(() => { placed = groups.map((g) => g.id); });
  const top = $derived(Math.max(0.1, ...groups.map((g) => (sort === 'cpu' ? g.cpu : g.mem))));
  const total = $derived(Math.min(100, data?.procs.reduce((n, p) => n + p.cpu, 0) ?? 0));
  const chosen = $derived(groups.find((g) => g.id === open) ?? null);
  const pct = (n: number) => `${n.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  // Only asks the PC while the widget is on screen.
  let visible = false;
  async function load() {
    if (!visible || document.hidden) return;
    try { data = await api<Tasks>('GET', '/api/tasks'); failed = false; } catch { failed = true; }
    const alive = new Set(data?.apps.map((a) => a.pid));
    if ([...closing.keys()].some((pid) => !alive.has(pid))) closing = new Map([...closing].filter(([pid]) => alive.has(pid)));
  }
  onMount(() => {
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) void load(); else open = null; }, { threshold: 0.2 });
    seen.observe(root!);
    const timer = setInterval(load, 3000);
    return () => { seen.disconnect(); clearInterval(timer); };
  });

  async function close(a: OpenApp) {
    const r = await act<{ result: string }>('/api/tasks/close', { pid: a.pid, started: a.started });
    if (!r) return;
    if (r.result === 'ok') { closing = new Map(closing).set(a.pid, Date.now()); say(t('closingApp', { name: a.name })); }
    else say(t(`kill_${r.result}` as Key, { name: a.name }));
    setTimeout(load, 1500);
  }
  /** Close stays first while it can still work: until the app hangs or ignores it for 5 seconds. */
  const forceable = (a: OpenApp) => a.hung || now - (closing.get(a.pid) ?? Infinity) > 5000;
  function force(g: Group) {
    const a = g.app;
    onkill(a ? { pid: a.pid, name: a.name, started: a.started, cpu: g.cpu, mem: g.mem } : g.procs[0]);
    open = null;
  }
</script>

<div class="tasks" bind:this={root}>
  <div class="top">
    <b class="title">{title || t('processes')}</b>
    {#if data}<span class="sum">{t('tasksSummary', { cpu: pct(total), procs: String(data.procs.length), apps: String(groups.length) })}</span>{/if}
    <span class="sort">
      <button aria-pressed={sort === 'cpu'} onclick={() => { sort = 'cpu'; touched = 0; }}>CPU</button>
      <button aria-pressed={sort === 'mem'} onclick={() => { sort = 'mem'; touched = 0; }}>{t('memory')}</button>
    </span>
  </div>
  {#if !data}<span class="note">{t(failed ? 'actionFailed' : 'loading')}</span>
  {:else}
    {#if !data.canClose}<span class="note">{t('closeOff')}</span>{/if}
    <div class="list" role="group" onpointerdown={() => (touched = Date.now())}>
      {#each groups.slice(0, shown) as g (g.id)}
        <button class="row" class:hung={g.app?.hung} class:chosen={open === g.id} onclick={() => (open = open === g.id ? null : g.id)}>
          {#if g.icon}<img src="/api/task-icon?v={g.icon}" alt="" />{:else}<span class="letter">{g.name.slice(0, 1).toUpperCase()}</span>{/if}
          <span class="name"><span class="text">{g.name}</span>{#if g.procs.length > 1}<small>×{g.procs.length}</small>{/if}{#if g.app}<i class="dot"></i>{/if}</span>
          <span class="num">{pct(g.cpu)}<small>{bytes(g.mem, lang)}</small></span>
          <i class="bar" style:width="calc((100% - 1.6rem - 12px) * {Math.max(.02, (sort === 'cpu' ? g.cpu : g.mem) / top)})"></i>
        </button>
      {/each}
    </div>
    {#if groups.length > shown}<button class="more" onclick={() => (shown += 40)}>{t('showMore')}</button>{/if}
  {/if}
</div>

{#if chosen}
  <div class="sheet" role="dialog" aria-label={chosen.name}>
    <div class="head">
      {#if chosen.icon}<img src="/api/task-icon?v={chosen.icon}" alt="" />{:else}<span class="letter big">{chosen.name.slice(0, 1).toUpperCase()}</span>{/if}
      <span class="info"><b>{chosen.name}</b>
        <small>{[chosen.procs.length === 1 ? t('procOne') : t('procsN', { n: String(chosen.procs.length) }), `${pct(chosen.cpu)} CPU`, bytes(chosen.mem, lang),
          chosen.app?.hung ? t('notResponding') : chosen.app ? t('windowOpen') : ''].filter(Boolean).join(' · ')}</small></span>
      <button class="x" aria-label={t('close')} onclick={() => (open = null)}><X size="1.1em" /></button>
    </div>
    {#if data?.canClose}
      {#if chosen.app}
        <div class="actions">
          {#if !forceable(chosen.app)}<button class="soft" disabled={closing.has(chosen.app.pid)} onclick={() => close(chosen!.app!)}>{t(closing.has(chosen.app.pid) ? 'closingShort' : 'close')}</button>{/if}
          <button class="force" onclick={() => force(chosen!)}>{t('forceClose')}</button>
        </div>
      {:else if chosen.procs.length === 1}
        <div class="actions"><button class="force" onclick={() => force(chosen!)}>{t('endTask')}</button></div>
      {:else}
        <div class="each">
          {#each [...chosen.procs].sort((a, b) => b.cpu - a.cpu || b.mem - a.mem) as p (p.pid)}
            <div><span>PID {p.pid}</span><span class="num">{pct(p.cpu)}</span><span class="num">{bytes(p.mem, lang)}</span><button class="end" onclick={() => { onkill(p); open = null; }}>{t('endTask')}</button></div>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .tasks { display: flex; flex-direction: column; gap: 8px; min-height: 0; flex: 1; overflow-y: auto; scrollbar-width: none; contain: size; container-type: inline-size; }
  .top { display: flex; align-items: center; gap: 4px 10px; flex-wrap: wrap; }
  .title { font-size: .74rem; font-weight: 650; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); }
  .sum { color: var(--muted); font-size: .78rem; flex: 1 1 12rem; min-width: 0; }
  .sort { display: flex; background: color-mix(in srgb, var(--text) 7%, transparent); border-radius: 9px; padding: 2px; margin-left: auto; }
  .sort button { border: 0; background: none; padding: 3px 10px; border-radius: 7px; color: var(--muted); font-size: .8rem; }
  .sort [aria-pressed='true'] { background: color-mix(in srgb, var(--text) 14%, transparent); color: var(--text); }
  .list { display: grid; grid-template-columns: minmax(0, 1fr); column-gap: 22px; }
  @container (min-width: 34rem) { .list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .row { position: relative; display: grid; grid-template-columns: 1.6rem minmax(0, 1fr) auto; gap: 12px; align-items: center; text-align: left; width: 100%;
    background: none; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; padding: 7px 2px 8px; color: var(--text); font-size: .88rem; transition: background .15s; }
  .row:active, .row.chosen { background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .row.hung .text { color: var(--warn); }
  .row img, .letter { width: 1.6rem; height: 1.6rem; border-radius: 6px; object-fit: contain; }
  .letter { display: grid; place-items: center; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--muted); font-size: .8rem; font-weight: 600; }
  .letter.big, .head img { width: 2.4rem; height: 2.4rem; border-radius: 10px; font-size: 1rem; }
  .name { min-width: 0; display: flex; align-items: center; gap: 5px; }
  .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name small { color: var(--muted); font-size: .72rem; flex: none; }
  .dot { width: 5px; height: 5px; border-radius: 50%; background: var(--ok); flex: none; }
  .num { text-align: right; font-variant-numeric: tabular-nums; line-height: 1.15; }
  .num small { display: block; color: var(--muted); font-size: .72rem; }
  /* How much it uses next to the biggest one in the list. */
  .bar { position: absolute; left: calc(1.6rem + 14px); bottom: -1px; height: 2px; border-radius: 1px; background: var(--accent); transition: width .6s ease; }
  .more { align-self: center; background: none; border: 1px solid var(--line); border-radius: 9px; padding: 6px 12px; color: var(--text); }
  .sheet { position: fixed; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); width: min(34rem, calc(100vw - 20px)); z-index: 20;
    background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); border-radius: calc(var(--radius) * 1.1); padding: 14px; box-shadow: 0 14px 40px rgb(0 0 0 / .5);
    display: flex; flex-direction: column; gap: 12px; animation: rise .22s ease; max-height: 70vh; overflow-y: auto; }
  @keyframes rise { from { transform: translate(-50%, 24px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
  .head { display: flex; align-items: center; gap: 12px; }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .info b { font-size: 1.05rem; }
  .info small { color: var(--muted); font-size: .8rem; }
  .x { background: none; border: 0; color: var(--muted); padding: 6px; display: grid; }
  .actions { display: flex; gap: 10px; justify-content: flex-end; }
  .actions button { border-radius: 10px; padding: 8px 16px; font-size: .9rem; }
  .soft { background: none; border: 1px solid var(--line); color: var(--text); }
  .soft:disabled { opacity: .6; }
  .force { background: color-mix(in srgb, var(--danger) 18%, transparent); border: 1px solid color-mix(in srgb, var(--danger) 55%, transparent); color: var(--danger); font-weight: 600; }
  .each { display: flex; flex-direction: column; }
  .each div { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; gap: 10px; align-items: center; padding: 6px 0; border-top: 1px solid var(--line); font-size: .85rem; }
  .end { background: none; border: 1px solid color-mix(in srgb, var(--danger) 50%, transparent); color: var(--danger); border-radius: 8px; padding: 3px 8px; font-size: .8rem; }
</style>

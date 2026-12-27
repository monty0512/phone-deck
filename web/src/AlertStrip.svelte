<script lang="ts" module>
  /** Those that already left by themselves, until when: the panel may be drawn again meanwhile. Outside the panel they still count as unread. */
  const left = $state<Record<string, number>>({});
  /** The session someone just opened: what it had to say needs no banner. */
  let visited = { id: '', at: 0 };
</script>

<script lang="ts">
  import World from '@tabler/icons-svelte/icons/world-check';
  import X from '@tabler/icons-svelte/icons/x';
  import { untrack } from 'svelte';
  import { AlertWatch, fullAlerts, type Alert } from '../../shared/alerts.ts';
  import type { AiState, CalendarView, Settings, Snapshot } from '../../shared/types.ts';
  import { lastOpened, openAi, type AiView } from './aidesk.ts';
  import { alertIcons } from './alerts.ts';
  import { bytes, duration } from './format.ts';
  import type { T } from './i18n.ts';
  import { leave } from './leave.ts';
  import { joinCall } from './meeting.ts';
  import { leaveQuiet } from './outside.ts';
  import { quietKey } from './pcs.svelte.ts';
  import { buzz, chime } from './signal.ts';

  /** What is wrong with the PC, over the top of the page: it covers a little instead of moving every widget. */
  interface Props { snap: Snapshot; ai: AiState | null; calendar: CalendarView | null; settings: Settings; /** Not to be disturbed. */ hush?: boolean; now: number; t: T; act: (path: string, body: object) => Promise<unknown>; say: (text: string) => void }
  let { snap, ai, calendar, settings, hush = false, now, t, act, say }: Props = $props();

  const watch = new AlertWatch();
  let all = $state.raw<Alert[]>([]);
  /** Until when each kind is silent, and which alerts were closed; kept on this device. */
  let quiet = $state<Record<string, number>>(load());
  function load(): Record<string, number> {
    try {
      const v = JSON.parse(localStorage[quietKey()]);
      return Object.fromEntries(Object.entries(v).filter(([, until]) => typeof until === 'number' && until > Date.now())) as Record<string, number>;
    } catch { return {}; }
  }
  const keep = (key: string, until: number) => { quiet[key] = until; localStorage[quietKey()] = JSON.stringify(quiet); leaveQuiet($state.snapshot(quiet)); };
  /** News is something new each time. The rest is the same thing while it goes on, also after the panel was closed and opened. */
  const news = (a: Alert) => a.kind === 'aiDone' || a.kind === 'aiReset' || a.kind === 'download' || a.kind === 'net';
  const nameOf = (a: Alert) => (news(a) ? `${a.key}@${a.since}` : a.key);
  const hour = 3600_000;
  /** For how long one that was closed stays closed. */
  const rest = (a: Alert) => (a.kind === 'gpuTemp' || a.kind === 'cpuTemp' || a.kind === 'mem' ? hour / 2 : a.kind === 'aiLimit' && a.text === 'session' ? 5 * hour : 24 * hour);
  const silent = (a: Alert, at: number) => hush || [a.kind, nameOf(a)].some((k) => (quiet[k] ?? 0) > at) || (left[nameOf(a)] ?? 0) > at;

  const rules = $derived(fullAlerts(settings.alerts));
  $effect(() => {
    const s = snap;
    untrack(() => {
      const r = watch.read(s, rules, ai, calendar?.events);
      all = r.all;
      for (const a of r.fresh) if (a.ref && a.ref === visited.id && Date.now() - visited.at < 10_000) keep(nameOf(a), Date.now() + rest(a));
      const heard = r.fresh.filter((a) => !silent(a, Date.now()));
      if (heard.some((a) => rules[a.kind].vibrate)) buzz();
      if (heard.some((a) => rules[a.kind].sound)) chime(heard.every((a) => good(a)));
    });
  });

  const good = (a: Alert) => !!a.back || a.kind === 'download' || a.kind === 'aiDone' || a.kind === 'meeting';
  const quota = (label: string) => (label === 'session' ? t('sessionLimit') : label === 'week' ? t('weekLimit') : label);
  const shown = $derived(all.filter((a) => rules[a.kind].banner && !silent(a, now)));
  /** One at a time, each until it leaves; what waits for an answer goes first. Between two there is a moment with none, so it is seen that one left. */
  let current = $state(''), between = $state(false);
  const a = $derived(between ? undefined : shown.find((x) => nameOf(x) === current) ?? shown.find((x) => x.kind === 'aiAsk') ?? shown[0]);
  const showing = $derived(a ? nameOf(a) : '');
  $effect(() => { if (showing) current = showing; });
  function part() { if (shown.length < 2) return; between = true; setTimeout(() => (between = false), 450); }
  // It leaves by itself: what is over soon, sooner than what is still going on.
  $effect(() => {
    if (!showing) return;
    const one = untrack(() => a!);
    let timer: ReturnType<typeof setTimeout>;
    const go = () => { if (document.hidden) { timer = setTimeout(go, 2000); return; } part(); left[nameOf(one)] = Date.now() + rest(one); };
    timer = setTimeout(go, news(one) ? 12_000 : 25_000);
    return () => clearTimeout(timer);
  });
  const lasting = $derived(a ? Math.max(1, Math.round((snap.t - a.since) / 60_000)) : 0);
  const words = $derived.by((): [string, string] => {
    if (!a) return ['', ''];
    const v = String(Math.round(a.value)), l = String(a.limit), time = duration(lasting * 60);
    if (a.kind === 'gpuTemp' || a.kind === 'cpuTemp') return [t(a.kind === 'gpuTemp' ? 'alertGpuNow' : 'alertCpuNow', { v }), t('alertTempSince', { time, l })];
    if (a.kind === 'mem') return [t('alertMemNow', { v }), t('alertMemSince', { time, l })];
    if (a.kind === 'disk') return [t('alertDiskNow', { name: a.text }), t('alertDiskLeft', { free: bytes(a.value * 1024 ** 3, settings.lang) })];
    if (a.kind === 'net') return a.back ? [t('alertNetBack'), ''] : [t('alertNetNow'), t('alertNetSince', { time })];
    if (a.kind === 'aiDone') return [t('alertAiDone'), a.text];
    if (a.kind === 'meeting') return [a.value > 0 ? t('alertMeetingIn', { v }) : t('alertMeetingNow'), a.text];
    if (a.kind === 'aiAsk') return [t(a.ask === 'question' ? 'alertAiQuestion' : a.ask === 'plan' ? 'alertAiPlan' : 'alertAiAsk'), a.text];
    if (a.kind === 'aiLimit') return [t('alertAiLimit', { v }), quota(a.text)];
    if (a.kind === 'aiReset') return [t('alertAiReset'), quota(a.text)];
    return [t('alertDownloadNow'), `${a.text} · ${bytes(a.value, settings.lang)}`];
  });
  /** A tap sends it away, and opens what it is about when there is something to open. */
  const see = () => { if (!a) return; const id = a.ref, about = a.ask && a.key.slice('ask:'.length); close(); if (id) openAi(about ? { view: 'ask', id: about } : { view: 'session', id }); };
  async function join() { const id = a!.join!; close(); say(t((await joinCall(id, act)) ? 'joining' : 'joinFailed')); }
  /** Opened from a notification or a widget: what is being looked at needs no banner any more. */
  function looking(v?: AiView) {
    if (v?.view === 'ask') keep(`ask:${v.id}`, Date.now() + 24 * hour);
    else if (v?.view === 'session') { visited = { id: v.id, at: Date.now() }; for (const x of all) if (x.ref === v.id) keep(nameOf(x), Date.now() + rest(x)); }
  }
  $effect(() => {
    untrack(() => looking(lastOpened.view));
    const heard = (e: Event) => looking((e as CustomEvent<AiView>).detail);
    addEventListener('ai-open', heard);
    return () => removeEventListener('ai-open', heard);
  });
  const Icon = $derived(a ? (a.back && a.kind === 'net' ? World : alertIcons[a.kind]) : null);
  const close = () => { if (!a) return; part(); keep(nameOf(a), Date.now() + rest(a)); };
</script>

{#if a && Icon}{#key showing}
  <div class="strip" class:good={good(a)} role="alert" out:leave|global>
    <Icon size="1.25em" />
    <button class="words" class:open={!!a.ref} onclick={see}><b>{words[0]}</b>{#if words[1]}<small>{words[1]}</small>{/if}</button>
    {#if shown.length > 1}<span class="more">+{shown.length - 1}</span>{/if}
    {#if a.ref}<button class="hush" onclick={see}>{t(a.ask ? 'questionAnswer' : 'alertSee')}</button>{/if}
    {#if a.join}<button class="hush" onclick={join}>{t('join')}</button>{/if}
    <button class="hush" onclick={() => { part(); keep(a.kind, Date.now() + hour); }}>{t('alertHush')}</button>
    <button class="x" aria-label={t('close')} onclick={close}><X size="1.15em" /></button>
  </div>
{/key}{/if}

<style>
  .strip { --tone: var(--warn); position: absolute; z-index: 8; top: 2px; left: 10px; right: 10px; display: flex; align-items: center; gap: 10px; padding: 3px 4px 3px 14px; min-height: 46px;
    color: var(--tone); background: linear-gradient(color-mix(in srgb, var(--tone) 18%, transparent), color-mix(in srgb, var(--tone) 18%, transparent)), linear-gradient(var(--card), var(--card)), var(--bg);
    border: 1px solid color-mix(in srgb, var(--tone) 55%, transparent); border-radius: calc(var(--radius) * .8); box-shadow: 0 8px 24px rgb(0 0 0 / .35); animation: drop .25s ease; }
  .strip.good { --tone: var(--ok); }
  .strip > :global(svg) { flex: none; }
  .words { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 4px 10px; color: var(--text); overflow: hidden; }
  .words b { font-weight: 650; white-space: nowrap; flex: none; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .words small { color: var(--muted); font-size: .85rem; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .more { font-size: .8rem; font-weight: 650; flex: none; }
  .hush, .x { flex: none; min-height: 40px; border: 0; background: none; color: inherit; font: inherit; font-size: .85rem; font-weight: 600; padding: 0 10px; display: flex; align-items: center; }
  .x { width: 40px; justify-content: center; padding: 0; color: var(--muted); }
  @media (max-width: 480px) { .words { flex-direction: column; gap: 0; } .words small { max-width: 100%; } }
  @keyframes drop { from { transform: translateY(-12px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .strip { animation: none; } }
  button.words { border: 0; padding: 0; background: none; font: inherit; text-align: left; }
  button.open { color: inherit; }
</style>

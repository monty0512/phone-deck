<script lang="ts">
  import Copy from '@tabler/icons-svelte/icons/copy';
  import Share from '@tabler/icons-svelte/icons/share-2';
  import type { Settings, Snapshot } from '../../shared/types.ts';
  import { copyHere, native } from './dictation.ts';
  import type { T } from './i18n.ts';
  import type { Shape } from './layout.ts';
  import { pcs } from './pcs.svelte.ts';
  import Popup from './Popup.svelte';

  /** Something does not work: what happened and what helps to find it, seen whole before it goes anywhere. It sends nothing by itself. */
  interface Props { snap: Snapshot | null; settings: Settings; shape: Shape; /** The kinds of widget on the page behind. */ widgets: string[]; t: T; say: (text: string) => void; onclose: () => void }
  let { snap, settings, shape, widgets, t, say, onclose }: Props = $props();
  let what = $state('');
  let sent = $state(false);
  /** The browser's own name of the device, for a panel opened outside the app. */
  const device = native?.device?.() ?? (/(Android [\d.]+|iPhone OS [\d_]+|iPad|Windows NT [\d.]+|Mac OS X [\d_]+|Linux)/.exec(navigator.userAgent)?.[0] ?? '?').replaceAll('_', '.');
  const screen = $derived(`${innerWidth} × ${innerHeight} (×${Math.round(devicePixelRatio * 100) / 100}) · ${shape.form}`);
  const facts = $derived<[string, string][]>([
    ['Phone Deck', `${__VERSION__} · ${t(pcs.now?.list.length ? 'reportByCommand' : 'reportInstalled')}`],
    [t('reportPhone'), device], [t('reportScreen'), screen], [t('reportPc'), snap?.os || '?'],
    [t('reportTheme'), settings.theme], ...(widgets.length ? [[t('reportWidgets'), widgets.join(', ')] as [string, string]] : []),
  ]);
  const whole = () => `${what.trim() || '—'}\n\n${facts.map(([k, v]) => `${k}: ${v}`).join('\n')}\n`;
  const canShare = !!native?.shareText || (!native && !!navigator.share);
  async function copy() { sent = await copyHere(whole()); say(sent ? `✓ ${t('reportCopied')}` : t('actionFailed')); }
  async function share() {
    if (native?.shareText) { native.shareText(whole()); sent = true; return; }
    try { await navigator.share({ text: whole() }); sent = true; } catch (e) { if ((e as Error).name !== 'AbortError') say(t('actionFailed')); }
  }
</script>

<Popup wide title={t('reportTitle')} closeLabel={t('close')} {t} dirty={!!what.trim() && !sent} {onclose}>
  <div class="two">
    <label><b>{t('reportWhat')}</b><textarea bind:value={what} oninput={() => (sent = false)} maxlength="4000" placeholder={t('reportHint')}></textarea></label>
    <div class="with"><b>{t('reportWith')}</b><dl>{#each facts as [k, v] (k)}<dt>{k}</dt><dd>{v}</dd>{/each}</dl><small>{t('reportPrivate')}</small></div>
  </div>
  {#snippet foot()}
    <small class="note">{t('reportNote')}</small>
    <button class:go={!canShare} onclick={copy}><Copy size="1.15em" />{t('reportCopy')}</button>
    {#if canShare}<button class="go" onclick={share}><Share size="1.15em" />{t('reportShare')}</button>{/if}
  {/snippet}
</Popup>

<style>
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; min-height: 0; }
  label, .with { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  b { font-weight: 600; font-size: .9rem; }
  textarea { flex: 1; min-height: 7.5rem; resize: none; padding: 10px 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--bg); color: var(--text); font: inherit; }
  dl { margin: 0; padding: 10px 12px; border-radius: 14px; background: color-mix(in srgb, var(--text) 7%, transparent); display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 3px 12px; font-size: .82rem; }
  dt { color: var(--muted); } dd { margin: 0; overflow-wrap: anywhere; }
  small { color: var(--muted); font-size: .78rem; line-height: 1.3; }
  .note { flex: 1; min-width: 0; }
  button { flex: none; display: flex; align-items: center; gap: 7px; min-height: 44px; padding: 8px 18px; border: 1px solid var(--line); border-radius: 999px; background: none; color: var(--text); font: inherit; font-weight: 600; }
  .go { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  @media (orientation: portrait) { .two { grid-template-columns: 1fr; } .note { display: none; } button { flex: 1; justify-content: center; } }
</style>

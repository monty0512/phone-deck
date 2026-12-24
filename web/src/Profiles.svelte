<script lang="ts">
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Home from '@tabler/icons-svelte/icons/home';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import type { Profile, Profiles } from '../../shared/profiles.ts';
  import type { Page } from '../../shared/layout.ts';
  import type { Audio, Settings } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import ProfileEditor from './ProfileEditor.svelte';
  import { blank, named, toggle } from './profiles.ts';
  import { glyphOn, gradient } from './tiles.ts';
  import './desk.css';

  interface Props { title: string; profiles: Profiles; audio: Audio | null; settings: Settings; pages: Page[]; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, profiles, audio, settings, pages, t, act, say }: Props = $props();

  let busy = $state('');
  let editing = $state<Profile | null>(null);
  let held: ReturnType<typeof setTimeout> | undefined;
  let longPress = false;

  const active = $derived(profiles.list.find((p) => p.id === profiles.active) ?? null);
  async function tap(p: Profile) {
    if (longPress) { longPress = false; return; }
    if (busy) return;
    await turn(p);
  }
  async function turn(p: Profile) {
    busy = p.id;
    const r = await toggle(p, profiles, audio, settings.autoTheme ? 'auto' : settings.theme, act);
    busy = '';
    if (r) say(r.ok ? `✓ ${r.on ? p.name : t('profileDefault')}` : t('profilePartly', { name: r.on ? p.name : t('profileDefault'), what: named(r.failed, t) }));
  }
  function down(p: Profile) { longPress = false; clearTimeout(held); held = setTimeout(() => { longPress = true; navigator.vibrate?.(15); editing = p; }, 550); }
  const up = () => clearTimeout(held);
</script>

<div class="desk">
  <span class="label"><Bolt size="1.1em" />{title || t('profiles')}</span>
  <div class="tiles">
    <button class="tile" class:on={!active} aria-pressed={!active} style:--fill={gradient('teal')} style:--ink={glyphOn('teal')} onclick={() => { if (active && !busy) void turn(active); else if (!active) say(t('profileDefaultHelp')); }}>
      <span class="in">{#key !active}<span class="glyph"><Home size="1.5em" /></span>{/key}
      <span class="text"><b>{t('profileDefault')}</b><small>{t(active ? 'profileDefaultCap' : 'profileOnCap')}</small></span></span>
    </button>
    {#each profiles.list as p (p.id)}
      {@const Icon = iconOf(p.icon)}
      {@const on = profiles.active === p.id}
      <button class="tile" class:on class:busy={busy === p.id} aria-pressed={on} style:--fill={gradient(p.color)} style:--ink={glyphOn(p.color)}
        onclick={() => tap(p)} onpointerdown={() => down(p)} onpointerup={up} onpointerleave={up} onpointercancel={up} oncontextmenu={(e) => e.preventDefault()}>
        <span class="in">{#key on}<span class="glyph"><Icon size="1.5em" /></span>{/key}
        <span class="text"><b>{p.name}</b><small>{t(on ? 'profileOnCap' : 'profileOffCap')}</small></span></span>
      </button>
    {/each}
    {#if profiles.list.length < 12}
      <button class="tile add" onclick={() => (editing = blank())}><span class="in"><span class="glyph"><Plus size="1.5em" /></span><span class="text"><b>{t('newProfile')}</b></span></span></button>
    {/if}
  </div>
  {#if profiles.list.length}<span class="small hint">{t('profilesHint')}</span>{/if}
</div>

{#if editing}
  <ProfileEditor profile={editing} list={profiles.list} {pages} {settings} {t} off={active && active.id === editing.id ? () => turn(active) : undefined} onclose={() => (editing = null)} />
{/if}

<style>
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(6.2rem, 1fr); gap: 10px; flex: 1; }
  @container screen (min-width: 900px) { .tiles { grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); } }
  .tile { border: 0; border-radius: calc(24px * var(--round)); padding: 14px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); display: flex; min-width: 0;
    transition: transform .35s cubic-bezier(.3, 1.6, .5, 1), background .3s ease; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: manipulation; }
  .in { flex: 1; align-self: stretch; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; gap: 10px; text-align: left; }
  .tile:active { transform: scale(.92); transition-duration: .12s; }
  .tile.on { background: var(--fill); color: var(--ink); }
  .tile.busy { opacity: .6; }
  .tile.add { background: none; border: 2px dashed color-mix(in srgb, var(--text) 22%, transparent); color: var(--muted); }
  .glyph { width: 2.7rem; height: 2.7rem; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--text) 12%, transparent); }
  .on .glyph { background: rgb(255 255 255 / .28); animation: pop .45s cubic-bezier(.3, 1.8, .5, 1); }
  .add .glyph { background: none; }
  @keyframes pop { from { transform: scale(.55); } }
  .tiles .tile .in > .text { flex: 0 1 auto; display: flex; flex-direction: column; min-width: 0; max-width: 100%; }
  b { font-size: 1.05rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { font-size: .82rem; opacity: .75; }
  .hint { text-align: center; }
  /* On a phone every profile shows, whatever the widget's size: the tiles shrink, and change their shape when they get small. */
  :global(html.phone) .tiles { grid-auto-rows: minmax(0, 1fr); min-height: 0; gap: 8px; }
  :global(html.phone) .hint { display: none; }
  :global(html.phone) .tile { padding: 8px 12px; container: tile / size; min-height: 0; overflow: hidden; border-radius: calc(18px * var(--round)); }
  :global(html.phone) .in { gap: 4px; }
  @container cell (min-width: 34rem) { :global(html.phone) .tiles { grid-template-columns: repeat(auto-fit, minmax(max(10rem, 24%), 1fr)); } }
  @container cell (max-height: 13rem) { .tiles { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
    :global(html.phone) .tiles { grid-template-columns: none; }
    :global(html.phone) .tile { padding: 6px 4px; }
    :global(html.phone) .in { align-items: center; justify-content: center; text-align: center; } }
  @container tile (max-height: 6rem) {
    :global(html.phone) .in { flex-direction: row; align-items: center; justify-content: flex-start; gap: 10px; text-align: left; }
    .glyph { width: 2.2rem; height: 2.2rem; flex: none; }
    small { display: none; }
  }
  @container tile (max-width: 7.5rem) {
    :global(html.phone) .in { flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 4px; }
    .text { align-items: center; }
    b { font-size: .85rem; }
    small { display: none; }
  }
  @container tile (max-width: 3.6rem) { .glyph { width: 1.9rem; height: 1.9rem; } b { font-size: .72rem; } }
  @media (prefers-reduced-motion: reduce) { .tile, .on .glyph { transition: none; animation: none; } }
</style>

<script lang="ts">
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import type { Profile, Profiles } from '../../shared/profiles.ts';
  import type { Page } from '../../shared/layout.ts';
  import type { Audio, Settings } from '../../shared/types.ts';
  import type { T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import ProfileEditor from './ProfileEditor.svelte';
  import { blank, toggle } from './profiles.ts';
  import { glyphOn, gradient } from './tiles.ts';
  import './desk.css';

  interface Props { title: string; profiles: Profiles; audio: Audio | null; settings: Settings; pages: Page[]; t: T; act: <R>(path: string, body: object) => Promise<R | null>; say: (text: string) => void }
  let { title, profiles, audio, settings, pages, t, act, say }: Props = $props();

  let busy = $state('');
  let editing = $state<Profile | null>(null);
  let held: ReturnType<typeof setTimeout> | undefined;
  let longPress = false;

  async function tap(p: Profile) {
    if (longPress) { longPress = false; return; }
    if (busy) return;
    busy = p.id;
    const r = await toggle(p, profiles, audio, settings.autoTheme ? 'auto' : settings.theme, act);
    busy = '';
    if (r) say(r.ok ? `${r.on ? '✓' : '○'} ${p.name}` : t('profilePartly', { name: p.name }));
  }
  function down(p: Profile) { longPress = false; clearTimeout(held); held = setTimeout(() => { longPress = true; navigator.vibrate?.(15); editing = p; }, 550); }
  const up = () => clearTimeout(held);
</script>

<div class="desk">
  <span class="label"><Bolt size="1.1em" />{title || t('profiles')}</span>
  <div class="tiles">
    {#each profiles.list as p (p.id)}
      {@const Icon = iconOf(p.icon)}
      {@const on = profiles.active === p.id}
      <button class="tile" class:on class:busy={busy === p.id} aria-pressed={on} style:--fill={gradient(p.color)} style:--ink={glyphOn(p.color)}
        onclick={() => tap(p)} onpointerdown={() => down(p)} onpointerup={up} onpointerleave={up} onpointercancel={up} oncontextmenu={(e) => e.preventDefault()}>
        {#key on}<span class="glyph"><Icon size="1.5em" /></span>{/key}
        <span class="text"><b>{p.name}</b><small>{t(on ? 'profileOnCap' : 'profileOffCap')}</small></span>
      </button>
    {/each}
    {#if profiles.list.length < 12}
      <button class="tile add" onclick={() => (editing = blank())}><span class="glyph"><Plus size="1.5em" /></span><span class="text"><b>{t('newProfile')}</b></span></button>
    {/if}
  </div>
  {#if profiles.list.length}<span class="small hint">{t('profilesHint')}</span>{/if}
</div>

{#if editing}
  <ProfileEditor profile={editing} list={profiles.list} {pages} {settings} {t} onclose={() => (editing = null)} />
{/if}

<style>
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(6.2rem, 1fr); gap: 10px; flex: 1; }
  @container screen (min-width: 900px) { .tiles { grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); } }
  .tile { border: 0; border-radius: 24px; padding: 14px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text);
    display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; gap: 10px; text-align: left; min-width: 0;
    transition: transform .35s cubic-bezier(.3, 1.6, .5, 1), background .3s ease; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: manipulation; }
  .tile:active { transform: scale(.92); transition-duration: .12s; }
  .tile.on { background: var(--fill); color: var(--ink); }
  .tile.busy { opacity: .6; }
  .tile.add { background: none; border: 2px dashed color-mix(in srgb, var(--text) 22%, transparent); color: var(--muted); }
  .glyph { width: 2.7rem; height: 2.7rem; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--text) 12%, transparent); }
  .on .glyph { background: rgb(255 255 255 / .28); animation: pop .45s cubic-bezier(.3, 1.8, .5, 1); }
  .add .glyph { background: none; }
  @keyframes pop { from { transform: scale(.55); } }
  .text { display: flex; flex-direction: column; min-width: 0; max-width: 100%; }
  b { font-size: 1.05rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { font-size: .82rem; opacity: .75; }
  .hint { text-align: center; }
  /* On a phone every profile shows, whatever the widget's size: the tiles shrink, and change their shape when they get small. */
  :global(html.phone) .tiles { grid-auto-rows: minmax(0, 1fr); min-height: 0; gap: 8px; }
  :global(html.phone) .hint { display: none; }
  :global(html.phone) .tile { padding: 8px 12px; gap: 4px; container: tile / size; min-height: 0; overflow: hidden; border-radius: 18px; }
  @container cell (max-height: 13rem) { .tiles { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
    /* In one row the tiles are narrow: what they hold goes in the middle. (A tile cannot ask for its own size, so this is asked of the widget.) */
    :global(html.phone) .tile { container-type: inline-size; align-items: center; justify-content: center; text-align: center; padding: 6px 4px; } }
  @container tile (max-height: 6rem) {
    .tile { flex-direction: row; align-items: center; justify-content: flex-start; gap: 10px; }
    .glyph { width: 2.2rem; height: 2.2rem; flex: none; }
    small { display: none; }
  }
  @container tile (max-width: 7.5rem) {
    .tile { flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 4px; padding: 6px; }
    .text { align-items: center; }
    b { font-size: .85rem; }
    small { display: none; }
  }
  @container tile (max-width: 3.6rem) { .glyph { width: 1.9rem; height: 1.9rem; } b { font-size: .72rem; } }
  @media (prefers-reduced-motion: reduce) { .tile, .on .glyph { transition: none; animation: none; } }
</style>

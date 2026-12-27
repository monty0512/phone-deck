<script lang="ts">
  import Home from '@tabler/icons-svelte/icons/home';
  import Pencil from '@tabler/icons-svelte/icons/pencil';
  import Plus from '@tabler/icons-svelte/icons/plus';
  import { onMount } from 'svelte';
  import type { Page } from '../../shared/layout.ts';
  import type { Profile, Profiles } from '../../shared/profiles.ts';
  import type { Settings } from '../../shared/types.ts';
  import { api } from './api.ts';
  import type { T } from './i18n.ts';
  import { iconOf } from './icons.ts';
  import ProfileEditor from './ProfileEditor.svelte';
  import { blank, toggle } from './profiles.ts';
  import { glyphOn, gradient } from './tiles.ts';

  interface Props { s: Settings; pages: Page[]; t: T }
  let { s, pages, t }: Props = $props();

  let profiles = $state.raw<Profiles | null>(null);
  let editing = $state<Profile | null>(null);
  const load = async () => { try { profiles = await api<Profiles>('GET', '/api/profiles'); } catch { /* shown as loading */ } };
  onMount(load);
  const active = $derived(profiles?.list.find((p) => p.id === profiles!.active) ?? null);
  const off = (p: Profile) => toggle(p, profiles!, null, s.theme, (path, body) => api('POST', path, body)).catch(() => null);
</script>

<h2>{t('profiles')}</h2>
<p class="help">{t('profilesSettingsHelp')}</p>
{#if !profiles}<p class="help">{t('loading')}</p>
{:else}
  <ul>
    <li>
      <span class="glyph" style:background={gradient('teal')} style:color={glyphOn('teal')}><Home size={18} /></span>
      <span class="own"><b>{t('profileDefault')}</b><span>{t('profileDefaultHelp')}</span></span>{#if !active}<small>{t('profileOn')}</small>{/if}
    </li>
    {#each profiles.list as p (p.id)}
      {@const Icon = iconOf(p.icon)}
      <li>
        <span class="glyph" style:background={gradient(p.color)} style:color={glyphOn(p.color)}><Icon size={18} /></span>
        <b>{p.name}</b>{#if profiles.active === p.id}<small>{t('profileOn')}</small>{/if}
        <button onclick={() => (editing = p)}><Pencil size={16} />{t('editProfile')}</button>
      </li>
    {/each}
  </ul>
  {#if profiles.list.length < 12}<button class="primary" onclick={() => (editing = blank())}><Plus size={16} />{t('newProfile')}</button>{/if}
{/if}
{#if editing && profiles}
  <ProfileEditor profile={editing} list={profiles.list} {pages} settings={s} {t} off={active && active.id === editing.id ? () => off(active) : undefined} onclose={() => { editing = null; void load(); }} />
{/if}

<style>
  ul { list-style: none; padding: 0; margin: 0 0 16px; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr)); gap: 10px; }
  li { display: flex; align-items: center; gap: 12px; padding: 13px 16px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--card); }
  li b { flex: 1; }
  .own { flex: 1; display: flex; flex-direction: column; } .own span { color: var(--muted); font-size: .88rem; }
  li small { color: var(--accent); }
  .glyph { width: 2rem; height: 2rem; border-radius: var(--icon); display: grid; place-items: center; }
  button { display: inline-flex; align-items: center; gap: 6px; }
</style>

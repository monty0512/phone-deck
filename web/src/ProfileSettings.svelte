<script lang="ts">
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
  import { blank } from './profiles.ts';
  import { glyphOn, gradient } from './tiles.ts';

  interface Props { s: Settings; pages: Page[]; t: T }
  let { s, pages, t }: Props = $props();

  let profiles = $state.raw<Profiles | null>(null);
  let editing = $state<Profile | null>(null);
  const load = async () => { try { profiles = await api<Profiles>('GET', '/api/profiles'); } catch { /* shown as loading */ } };
  onMount(load);
</script>

<h2>{t('profiles')}</h2>
<p class="help">{t('profilesSettingsHelp')}</p>
{#if !profiles}<p class="help">{t('loading')}</p>
{:else}
  <ul>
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
  <ProfileEditor profile={editing} list={profiles.list} {pages} settings={s} {t} onclose={() => { editing = null; void load(); }} />
{/if}

<style>
  ul { list-style: none; padding: 0; margin: 0 0 16px; display: flex; flex-direction: column; gap: 8px; }
  li { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; }
  li b { flex: 1; }
  li small { color: var(--accent); }
  .glyph { width: 2rem; height: 2rem; border-radius: 23%; display: grid; place-items: center; }
  button { display: inline-flex; align-items: center; gap: 6px; }
</style>

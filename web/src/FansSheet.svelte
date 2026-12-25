<script lang="ts">
  import BellOn from '@tabler/icons-svelte/icons/bell-ringing';
  import CalendarOn from '@tabler/icons-svelte/icons/calendar-check';
  import Football from '@tabler/icons-svelte/icons/ball-american-football';
  import Baseball from '@tabler/icons-svelte/icons/ball-baseball';
  import Basketball from '@tabler/icons-svelte/icons/ball-basketball';
  import Soccer from '@tabler/icons-svelte/icons/ball-football';
  import Tennis from '@tabler/icons-svelte/icons/ball-tennis';
  import In from '@tabler/icons-svelte/icons/chevron-right';
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import Folder from '@tabler/icons-svelte/icons/folder-filled';
  import Skate from '@tabler/icons-svelte/icons/ice-skating';
  import Fight from '@tabler/icons-svelte/icons/karate';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Wheel from '@tabler/icons-svelte/icons/steering-wheel';
  import Cup from '@tabler/icons-svelte/icons/trophy';
  import { untrack } from 'svelte';
  import Star from '@tabler/icons-svelte/icons/star';
  import StarOn from '@tabler/icons-svelte/icons/star-filled';
  import { leagueOf, maxFans, type Fan } from '../../shared/fans.ts';
  import Badge from './Badge.svelte';
  import Columns from './Columns.svelte';
  import { clocks } from './clocks.svelte.ts';
  import { credit, isEsport, needsKey, readTeams, teamsUrlOf } from './esports.ts';
  import { knownTeams } from './known.ts';
  import type { Key, T } from './i18n.ts';
  import { crestFor, hasGoals, leagueById, matches, pandaKey, read, rosterOf } from './matches.svelte.ts';
  import { openOnPc } from './net.ts';
  import Popup from './Popup.svelte';
  import { byPerson, groups, leagues, type Group, type League } from './sports.ts';
  import { fanOf, type Team, type TeamGroup } from './teams.ts';

  /**
   * Who to follow, as folders: the sport, the league and its teams with a star; or the first one, those already followed, each with its
   * warnings and its place on the calendar. What is written looks in every league at once.
   */
  interface Props { fans: Fan[]; lang: string; t: T; save: (fans: Fan[]) => void; say: (text: string) => void; onclose: () => void }
  let { fans, lang, t, save, say, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  let sport = $state<Group | 'mine'>(leagueById(leagueOf(fans[0] ?? { id: ':' }))?.group ?? 'soccer');
  // svelte-ignore state_referenced_locally
  let picked = $state(leagueOf(fans[0] ?? { id: ':' })), key = $state(pandaKey.get()), typed = $state('');
  const inSport = $derived(leagues.filter((l) => l.group === (sport === 'mine' ? 'soccer' : sport)));
  const league = $derived(inSport.find((l) => l.id === picked) ?? inSport[0]);
  let rosters = $state.raw<Record<string, TeamGroup[] | 'failed'>>({});
  function load(l = league) {
    if (rosters[l.id] && rosters[l.id] !== 'failed') return;
    if (needsKey(l) && !key) { rosters = { ...rosters, [l.id]: knownTeams(l.id) }; return; }
    const now = Date.now(), asks = isEsport(l) ? read(teamsUrlOf(l, now, key), 12 * 3600_000, !needsKey(l)).then((d) => readTeams(l, d, now)) : rosterOf(l, lang, now);
    return asks.then((list) => (rosters = { ...rosters, [l.id]: list.length ? list : 'failed' })).catch(() => (rosters = { ...rosters, [l.id]: 'failed' }));
  }
  $effect(() => { void league; void key; if (sport !== 'mine') untrack(() => void load()); });
  const roster = $derived(rosters[league.id]);
  const icons: Record<Group, typeof Soccer> = { soccer: Soccer, basketball: Basketball, football: Football, baseball: Baseball, hockey: Skate, mma: Fight, tennis: Tennis, racing: Wheel, rugby: Cup, esports: Gamepad };
  /** With a key that does not work there is still the list of the best known. */
  const badKey = $derived(needsKey(league) && !!key && roster === 'failed');
  const shown = $derived(badKey ? knownTeams(league.id) : Array.isArray(roster) ? roster : []);
  let keying = $state(false);
  function useKey(to: string) {
    pandaKey.set(to); key = to.trim(); typed = ''; keying = false;
    rosters = Object.fromEntries(Object.entries(rosters).filter(([id]) => !needsKey(leagueById(id)!)));
    matches.again();
  }

  // ---- Looking for one by its name, in every league: a few are asked for at a time, those of this sport first ----
  let find = $state(''), looking = $state(false);
  /** The clubs of these are in the league of their country. */
  const repeated = ['champions', 'europa', 'conference', 'libertadores', 'sudamericana', 'nations', 'euro', 'copaamerica', 'eliminatorias'];
  const simple = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = $derived(simple(find.trim()));
  async function lookAll() {
    if (looking) return;
    looking = true;
    const list = leagues.filter((l) => !repeated.includes(l.id)).sort((a, b) => Number(b.group === sport) - Number(a.group === sport));
    const lane = async () => { for (let l = list.shift(); l && words; l = list.shift()) await load(l); };
    await Promise.all([lane(), lane(), lane(), lane()]);
    looking = false;
  }
  $effect(() => { if (words.length > 1) untrack(() => void lookAll()); });
  const found = $derived(words.length < 2 ? [] : leagues.flatMap((l) => { const r = rosters[l.id]; return repeated.includes(l.id) || !Array.isArray(r) ? [] : r.flatMap((g) => g.teams).filter((x) => simple(x.name).includes(words) || simple(x.short) === words).map((x) => ({ l, x })); })
    .sort((a, b) => Number(simple(b.x.name).startsWith(words)) - Number(simple(a.x.name).startsWith(words))).slice(0, 60));

  let asking = $state<Fan | null>(null), open = $state('');
  const change = (id: string, to: Partial<Fan>) => save(fans.map((f) => (f.id === id ? { ...f, ...to } : f)));
  function star(x: Team, l: League = league) {
    const f = fanOf(l, x);
    if (fans.some((y) => y.id === f.id)) { save(fans.filter((y) => y.id !== f.id)); return; }
    if (fans.length >= maxFans) return say(t('spFull', { n: String(maxFans) }));
    save([...fans, f]); asking = f;
  }
  const bells: ('start' | 'goals' | 'end')[] = ['start', 'goals', 'end'];
  const opened = $derived(fans.find((f) => f.id === open) ?? fans[0]);
</script>

{#snippet row(l: League, x: Team, where = '')}
  {@const on = fans.some((f) => f.id === fanOf(l, x).id)}
  <button class="item" aria-pressed={on} onclick={() => star(x, l)}><Badge name={x.name} logo={x.logo} color={x.color} size="1.9em" round={byPerson(l.group)} /><span>{x.name}{#if where}<em>{where}</em>{/if}</span>{#if on}<StarOn size="1.25em" />{:else}<Star size="1.25em" />{/if}</button>
{/snippet}

<Popup huge tall title={t('spTeams')} closeLabel={t('close')} {onclose}>
  {#snippet tools()}<label class="find"><Lens size="1.15em" /><input type="search" autocomplete="off" placeholder={t('spFind')} aria-label={t('spFind')} bind:value={find} /></label>{/snippet}
  {#if words.length > 1}
    <div class="teams all"><div class="grid">{#each found as { l, x } (`${l.id}:${x.id}`)}{@render row(l, x, l.name)}{/each}</div>
      {#if looking}<p>{t('spFinding')}</p>{:else if !found.length}<p>{t('spNoFind')}</p>{/if}</div>
  {:else}
    <Columns at={sport === 'mine' ? ['mine' + open, 2] : [sport + league.id, 2]}>
      <div class="col sports">
        <button class="item" data-mine aria-current={sport === 'mine' || undefined} onclick={() => (sport = 'mine')}><StarOn size="1.25em" class="gold" /><span>{t('spMine')}</span><small>{fans.length}</small></button>
        {#each groups as g (g)}{@const Icon = icons[g]}<button class="item" data-sport={g} aria-current={sport === g || undefined} onclick={() => { sport = g; keying = false; }}><Icon size="1.25em" /><span>{t(`spg_${g}` as Key)}</span><In size="1.05em" class="go-in" /></button>{/each}
      </div>
      {#if sport === 'mine'}
        <div class="col now mine">
          {#each fans as f (f.id)}<button class="item" aria-current={f === opened || undefined} onclick={() => (open = f.id)}><Badge name={f.name} logo={crestFor(f)} color={f.color} size="1.7em" round={byPerson(leagueById(leagueOf(f))?.group ?? 'soccer')} /><span>{f.short || f.name}</span>{#if f.start || f.goals || f.end}<BellOn size="1em" class="go-in" />{/if}{#if f.cal}<CalendarOn size="1em" class="go-in" />{/if}</button>
          {:else}<p>{t('spFollow')}</p>{/each}
        </div>
        <div class="col last">
          {#if opened}
            {@const l = leagueById(leagueOf(opened))}
            <div class="who"><Badge name={opened.name} logo={crestFor(opened)} color={opened.color} size="2.6em" round={byPerson(l?.group ?? 'soccer')} /><span><b>{opened.name}</b><small>{l?.name ?? ''}</small></span></div>
            <div class="bells">
              {#each bells.filter((b) => (b === 'goals' ? hasGoals(l) : b === 'end' ? !(l && isEsport(l)) || (!!l && needsKey(l)) : true)) as b (b)}<label><span>{t(`spBell_${b}` as Key)}</span><input type="checkbox" role="switch" checked={opened[b]} onchange={(e) => change(opened.id, { [b]: e.currentTarget.checked })} /></label>{/each}
              <label><span>{t('spCalendar')}</span><input type="checkbox" role="switch" checked={opened.cal} onchange={(e) => { change(opened.id, { cal: e.currentTarget.checked }); say(t(e.currentTarget.checked ? 'spCalOn' : 'spCalOff')); }} /></label>
            </div>
            <small class="from">{t(clocks.always ? 'spBellHelp' : 'spBellHere')}</small>
            <button class="off" onclick={() => save(fans.filter((x) => x.id !== opened.id))}>{t('spUnfollow')}</button>
          {:else}<p>{t('spPick')}</p>{/if}
        </div>
      {:else}
        <div class="col now leagues">{#each inSport as l (l.id)}<button class="item" aria-current={l.id === league.id || undefined} onclick={() => { picked = l.id; keying = false; }}><Folder size="1.2em" /><span>{l.name}</span></button>{/each}</div>
        <div class="col last teams">
          {#if needsKey(league) && (!key || badKey)}
            {#if keying}<div class="key"><p>{t('spKeyHelp')}</p><div><input autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={t('spKey')} aria-label={t('spKey')} bind:value={typed} /><button class="go" disabled={!typed.trim()} onclick={() => useKey(typed)}>{t('save')}</button><button onclick={async () => say((await openOnPc('https://app.pandascore.co/signup')) ? t('openedOnPc') : t('actionFailed'))}>{t('spKeyGet')}</button></div></div>
            {:else}<div class="need"><span>{t(badKey ? 'spKeyBad' : 'spNeedsKey')}</span><button onclick={() => (keying = true)}>{t(badKey ? 'spKeyOther' : 'spPutKey')}</button></div>{/if}
          {/if}
          {#if !roster}<p>{t('loading')}</p>
          {:else if roster === 'failed' && !badKey}<div class="key"><p>{t('spNoTeams')}</p><div><button onclick={() => { rosters = { ...rosters, [league.id]: undefined as never }; void load(); }}>{t('spRetry')}</button></div></div>
          {:else}
            {#each shown as g (g.name)}{#if g.name}<b class="part">{g.name === '*' ? t('spOthers') : g.name === 'americas' || g.name === 'pacific' ? t(g.name) : g.name}</b>{/if}<div class="grid">{#each g.teams as x (x.id)}{@render row(league, x)}{/each}</div>{/each}
            {#if !(needsKey(league) && !key)}<small class="from">{credit(league)}{#if league.id === 'dota'}{' · '}{t('spOnlyResults')}{:else if isEsport(league) && !needsKey(league)}{' · '}{t('spNoLive')}{/if}</small>{/if}
          {/if}
        </div>
      {/if}
    </Columns>
  {/if}
</Popup>
{#if asking}
  {@const f = asking}
  <Popup firm title={f.name} closeLabel={t('close')} onclose={() => (asking = null)}>
    <p class="ask">{t('spAskCal', { name: f.name })}</p>
    <div class="two"><button onclick={() => (asking = null)}>{t('spNotNow')}</button><button class="go" onclick={() => { change(f.id, { cal: true }); asking = null; say(t('spCalOn')); }}>{t('spYes')}</button></div>
  </Popup>
{/if}

<style>
  button { font: inherit; color: var(--text); border: 0; touch-action: manipulation; }
  .find { flex: 0 1 min(17rem, 44vw); min-width: 0; min-height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--muted); }
  .find input { flex: 1; min-width: 0; width: 100%; border: 0; outline: 0; background: none; color: var(--text); font: inherit; font-size: .92rem; } .find:focus-within { outline: 2px solid var(--accent); }
  .all { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .grid { flex: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 12.5rem), 1fr)); gap: 2px 6px; }
  .grid .item, .all .item { min-width: 0; min-height: 46px; display: flex; align-items: center; gap: 9px; padding: 4px 10px; border-radius: calc(10px * var(--round)); background: none; text-align: left; font-size: .92rem; }
  .grid .item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .grid em { display: block; font-style: normal; font-size: .78rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; }
  .grid .item > :global(svg:last-child) { flex: none; color: var(--muted); } .grid [aria-pressed='true'] { background: color-mix(in srgb, #ffb020 15%, transparent); } .grid [aria-pressed='true'] > :global(svg:last-child) { color: #ffb020; }
  .part { flex: none; padding: 8px 10px 2px; font-size: .82rem; font-weight: 600; color: var(--muted); }
  .who { flex: none; display: flex; align-items: center; gap: 12px; padding: 6px 8px; } .who span { min-width: 0; } .who b, .who small { display: block; overflow: hidden; text-overflow: ellipsis; } .who b { font-weight: 650; } .who small { color: var(--muted); font-size: .84rem; }
  .bells { flex: none; padding: 0 8px; } .bells label { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 42px; font-size: .94rem; }
  .off { flex: none; align-self: flex-start; min-height: 42px; margin: 6px 8px; padding: 6px 18px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--danger); font-weight: 600; }
  .need { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 8px 12px; margin-bottom: 4px; border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--accent) 12%, transparent); font-size: .86rem; } .need span { flex: 1 1 11rem; } .need button { flex: none; min-height: 38px; padding: 4px 16px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .key { flex: none; padding: 4px 8px; }
  p { color: var(--muted); margin: 8px 10px; } .from { flex: none; display: block; margin: 8px 10px 4px; color: var(--muted); font-size: .76rem; }
  .key div { display: flex; flex-wrap: wrap; gap: 8px; } .key input { flex: 1; min-width: 12rem; min-height: 44px; box-sizing: border-box; border: 0; border-radius: var(--pill); padding: 6px 16px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; }
  .key button, .two button { min-height: 44px; padding: 6px 20px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); font-weight: 600; }
  .ask { color: var(--text); font-size: 1.05rem; } .two { display: flex; gap: 10px; } .two button { flex: 1; min-height: 50px; } .go.go { background: var(--accent); color: var(--on-accent); } .go:disabled { opacity: .5; }
</style>

<script lang="ts">
  import Football from '@tabler/icons-svelte/icons/ball-american-football';
  import Baseball from '@tabler/icons-svelte/icons/ball-baseball';
  import Basketball from '@tabler/icons-svelte/icons/ball-basketball';
  import Soccer from '@tabler/icons-svelte/icons/ball-football';
  import Tennis from '@tabler/icons-svelte/icons/ball-tennis';
  import Gamepad from '@tabler/icons-svelte/icons/device-gamepad-2';
  import Skate from '@tabler/icons-svelte/icons/ice-skating';
  import Fight from '@tabler/icons-svelte/icons/karate';
  import Lens from '@tabler/icons-svelte/icons/search';
  import Wheel from '@tabler/icons-svelte/icons/steering-wheel';
  import Cup from '@tabler/icons-svelte/icons/trophy';
  import { untrack } from 'svelte';
  import Check from '@tabler/icons-svelte/icons/check';
  import X from '@tabler/icons-svelte/icons/x';
  import { leagueOf, maxFans, type Fan } from '../../shared/fans.ts';
  import Badge from './Badge.svelte';
  import { credit, isEsport, needsKey, readTeams, teamsUrlOf } from './esports.ts';
  import { knownTeams } from './known.ts';
  import FanBells from './FanBells.svelte';
  import type { Key, T } from './i18n.ts';
  import { crestFor, leagueById, matches, pandaKey, read, rosterOf } from './matches.svelte.ts';
  import { openOnPc } from './net.ts';
  import Popup from './Popup.svelte';
  import { sideways } from './sideways.ts';
  import { byPerson, groups, wordOf, leagues, type Group, type League } from './sports.ts';
  import { fanOf, findUrl, readFound, sameFan, type Team, type TeamGroup } from './teams.ts';

  /**
   * Who to follow: a sport, a league, and everybody in it with their crest large. One tap follows, another one stops. Those chosen are always
   * under it, each with its warnings behind a tap. What is written looks in every league at once.
   */
  interface Props { /** The league it opens at. */ start?: string; fans: Fan[]; lang: string; t: T; save: (fans: Fan[]) => void; say: (text: string) => void; onclose: () => void }
  let { start = '', fans, lang, t, save, say, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  let sport = $state<Group>(leagueById(start || leagueOf(fans[0] ?? { id: ':' }))?.group ?? 'soccer');
  // svelte-ignore state_referenced_locally
  let picked = $state(start || leagueOf(fans[0] ?? { id: ':' })), key = $state(pandaKey.get()), typed = $state('');
  const inSport = $derived(leagues.filter((l) => l.group === sport));
  const league = $derived(inSport.find((l) => l.id === picked) ?? inSport[0]);
  let rosters = $state.raw<Record<string, TeamGroup[] | 'failed'>>({});
  function load(l = league) {
    if (rosters[l.id] && rosters[l.id] !== 'failed') return;
    if (needsKey(l) && !key) { rosters = { ...rosters, [l.id]: knownTeams(l.id) }; return; }
    const now = Date.now(), asks = isEsport(l) ? read(teamsUrlOf(l, now, key), 12 * 3600_000, !needsKey(l)).then((d) => readTeams(l, d, now)) : rosterOf(l, lang, now);
    return asks.then((list) => (rosters = { ...rosters, [l.id]: list.length ? list : 'failed' })).catch(() => (rosters = { ...rosters, [l.id]: 'failed' }));
  }
  $effect(() => { void league; void key; untrack(() => void load()); });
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

  // ---- Looking for one by its name: ESPN's own search asks once for every league. One list after another it shut the door for minutes ----
  type Found = { l: League; x: Team; where: string };
  let find = $state(''), looking = $state(false), missed = $state(false), answered = $state.raw<Found[]>([]);
  const simple = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = $derived(simple(find.trim()));
  async function look(text: string) {
    looking = true; missed = false;
    const got = await read(findUrl(text), 12 * 3600_000).then(readFound).catch(() => null);
    if (text !== words) return;
    answered = got ?? []; missed = !got;
    // Those of the games have their own lists, few and kept for hours.
    if (sport === 'esports' || !answered.length) for (const l of leagues) if (isEsport(l) && text === words) await load(l);
    if (text === words) looking = false;
  }
  // Once the finger stops, not at every letter.
  $effect(() => { const text = words; if (text.length < 2) { looking = false; return; } looking = true; const soon = setTimeout(() => void look(text), 450); return () => clearTimeout(soon); });
  const found = $derived.by(() => {
    if (words.length < 2) return [];
    const here = leagues.flatMap((l): Found[] => { const r = rosters[l.id] ?? (needsKey(l) ? knownTeams(l.id) : null); return Array.isArray(r) ? r.flatMap((g) => g.teams).map((x) => ({ l, x, where: l.name })) : []; });
    const all = [...here, ...answered].filter(({ x }) => simple(x.name).includes(words) || simple(x.short) === words);
    // Each one once: a fighter is in every weight they fought, and a team in every cup.
    const seen: Fan[] = [], out: Found[] = [];
    for (const f of all) { const fan = fanOf(f.l, f.x); if (!seen.some((y) => sameFan(y, fan))) { seen.push(fan); out.push(f); } }
    return out.sort((a, b) => Number(b.l.group === sport) - Number(a.l.group === sport) || Number(simple(b.x.name).startsWith(words)) - Number(simple(a.x.name).startsWith(words))).slice(0, 60);
  });

  /** Those just chosen: about the calendar it asks once, at the end, and not at every tap. */
  let added = $state<string[]>([]), asking = $state(false), ringing = $state('');
  const fresh = $derived(fans.filter((f) => added.includes(f.id) && !f.cal)), rung = $derived(fans.find((f) => f.id === ringing));
  function star(x: Team, l: League = league) {
    const f = fanOf(l, x);
    if (fans.some((y) => sameFan(y, f))) { save(fans.filter((y) => !sameFan(y, f))); return; }
    if (fans.length >= maxFans) return say(t('spFull', { n: String(maxFans) }));
    save([...fans, f]); added = [...added, f.id];
  }
  const finish = () => { if (fresh.length) asking = true; else onclose(); };
  /** In the words of their sport when all of them share it. */
  const saidFor = (key: 'spAskCal' | 'spCalOn') => { const all = new Set(fresh.map((f) => wordOf(leagueById(leagueOf(f)), key))); return all.size === 1 ? [...all][0] : key; };
  const names = $derived(fresh.length > 3 ? fresh.slice(0, 2).map((f) => f.short || f.name).join(', ') + ` ${t('and')} ${t('nMore', { n: String(fresh.length - 2) })}` : fresh.length > 1 ? `${fresh.slice(0, -1).map((f) => f.short || f.name).join(', ')} ${t('and')} ${fresh.at(-1)!.short || fresh.at(-1)!.name}` : fresh[0]?.name ?? '');
</script>

{#snippet tile(l: League, x: Team, where = '')}
  {@const on = fans.some((f) => sameFan(f, fanOf(l, x)))}
  <button class="pick" aria-pressed={on} onclick={() => star(x, l)}><Badge name={x.name} logo={x.logo} color={x.color} size="2.5rem" round={byPerson(l.group)} /><span>{x.short && x.name.length > 16 ? x.short : x.name}</span>{#if where}<em>{where}</em>{/if}{#if on}<i class="tick"><Check size="1em" stroke={3} /></i>{/if}</button>
{/snippet}

{#if asking}
  <Popup firm title={fresh.length === 1 ? fresh[0].name : t('spCalendar')} closeLabel={t('close')} {onclose}>
    <p class="ask">{t(saidFor('spAskCal'), { name: names })}</p>
    <div class="two"><button onclick={onclose}>{t('spNotNow')}</button><button class="go" onclick={() => { const ids = fresh.map((f) => f.id); say(t(saidFor('spCalOn'))); save(fans.map((f) => (ids.includes(f.id) ? { ...f, cal: true } : f))); onclose(); }}>{t('spYes')}</button></div>
  </Popup>
{:else}
<Popup huge tall title={t('fsTitle')} closeLabel={t('close')} ready={t('fsDone')} onclose={finish}>
  {#snippet tools()}<label class="find"><Lens size="1.15em" /><input type="search" autocomplete="off" placeholder={t('fsFind')} aria-label={t('spFind')} bind:value={find} /></label>{/snippet}
  {#if words.length > 1}
    <div class="teams all"><div class="grid">{#each found as { l, x, where } (`${l.id}:${x.id}`)}{@render tile(l, x, where)}{/each}</div>
      {#if looking}<p>{t('spFinding')}</p>{:else if missed}<div class="key"><p>{t('spElsewhere')}</p><div><button onclick={() => void look(words)}>{t('spRetry')}</button></div></div>{:else if !found.length}<p>{t('spNoFind')}</p>{/if}</div>
  {:else}
    <div class="sports-row" use:sideways={sport}>{#each groups as g (g)}{@const Icon = icons[g]}<button data-sport={g} aria-pressed={sport === g} onclick={() => { sport = g; keying = false; }}><Icon size="1.2em" />{t(`spg_${g}` as Key)}</button>{/each}</div>
    {#if inSport.length > 1}<div class="leagues" use:sideways={league.id}>{#each inSport as l (l.id)}<button data-league={l.id} aria-pressed={l.id === league.id} onclick={() => { picked = l.id; keying = false; }}>{l.name}</button>{/each}</div>{/if}
    {#key league.id}<div class="teams all">
      {#if needsKey(league) && (!key || badKey)}
        {#if keying}<div class="key"><p>{t('spKeyHelp')}</p><div><input autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={t('spKey')} aria-label={t('spKey')} bind:value={typed} /><button class="go" disabled={!typed.trim()} onclick={() => useKey(typed)}>{t('save')}</button><button onclick={async () => say((await openOnPc('https://app.pandascore.co/signup')) ? t('openedOnPc') : t('actionFailed'))}>{t('spKeyGet')}</button></div></div>
        {:else}<div class="need"><span>{t(badKey ? 'spKeyBad' : 'spNeedsKey')}</span><button onclick={() => (keying = true)}>{t(badKey ? 'spKeyOther' : 'spPutKey')}</button></div>{/if}
      {/if}
      {#if !roster}<p>{t('loading')}</p>
      {:else if roster === 'failed' && !badKey}<div class="key"><p>{t('spNoTeams')}</p><div><button onclick={() => { rosters = { ...rosters, [league.id]: undefined as never }; void load(); }}>{t('spRetry')}</button></div></div>
      {:else}
        {#each shown as g (g.name)}{#if g.name}<b class="part">{g.name === '*' ? t('spOthers') : g.name === 'americas' || g.name === 'pacific' ? t(g.name) : g.name}</b>{/if}<div class="grid">{#each g.teams as x (x.id)}{@render tile(league, x)}{/each}</div>{/each}
        {#if !(needsKey(league) && !key)}<small class="from">{credit(league)}{#if league.id === 'dota'}{' · '}{t('spOnlyResults')}{:else if isEsport(league) && !needsKey(league)}{' · '}{t('spNoLive')}{/if}</small>{/if}
      {/if}
    </div>{/key}
  {/if}
  {#snippet foot()}
    <div class="yours">{#if fans.length}<small>{t('fsYours', { n: String(fans.length) })}</small>
      <div class="row" use:sideways>{#each fans as f (f.id)}<span class="mine-one" data-fan={f.id}><button class="open" aria-label={t('spAlertsOf', { name: f.name })} title={f.name} onclick={() => (ringing = f.id)}><Badge name={f.name} logo={crestFor(f)} color={f.color} size="1.7rem" round={byPerson(leagueById(leagueOf(f))?.group ?? 'soccer')} /></button><button class="drop" aria-label={t('fsDrop', { name: f.name })} onclick={() => save(fans.filter((x) => x.id !== f.id))}><X size="1.05em" /></button></span>{/each}</div>
      {:else}<small>{t('fsNone')}</small>{/if}</div>
  {/snippet}
</Popup>
{#if rung}<FanBells fan={rung} {fans} {t} {save} {say} onclose={() => (ringing = '')} />{/if}
{/if}

<style>
  button { font: inherit; color: var(--text); border: 0; touch-action: manipulation; }
  .find { flex: 1 1 min(17rem, 44vw); min-width: 0; min-height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--muted); }
  .find input { flex: 1; min-width: 0; width: 100%; border: 0; outline: 0; background: none; color: var(--text); font: inherit; font-size: .92rem; } .find:focus-within { outline: 2px solid var(--accent); }
  .sports-row, .leagues, .row { flex: none; min-width: 0; display: flex; overflow-x: auto; scrollbar-width: none; }
  .sports-row { gap: 6px; } .sports-row button { flex: none; min-height: 38px; display: flex; align-items: center; gap: 7px; padding: 4px 14px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 9%, transparent); font-size: .9rem; white-space: nowrap; } .sports-row [aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; outline: 0; }
  .leagues { gap: 2px; margin-block: -4px; } .leagues button { flex: none; min-height: 38px; padding: 2px 11px; background: none; color: var(--muted); font-size: .9rem; white-space: nowrap; border-radius: 0; } .leagues [aria-pressed='true'] { color: var(--accent); font-weight: 600; outline: 0; box-shadow: inset 0 -2px var(--accent); }
  .all { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 6.6rem), 1fr)); gap: 8px; }
  .pick { position: relative; min-width: 0; min-height: 82px; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; padding: 7px 6px; border: 1.5px solid transparent; border-radius: calc(14px * var(--round)); background: color-mix(in srgb, var(--text) 7%, transparent); font-size: .82rem; line-height: 1.2; text-align: center; }
  .pick span, .pick em { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .pick em { font-style: normal; font-size: .74rem; color: var(--muted); }
  .pick[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 20%, transparent); outline: 0; }
  .tick { position: absolute; top: 5px; right: 5px; width: 20px; height: 20px; display: grid; place-items: center; border-radius: 50%; background: var(--accent); color: var(--on-accent); }
  .part { display: block; padding: 10px 2px 6px; font-size: .84rem; font-weight: 600; color: var(--muted); }
  .yours { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding-top: 8px; border-top: 1px solid var(--line); } .yours small { flex: none; color: var(--muted); font-size: .84rem; } .row { flex: 1; gap: 8px; }
  .mine-one { flex: none; display: flex; align-items: center; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); } .open, .drop { height: 40px; display: grid; place-items: center; padding: 0; background: none; } .open { width: 42px; padding-left: 4px; } .drop { width: 36px; color: var(--muted); }
  @media (max-width: 30rem) { :global(.pop:has(> .head .find) > .head > b) { display: none; } }
  @media (max-height: 420px) { .pick { min-height: 74px; gap: 3px; padding: 5px; } .part { padding-top: 6px; } .yours { padding-top: 5px; } }
  @media (max-height: 260px) { .yours { display: none; } }
  .need { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 8px 12px; margin-bottom: 4px; border-radius: calc(12px * var(--round)); background: color-mix(in srgb, var(--accent) 12%, transparent); font-size: .86rem; } .need span { flex: 1 1 11rem; } .need button { flex: none; min-height: 38px; padding: 4px 16px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .key { flex: none; padding: 4px 8px; }
  p { color: var(--muted); margin: 8px 10px; } .from { flex: none; display: block; margin: 8px 10px 4px; color: var(--muted); font-size: .76rem; }
  .key div { display: flex; flex-wrap: wrap; gap: 8px; } .key input { flex: 1; min-width: 12rem; min-height: 44px; box-sizing: border-box; border: 0; border-radius: var(--pill); padding: 6px 16px; background: color-mix(in srgb, var(--text) 9%, transparent); color: var(--text); font: inherit; }
  .key button, .two button { min-height: 44px; padding: 6px 20px; border-radius: var(--pill); background: color-mix(in srgb, var(--text) 10%, transparent); font-weight: 600; }
  .ask { color: var(--text); font-size: 1.05rem; } .two { display: flex; gap: 10px; } .two button { flex: 1; min-height: 50px; } .go.go { background: var(--accent); color: var(--on-accent); } .go:disabled { opacity: .5; }
</style>

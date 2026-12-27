<script lang="ts">
  import type { Placed } from '../../shared/layout.ts';
  import type { Proc } from '../../shared/types.ts';
  import Ai from './Ai.svelte';
  import Calendar from './Calendar.svelte';
  import Buttons from './Buttons.svelte';
  import Controls from './Controls.svelte';
  import type { T } from './i18n.ts';
  import { isMini, spanOf, tallOf, type Shape } from './layout.ts';
  import type { Live } from './live.svelte.ts';
  import Profiles from './Profiles.svelte';
  import Screens from './Screens.svelte';
  import Windows from './Windows.svelte';
  import Timer from './Timer.svelte';
  import Clipboard from './Clipboard.svelte';
  import Files from './Files.svelte';
  import Meeting from './Meeting.svelte';
  import Notes from './Notes.svelte';
  import Market from './Market.svelte';
  import Media from './Media.svelte';
  import Mixer from './Mixer.svelte';
  import Tasks from './Tasks.svelte';
  import Widget from './Widget.svelte';
  import Game from './Game.svelte';
  import Games from './Games.svelte';
  import Discord from './Discord.svelte';
  import Visualizer from './Visualizer.svelte';
  import Chat from './Chat.svelte';
  import Speed from './Speed.svelte';
  import Status from './Status.svelte';
  import News from './News.svelte';
  import { readNews } from './newsfeed.ts';
  import Parcels from './Parcels.svelte';
  import Sports from './Sports.svelte';
  import Home from './Home.svelte';
  import HouseWidget from './House.svelte';
  import Translator from './Translator.svelte';
  import Frame from './Frame.svelte';
  import Shot from './Shot.svelte';
  import Ask from './Ask.svelte';
  import Usage from './Usage.svelte';
  import Computers from './Computers.svelte';
  import Lyrics from './Lyrics.svelte';
  import Stack from './Stack.svelte';
  import Now from './Now.svelte';
  import FullView from './FullView.svelte';
  import Small from './Small.svelte';
  import Glance from './Glance.svelte';
  import Vitals from './Vitals.svelte';
  import Player from './Player.svelte';
  import ConfigHome from './ConfigHome.svelte';
  import { lookOf } from './looks.ts';
  import { heroOf } from './hero.ts';
  import { withMatches } from './matches.svelte.ts';
  import { openClock } from './clocks.svelte.ts';
  import Knob from './Knob.svelte';
  import { lyricsOn, setLyrics } from './edits.ts';

  interface Props {
    w: Placed; shape: Shape; live: Live; t: T; now: number; armed: string;
    sure: (key: string) => boolean; act: <R = { ok: boolean }>(path: string, body: object) => Promise<R | null>;
    say: (text: string) => void; onkill: (p: Proc) => void; /** For a stack in the editor: the one to show. */ showing?: string;
  }
  let { w, shape, live, t, now, armed, showing, sure, act, say, onkill }: Props = $props();
  const span = $derived(spanOf(w, shape));
  /** Half a phone lying down, or more. */
  const wide = $derived(span > 3);
  /** In its section the game already tells how hard the PC works. */
  const beside = $derived(w.type === 'vitals' && !!live.snap?.game && (live.pages.find((p) => p[shape.form].some((x) => x.id === w.id))?.[shape.form] ?? []).some((x) => (x.type === 'game' || (x.type === 'now' && heroOf(live.snap!, live.calendar, now) === 'game')) && spanOf(x, shape) > 2 && tallOf(x, shape) > 2));
  /** One or two cells: it shows one thing alone. */
  const small = $derived(isMini(w, shape));
  /** With little room, what is less important is left out: a touch where there is nothing else to press opens it whole. */
  const partial: Placed['type'][] = ['mixer', 'computers', 'agents', 'ask', 'games', 'meeting', 'system', 'chat', 'notes', 'windows', 'tasks', 'procs', 'market', 'disks', 'usage', 'github', 'claude', 'copilot', 'codex', 'parcels', 'sports', 'status', 'calendar', 'profiles', 'screens', 'vitals', 'machine', 'note', 'news'];
  let whole = $state(false);
  const brief = $derived(!small && (tallOf(w, shape) <= 2 || spanOf(w, shape) <= 2) && partial.includes(w.type));
  /** The hour, wherever it is, opens the clock. */
  const hours = (node: HTMLElement) => {
    const cell = node.closest('[inert]') ? null : node.closest('article');
    const press = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('button, a, input, [role="dialog"]')) openClock(); };
    cell?.addEventListener('click', press);
    return { destroy: () => cell?.removeEventListener('click', press) };
  };
  const opens = (node: HTMLElement) => {
    // In the editor and in the gallery nothing opens.
    const cell = node.closest('[inert]') ? null : node.closest('article');
    const press = (e: MouseEvent) => { if (brief && !(e.target as HTMLElement).closest('button, a, input, select, textarea, label, [role="button"], [role="dialog"]')) whole = true; };
    cell?.addEventListener('click', press);
    return { destroy: () => cell?.removeEventListener('click', press) };
  };
  const enable = () => void setLyrics(live.kept, true);
</script>

<!-- One widget that fails never takes the others with it. -->
<svelte:boundary onerror={(e) => console.error(e)}>
{#if live.snap && live.settings}
  {#if brief}<i hidden use:opens></i>{/if}
  {#if w.type === 'clock' || (w.type === 'now' && heroOf(live.snap, live.calendar, now) === 'clock')}<i hidden use:hours></i>{/if}
  {#if whole}<FullView {w} {live} {t} {now} {armed} {sure} {act} {say} {onkill} onclose={() => (whole = false)} />{/if}
  {#if w.type === 'stack'}
    <Stack {w} {shape} {live} {t} {now} {armed} {showing} {sure} {act} {say} {onkill} />
  {:else if small && w.type === 'capture'}
    <Shot title={w.title} lang={live.settings.lang} {t} {say}>{#snippet mini(take, busy)}<Small {w} cols={span} rows={tallOf(w, shape)} {live} {t} {now} {armed} {sure} {act} {say} {onkill} press={take} {busy} />{/snippet}</Shot>
  {:else if w.type === 'knob'}
    <Knob title={w.title} source={w.source} s={live.snap} {t} {now} {act} />
  {:else if w.type === 'app' || (w.type === 'windows' && (w.source || !small))}
    <Windows {w} {live} {t} {act} {say} />
  {:else if small && w.type !== 'button' && !(w.type === 'frame' && w.source)}
    <Small {w} cols={span} rows={tallOf(w, shape)} {live} {t} {now} {armed} {sure} {act} {say} {onkill} />
  {:else if w.type === 'computers'}
    <Computers title={w.title} s={live.snap} {t} {act} {say} />
  {:else if w.type === 'lyrics'}
    <Lyrics look={w.look} title={w.title} on={w.source === 'on'} s={live.snap} {now} {t} {act} {enable} />
  {:else if w.type === 'now'}
    <Now {w} {live} {t} {now} {wide} {act} {say} />
  {:else if w.type === 'glance'}
    <Glance title={w.title} s={live.snap} view={live.calendar} lang={live.settings.lang} {t} {now} {act} {say} />
  {:else if w.type === 'vitals'}
    <Vitals title={w.title} s={live.snap} look={lookOf(w.type, w.look)} history={live.history} {t} lang={live.settings.lang} {beside} />
  {:else if w.type === 'player'}
    <Player look={w.look} id={w.id} lyrics={w.source === 'on'} s={live.snap} {now} {t} {act} {enable} />
  {:else if w.type === 'config'}
    <ConfigHome settings={live.settings} pages={live.pages.length} {t} />
  {:else if w.type === 'mixer'}
    <Mixer title={w.title} audio={live.snap.audio} problem={live.snap.helperProblem ?? null} {t} {now} {act} />
  {:else if w.type === 'profiles'}
    <Profiles title={w.title} profiles={live.profiles} audio={live.snap.audio} settings={live.settings} pages={live.pages} {t} {act} {say} />
  {:else if w.type === 'screens'}
    <Screens title={w.title} {t} {act} {say} />
  {:else if w.type === 'timer'}
    <Timer title={w.title} timer={live.timer} lang={live.settings.lang} {now} {t} {act} {say} {sure} />
  {:else if w.type === 'clipboard'}
    <Clipboard title={w.title} {t} {act} {say} />
  {:else if w.type === 'files'}
    <Files title={w.title} {t} {act} {say} />
  {:else if w.type === 'notes'}
    <Notes title={w.title} notes={live.notes} lang={live.settings.lang} {t} {act} {say} more={brief ? () => (whole = true) : undefined} />
  {:else if w.type === 'market'}
    <Market title={w.title} lang={live.settings.lang} {t} />
  {:else if w.type === 'tasks'}
    <Tasks title={w.title} lang={live.settings.lang} {t} {now} {act} {say} {onkill} />
  {:else if w.type === 'calendar'}
    <Calendar {w} view={withMatches(live.calendar, live.settings.fans)} lang={live.settings.lang} {t} {now} {act} {say} />
  {:else if w.type === 'meeting'}
    <Meeting title={w.title} s={live.snap} view={live.calendar} notes={live.notes} lang={live.settings.lang} {t} {now} {act} {say} />
  {:else if w.type === 'game'}
    <Game title={w.title} look={lookOf('game', w.look)} past={live.history.fps} s={live.snap} {now} {t} {act} {say} />
  {:else if w.type === 'games'}
    <Games title={w.title} look={lookOf('games', w.look)} lang={live.settings.lang} host={live.snap.host} running={live.snap.game?.id ?? null} {t} {act} {say} />
  {:else if w.type === 'discord' || w.type === 'micMeter'}
    <Discord title={w.title} s={live.snap} {t} {act} {say} />
  {:else if w.type === 'visualizer'}
    <Visualizer look={w.look} title={w.title} s={live.snap} {t} />
  {:else if w.type === 'chat'}
    <Chat title={w.title} channel={w.source} {t} />
  {:else if w.type === 'speed'}
    <Speed title={w.title} {now} {t} {say} />
  {:else if w.type === 'status'}
    <Status title={w.title} text={w.source} {t} />
  {:else if w.type === 'news'}
    <News title={w.title} choice={readNews(w)} look={lookOf('news', w.look)} feeds={w.text} lang={live.settings.lang} {now} {t} {say} />
  {:else if w.type === 'parcels'}
    <Parcels title={w.title} lang={live.settings.lang} {t} {say} />
  {:else if w.type === 'sports'}
    <Sports title={w.title} leagues={w.source} teams={w.text} fans={live.settings.fans ?? []} lang={live.settings.lang} {now} {t} {say} />
  {:else if w.type === 'home'}
    <Home title={w.title} text={w.text} {t} {say} />
  {:else if w.type === 'house'}
    <HouseWidget title={w.title} chosen={live.settings.house ?? []} {t} {say} />
  {:else if w.type === 'translator'}
    <Translator title={w.title} source={w.source} {t} {say} />
  {:else if w.type === 'frame'}
    <Frame title={w.title} source={w.source} lang={live.settings.lang} {t} />
  {:else if w.type === 'ask'}
    <Ask title={w.title} ai={live.ai} {t} />
  {:else if w.type === 'usage'}
    <Usage title={w.title} look={lookOf(w.type, w.look)} ai={live.ai} lang={live.settings.lang} {now} {t} />
  {:else if w.type === 'capture'}
    <Shot title={w.title} lang={live.settings.lang} {t} {say} />
  {:else if w.type === 'media'}
    <Media {w} s={live.snap} {t} {now} {wide} {act} {enable} lyrics={lyricsOn(live.pages)} />
  {:else if w.type === 'button' || w.type === 'buttons'}
    <Buttons id={w.id} single={w.type === 'button'} {small} title={w.title} source={w.source} s={live.snap} groups={live.groups} sample={live.sample} lang={live.settings.lang} {t} {armed} {sure} {act} {say} />
  {:else if w.type === 'obs' || w.type === 'system'}
    <Controls type={w.type} title={w.title} s={live.snap} {t} {armed} {sure} {act} {say} />
  {:else if w.type === 'claude' || w.type === 'copilot' || w.type === 'codex' || w.type === 'github' || w.type === 'agents'}
    <Ai type={w.type} title={w.title} look={lookOf(w.type, w.look)} wide={wide && shape.form === 'tablet' && tallOf(w, shape) >= 4} ai={live.ai} settings={live.settings} {t} {now} {act} {say} />
  {:else}
    <Widget {w} {wide} s={live.snap} settings={live.settings} history={live.history} {t} {now} onmedia={(action) => void act('/api/media', { action })} {onkill} />
  {/if}
{/if}
{#snippet failed(_, again)}<button class="broken" onclick={again}>{t('widgetBroken')}</button>{/snippet}
</svelte:boundary>

<style>
  .broken { flex: 1; min-width: 0; min-height: 0; overflow: hidden; border: 0; background: none; color: var(--muted); font: inherit; font-size: .84rem; }
</style>

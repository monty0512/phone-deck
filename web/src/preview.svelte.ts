import type { Lang } from '../../shared/types.ts';
import type { Live } from './live.svelte.ts';
import type { invent } from './sample.ts';

let made = $state.raw<ReturnType<typeof invent> | null>(null), of = '';
async function load(lang: Lang) { of = lang; const { invent } = await import('./sample.ts'); if (of === lang) made = invent(lang); }

/** What the widgets of the gallery show: what this PC really has, and an example of whatever is missing just now. */
export function preview(live: Live): Live {
  const lang = live.settings?.lang;
  if (!lang) return live;
  if (of !== lang) void load(lang);
  if (!made || live.sample) return live;
  const m = made, x = m.snapshot(), s = live.snap ?? x, ai = live.ai;
  return {
    settings: live.settings, pages: live.pages, groups: live.groups, notices: [], history: live.history.fps.length > 30 ? live.history : { ...live.history, fps: Array.from({ length: 180 }, (_, i) => 112 + 9 * Math.sin(i / 7) + 5 * Math.sin(i / 2.3) - (i % 53 === 40 ? 30 : 0)) }, received: live.received, sample: null, timer: live.timer,
    snap: { ...s, media: s.media ?? { ...x.media!, cover: null }, weather: s.weather ?? x.weather, audio: s.audio ?? x.audio, game: s.game ?? x.game, fps: s.fps?.value != null ? s.fps : x.fps, gpu: s.gpu ?? x.gpu, net: s.net ?? x.net, ping: s.ping ?? x.ping, obs: s.obs?.connected ? s.obs : x.obs, levels: s.levels ?? x.levels, disks: s.disks.length ? s.disks : x.disks },
    ai: ai ? { ...m.ai, ...ai, on: m.ai.on, claude: ai.claude?.quotas.length ? ai.claude : m.ai.claude, codex: ai.codex?.quotas.length ? ai.codex : m.ai.codex, copilot: ai.copilot?.quotas.length ? ai.copilot : m.ai.copilot, github: ai.github && !ai.github.problem ? ai.github : m.ai.github, sessions: ai.sessions.length ? ai.sessions : m.ai.sessions } : m.ai,
    calendar: live.calendar?.events.length ? live.calendar : m.calendar, notes: live.notes.length ? live.notes : m.notes, profiles: live.profiles.list.length ? live.profiles : m.profiles,
  } as unknown as Live;
}
/** Whether the PC has what a widget is about, to suggest it or not. */
export function available(live: Live, type: string): boolean {
  const s = live.snap, sys = live.sample ? 'windows' : /windows/i.test(s?.os ?? '') ? 'windows' : '';
  switch (type) {
    case 'gpu': case 'gpuChart': return !!s?.gpu;
    case 'temp': return s?.gpu?.temp != null || s?.cpu.temp != null;
    case 'game': return sys === 'windows';
    case 'obs': return !!s?.obs?.connected;
    case 'claude': case 'agents': case 'usage': return !!live.ai?.on.claude;
    case 'copilot': case 'codex': case 'github': return !!live.ai?.on[type];
    case 'glance': case 'meeting': return !!live.calendar?.events.length;
    case 'weather': return !!s?.weather;
    case 'mic': return !!s?.audio?.mic || s?.levels?.micMuted != null;
    case 'volume': case 'knob': case 'output': case 'mixer': return !!s?.audio;
    default: return true;
  }
}

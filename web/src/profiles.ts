import type { Before, Profile, Profiles } from '../../shared/profiles.ts';
import { offSteps, onSteps } from '../../shared/profiles.ts';
import type { DisplayMode, ScreenInfo } from '../../shared/desk.ts';
import type { Audio, Step } from '../../shared/types.ts';
import { api } from './api.ts';
import type { T } from './i18n.ts';

/** How the PC is now, for putting it back when the profile goes off. */
async function capture(audio: Audio | null, theme: string): Promise<Before> {
  const ask = () => api<{ list: ScreenInfo[] | null; mode: DisplayMode | null }>('GET', '/api/screens').catch(() => ({ list: null, mode: null }));
  let s = await ask();
  // A screen can be slow to say its brightness, and without it there would be nothing to go back to.
  for (let i = 0; i < 2 && s.list?.some((x) => x.brightness < 0); i++) { await new Promise((r) => setTimeout(r, 300)); s = await ask(); }
  const out = audio?.outputs.find((o) => o.current);
  return {
    brightness: (s.list ?? []).filter((x) => x.brightness >= 0).map((x) => ({ id: x.id, value: x.brightness })),
    volume: audio?.master?.volume ?? null,
    mic: audio?.mic ? !audio.mic.muted : null,
    output: out ? { id: out.id, name: out.name } : null,
    display: (s.list?.length ?? 0) > 1 ? s.mode : null,
    theme,
  };
}


/**
 * One tap: turns `p` on (turning the one that was on off first) or, if it is on, off.
 * What was there before the first profile is kept by the PC, so every panel can put it back.
 */
export async function toggle(p: Profile, state: Profiles, audio: Audio | null, theme: string,
  act: <R>(path: string, body: object) => Promise<R | null>): Promise<{ ok: boolean; on: boolean; failed: Step[] } | null> {
  const on = state.active !== p.id;
  const prev = state.list.find((x) => x.id === state.active) ?? null;
  const before = state.before ?? (await capture(audio, theme));
  const steps = on ? [...(prev ? offSteps(prev, before, p) : []), ...onSteps(p)] : offSteps(p, before);
  const r = await act<{ ok: boolean; failed: number[] }>('/api/profiles/run', { steps, active: on ? p.id : null, before: on ? before : null });
  if (!r) return null;
  // The panel stays on the page it is on.
  return { ok: r.ok, on, failed: r.failed.map((i) => steps[i]).filter(Boolean) };
}

/** What could not be changed, in words. */
export function named(failed: Step[], t: T): string {
  const word = (s: Step) => (s.type === 'audio' ? t(s.target === 'mic' ? 'mic' : 'masterVolume') : s.type === 'output' ? t('output') : s.type === 'display' ? t('step_display') : s.type === 'app' ? s.name || s.target : t('brightness'));
  return [...new Set(failed.map(word))].join(', ');
}

export function blank(): Profile {
  return { id: `p-${crypto.randomUUID().slice(0, 8)}`, name: '', icon: 'bolt', color: 'blue', brightness: null, volume: null, mic: null, output: null, display: null, theme: null, page: null, open: [], close: [], closeOnOff: false };
}

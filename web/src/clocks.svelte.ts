import { answer, due, readClocks, type Clocks } from '../../shared/clock.ts';
import { native } from './dictation.ts';

/** In the app the phone keeps the clocks, and rings by itself; elsewhere this device's browser does, only while the page is open. */
const bridge = native?.clocks && native.keepClocks ? native : null;
function load(): Clocks {
  try { return readClocks(JSON.parse((bridge ? bridge.clocks!() : localStorage.clocks) || '{}')); } catch { return readClocks({}); }
}
let state = $state.raw(load());
function keep(next: Clocks) {
  state = next;
  try { if (bridge) bridge.keepClocks!(JSON.stringify(next)); else localStorage.clocks = JSON.stringify(next); } catch { /* private browsing */ }
}
addEventListener('phonedeck-clock', () => { state = load(); });

export const clocks = {
  get all() { return state; },
  /** Whether it sounds with the app closed. */
  always: !!bridge,
  change(to: (c: Clocks) => Clocks) { keep(to(state)); },
  /** Whoever is on screen says so as time passes. Inside the app the phone does it. */
  tick(now: number) { if (!bridge) { const next = due(state, now); if (next !== state) keep(next); } },
  answer(id: string, more: boolean) { if (bridge?.answerClock) { bridge.answerClock(id, more); state = answer(state, id, more, Date.now()); } else keep(answer(state, id, more, Date.now())); },
};
export type ClockTab = 'world' | 'alarms' | 'watch' | 'timers';
export const openClock = (tab?: ClockTab) => dispatchEvent(new CustomEvent('clock-open', { detail: tab }));

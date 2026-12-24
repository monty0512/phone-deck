/** The timer for focusing: one, however many widgets show it, kept on the device so that reloading does not lose it. */
const minutes = { focus: 25, rest: 5 };
type State = { mode: 'focus' | 'rest'; endsAt: number | null; left: number };
const fresh = (mode: State['mode']): State => ({ mode, endsAt: null, left: minutes[mode] * 60_000 });
function load(): State {
  try {
    const s = JSON.parse(localStorage.pomodoro);
    if (s.mode in minutes && Number.isFinite(s.left)) return s;
  } catch { /* first use */ }
  return fresh('focus');
}
let timer = $state<State>(load());
const keep = (next: State) => { timer = next; try { localStorage.pomodoro = JSON.stringify(next); } catch { /* private browsing */ } };

export const pomodoro = {
  get mode() { return timer.mode; },
  get going() { return timer.endsAt !== null; },
  left: (now: number) => (timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - now)),
  clock(now: number) { const s = Math.ceil(this.left(now) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },
  /** How much of it has gone, in percent. */
  done(now: number) { return 100 - (this.left(now) / (minutes[timer.mode] * 60_000)) * 100; },
  /** Whoever shows it says so as time passes: at zero the other one is ready to start. */
  tick(now: number) { if (timer.endsAt !== null && timer.endsAt <= now) keep(fresh(timer.mode === 'focus' ? 'rest' : 'focus')); },
  toggle() { keep(timer.endsAt === null ? { ...timer, endsAt: Date.now() + timer.left } : { ...timer, endsAt: null, left: this.left(Date.now()) }); },
  /** A button on the Control page can start it. */
  begin() { if (timer.endsAt === null) keep({ ...fresh('focus'), endsAt: Date.now() + minutes.focus * 60_000 }); },
  reset() { keep(fresh('focus')); },
};

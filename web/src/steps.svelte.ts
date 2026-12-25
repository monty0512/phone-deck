/** What was changed on the settings page, in order, to go back and forth: the pages and the options in one same line. */
export interface Step { /** Who did it: its steps go when it goes. */ of: string; /** False: not now. */ undo: () => boolean | void; redo: () => boolean | void }
export class Steps {
  past = $state.raw<Step[]>([]);
  ahead = $state.raw<Step[]>([]);
  did(step: Step): void { this.past = [...this.past, step].slice(-100); this.ahead = []; }
  undo = (): void => {
    const s = this.past.at(-1);
    if (!s || s.undo() === false) return;
    this.past = this.past.slice(0, -1); this.ahead = [...this.ahead, s];
  };
  redo = (): void => {
    const s = this.ahead.at(-1);
    if (!s || s.redo() === false) return;
    this.ahead = this.ahead.slice(0, -1); this.past = [...this.past, s];
  };
  /** It did not come to be. */
  drop(step: Step): void { this.past = this.past.filter((s) => s !== step); }
  forget(of: string): void { this.past = this.past.filter((s) => s.of !== of); this.ahead = this.ahead.filter((s) => s.of !== of); }
}

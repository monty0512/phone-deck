/** Before closing something with changes that were not saved, it asks once. */
export class Leaving {
  asking = $state(false);
  private readonly dirty: () => boolean;
  private readonly close: () => void;
  /** Which of the two ways out was taken: one step back, or all the way. */
  private way: () => void;
  constructor(dirty: () => boolean, close: () => void) { this.dirty = dirty; this.close = this.way = close; }
  /** The X, a tap outside or Back. */
  leave = (): void => this.go(this.close);
  go = (way: () => void): void => { this.way = way; if (this.dirty()) this.asking = true; else way(); };
  /** Back while it asks goes on editing. */
  back = (): void => { if (this.asking) this.asking = false; else this.leave(); };
  drop = (): void => this.way();
  stay = (): void => { this.asking = false; };
}

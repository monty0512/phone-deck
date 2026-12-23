/** Before closing something with changes that were not saved, it asks once. */
export class Leaving {
  asking = $state(false);
  private readonly dirty: () => boolean;
  private readonly close: () => void;
  constructor(dirty: () => boolean, close: () => void) { this.dirty = dirty; this.close = close; }
  /** The X, a tap outside or Back. */
  leave = (): void => { if (this.dirty()) this.asking = true; else this.close(); };
  /** Back while it asks goes on editing. */
  back = (): void => { if (this.asking) this.asking = false; else this.leave(); };
  drop = (): void => this.close();
  stay = (): void => { this.asking = false; };
}

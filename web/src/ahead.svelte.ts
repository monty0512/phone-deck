/** What was undone, to do it again. It only holds while the design is exactly as Undo left it: any other change, wherever it comes from, ends it. */
export class Ahead<T> {
  private at = $state.raw<T | null>(null);
  private list = $state.raw<T[]>([]);
  /** Undone: `was` is what there was, `now` what is left. */
  undone(was: T, now: T): void { this.list = [...(this.at === was ? this.list : []), was]; this.at = now; }
  can(now: T): boolean { return this.at === now && this.list.length > 0; }
  peek(): T { return this.list[this.list.length - 1]; }
  /** Done again: `now` is how it is after it. */
  redone(now: T): void { this.list = this.list.slice(0, -1); this.at = now; }
  forget(): void { this.at = null; this.list = []; }
}

/** A wheel of `n` places without an end: which part of it is in view, from the middle. With an even number there is one more on the right. */
export function lap(n: number): [number, number] { const low = -Math.floor((n - 1) / 2) - .5; return [low, low + n]; }
/** How far place `i` is from `at` (which goes on counting past the last), by the shorter way. */
export function away(i: number, at: number, n: number): number {
  const [low, high] = lap(n), d = low + ((((i - at - low) % n) + n) % n);
  return d >= high ? d - n : d;
}
/** The turn of place `i` that is nearest to `at`. */
export const nearest = (i: number, at: number, n: number): number => i + n * Math.round((at - i) / n);

/**
 * The sections on the wheel of the menu and the screens on that of the panel, when some section takes more than one screen.
 * `firsts`: the first screen of each section; `n`: how many screens there are.
 */
export class Gears {
  readonly firsts: number[]; readonly n: number;
  constructor(firsts: number[], n: number) { this.firsts = firsts; this.n = n; }
  /** Of which section a screen is. */
  private of(screen: number): number { let k = 0; while (k + 1 < this.firsts.length && this.firsts[k + 1] <= screen) k++; return k; }
  /** From a place among the screens to its place among the sections: it only turns on the way from one section to another. */
  menu(at: number): number {
    const all = this.firsts.length, low = Math.floor(at), i = ((low % this.n) + this.n) % this.n, k = this.of(i), last = i + 1 === this.n || this.of(i + 1) !== k;
    return Math.floor(low / this.n) * all + k + (last && all > 1 ? at - low : 0);
  }
  /** The first screen of a section, counting on past the last. */
  screen(section: number): number { const all = this.firsts.length; return Math.floor(section / all) * this.n + this.firsts[((section % all) + all) % all]; }
  /** The other way round, from the section and the screen where the finger began. */
  panel(at: number, from: { section: number; screen: number }): number {
    const low = Math.floor(at), of = (s: number) => (s === from.section ? from.screen : this.screen(s));
    return of(low) + (of(low + 1) - of(low)) * (at - low);
  }
}

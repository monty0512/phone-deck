import { api } from './api.ts';
import { cellSizes, cellsFor, formFor, type CellSize } from './cells.ts';

/** What this device keeps about its screen: how large it is, and how large its owner wants the cells. */
const kept = (() => { try { return JSON.parse(localStorage.screen ?? 'null') as { long: number; short: number; size: CellSize; asked: boolean } | null; } catch { return null; } })();
/** Bars that come and go, and one way of holding it against the other, change a little what there is: that is still the same screen. */
const same = 48;

class MyScreen {
  long = $state(kept?.long ?? 0);
  short = $state(kept?.short ?? 0);
  size = $state<CellSize>(cellSizes.includes(kept?.size as CellSize) ? kept!.size : 'normal');
  /** Its owner has seen how it was divided. */
  asked = $state(!!kept?.asked);
  upright = $state(innerWidth <= innerHeight);
  /** How much larger than usual the letters are. */
  text = $state(1);
  private last = [0, 0];

  form = $derived(formFor(this.long, this.short));
  cells = $derived(cellsFor(this.long, this.short, this.size, this.text));

  constructor() { this.measure(innerWidth, innerHeight); }

  /** Looks at the screen again: the first time, when it turns, and when it is another one (a phone that unfolds). */
  measure(width: number, height: number): void {
    // The keyboard takes half of the screen while someone writes, and gives it back.
    // With the buttons of the phone, which come with it, it may take some of the width too: only its own turning is another way of holding it.
    const [w, h] = this.last, on = document.activeElement, turned = (globalThis.screen?.width > globalThis.screen?.height) !== w > h;
    if (width <= w && height < h && !turned && on instanceof HTMLElement && (on.isContentEditable || /^(INPUT|TEXTAREA)$/.test(on.tagName))) return;
    if (!width || !height) return;
    this.last = [width, height];
    this.upright = width <= height;
    const long = Math.max(width, height), short = Math.min(width, height);
    if (Math.abs(long - this.long) <= same && Math.abs(short - this.short) <= same) return;
    this.long = long; this.short = short;
    this.keep();
  }
  choose(size: CellSize): void { this.size = size; this.asked = true; this.keep(); }
  private keep(): void { try { localStorage.screen = JSON.stringify({ long: this.long, short: this.short, size: this.size, asked: this.asked }); } catch { /* private browsing */ } }
  /** The editor on the PC draws this screen as it is. */
  tell(): void { void api('PUT', '/api/edit/screen', { long: this.long, short: this.short, cells: [...this.cells] }).catch(() => {}); }
}
export const screen = new MyScreen();

import type { Form, Page, Placed, Spotted } from '../../shared/layout.ts';
import { isUpright, spanOf, tallOf, type Shape } from './layout.ts';
import { regain, squeeze, type Piece } from './squeeze.ts';

/**
 * How a page is shown without scrolling and without shrinking the text: each widget keeps the columns
 * and rows chosen for it in the editor, rows are as tall as the screen allows (at least `minRow` rem), and
 * what does not fit goes on to another screen of the same page, reached by swiping like any page.
 * The panel and the editor both place widgets with this, so the editor shows exactly what the panel will.
 */

const gap = 12, minRow = 6.5;

/** How many rows of the fine grid fit in a page of this height: two for each `minRow`. */
export const rowsFor = (height: number, rem: number) => 2 * Math.max(1, Math.floor((height + gap) / (minRow * rem + gap)));

/** A widget on a screen: its column and row (from 1) and how many of each it takes. */
export interface Spot { w: Placed; col: number; row: number; cols: number; rows: number }

/** The arrangement of a page nobody has moved anything on. Places widgets in order, as a grid would: each after the last one. One that no longer fits after it takes an
 *  earlier gap on the screen (or on an earlier screen) if one is big enough, so free space is used before a new
 *  screen starts. */
export function screensOf(list: Placed[], shape: Shape, rows: number): Spot[][] {
  /** `at`: the cell just after the last widget placed in order. */
  type Screen = { spots: Spot[]; used: boolean[][]; at: number };
  const screens: Screen[] = [];
  const free = (used: boolean[][], r: number, c: number, w: number, h: number) => {
    if (c + w > shape.columns || r + h > rows) return false;
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (used[y]?.[x]) return false;
    return true;
  };
  /** The first free cell from `from` where the widget fits, or -1. */
  const find = (screen: Screen, cols: number, h: number, from: number) => {
    for (let i = from; i < rows * shape.columns; i++) if (free(screen.used, Math.floor(i / shape.columns), i % shape.columns, cols, h)) return i;
    return -1;
  };
  const take = (screen: Screen, w: Placed, cols: number, h: number, i: number) => {
    const r = Math.floor(i / shape.columns), c = i % shape.columns;
    for (let y = r; y < r + h; y++) for (let x = c; x < c + cols; x++) (screen.used[y] ??= [])[x] = true;
    screen.spots.push({ w, col: c + 1, row: r + 1, cols, rows: h });
  };
  for (const w of list) {
    const cols = spanOf(w, shape), h = Math.min(tallOf(w, shape), rows);
    const last = screens.at(-1);
    // In order, after the last widget.
    const next = last ? find(last, cols, h, last.at) : -1;
    if (last && next >= 0) { take(last, w, cols, h, next); last.at = next + cols; continue; }
    // Otherwise in a gap left earlier, on this screen or an earlier one.
    const gap = screens.find((screen) => find(screen, cols, h, 0) >= 0);
    if (gap) { take(gap, w, cols, h, find(gap, cols, h, 0)); continue; }
    const fresh: Screen = { spots: [], used: [], at: cols };
    screens.push(fresh);
    take(fresh, w, cols, h, 0);
  }
  return screens.map((screen) => screen.spots);
}

/**
 * For a phone held upright: a screen with no holes and no empty band. Each widget grows sideways into free
 * columns beside it, then down into free rows below it, and the screen keeps only the rows in use, so those
 * share the whole height. Order and the screens themselves stay as `screensOf` made them.
 */
export function fillScreen(spots: Spot[], columns: number): { spots: Spot[]; rows: number } {
  const rows = Math.max(1, ...spots.map((s) => s.row + s.rows - 1));
  const used: boolean[][] = Array.from({ length: rows + 1 }, () => Array<boolean>(columns + 1).fill(false));
  const mark = (s: Spot) => { for (let y = s.row; y < s.row + s.rows; y++) for (let x = s.col; x < s.col + s.cols; x++) used[y][x] = true; };
  const out = spots.map((s) => ({ ...s }));
  out.forEach(mark);
  const byPlace = [...out].sort((a, b) => a.row - b.row || a.col - b.col);
  for (const s of byPlace) {
    // Right first, then left, so a lone widget takes the whole width.
    while (s.col + s.cols <= columns && [...Array(s.rows).keys()].every((i) => !used[s.row + i][s.col + s.cols])) { s.cols++; mark(s); }
    while (s.col > 1 && [...Array(s.rows).keys()].every((i) => !used[s.row + i][s.col - 1])) { s.col--; s.cols++; mark(s); }
  }
  for (const s of byPlace) {
    while (s.row + s.rows <= rows && [...Array(s.cols).keys()].every((i) => !used[s.row + s.rows][s.col + i])) { s.rows++; mark(s); }
  }
  return { spots: out, rows };
}

// ---- Widgets where someone left them ----

/** Where a widget was left, held this way. */
export const leftAt = (w: Placed, shape: Shape): Spotted | undefined => (isUpright(shape) ? w.up : w.at);
const area = (o: { cols: number; rows: number }) => o.cols * o.rows;

/** The cells of one screen. Places count from 0. */
class Board {
  private used = new Set<number>();
  private cols: number;
  private rows: number;
  constructor(cols: number, rows: number, taken: Spot[] = []) { this.cols = cols; this.rows = rows; for (const o of taken) this.take(o.col - 1, o.row - 1, o.cols, o.rows); }
  free(x: number, y: number, w: number, h: number): boolean {
    if (x < 0 || y < 0 || x + w > this.cols || y + h > this.rows) return false;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (this.used.has(j * this.cols + i)) return false;
    return true;
  }
  take(x: number, y: number, w: number, h: number): void { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.used.add(j * this.cols + i); }
  /** The free place nearest to one, or null. Among equals, the first in reading order. */
  near(x: number, y: number, w: number, h: number): [number, number] | null {
    let best: [number, number] | null = null, least = Infinity;
    for (let j = 0; j + h <= this.rows; j++) for (let i = 0; i + w <= this.cols; i++) {
      const d = Math.hypot(i - x, j - y);
      if (d < least && this.free(i, j, w, h)) { least = d; best = [i, j]; }
    }
    return best;
  }
  /** The first free place, reading. */
  first(w: number, h: number): [number, number] | null {
    for (let j = 0; j + h <= this.rows; j++) for (let i = 0; i + w <= this.cols; i++) if (this.free(i, j, w, h)) return [i, j];
    return null;
  }
}
const spot = (w: Placed, [x, y]: [number, number], cols: number, rows: number): Spot => ({ w, col: x + 1, row: y + 1, cols, rows });

export interface Screen { spots: Spot[]; rows: number }
/** The same edges, in all the rows there are. */
function spread(o: Screen, rows: number): Screen {
  const edge = (y: number) => Math.round((y * rows) / o.rows);
  return { rows, spots: o.spots.map((x) => { const top = edge(x.row - 1); return { ...x, row: top + 1, rows: edge(x.row - 1 + x.rows) - top }; }) };
}

/**
 * A page's screens exactly as the panel shows them. Untouched, widgets go one after another; once someone moves one,
 * each stays where it was left, holes included, in the rows its screen had then: so it looks the same on a phone a bit
 * taller or shorter. With far less room (larger letters, a smaller phone) what does not fit goes to another screen.
 * `empties` keeps the screens with nothing on them, for while something is being moved.
 */
export function drawn(list: Placed[], shape: Shape, rows: number, empties = false): Screen[] {
  const tablet = shape.form === 'tablet', first = list.map((w) => leftAt(w, shape)).find(Boolean);
  // The cells are always the same: a page with few rows is spread over all of them.
  if (!first) return screensOf(list, shape, rows).map((spots) => (tablet || isUpright(shape) ? spread(fillScreen(spots, shape.columns), rows) : { spots, rows }));
  const high = first.r < 2 * rows ? first.r : rows;
  const screens: { board: Board; spots: Spot[] }[] = [], at = (s: number) => { while (screens.length <= s) screens.push({ board: new Board(shape.columns, high), spots: [] }); return screens[s]; };
  const put = (s: number, w: Placed, xy: [number, number], cols: number, h: number) => { const o = at(s); o.board.take(...xy, cols, h); o.spots.push(spot(w, xy, cols, h)); };
  const late: Placed[] = [];
  for (const w of list) {
    const p = leftAt(w, shape), cols = spanOf(w, shape), h = Math.min(tallOf(w, shape), high);
    if (p && at(p.s).board.free(p.x, p.y, cols, h)) put(p.s, w, [p.x, p.y], cols, h); else late.push(w);
  }
  for (const w of late) {
    const cols = spanOf(w, shape), h = Math.min(tallOf(w, shape), high);
    for (let s = leftAt(w, shape)?.s ?? 0; ; s++) { const xy = at(s).board.first(cols, h); if (xy) { put(s, w, xy, cols, h); break; } }
  }
  const out = screens.map(({ spots }) => ({ spots, rows: high }));
  return empties ? out : out.filter((o) => o.spots.length);
}

const placed = (w: Placed, shape: Shape, o: Pick<Spot, 'col' | 'row' | 'cols' | 'rows'>, s: number, r: number): Placed => {
  const at = { x: o.col - 1, y: o.row - 1, s, r };
  return isUpright(shape) ? { ...w, up: { ...at, w: o.cols, h: o.rows } } : { ...w, w: o.cols, h: o.rows, at };
};
/** Screens back into a list. Lying down it is left in reading order, which is the one an untouched upright page follows. */
const listed = (screens: Screen[], list: Placed[], shape: Shape): Placed[] => {
  const all = screens.flatMap(({ spots, rows }, s) => spots.map((o) => placed(o.w, shape, o, s, rows)));
  if (isUpright(shape)) { const order = new Map(list.map((w, i) => [w.id, i])); return all.sort((a, b) => (order.get(a.id) ?? 1e3) - (order.get(b.id) ?? 1e3)); }
  return all.sort((a, b) => a.at!.s - b.at!.s || a.at!.y - b.at!.y || a.at!.x - b.at!.x);
};

/** The widgets of a screen as the pieces that make room for each other, and back. */
const piece = (o: Spot): Piece => ({ id: o.w.id, type: o.w.type, x: o.col - 1, y: o.row - 1, w: o.cols, h: o.rows });
const unpiece = (all: Piece[], from: Placed[]): Spot[] => all.map((p) => spot(from.find((w) => w.id === p.id)!, [p.x, p.y], p.w, p.h));

/** The page as it is seen now, with every widget held to its place: from here on nothing moves by itself. */
export function pinned(list: Placed[], shape: Shape, rows: number): Placed[] {
  return listed(drawn(list, shape, rows), list, shape);
}

/**
 * A page with `w` put at a cell of a screen, at the size `cols` × `h`; the widgets there make room. They go to the
 * nearest free place; if one has none, the screen is arranged again in the way that moves the least, with `w` there or at a
 * cell close by (`near`: how far it may go for that); then they get smaller, and if there is no room even so, they go
 * on to another screen of the page. `list` is `pinned`, with or without `w`.
 */
export function putAt(list: Placed[], w: Placed, shape: Shape, rows: number, s: number, x: number, y: number, cols: number, h: number, near = 4): Placed[] {
  const screens = drawn(list, shape, rows, true).map((o) => ({ ...o, spots: o.spots.filter((v) => v.w.id !== w.id) }));
  const high = screens[0]?.rows ?? rows;
  while (screens.length <= s) screens.push({ spots: [], rows: high });
  cols = Math.min(cols, shape.columns); h = Math.min(h, high);
  x = Math.max(0, Math.min(shape.columns - cols, x)); y = Math.max(0, Math.min(high - h, y));
  const others = screens[s].spots;
  /** Those in `move`, largest first, each to the free place nearest to its own; what does not fit is left out. */
  const settle = (still: Spot[], move: Spot[]) => {
    const board = new Board(shape.columns, high, still), stay = [...still], out: Spot[] = [];
    for (const o of [...move].sort((a, b) => area(b) - area(a) || a.row - b.row || a.col - b.col)) {
      const xy = board.near(o.col - 1, o.row - 1, o.cols, o.rows);
      if (!xy) { out.push(o); continue; }
      board.take(...xy, o.cols, o.rows); stay.push(spot(o.w, xy, o.cols, o.rows));
    }
    return { stay, out };
  };
  /** `w` at a cell, with the others where they are unless they are under it, or (`all`) all of them free to move. */
  const tryAt = (x: number, y: number, all: boolean) => {
    const mine = spot(w, [x, y], cols, h), over = (o: Spot) => o.col - 1 < x + cols && x < o.col - 1 + o.cols && o.row - 1 < y + h && y < o.row - 1 + o.rows;
    return all ? settle([mine], others) : settle([mine, ...others.filter((o) => !over(o))], others.filter(over));
  };
  const cells = shape.columns * high;
  let done = tryAt(x, y, false);
  // Only worth looking for when there are cells enough. What moves the least around it, and `w` itself, wins.
  if (done.out.length && cols * h + others.reduce((n, o) => n + area(o), 0) <= cells) {
    let least = Infinity;
    for (let j = 0; j + h <= high; j++) for (let i = 0; i + cols <= shape.columns; i++) {
      const d = Math.hypot(i - x, j - y);
      if (d > near || d >= least) continue;
      for (const all of [false, true]) {
        const next = tryAt(i, j, all);
        if (next.out.length) continue;
        const moved = next.stay.reduce((n, o) => { const was = others.find((v) => v.w === o.w); return n + (was && (was.col !== o.col || was.row !== o.row) ? area(o) : 0); }, 0);
        const cost = d + (3 * moved) / cells;
        if (cost < least) { least = cost; done = next; }
      }
    }
  }
  const small = done.out.length ? squeeze(others.map(piece), piece(spot(w, [x, y], cols, h)), shape.columns, high, true) : null;
  if (small) done = { stay: unpiece(regain(others.map(piece), small, shape.columns, high, w.id), [w, ...others.map((o) => o.w)]), out: [] };
  screens[s] = { rows: high, spots: done.stay };
  for (const o of done.out) for (let k = s + 1; ; k++) {
    screens[k] ??= { spots: [], rows: high };
    const xy = new Board(shape.columns, high, screens[k].spots).first(o.cols, o.rows);
    if (xy) { screens[k] = { rows: high, spots: [...screens[k].spots, spot(o.w, xy, o.cols, o.rows)] }; break; }
  }
  return listed(screens, list, shape);
}

/**
 * A widget at a new size. The others move and get smaller to make room, and those beside it take what it leaves; `list` is how all that looks. If
 * they do not fit however small, `apart` is what it becomes: everyone stays, and the grown one goes to a screen of its own, right after.
 */
export function sized(list: Placed[], w: Placed, shape: Shape, rows: number, s: number, x: number, y: number, cols: number, h: number): { list: Placed[]; apart: Placed[] | null } {
  const was = drawn(list, shape, rows, true), high = was[s].rows, wide = Math.min(cols, shape.columns), tall = Math.min(h, high), clamp = (v: number, most: number) => Math.max(0, Math.min(most, v));
  const mine = piece(spot(w, [clamp(x, shape.columns - wide), clamp(y, high - tall)], wide, tall)), before = was[s].spots.map(piece);
  const fit = squeeze(before.filter((p) => p.id !== w.id), mine, shape.columns, high, true, true);
  if (fit) return { list: listed(was.map((o, i) => (i === s ? { rows: high, spots: unpiece(regain(before, fit, shape.columns, high, w.id), list) } : o)), list, shape), apart: null };
  const next = putAt(list, w, shape, rows, s, x, y, cols, h, 0);
  const screens = was.map((o) => ({ ...o, spots: o.spots.filter((v) => v.w.id !== w.id) }));
  screens.splice(s + 1, 0, { rows: high, spots: unpiece([mine], [w]) });
  return { list: next, apart: listed(screens, list, shape) };
}

/** A page with one more widget: in the first free place of the screen in view; with none, the others there get smaller and it goes in; and if they cannot, on the screens after it, or before, or a new one. */
export function putFree(list: Placed[], w: Placed, shape: Shape, rows: number, s: number): Placed[] {
  const held = pinned(list, shape, rows), screens = drawn(held, shape, rows, true), high = screens[0]?.rows ?? rows;
  const cols = spanOf(w, shape), h = Math.min(tallOf(w, shape), high);
  const order = [...screens.keys()].sort((a, b) => Number(a < s) - Number(b < s) || a - b);
  const full = screens[s];
  if (full && !new Board(shape.columns, high, full.spots).first(cols, h)) {
    const before = full.spots.map(piece), fit = squeeze(before, piece(spot(w, [0, 0], cols, h)), shape.columns, high, false);
    if (fit) return listed(screens.map((o, i) => (i === s ? { rows: high, spots: unpiece(regain(before, fit, shape.columns, high, ''), [...held, w]) } : o)), [...held, w], shape);
  }
  for (const k of order) { const xy = new Board(shape.columns, high, screens[k].spots).first(cols, h); if (xy) return putAt(held, w, shape, rows, k, ...xy, cols, h); }
  return putAt(held, w, shape, rows, screens.length, 0, 0, cols, h);
}

/** A page with one more widget over the free cell that was touched, or in the nearest way it fits around it; with no room there, wherever there is. */
export function putIn(list: Placed[], w: Placed, shape: Shape, rows: number, s: number, x: number, y: number): Placed[] {
  const held = pinned(list, shape, rows), here = drawn(held, shape, rows, true)[s] ?? { spots: [], rows }, board = new Board(shape.columns, here.rows, here.spots);
  const cols = Math.min(spanOf(w, shape), shape.columns), h = Math.min(tallOf(w, shape), here.rows);
  for (let j = y; j > y - h; j--) for (let i = x; i > x - cols; i--) if (board.free(i, j, cols, h)) return putAt(held, w, shape, rows, s, i, j, cols, h);
  return putFree(list, w, shape, rows, s);
}

/** Widgets whose screens may have others missing between them, with those screens one after another from the first. */
function closeUp(list: Placed[]): Placed[] {
  for (const k of ['at', 'up'] as const) {
    const used = [...new Set(list.flatMap((w) => (w[k] ? [w[k]!.s] : [])))].sort((a, b) => a - b);
    list = list.map((w) => (w[k] ? { ...w, [k]: { ...w[k]!, s: used.indexOf(w[k]!.s) } } : w));
  }
  return list;
}
/** A section cut in two: from the screen `s` on, what it has goes to another one, right after. Only on this kind of device: the other keeps its own. */
export function splitPage(pages: Page[], id: string, form: Form, shape: Shape, rows: number, s: number, fresh: Pick<Page, 'id' | 'name'>): Page[] {
  const p = pages.find((x) => x.id === id)!, held = pinned(p[form], shape, rows), screens = drawn(held, shape, rows);
  if (s < 1 || s >= screens.length) return pages;
  const gone = new Set(screens.slice(s).flatMap((o) => o.spots.map((x) => x.w.id))), part = (out: boolean) => closeUp(held.filter((w) => gone.has(w.id) === out));
  const next: Page = { ...fresh, fine: true, phone: [], tablet: [], ...(p.grid && { grid: p.grid }), [form]: part(true) };
  return pages.flatMap((x) => (x === p ? [{ ...p, [form]: part(false) }, next] : [x]));
}
/** "Control" → "Control 2", or the next number nobody has. */
export function nextName(name: string, taken: string[]): string {
  const base = name.replace(/ \d+$/, '').slice(0, 26);
  for (let n = 2; ; n++) if (!taken.includes(`${base} ${n}`)) return `${base} ${n}`;
}

/** The cells of a screen with nothing on them, from 1, to draw them while something moves. */
export function freeCells({ spots, rows }: Screen, columns: number): [number, number][] {
  const board = new Board(columns, rows, spots), out: [number, number][] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) if (board.free(x, y, 1, 1)) out.push([x + 1, y + 1]);
  return out;
}

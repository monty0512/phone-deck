import type { Placed } from '../../shared/layout.ts';
import { spanOf, type Shape } from './layout.ts';

/**
 * How a phone shows a page without scrolling and without shrinking the text: each widget keeps the columns
 * and rows chosen for it in the editor, rows are as tall as the screen allows (at least `minRow` rem), and
 * what does not fit goes on to another screen of the same page, reached by swiping like any page.
 * The panel and the editor both place widgets with this, so the editor shows exactly what the phone will.
 */

const gap = 12, minRow = 6.5;

/** How many rows fit in a page of this height. */
export const rowsFor = (height: number, rem: number) => Math.max(1, Math.floor((height + gap) / (minRow * rem + gap)));

/** A widget on a screen: its column and row (from 1) and how many of each it takes. */
export interface Spot { w: Placed; col: number; row: number; cols: number; rows: number }

/** Places widgets in order, as a grid would: each after the last one. One that no longer fits after it takes an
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
    const cols = spanOf(w, shape), h = Math.min(w.h, rows);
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

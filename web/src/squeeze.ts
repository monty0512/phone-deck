import type { WidgetType } from '../../shared/layout.ts';
import { minis } from './minis.ts';

/** A widget in the cells of a screen, counting from 0. */
export interface Piece { id: string; type: WidgetType; x: number; y: number; w: number; h: number }

/** No widget is made smaller than this to make room for another. While one is being pulled (`thin`) the rest may end one cell across, if they have a small face for that; otherwise they stop at two. One that already was smaller stays as it is. */
export const leastSide = (type: WidgetType, thin: boolean) => (thin && minis[type] ? 1 : 2);

/** Rows as bits, so that looking whether a place is free costs almost nothing. */
const bits = (x: number, w: number) => ((1 << w) - 1) << x;
const fits = (used: readonly number[], p: { x: number; y: number; w: number; h: number }) => { const m = bits(p.x, p.w); for (let j = p.y; j < p.y + p.h; j++) if (used[j] & m) return false; return true; };
const take = (used: readonly number[], p: { x: number; y: number; w: number; h: number }) => { const m = bits(p.x, p.w), out = [...used]; for (let j = p.y; j < p.y + p.h; j++) out[j] |= m; return out; };
const cells = (used: readonly number[]) => used.reduce((n, r) => { for (; r; r &= r - 1) n++; return n; }, 0);

/** Every place and size a widget could take, with what each one costs: nothing for staying as it is, little for moving, more for getting smaller. */
function choices(o: Piece, columns: number, rows: number, thinner: boolean, anywhere = false): [number, Piece][] {
  const low = leastSide(o.type, thinner), lowW = Math.min(o.w, low), lowH = Math.min(o.h, low), out: [number, Piece][] = [];
  for (let h = o.h; h >= lowH; h--) for (let w = o.w; w >= lowW; w--) {
    // A thin one is the last thing to do.
    const lost = 1 - (w * h) / (o.w * o.h), thin = (w < 2 && o.w > 1 ? 3 : 0) + (h < 2 && o.h > 1 ? 3 : 0), size = Math.sqrt(o.w * o.h);
    for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= columns; x++) {
      // Trimmed in its place it has not moved.
      const dx = Math.max(o.x - x, x + w - o.x - o.w, 0), dy = Math.max(o.y - y, y + h - o.y - o.h, 0), moved = dx + dy;
      const p = { ...o, x, y, w, h };
      out.push([(anywhere ? moved * .05 : moved ? .6 + moved * .25 * size : 0) + lost * 5 * size + thin, p]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

const wide = 28;
/**
 * Room on a full screen for `fresh`: at exactly its cells when `held`, or wherever it fits best. The others move and,
 * if that is not enough, get smaller, as little as possible. Null when they do not all fit.
 */
export function squeeze(others: Piece[], fresh: Piece, columns: number, rows: number, held: boolean, thinner = false): Piece[] | null {
  const least = (o: Piece) => Math.min(o.w, leastSide(o.type, thinner)) * Math.min(o.h, leastSide(o.type, thinner));
  if (others.reduce((n, o) => n + least(o), held ? fresh.w * fresh.h : least(fresh)) > columns * rows) return null;
  const empty = Array<number>(rows).fill(0);
  type State = { used: number[]; cost: number; all: Piece[] };
  const start = (p: Piece, cost: number): State => ({ used: take(empty, p), cost, all: [p] });
  const over = (a: Piece, b: Piece) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // Those nobody touches are held first; then the largest, that are the hardest to place.
  const inTheWay = (o: Piece) => held && over(o, fresh);
  let best: State | null = null;
  // One that is not in the way changes only when there is no other way out.
  const could = new Map(others.map((o) => [o, choices(o, columns, rows, thinner).map(([cost, p], i): [number, Piece] => [cost + (i && held && !inTheWay(o) ? 6 : 0), p])]));
  for (const order of [[...others].sort((a, b) => Number(inTheWay(a)) - Number(inTheWay(b)) || b.w * b.h - a.w * a.h), [...others].sort((a, b) => b.w * b.h - a.w * a.h), [...others].sort((a, b) => a.w * a.h - b.w * b.h)]) {
    let beam: State[] = held ? [start(fresh, 0)] : choices(fresh, columns, rows, thinner, true).slice(0, 160).map(([cost, p]) => start(p, cost));
    let left = order.reduce((n, o) => n + least(o), 0);
    for (const o of order) {
      left -= least(o);
      const next: State[] = [];
      for (const s of beam) {
        let some = 0;
        for (const [cost, p] of could.get(o)!) {
          if (!fits(s.used, p)) continue;
          const used = take(s.used, p);
          if (columns * rows - cells(used) < left) continue;
          next.push({ used, cost: s.cost + cost, all: [...s.all, p] });
          if (++some > 14) break;
        }
      }
      const seen = new Set<string>();
      beam = next.sort((a, b) => a.cost - b.cost).filter((s) => { const k = s.used.join(); return !seen.has(k) && seen.add(k); }).slice(0, wide);
      if (!beam.length) break;
    }
    if (beam.length && beam[0].all.length === others.length + 1 && (!best || beam[0].cost < best.cost)) best = beam[0];
  }
  return best && best.all;
}

/** The cells that had something before and have nothing now go to those beside them, a line at a time. The gaps there were already stay, and `still` does not grow. */
export function regain(was: Piece[], now: Piece[], columns: number, rows: number, still: string): Piece[] {
  const before = was.reduce<number[]>((u, p) => take(u, p), Array<number>(rows).fill(0));
  const out = now.map((p) => ({ ...p })), all = (1 << columns) - 1;
  for (let more = true; more; ) {
    more = false;
    for (const p of out) {
      if (p.id === still) continue;
      for (const side of ['x', 'w', 'y', 'h'] as const) {
        const used = out.reduce<number[]>((u, o) => take(u, o), Array<number>(rows).fill(0)), open = used.map((r, i) => ~r & before[i] & all);
        const line = side === 'x' ? { x: p.x - 1, y: p.y, w: 1, h: p.h } : side === 'w' ? { x: p.x + p.w, y: p.y, w: 1, h: p.h } : side === 'y' ? { x: p.x, y: p.y - 1, w: p.w, h: 1 } : { x: p.x, y: p.y + p.h, w: p.w, h: 1 };
        if (line.x < 0 || line.y < 0 || line.x >= columns || line.y >= rows) continue;
        const m = bits(line.x, line.w); let free = true;
        for (let j = line.y; j < line.y + line.h; j++) if ((open[j] & m) !== m) free = false;
        if (!free) continue;
        if (side === 'x') { p.x--; p.w++; } else if (side === 'w') p.w++; else if (side === 'y') { p.y--; p.h++; } else p.h++;
        more = true;
      }
    }
  }
  return out;
}

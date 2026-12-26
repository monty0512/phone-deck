/** The sides held at a point of a box: 'n', 's', 'w', 'e', two of them at a corner, or '' in its middle. A finger needs more room than a mouse, and reaches a little outside. */
export function edgeAt(r: { left: number; top: number; right: number; bottom: number }, x: number, y: number, finger: boolean): string {
  const out = finger ? 9 : 3;
  if (x < r.left - out || x > r.right + out || y < r.top - out || y > r.bottom + out) return '';
  const side = (at: number, from: number, to: number, most: number) => { const deep = Math.min(most, (to - from) * .27); return at < from + deep ? -1 : at > to - deep ? 1 : 0; };
  const deep = finger ? 24 : 8, corner = finger ? 38 : 18;
  let h = side(x, r.left, r.right, deep), v = side(y, r.top, r.bottom, deep);
  // Along a side, near its end, it is the corner.
  if (h && !v) v = side(y, r.top, r.bottom, corner);
  else if (v && !h) h = side(x, r.left, r.right, corner);
  return (v < 0 ? 'n' : v ? 's' : '') + (h < 0 ? 'w' : h ? 'e' : '');
}
/** The pointer of a mouse there. */
export const cursorOf = (way: string) => (!way ? '' : way.length === 2 ? (way === 'nw' || way === 'se' ? 'nwse-resize' : 'nesw-resize') : way === 'n' || way === 's' ? 'ns-resize' : 'ew-resize');

export interface Box { x: number; y: number; w: number; h: number }
const within = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
/** A box as the finger leaves it: moved whole (`way` ''), or with the held sides following. Never outside `room`, nor smaller than `least`. */
export function pulled(b: Box, way: string, dx: number, dy: number, room: { w: number; h: number }, least: { w: number; h: number }): Box {
  if (!way) return { ...b, x: within(b.x + dx, 0, Math.max(0, room.w - b.w)), y: within(b.y + dy, 0, Math.max(0, room.h - b.h)) };
  let l = b.x, t = b.y, r = b.x + b.w, f = b.y + b.h;
  if (way.includes('w')) l = within(l + dx, 0, r - least.w);
  if (way.includes('e')) r = within(r + dx, l + least.w, room.w);
  if (way.includes('n')) t = within(t + dy, 0, f - least.h);
  if (way.includes('s')) f = within(f + dy, t + least.h, room.h);
  return { x: l, y: t, w: r - l, h: f - t };
}
/** The margins that take something in its cells of a grid to a box: it is drawn there without pushing anyone. */
export const marginsTo = (cell: Box, to: Box): string => `margin:${[to.y - cell.y, cell.x + cell.w - to.x - to.w, cell.y + cell.h - to.y - to.h, to.x - cell.x].map((n) => `${n.toFixed(1)}px`).join(' ')}`;
/** What the cells of a grid measure, without what it may be scaled by. */
export interface Ruler { sx: number; sy: number; gap: number; left: number; top: number; w: number; h: number }
export function rulerOf(grid: HTMLElement, columns: number, rows: number): Ruler {
  const css = getComputedStyle(grid), px = (v: string) => parseFloat(v) || 0, left = px(css.paddingLeft), top = px(css.paddingTop), gap = px(css.columnGap);
  const w = grid.clientWidth - left - px(css.paddingRight), h = grid.clientHeight - top - px(css.paddingBottom);
  return { sx: (w + gap) / columns, sy: (h + gap) / rows, gap, left, top, w, h };
}
/** The box of some cells; `col` and `row` from 1. */
export const boxOf = (r: Ruler, o: { col: number; row: number; cols: number; rows: number }): Box => ({ x: (o.col - 1) * r.sx, y: (o.row - 1) * r.sy, w: o.cols * r.sx - r.gap, h: o.rows * r.sy - r.gap });
export const leastOf = (r: Ruler) => ({ w: r.sx - r.gap, h: r.sy - r.gap });

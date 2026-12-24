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

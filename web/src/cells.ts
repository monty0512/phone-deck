import { columns, type Cells, type Form, type Page, type Placed } from '../../shared/layout.ts';
import { spanOf, type Shape } from './layout.ts';
import { drawn, rowsFor, type Screen, type Spot } from './screens.ts';

/**
 * The cells of each screen. Two screens of the same inches may have other proportions and another density, so nothing is
 * decided by inches: what counts is the room there is once the bars are taken off, in CSS pixels, which already are the
 * real pixels divided by the density. The cells are of a size that is comfortable to touch, and stretch to fill it exactly.
 */
export const cellSizes = ['large', 'normal', 'small'] as const;
export type CellSize = (typeof cellSizes)[number];

/** What the bars and the edges of a page take, and the space between cells. */
const barsHigh = 81, edges = 28, gap = 12;
/** The least a cell may be, with its gap: smaller, some widgets have no room for their buttons (test/sizes.test.ts). */
const narrowest = 76, lowest = 72;
const even = (v: number) => 2 * Math.round(v / 2);

export const formFor = (a: number, b: number): Form => (Math.min(a, b) < 600 ? 'phone' : 'tablet');

/** One way of holding it. `base`: the grid designs were first made for, which has room in nearly every screen. */
function side(form: Form, width: number, height: number, base: number, text: number, size: CellSize): [number, number] {
  const w = width - edges + gap, h = height - barsHigh + gap;
  const cols = Math.max(base, even(w / 104)), rows = form === 'phone' ? Math.max(4, rowsFor(height - barsHigh, 17.5 * text)) : Math.max(8, even(h / 88));
  if (size === 'large') return [Math.max(4, even(cols * .75)), Math.max(4, even(rows * .75))];
  const most = (room: number, usual: number, wanted: number, least: number) => Math.max(usual, Math.min(even(wanted), 2 * Math.floor(room / least / 2)));
  return size === 'small' ? [most(w, cols, cols * 1.3, narrowest), most(h, rows, rows * 1.3, lowest)] : [cols, rows];
}

/** The cells of a screen of this size, lying down and upright. `text`: how much larger than usual the letters are. */
export function cellsFor(a: number, b: number, size: CellSize = 'normal', text = 1): Cells {
  const form = formFor(a, b), long = Math.max(a, b), short = Math.min(a, b);
  return [...side(form, long, short, columns[form].wide, text, size), ...side(form, short, long, columns[form].upright, text, size)];
}

// ---- Designs made on another screen ----

/** Rows a tablet's page counted before it had a fixed grid: as many as it needed, shrunk to fit. */
const loose = 60;

const area = (o: { cols: number; rows: number }) => o.cols * o.rows;
const overlap = (a: Spot, b: Spot) => a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;

/** The same arrangement in another grid: every edge goes to the same part of the screen. Nothing of two cells or more becomes one, and what has no room left goes on to the next screen. */
function scaled(screens: Screen[], from: number, cols: number, rows: number): Screen[] {
  return screens.flatMap(({ spots, rows: was }) => {
    const x = (v: number) => Math.round((v * cols) / from), y = (v: number) => Math.round((v * rows) / was);
    const fit = (start: number, end: number, size: number, most: number) => { const n = Math.min(most, Math.max(end - start, Math.min(size, 2))); return [Math.min(start, most - n) + 1, n]; };
    const put: Spot[] = [], late: Spot[] = [];
    for (const o of [...spots].sort((a, b) => area(b) - area(a) || a.row - b.row || a.col - b.col)) {
      const [col, wide] = fit(x(o.col - 1), x(o.col - 1 + o.cols), o.cols, cols), [row, high] = fit(y(o.row - 1), y(o.row - 1 + o.rows), o.rows, rows);
      const next = { w: o.w, col, row, cols: wide, rows: high };
      (put.some((p) => overlap(p, next)) ? late : put).push(next);
    }
    /** `list` where there is room: as near as may be to its place on the first screen, and in the first place of the others. */
    const room = (out: Screen[], list: Spot[], near: boolean) => {
      for (const o of list) for (let k = 0; ; k++) {
        const there = (out[k] ??= { spots: [], rows }).spots;
        const places: Spot[] = [];
        for (let r = 1; r + o.rows - 1 <= rows; r++) for (let c = 1; c + o.cols - 1 <= cols; c++) places.push({ ...o, col: c, row: r });
        const far = (p: Spot) => (k || !near ? 0 : Math.hypot(p.col - o.col, p.row - o.row));
        const free = places.filter((p) => !there.some((q) => overlap(p, q))).sort((a, b) => far(a) - far(b))[0];
        if (free) { there.push(free); break; }
      }
      return out;
    };
    const out = room([{ spots: [...put], rows }], late, true);
    // Side by side they may need fewer screens.
    const tight = out.length > 1 ? room([], [...put, ...late].sort((a, b) => a.row - b.row || a.col - b.col), false) : out;
    return tight.length < out.length ? tight : out;
  });
}

/** A tablet's page from before, cut in screens of `rows`; one that already fitted keeps its own number, to fill the screen as it did. */
function cut(list: Placed[], shape: Shape, side: 'at' | 'up', rows: number): Screen[] {
  const long = drawn(list, shape, loose)[0]?.spots ?? [], used = Math.max(1, ...long.map((o) => o.row + o.rows - 1));
  if (used <= rows) return [{ spots: long, rows: used }];
  return drawn(list.map((w) => (w[side] ? { ...w, [side]: { ...w[side], s: Math.floor(w[side].y / rows), y: w[side].y % rows, r: rows } } : w)), shape, rows);
}

/** A page in the cells of this screen. One already in them comes back as it is, so nothing looks changed when nothing was. */
export function fitPage<P extends Page>(p: P, form: Form, cells: Cells): P {
  const was = p.grid?.[form], list = p[form], [C, R, U, V] = cells;
  if (was && was.every((n, i) => n === cells[i])) return p;
  const done = (l: Placed[]): P => ({ ...p, [form]: l, grid: { ...p.grid, [form]: cells } });
  if (!list.length) return done(list);

  /** The arrangement of one way of holding it, when it has to change. */
  const turn = (side: 'at' | 'up', cols: number, rows: number, own: number, ownRows: number | undefined): Screen[] | null => {
    const r = list.find((w) => w[side])?.[side]?.r, from = r === undefined ? ownRows : ownRows ?? r;
    if (cols === own && (from === undefined || from === rows)) return null;
    const shape: Shape = { form, columns: own, upright: side === 'up' };
    const screens = r === loose ? cut(list, shape, side, Math.max(8, rows)) : drawn(list, shape, from ?? (form === 'tablet' ? 8 : rows));
    return scaled(screens, own, cols, rows);
  };
  const own = { at: was?.[0] ?? columns[form].wide, up: was?.[2] ?? columns[form].upright };
  const wide = turn('at', C, R, own.at, was?.[1]);
  // Upright, only what someone arranged there is held; the rest goes on arranging itself.
  const arranged = list.some((w) => w.up), upright = arranged ? turn('up', U, V, own.up, was?.[3]) : null;
  if (!wide && !upright && own.up === U) return was ? done(list) : p;

  const placed = new Map<string, Partial<Placed>>();
  const order: string[] = [];
  wide?.forEach((o, s) => [...o.spots].sort((a, b) => a.row - b.row || a.col - b.col).forEach((x) => {
    order.push(x.w.id);
    placed.set(x.w.id, { w: x.cols, h: x.rows, at: { x: x.col - 1, y: x.row - 1, s, r: R } });
  }));
  upright?.forEach((o, s) => o.spots.forEach((x) => placed.set(x.w.id, { ...placed.get(x.w.id), up: { x: x.col - 1, y: x.row - 1, s, r: V, w: x.cols, h: x.rows } })));
  const next = list.map((w): Placed => {
    const span = spanOf({ ...w, up: undefined }, { form, columns: own.up, upright: true });
    return { ...w, ...((wide || own.up !== U) && { narrow: Math.min(U, Math.max(Math.min(span, 2), Math.round((span * U) / own.up))) }), ...placed.get(w.id) };
  });
  return done(wide ? next.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : next);
}
export function fitPages(pages: Page[], form: Form, cells: Cells): Page[] {
  const next = pages.map((p) => fitPage(p, form, cells));
  return next.every((p, i) => p === pages[i]) ? pages : next;
}
/** A new page, in the cells of the screen it is made on. */
export const blankPage = (name: string, grid: Page['grid']): Page => ({ id: crypto.randomUUID(), name, fine: true, phone: [], tablet: [], grid });

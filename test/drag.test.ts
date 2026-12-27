/** Widgets stay where they are left, and the others make room. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPages, place, type Placed } from '../shared/layout.ts';
import { drawn, freeCells, pinned, putAt, putFree, sized } from '../web/src/screens.ts';

const w = (id: string, cols: number, h = 2, narrow = 0): Placed => ({ ...place(id, 'note', cols, narrow), h });
const wide = { form: 'phone' as const, columns: 8 }, upright = { form: 'phone' as const, columns: 4 }, tablet = { form: 'tablet' as const, columns: 12 };
type S = typeof wide | typeof upright | typeof tablet;
const see = (list: Placed[], shape: S = wide, rows = 4) => drawn(list, shape, rows).map((s) => s.spots.map((o) => `${o.w.id}@${o.col - 1},${o.row - 1}+${o.cols}x${o.rows}`).sort().join(' '));
/** Nothing on top of anything, nothing outside. */
function whole(list: Placed[], shape: S, rows: number, many: number) {
  let n = 0;
  for (const s of drawn(list, shape, rows)) {
    const used = new Set<string>();
    for (const o of s.spots) { n++; for (let y = o.row; y < o.row + o.rows; y++) for (let x = o.col; x < o.col + o.cols; x++) { assert.ok(x >= 1 && x <= shape.columns && y >= 1 && y <= s.rows, 'outside'); assert.ok(!used.has(`${x},${y}`), 'on top'); used.add(`${x},${y}`); } }
  }
  assert.equal(n, many);
}

test('holding everything where it is changes nothing that is seen', () => {
  for (const p of defaultPages()) for (const [shape, rows, list] of [[wide, 4, p.phone], [upright, 10, p.phone], [tablet, 8, p.tablet], [{ form: 'tablet' as const, columns: 8 }, 14, p.tablet]] as const) {
    const held = pinned(list, shape as S, rows), a = drawn(list, shape, rows), b = drawn(held, shape, rows);
    assert.equal(a.length, b.length);
    // Upright the same edges may be written in more rows, so they are compared as parts of the height.
    a.forEach((s, i) => s.spots.forEach((o) => { const q = b[i].spots.find((x) => x.w.id === o.w.id)!; assert.deepEqual([q.col, q.cols], [o.col, o.cols]); assert.ok(Math.abs((q.row - 1) / b[i].rows - (o.row - 1) / s.rows) < 0.06, p.id); }));
    assert.deepEqual(pinned(held, shape as S, rows), held);
  }
});

test('a widget is left in a hole and stays there, on a screen a bit taller or shorter too', () => {
  const l = pinned([w('a', 4, 4), w('b', 2), w('c', 2)], wide, 4), next = putAt(l, l.find((x) => x.id === 'c')!, wide, 4, 0, 5, 2, 2, 2);
  assert.deepEqual(see(next), ['a@0,0+4x4 b@4,0+2x2 c@5,2+2x2']);
  assert.deepEqual(see(next, wide, 6), see(next));
  assert.equal(drawn(next, wide, 6)[0].rows, 4);
  // Far less room: nothing is lost.
  whole(next, wide, 2, 3);
  // Taking one out leaves its hole.
  assert.deepEqual(see(next.filter((x) => x.id !== 'b')), ['a@0,0+4x4 c@5,2+2x2']);
  assert.equal(freeCells(drawn(next, wide, 4)[0], 8).length, 32 - 16 - 8);
});

test('whoever is there goes to the nearest free place, and comes back if it was only passing by', () => {
  const l = pinned([w('a', 2), w('b', 2), w('c', 2)], wide, 4), a = l.find((x) => x.id === 'a')!, base = l.filter((x) => x !== a);
  const over = putAt(base, a, wide, 4, 0, 2, 0, 2, 2);
  assert.ok(see(over)[0].includes('a@2,0+2x2') && !see(over)[0].includes('b@2,0'));
  whole(over, wide, 4, 3);
  assert.deepEqual(see(putAt(base, a, wide, 4, 0, 0, 2, 2, 2)), ['a@0,2+2x2 b@2,0+2x2 c@4,0+2x2']);
});

test('a small one over a large one: the whole screen is arranged again before anyone leaves it', () => {
  const l = pinned([w('now', 4, 4), w('g', 2), w('v', 2), w('buttons', 4)], wide, 4), b = l.find((x) => x.id === 'buttons')!;
  const next = putAt(l, b, wide, 4, 0, 0, 0, 4, 2);
  assert.equal(drawn(next, wide, 4).length, 1);
  assert.ok(see(next)[0].includes('buttons@0,0+4x2'));
  whole(next, wide, 4, 4);
});

test('on a full screen, a small one dropped on a large one takes the nearest cell where nobody has to leave', () => {
  const l = pinned([w('now', 4, 4), w('g', 2), w('v', 2), w('buttons', 4)], wide, 4), v = l.find((x) => x.id === 'v')!;
  const next = putAt(l, v, wide, 4, 0, 3, 1, 2, 2);
  assert.deepEqual(see(next), ['buttons@4,2+4x2 g@6,0+2x2 now@0,0+4x4 v@4,0+2x2']);
});

test('on a full screen the others get smaller for a new one, and only when none can does it go on to another screen', () => {
  const full = pinned([w('a', 4, 4), w('b', 4, 4)], wide, 4), next = putAt(full, w('x', 2), wide, 4, 0, 0, 0, 2, 2);
  assert.equal(next.length, 3); assert.equal(see(next).length, 1); assert.ok(see(next)[0].includes('b@4,0+4x4') && see(next)[0].includes('x@0,0+2x2'));
  const in_ = putFree(full, w('y', 2), wide, 4, 0); assert.equal(see(in_).length, 1); whole(in_, wide, 4, 3); assert.equal(freeCells(drawn(in_, wide, 4)[0], 8).length, 0);
  // One that takes it all makes room too.
  assert.deepEqual(see(putFree(pinned([w('m', 8, 4)], wide, 4), w('n', 4, 4), wide, 4, 0)).map((x) => x.split(' ').length), [2]);
  // There is a gap: nobody is touched.
  const gap = pinned([w('a', 4, 4), w('b', 2)], wide, 4); assert.deepEqual(see(putFree(gap, w('y', 2), wide, 4, 0)), ['a@0,0+4x4 b@4,0+2x2 y@6,0+2x2']);
  const least = pinned(Array.from({ length: 8 }, (_, i) => w(`s${i}`, 2)), wide, 4), more = putFree(least, w('y', 2), wide, 4, 0);
  assert.deepEqual(see(more), [see(least)[0], 'y@0,0+2x2']);
  // The second screen has room, and the one in view comes first.
  assert.deepEqual(see(putFree(more, w('z', 2), wide, 4, 0))[1], 'y@0,0+2x2 z@2,0+2x2');
});

test('one that grows makes the others move, and with no room for all it gets a screen of its own', () => {
  const l = pinned([w('a', 4, 4), w('b', 2), w('c', 2), w('d', 8, 4)], wide, 4), of = (id: string) => l.find((x) => x.id === id)!;
  // There is room: the others move and nobody leaves.
  const fits = sized(l, of('b'), wide, 4, 0, 4, 0, 2, 4);
  assert.equal(fits.apart, null);
  assert.ok(see(fits.list)[0].includes('b@4,0+2x4') && see(fits.list)[0].includes('c@6,'));
  // Pulled to the left over the large one: the others get smaller and stay.
  const some = sized(l, of('c'), wide, 4, 0, 2, 0, 6, 4); assert.equal(some.apart, null); assert.equal(see(some.list).length, 2); assert.ok(see(some.list)[0].includes('c@2,0+6x4')); whole(some.list, wide, 4, 4);
  // Over everything: everyone stays, and it goes to a new screen between the two.
  const no = sized(l, of('c'), wide, 4, 0, 0, 0, 8, 4);
  assert.deepEqual(see(no.apart!), ['a@0,0+4x4 b@4,0+2x2', 'c@0,0+8x4', 'd@0,0+8x4']);
  whole(no.apart!, wide, 4, 4);
  assert.ok(see(no.list)[0].includes('c@0,0+8x4'));
  // Alone on its screen it has nobody to leave.
  assert.equal(sized(l, of('d'), wide, 4, 1, 0, 0, 4, 2).apart, null);
});

test('those beside one that changes give it room or take what it leaves, and the gaps left on purpose stay', () => {
  const l = pinned([w('n', 4, 4), w('g', 2), w('v', 2), w('b', 4)], wide, 4), of = (id: string) => l.find((x) => x.id === id)!;
  assert.deepEqual(see(sized(l, of('n'), wide, 4, 0, 0, 0, 2, 4).list), ['b@2,2+6x2 g@2,0+4x2 n@0,0+2x4 v@6,0+2x2']);
  assert.deepEqual(see(sized(l, of('n'), wide, 4, 0, 0, 0, 4, 2).list), ['b@0,2+8x2 g@4,0+2x2 n@0,0+4x2 v@6,0+2x2']);
  const wider = sized(l, of('n'), wide, 4, 0, 0, 0, 5, 4); assert.equal(wider.apart, null); assert.ok(see(wider.list)[0].includes('b@5,2+3x2')); whole(wider.list, wide, 4, 4);
  const two = pinned([w('a', 4, 4), w('c', 2)], wide, 4); assert.deepEqual(see(sized(two, two[0], wide, 4, 0, 0, 0, 3, 4).list), ['a@0,0+3x4 c@3,0+3x2']);
});

test('upright follows what is lying down until it is arranged itself, and then neither moves the other', () => {
  const l = pinned([w('a', 4, 4, 4), w('b', 2, 2, 2), w('c', 2, 2, 2)], wide, 4);
  assert.ok(l.every((x) => !x.up));
  const swapped = putAt(l, l.find((x) => x.id === 'c')!, wide, 4, 0, 4, 0, 2, 2);
  assert.ok(see(swapped, upright, 10)[0].includes('c@0,'));
  const before = see(swapped), held = pinned(swapped, upright, 10), up = putAt(held, held.find((x) => x.id === 'c')!, upright, 10, 0, 0, 7, 4, 3);
  assert.deepEqual(see(up), before);
  assert.ok(see(up, upright, 10)[0].includes('c@0,7+4x3'));
  const lying = pinned(up, wide, 4), seen = see(up, upright, 10);
  assert.deepEqual(see(putAt(lying, lying.find((x) => x.id === 'a')!, wide, 4, 0, 4, 0, 4, 4), upright, 10), seen);
  // One added lying down finds a place upright.
  whole(putFree(up, w('n', 2), wide, 4, 0), upright, 10, 4);
});

test('whatever is moved wherever, nothing is lost, covered or outside', () => {
  let seed = 7;
  const any = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (const [shape, rows] of [[wide, 4], [wide, 6], [upright, 10], [tablet, 8], [tablet, 10]] as [S, number][]) for (let game = 0; game < 12; game++) {
    let list: Placed[] = Array.from({ length: 7 }, (_, i) => w(`w${i}`, 1 + any(shape.columns), 1 + any(4)));
    for (let k = 0; k < 25; k++) {
      list = pinned(list, shape, rows);
      const o = list[any(list.length)], cols = 1 + any(shape.columns), h = 1 + any(4);
      list = putAt(list, o, shape, rows, any(drawn(list, shape, rows).length + 1), any(shape.columns), any(rows), cols, h);
      whole(list, shape, rows, 7);
    }
  }
});

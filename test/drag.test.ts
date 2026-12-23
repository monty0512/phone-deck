import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Placed } from '../shared/layout.ts';
import { drawn, placeNear } from '../web/src/screens.ts';

const w = (id: string, cols: number, h = 1): Placed => ({ id, type: 'note', w: cols, h }) as Placed;
const wide = { form: 'phone' as const, columns: 4 };

test('a dragged widget goes to the place nearest to the finger, and stays put under a still one', () => {
  const rest = [w('a', 2, 2), w('b', 1), w('c', 2)], x = w('x', 1);
  // Beside b, on the top row.
  assert.equal(placeNear(rest, x, wide, 2, 0, 3.5, 0.5, 0), 2);
  assert.equal(placeNear(rest, x, wide, 2, 0, 3.5, 0.5, 2), 2);
  // Its own corner of the screen.
  assert.equal(placeNear(rest, x, wide, 2, 0, 0.5, 0.5, 2), 0);
});

test('a widget dropped on an empty page or past the last one goes at the end', () => {
  assert.equal(placeNear([], w('x', 2), wide, 2, 0, 3, 1), 0);
  assert.equal(placeNear([w('a', 1)], w('x', 1), wide, 2, 0, 3.8, 1.8), 1);
});

test('a screen that cannot hold it says so', () => {
  assert.equal(placeNear([], w('x', 1), wide, 2, 3, 0.5, 0.5), -1);
});

test('the editor draws a phone lying down with its own rows', () => {
  const [first, second] = drawn([w('a', 4, 2), w('b', 4, 1)], wide, 2);
  assert.equal(first.rows, 2);
  assert.equal(second.spots[0].w.id, 'b');
});

test('on a full page it pushes off as few widgets as it can', () => {
  const full = [w('buttons', 2, 2), w('mixer', 2), w('system', 2)], x = w('clock', 1);
  const i = placeNear(full, x, wide, 2, 0, 1, 1);
  const [screen] = drawn([...full.slice(0, i), x, ...full.slice(i)], wide, 2);
  assert.deepEqual(screen.spots.map((s) => s.w.id), ['buttons', 'clock', 'mixer']);
});

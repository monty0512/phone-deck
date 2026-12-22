import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPages } from '../agent/pages.ts';
import { defaultPages, looks, widgetTypes } from '../shared/layout.ts';
import { looksOf, lookOf } from '../web/src/looks.ts';
import { trendOf, withPoint } from '../web/src/trends.ts';

const H = 3_600_000, now = 1_000 * H;

test('every chart that is offered can be saved', () => {
  for (const type of widgetTypes) {
    const options = looksOf(type).map(([look]) => look);
    assert.equal(new Set(options).size, options.length);
    if (options.length) assert.equal(options[0], '');
    for (const look of options) assert.ok(looks.includes(look));
  }
  const pages = structuredClone(defaultPages());
  pages[0].phone[0].look = 'map';
  assert.equal(readPages(pages)[0].phone[0].look, 'map');
  assert.equal(lookOf('disk', 'line'), '');
  assert.equal(lookOf('claude', 'ring'), 'ring');
});

test("a limit's line goes from empty to now, inside its own time", () => {
  const q = { label: 'session', percent: 40, resetsAt: now + 3 * H, perHour: 20, fullAt: null };
  const { values, xs } = trendOf(q, [[now - 9 * H, 10], [now - H, 15], [now - H / 2, 90]], now);
  // What came before it started over, or belongs to another account, stays out.
  assert.deepEqual(values, [0, 15, 40]);
  assert.deepEqual(xs.map((x) => +x.toFixed(2)), [0, 0.2, 0.4]);
  assert.deepEqual(trendOf({ ...q, percent: 0, resetsAt: null, perHour: null }, [], now), { values: [0, 0], xs: [0, 1] });
  const early = trendOf({ ...q, percent: 1, perHour: null, resetsAt: now + 5 * H }, [], now);
  assert.ok(early.xs.every((x) => x >= 0 && x <= 1));
});

test('limits are noted now and then, and not forever', () => {
  let points: [number, number][] = [];
  for (let i = 0; i < 500; i++) points = withPoint(points, i / 5, now + i * 60_000, 5 * H);
  assert.equal(points.length, 60);
  assert.equal(withPoint(points, 100, points.at(-1)![0] + 1000, 5 * H), points);
});

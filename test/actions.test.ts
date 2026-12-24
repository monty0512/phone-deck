/** What the button gallery offers, and what a phone may and may not make of a button. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { readControl, readSteps } from '../agent/control.ts';
import { arrange } from '../agent/pages.ts';
import { actions, offers, readyOffers, table, type ActionSection, type From } from '../shared/actions.ts';
import { readyFor } from '../shared/readygroups.ts';
import { systems } from '../shared/systems.ts';
import type { Group, Step } from '../shared/types.ts';

// The icons are Svelte files, so their names are read from the list.
const icons = fs.readFileSync(new URL('../web/src/icons.ts', import.meta.url), 'utf8');

test('every action is something a button can do, with a name and an icon', () => {
  assert.equal(new Set(actions.map((a) => a.id)).size, actions.length);
  for (const system of systems) {
    const all = [...(['sound', 'pc', 'keys', 'webs'] as ActionSection[]).flatMap((s) => offers(s, system, 'es')), ...readyFor(system).flatMap((g) => readyOffers(g.id, system, 'es'))];
    const { steps } = table(system);
    assert.equal(Object.keys(steps).length, all.length);
    for (const o of all) {
      const step = steps[(o.from as { action: string }).action];
      assert.deepEqual(readSteps([step]), [step], o.key);
      // Never a program or a command: only the PC's settings make those.
      assert.ok(!['app', 'command', 'webhook'].includes(step.type), o.key);
      assert.match(icons, new RegExp(`[ {]'?${o.icon}'?: [A-Z]`), `${o.key}: ${o.icon}`);
      assert.ok(o.name.length <= 40);
    }
    // Two of the same section are never called the same.
    for (const s of ['sound', 'pc', 'keys', 'webs'] as ActionSection[]) { const names = offers(s, system, 'es').map((o) => o.name); assert.equal(new Set(names).size, names.length); }
  }
  for (const id of ['suspend', 'shutdown']) assert.equal(actions.find((a) => a.id === id)!.confirm, true);
});

test('a panel arranges, renames and adds, but never writes what a button does', () => {
  const run: Step = { type: 'command', command: 'echo 1' };
  const groups: Group[] = [{ id: 'g', name: 'G', apps: [{ app: 'x', name: 'X' }], buttons: [{ id: 'a', name: 'A', icon: 'bolt', confirm: false, steps: [run] }, { id: 'b', name: 'B', icon: 'app', confirm: true, steps: [{ type: 'wait', seconds: 1 }] }] }];
  const make = (f: From): Step[] | null => ('action' in f && f.action === 'lock' ? [{ type: 'system', action: 'lock' }] : null);
  const go = (to: object[], set?: object, gone?: object) => arrange(groups, to, gone, set, make, (w) => (w === 'browser' ? [{ app: 'chrome', name: 'Chrome' }] : null));
  const look = { name: 'N', icon: 'star', confirm: false };
  // A new look keeps what it does; a new button, a copy and a new group.
  const next = go([{ id: 'n', name: 'Nuevo', buttons: ['l', 'c'], ready: 'browser' }, { id: 'g', name: 'Otro', buttons: ['b', 'a'] }],
    { a: { ...look, color: 'red' }, l: { ...look, from: { action: 'lock' } }, c: { ...look, confirm: true, from: { copy: 'a' } } })!;
  assert.deepEqual(next.map((g) => [g.id, g.name, g.apps?.[0].app, g.buttons.map((b) => b.id)]), [['n', 'Nuevo', 'chrome', ['l', 'c']], ['g', 'Otro', 'x', ['b', 'a']]]);
  assert.deepEqual(next[1].buttons[1], { id: 'a', name: 'N', icon: 'star', confirm: false, color: 'red', steps: [run] });
  assert.deepEqual([next[0].buttons[0].steps, next[0].buttons[1].steps], [[{ type: 'system', action: 'lock' }], [run]]);
  readControl({ groups: next, obs: { enabled: false, port: 4455, password: '' } });

  const g = { id: 'g', buttons: ['a', 'b'] }, plus = (id: string) => ({ id: 'g', buttons: ['a', 'b', id] });
  for (const [to, set] of [
    [[plus('new')], {}], [[plus('new')], { new: look }], [[plus('new')], { new: { ...look, steps: [run] } }], [[plus('new')], { new: { ...look, from: { command: 'x' } } }],
    [[plus('new')], { new: { ...look, from: { action: 'nope' } } }], [[plus('new')], { new: { ...look, from: { copy: 'zz' } } }], [[plus('new')], { new: { ...look, icon: '<b>', from: { action: 'lock' } } }],
    [[g], { a: { ...look, from: { action: 'lock' } } }], [[g], { a: { ...look, name: ' ' } }], [[plus('g')], { g: { ...look, from: { action: 'lock' } } }],
    [[g, { id: 'n', buttons: [] }], {}], [[g, { id: 'n', name: 'x', ready: 'zz', buttons: [] }], {}], [[g, { id: 'bad id', name: 'x', buttons: [] }], {}], [[{ id: 'g', buttons: ['a'] }], {}],
  ] as [object[], object][]) assert.equal(go(to, set), null, JSON.stringify([to, set]));
  // What was only sent along with a look is not kept.
  assert.ok(!JSON.stringify(go([g], { a: { ...look, steps: [] , extra: 1 } })).includes('extra'));
});

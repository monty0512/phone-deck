import { builtIn, finePage, inside, looks, maxColumns, maxStack, pageIcons, placedDefaults, turns, widgetTypes, withoutSettings, type Cells, type Page, type Placed } from '../shared/layout.ts';
import { maxKept } from '../shared/readypages.ts';
import { buttonLook, id, isBool, items, shape, text } from './control.ts';
import type { From } from '../shared/actions.ts';
import type { Button, Group, GroupApp, Step } from '../shared/types.ts';

const whole = (min: number, max: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** The most rows and screens a page may have. */
const most = 60;

/** The cells of a screen, lying down and upright. */
export const isCells = (v: unknown): v is Cells => Array.isArray(v) && v.length === 4 && v.every((n, i) => whole(1, i % 2 ? most : maxColumns)(n));

/** A clean copy of what the editor sent. Throws an Error naming the first bad field. */
export function readPages(v: unknown): Page[] {
  const widgets = (list: unknown, at: string) => {
    const color = (x: unknown) => typeof x === 'string' && /^(#[0-9a-f]{6})?$/i.test(x);
    const widget = (p: any, where: string, held: boolean): Placed => ({ ...shape<Placed>(p && typeof p === 'object' ? { ...placedDefaults, ...p } : p, {
      id, type: (x) => widgetTypes.includes(x), w: whole(1, maxColumns), h: whole(1, most), narrow: whole(0, maxColumns),
      title: text(40, 0), accent: color, background: color, plain: isBool,
      look: (x) => looks.includes(x as never), seconds: isBool, hours: (x) => x === '' || x === '12' || x === '24', source: text(200, 0), text: text(2000, 0),
    }, where), ...(held || p.at === undefined ? {} : { at: shape<NonNullable<Placed['at']>>(p.at, { x: whole(0, maxColumns - 1), y: whole(0, most), s: whole(0, most), r: whole(1, most) }, `${where}.at`) }),
    ...(held || p.up === undefined ? {} : { up: shape<NonNullable<Placed['up']>>(p.up, { x: whole(0, maxColumns - 1), y: whole(0, most), s: whole(0, most), r: whole(1, most), w: whole(1, maxColumns), h: whole(1, most) }, `${where}.up`) }),
    ...(p.type !== 'stack' ? {} : held ? (() => { throw new Error(`${where}.type`); })() : {
      stack: items<Placed>(p.stack ?? [], maxStack, `${where}.stack`, (x, there) => widget(x, there, true)), ...shape<Pick<Placed, 'turn'>>({ turn: p.turn ?? 0 }, { turn: (x) => turns.includes(x) }, where),
    }) });
    const read = items<Placed>(list, 200, at, (p, where) => widget(p, where, false)), ids = read.flatMap((p) => [p.id, ...(p.stack ?? []).map((x) => x.id)]);
    if (new Set(ids).size !== ids.length) throw new Error(`${at}.id`);
    return read;
  };
  const pages = items<Page>(v, Infinity, 'pages', (raw, at) => { const p = raw && Array.isArray(raw.phone) && Array.isArray(raw.tablet) ? finePage(raw) : raw; return ({
    ...shape<Pick<Page, 'id' | 'name'>>(p, { id, name: text(30, builtIn.includes(p?.id) ? 0 : 1) }, at),
    // One that came with a later version is left out, not refused.
    ...(pageIcons.includes(p.icon) ? { icon: p.icon } : {}),
    ...(p.fit === undefined ? {} : shape<Pick<Page, 'fit'>>(p, { fit: isBool }, at)),
    ...(p.grid === undefined ? {} : { grid: shape<NonNullable<Page['grid']>>(p.grid, Object.fromEntries(Object.keys(p.grid ?? {}).filter((k) => k === 'phone' || k === 'tablet').map((k) => [k, isCells])), `${at}.grid`) }),
    phone: widgets(p.phone, `${at}.phone`),
    tablet: widgets(p.tablet, `${at}.tablet`),
    fine: true,
  }); });
  if (!pages.length || new Set(pages.map((p) => p.id)).size !== pages.length) throw new Error('pages');
  return withoutSettings(pages);
}

/** The pages someone kept apart: none at all is fine too. */
export const readKept = (v: unknown): Page[] => { if (Array.isArray(v) && v.length > maxKept) throw new Error('pages'); return Array.isArray(v) && !v.length ? [] : readPages(v); };

/** Whether any page can show Claude Code's questions. */
export const canAnswer = (pages: Page[]) => pages.some((p) => inside([...p.phone, ...p.tablet]).some((w) => w.type === 'agents'));

/** `list` in the order `ids` gives, if `ids` names every item once and nothing else; otherwise null. */
export function reorder<T>(list: T[], ids: unknown, idOf: (x: T) => string): T[] | null {
  if (!Array.isArray(ids) || ids.length !== list.length) return null;
  const byId = new Map(list.map((x) => [idOf(x), x]));
  const next = ids.map((id) => (typeof id === 'string' ? byId.get(id) : undefined));
  return next.every((x) => x !== undefined) && new Set(ids).size === ids.length ? (next as T[]) : null;
}

/**
 * The groups as a panel left them: in another order, with buttons moved, taken out, renamed or added, and new groups. All there is has to
 * be named, kept or gone; otherwise null. `set` is how a button looks and, for a new one, what it is made from: `make` turns that into what
 * it does. A panel never sends what a button does.
 */
export function arrange(groups: Group[], to: unknown, gone: unknown, set: unknown = {}, make: (from: From) => Step[] | null = () => null, ready: (which: string) => GroupApp[] | null = () => null): Group[] | null {
  const lists = to as { id: string; buttons: string[]; name?: unknown; ready?: unknown }[], out = (gone ?? {}) as { groups?: unknown; buttons?: unknown };
  const outGroups = new Set(Array.isArray(out.groups) ? out.groups : []), outButtons = new Set(Array.isArray(out.buttons) ? out.buttons : []);
  if (!Array.isArray(lists) || !lists.length || lists.length > 20 || lists.some((g) => !g || !id(g.id) || !Array.isArray(g.buttons) || g.buttons.length > 60)) return null;
  const named = lists.map((g) => g.id), placed = lists.flatMap((g) => g.buttons);
  if (new Set([...named, ...placed]).size !== named.length + placed.length) return null;
  const byId = new Map(groups.map((g) => [g.id, g])), buttons = new Map(groups.flatMap((g) => g.buttons).map((b) => [b.id, b]));
  if (named.some((x) => outGroups.has(x) || buttons.has(x)) || placed.some((x) => outButtons.has(x) || byId.has(x))) return null;
  if (groups.some((g) => (!named.includes(g.id) && !outGroups.has(g.id)) || g.buttons.some((b) => !placed.includes(b.id) && !outButtons.has(b.id) && !outGroups.has(g.id)))) return null;
  const looks = new Map(Object.entries((typeof set === 'object' && set) || {}));
  const button = (x: unknown): Button | null => {
    const was = buttons.get(x as string), sent = looks.get(x as string);
    if (was && !sent) return was;
    if (!id(x) || !sent) return null;
    let look: ReturnType<typeof buttonLook>;
    try { look = buttonLook(sent); } catch { return null; }
    const from = sent.from;
    const steps = was ? (from === undefined ? was.steps : null) : typeof from !== 'object' || !from ? null : typeof from.copy === 'string' ? structuredClone(buttons.get(from.copy)?.steps ?? null) : make(from);
    return steps && { id: x as string, ...look, steps };
  };
  const next = lists.map((g): Group | null => {
    const was = byId.get(g.id), name = g.name === undefined ? was?.name : g.name, apps = was ? was.apps : g.ready === undefined ? undefined : ready(String(g.ready));
    const list = g.buttons.map(button);
    if (!text(40)(name) || apps === null || list.includes(null)) return null;
    return { ...was, id: g.id, name: name as string, buttons: list as Button[], ...(apps?.length && { apps }) };
  });
  return next.includes(null) ? null : (next as Group[]);
}

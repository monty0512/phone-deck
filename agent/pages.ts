import { builtIn, columns, inside, looks, maxRows, maxStack, placedDefaults, turns, widgetTypes, type Form, type Page, type Placed } from '../shared/layout.ts';
import { id, isBool, items, shape, text } from './control.ts';

const whole = (min: number, max: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** A clean copy of what the editor sent. Throws an Error naming the first bad field. */
export function readPages(v: unknown): Page[] {
  const widgets = (list: unknown, form: Form, at: string) => {
    const color = (x: unknown) => typeof x === 'string' && /^(#[0-9a-f]{6})?$/i.test(x);
    const widget = (p: any, where: string, held: boolean): Placed => ({ ...shape<Placed>(p && typeof p === 'object' ? { ...placedDefaults, ...p } : p, {
      id, type: (x) => widgetTypes.includes(x), w: whole(1, columns[form].wide), h: whole(1, maxRows), narrow: whole(0, columns[form].upright),
      title: text(40, 0), accent: color, background: color, plain: isBool,
      look: (x) => looks.includes(x as never), seconds: isBool, hours: (x) => x === '' || x === '12' || x === '24', source: text(200, 0), text: text(2000, 0),
    }, where), ...(p.type !== 'stack' ? {} : held ? (() => { throw new Error(`${where}.type`); })() : {
      stack: items<Placed>(p.stack ?? [], maxStack, `${where}.stack`, (x, there) => widget(x, there, true)), ...shape<Pick<Placed, 'turn'>>({ turn: p.turn ?? 0 }, { turn: (x) => turns.includes(x) }, where),
    }) });
    const read = items<Placed>(list, 40, at, (p, where) => widget(p, where, false)), ids = read.flatMap((p) => [p.id, ...(p.stack ?? []).map((x) => x.id)]);
    if (new Set(ids).size !== ids.length) throw new Error(`${at}.id`);
    return read;
  };
  const pages = items<Page>(v, Infinity, 'pages', (p, at) => ({
    ...shape<Pick<Page, 'id' | 'name'>>(p, { id, name: text(30, builtIn.includes(p?.id) ? 0 : 1) }, at),
    ...(p.fit === undefined ? {} : shape<Pick<Page, 'fit'>>(p, { fit: isBool }, at)),
    phone: widgets(p.phone, 'phone', `${at}.phone`),
    tablet: widgets(p.tablet, 'tablet', `${at}.tablet`),
  }));
  if (!pages.length || new Set(pages.map((p) => p.id)).size !== pages.length) throw new Error('pages');
  return pages;
}

/** Whether any page can show Claude Code's questions. */
export const canAnswer = (pages: Page[]) => pages.some((p) => inside([...p.phone, ...p.tablet]).some((w) => w.type === 'agents'));

/** `list` in the order `ids` gives, if `ids` names every item once and nothing else; otherwise null. */
export function reorder<T>(list: T[], ids: unknown, idOf: (x: T) => string): T[] | null {
  if (!Array.isArray(ids) || ids.length !== list.length) return null;
  const byId = new Map(list.map((x) => [idOf(x), x]));
  const next = ids.map((id) => (typeof id === 'string' ? byId.get(id) : undefined));
  return next.every((x) => x !== undefined) && new Set(ids).size === ids.length ? (next as T[]) : null;
}

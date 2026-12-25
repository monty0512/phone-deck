import { maxStack, place, type Placed } from '../../shared/layout.ts';

const area = (w: Placed) => w.w * (w.h || 1);
const parts = (w: Placed, id: (from: string) => string): Placed[] => (w.type === 'stack' ? w.stack ?? [] : [{ ...w, id: id(w.id), at: undefined, up: undefined }]);
/** Whether two widgets fit in one stack. */
export const joins = (a: Placed, b: Placed): boolean => a.id !== b.id && (a.stack?.length ?? 1) + (b.stack?.length ?? 1) <= maxStack;
/**
 * Two widgets in one place, the larger one's: the first is the one that was being changed and the one that shows. Without both of them the
 * list stays as it was. `id` names the parts, the same on the phone and on the tablet.
 */
export function joined(list: Placed[], first: string, second: string, id: (from: string) => string): Placed[] {
  const a = list.find((w) => w.id === first), b = list.find((w) => w.id === second);
  if (!a || !b || !joins(a, b)) return list;
  const home = area(b) > area(a) ? b : a, gone = home === a ? b : a, { w, h, narrow, at, up } = home;
  const stack: Placed = { ...place(home.id, 'stack', w, narrow), w, h, narrow, at, up, stack: [...parts(b, id), ...parts(a, id)], turn: a.turn || b.turn || 0 };
  return list.filter((x) => x !== gone).map((x) => (x === home ? stack : x));
}

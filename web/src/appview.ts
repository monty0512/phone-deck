import type { WindowInfo } from '../../shared/desk.ts';

/**
 * What part of a window is seen, in parts of the whole window (0 to 1). Its height follows from the shape of the window and
 * of the place it is shown in, so nothing is ever stretched. A width over 1 is the whole window with room at its sides.
 */
export interface View { x: number; y: number; w: number }
/** `app` and `box` are the shapes (width by height) of the window and of where it is seen. */
export const heightOf = (v: View, app: number, box: number) => v.w * app / box;
/** The whole window, as large as it fits. */
export function wholeView(app: number, box: number): View {
  const w = Math.max(1, box / app);
  return { x: (1 - w) / 2, y: (1 - w * app / box) / 2, w };
}
export const least = .06;
/** Kept inside the window: it may be moved all over it, and never past its edges. */
export function fitView(v: View, app: number, box: number): View {
  const w = Math.max(least, Math.min(wholeView(app, box).w, v.w)), h = w * app / box;
  const at = (p: number, size: number) => (size >= 1 ? (1 - size) / 2 : Math.max(0, Math.min(1 - size, p)));
  return { x: at(v.x, w), y: at(v.y, h), w };
}
export const isWhole = (v: View, app: number, box: number) => v.w >= wholeView(app, box).w - .001;
/** Closer or further around a point of the place it is shown in (0 to 1 both ways). */
export function zoomView(v: View, by: number, at: { x: number; y: number }, app: number, box: number): View {
  const w = Math.max(least, Math.min(wholeView(app, box).w, v.w / by)), h = heightOf(v, app, box);
  return fitView({ x: v.x + at.x * (v.w - w), y: v.y + at.y * (h - w * app / box), w }, app, box);
}
/** The same piece in a place of another shape: all of it is seen, with more around where there is room. */
export function carryView(v: View, app: number, from: number, to: number): View {
  const h = heightOf(v, app, from), w = Math.max(v.w, h * to / app);
  return fitView({ x: v.x + (v.w - w) / 2, y: v.y + (h - w * app / to) / 2, w }, app, to);
}

/** The program a widget follows, as the design keeps it: what it is, and how to call it. Never the window's title. */
export const sourceOf = (w: Pick<WindowInfo, 'exe' | 'app'>) => `${w.exe || w.app}|${w.app}`.slice(0, 200);
export const appOf = (source: string) => { const i = source.indexOf('|'); return i < 0 ? { exe: source, name: source } : { exe: source.slice(0, i), name: source.slice(i + 1) }; };
/** Which of the open windows it is: the one it was, one with the same title, or another one of that program. */
export function findWindow<W extends Pick<WindowInfo, 'id' | 'title' | 'app' | 'exe' | 'min'>>(list: W[], source: string, was: { id?: string; title?: string }): W | null {
  const { exe } = appOf(source), mine = list.filter((w) => (w.exe || w.app).toLowerCase() === exe.toLowerCase());
  return mine.find((w) => w.id === was.id) ?? mine.find((w) => w.title === was.title) ?? mine.find((w) => !w.min) ?? mine[0] ?? null;
}

/** What this device remembers of each widget: which window it was, and the part chosen. Titles say much, so they do not leave it. */
export interface Kept { id?: string; title?: string; source?: string; view?: View | null; box?: number; /** Its owner stopped it: it stays so until asked for again. */ stopped?: boolean }
const place = 'apps';
function all(): Record<string, Kept> { try { return JSON.parse(localStorage[place] ?? '{}') ?? {}; } catch { return {}; } }
export function keptOf(id: string, source: string): Kept { const k = all()[id]; return k && k.source === source ? k : {}; }
export function keep(id: string, k: Kept): void {
  try {
    const rest = Object.entries(all()).filter(([x]) => x !== id).slice(-40);
    localStorage[place] = JSON.stringify(Object.fromEntries([...rest, [id, k]]));
  } catch { /* private browsing */ }
}

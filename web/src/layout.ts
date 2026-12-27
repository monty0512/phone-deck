import { builtIn, columns, type Cells, type Form, type Page, type Placed, type WidgetType } from '../../shared/layout.ts';
import type { Key, T } from './i18n.ts';
import { minis, onlyMini } from './minis.ts';

/** A kind of device held one way. `cells` are those of its screen, both ways. */
export interface Shape { form: Form; columns: number; upright?: boolean; cells?: Cells }
export const shapeOf = (form: Form, upright: boolean, cells?: Cells): Shape => ({ form, upright, cells, columns: cells?.[upright ? 2 : 0] ?? columns[form][upright ? 'upright' : 'wide'] });

export const isUpright = (s: Shape) => s.upright ?? s.columns === columns[s.form].upright;
/** The rows of a screen held this way. */
export const rowsOf = (s: Shape) => s.cells?.[isUpright(s) ? 3 : 1] ?? (s.form === 'tablet' ? 8 : isUpright(s) ? 12 : 4);
/** How many columns and rows a widget takes, held this way. */
export const spanOf = (p: Placed, s: Shape) => Math.min((isUpright(s) && (p.up?.w || p.narrow)) || p.w, s.columns);
export const tallOf = (p: Placed, s: Shape) => (isUpright(s) && p.up?.h) || p.h;
/** So small, or of a kind that is always like that, that it shows one thing alone. */
export const isMini = (w: Placed, s: Shape) => !!minis[w.type] && (onlyMini.includes(w.type) || spanOf(w, s) < 2 || tallOf(w, s) < 2);
export const pageName = (p: Page, t: T) => p.name || (builtIn.includes(p.id) ? t(p.id as Key) : '');

/** The last 60 readings, for the charts. */
export interface History { cpu: number[]; gpu: number[]; mem: number[]; down: number[]; up: number[]; /** Of the game being played, up to three minutes. */ fps: number[] }

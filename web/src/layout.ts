import { builtIn, columns, type Form, type Page, type Placed } from '../../shared/layout.ts';
import type { Key, T } from './i18n.ts';

export interface Shape { form: Form; columns: number }
export const shapeOf = (form: Form, upright: boolean): Shape => ({ form, columns: columns[form][upright ? 'upright' : 'wide'] });
export const formOf = (width: number, height: number) => shapeOf(Math.min(width, height) < 600 ? 'phone' : 'tablet', width <= height);

export const isUpright = (s: Shape) => s.columns === columns[s.form].upright;
export const spanOf = (p: Placed, s: Shape) => Math.min((isUpright(s) && p.narrow) || p.w, s.columns);
export const pageName = (p: Page, t: T) => p.name || (builtIn.includes(p.id) ? t(p.id as Key) : '');

/** The last 60 readings, for the charts. */
export interface History { cpu: number[]; gpu: number[]; mem: number[]; down: number[]; up: number[] }

import { isPicture } from '../../shared/pictures.ts';
import type { Blur, CustomTheme } from '../../shared/types.ts';

/** A theme in a file, to share it. One with a picture carries the picture. */
export interface ThemeFile { theme: Omit<CustomTheme, 'id'>; picture?: string }

const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const whole = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
export const themeFileMost = 900_000;

export function writeTheme(c: CustomTheme, picture = ''): string {
  const { name, bg, card, accent, text, radius, scale, blur, photo } = c;
  return JSON.stringify({ deskpilot: 'theme', version: 1, name, bg, card, accent, text, radius, scale, blur, ...(photo && picture && { photo: { blur: photo.blur, dark: photo.dark }, picture }) }, null, 2);
}
/** Only what a theme may have, or null if it is something else. */
export function readTheme(text: string): ThemeFile | null {
  let v: any;
  try { v = JSON.parse(text); } catch { return null; }
  if (v?.deskpilot !== 'theme' || typeof v.name !== 'string' || !v.name.trim() || ![v.bg, v.card, v.accent, v.text].every(hex) || !whole(v.radius, 0, 28) || !whole(v.scale, 80, 140)) return null;
  const b = v.blur;
  if (b !== undefined && !(Array.isArray(b?.colors) && b.colors.length === 3 && b.colors.every(hex) && ['diagonal', 'across', 'down', 'centre'].includes(b.way) && whole(b.glass, -80, 80))) return null;
  const blur: Blur | undefined = b && { colors: b.colors, way: b.way, glass: b.glass };
  const theme = { name: v.name.trim().slice(0, 30), bg: v.bg, card: v.card, accent: v.accent, text: v.text, radius: v.radius, scale: v.scale, ...(blur && { blur }) };
  if (v.picture === undefined && v.photo === undefined) return { theme };
  if (!blur || !isPicture(v.picture) || !whole(v.photo?.blur, 0, 100) || !whole(v.photo?.dark, 0, 90)) return null;
  // Its name is given when it is kept.
  return { theme: { ...theme, photo: { id: '', blur: v.photo.blur, dark: v.photo.dark } }, picture: v.picture };
}

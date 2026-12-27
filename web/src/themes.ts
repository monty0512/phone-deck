import { builtInThemes, type Settings } from '../../shared/types.ts';
import type { Key, T } from './i18n.ts';

/** The themes that come with Phone Deck, by the kind of look they have. */
export const themeKinds: [Key, readonly string[]][] = [
  ['kindSong', ['cover']], ['kindDark', ['midnight', 'oled', 'graphite', 'ocean', 'amber']], ['kindVivid', ['neon', 'arcade']], ['kindLight', ['light', 'cream', 'pastel']], ['kindBlur', ['aurora', 'sunset', 'lagoon', 'forest', 'galaxy', 'ember', 'cherry', 'dawn', 'sky']],
];
const known = (id: string) => (builtInThemes as readonly string[]).includes(id);
export const nameOfTheme = (id: string, s: Settings, t: T) => s.themes.find((x) => x.id === id)?.name ?? t((known(id) ? id : 'midnight') as Key);
export const themeName = (s: Settings, t: T) => (s.autoTheme ? `${nameOfTheme(s.dayTheme, s, t)} / ${nameOfTheme(s.nightTheme, s, t)}` : nameOfTheme(s.theme, s, t));

/** The themes there are to choose from, in the order they are shown: at least one, always. */
export function shownThemes(s: Pick<Settings, 'themes' | 'hiddenThemes'>): string[] {
  const list = [...themeKinds.flatMap(([, l]) => l).filter((id) => !s.hiddenThemes.includes(id)), ...s.themes.map((x) => x.id)];
  return list.length ? list : ['midnight'];
}
/** What changes when a theme is deleted: where it was in use, the next one takes its place. Null for the last one. */
export function withoutTheme(s: Settings, id: string): Partial<Settings> | null {
  const all = shownThemes(s), i = all.indexOf(id);
  if (i < 0 || all.length < 2) return null;
  const next = all[(i + 1) % all.length], patch: Partial<Settings> = known(id) ? { hiddenThemes: [...s.hiddenThemes, id] } : { themes: s.themes.filter((x) => x.id !== id) };
  for (const k of ['theme', 'dayTheme', 'nightTheme'] as const) if (s[k] === id) patch[k] = next as Settings['theme'];
  if (s.theme === id) patch.accent = '';
  return patch;
}

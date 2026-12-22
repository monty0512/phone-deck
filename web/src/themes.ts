import { builtInThemes, type Settings } from '../../shared/types.ts';
import type { Key, T } from './i18n.ts';

/** The themes that come with Phone Deck, by the kind of look they have. */
export const themeKinds: [Key, readonly string[]][] = [
  ['kindDark', ['midnight', 'oled', 'graphite', 'ocean', 'amber']], ['kindVivid', ['neon', 'arcade']], ['kindLight', ['light', 'cream', 'pastel']], ['kindSpecial', ['aurora', 'cover']],
];
const known = (id: string) => (builtInThemes as readonly string[]).includes(id);
export const nameOfTheme = (id: string, s: Settings, t: T) => s.themes.find((x) => x.id === id)?.name ?? t((known(id) ? id : 'midnight') as Key);
export const themeName = (s: Settings, t: T) => (s.autoTheme ? `${nameOfTheme(s.dayTheme, s, t)} / ${nameOfTheme(s.nightTheme, s, t)}` : nameOfTheme(s.theme, s, t));

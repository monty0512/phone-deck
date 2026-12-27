import type { Key, T } from './i18n.ts';

const seekable = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** What the search box of the settings knows: each option, where it is, and other words someone may use for it, in both languages. */
export type Place = 'pc' | 'connection' | 'devices' | 'notices' | 'alerts' | 'profiles' | 'general' | 'system' | 'buttons' | 'calendar' | 'market' | 'ai' | 'themes' | 'autoPages' | 'fans' | 'city' | 'design' | 'pages' | 'add';
const options: [Key, Place, string][] = [
  ['pairNew', 'connection', 'emparejar telefono codigo qr phone code'], ['wifi', 'connection', 'red wireless network'], ['remote', 'connection', 'fuera de casa away vpn'], ['port', 'connection', 'numero number'], ['androidTitle', 'connection', 'apk descargar download'],
  ['devices', 'devices', 'telefonos tabletas phones tablets revocar revoke'],
  ['notices', 'notices', 'notificaciones notifications mensajes messages'], ['alerts', 'alerts', 'memoria disco temperatura memory disk warning'], ['profiles', 'profiles', 'modos modes juego trabajo game work'],
  ['language', 'general', 'espanol ingles english spanish'], ['city', 'general', 'clima weather ciudad'], ['autostart', 'system', 'arranque encender boot'], ['units', 'general', 'celsius fahrenheit grados'], ['restScreen', 'general', 'apagar dormir sleep'],
  ['vibrateSetting', 'general', 'vibracion haptic'], ['updatesSetting', 'system', 'actualizar version update'], ['allowKill', 'system', 'tareas matar tasks kill'], ['pingSetting', 'system', 'latencia latency'], ['backup', 'system', 'respaldo restaurar backup restore exportar'],
  ['buttons', 'buttons', 'atajos comandos shortcuts commands grupos groups macro'], ['cal_title', 'calendar', 'google outlook ical eventos events'], ['cal_add', 'calendar', 'google outlook ical'], ['market', 'market', 'bolsa acciones cripto stocks crypto monedas'],
  ['ai', 'ai', 'claude codex copilot github limites tareas'], ['spTeams', 'fans', 'deportes sports esports futbol favoritos favourites'],
  ['themes', 'themes', 'colores apariencia oscuro claro dark light fondo background'], ['th_create', 'themes', 'colores fondo background degradado difuminado gradient blur aurora imagen foto image photo wallpaper importar import'], ['autoTheme', 'themes', 'dia noche day night'],
  ['corners', 'themes', 'redondas rectas round square'], ['textSize', 'themes', 'letra grande font large'], ['accent', 'themes', 'color'],
  ['pgTitle', 'pages', 'plantillas galeria templates gallery'], ['newPage', 'pages', 'agregar add'], ['pgKeep', 'pages', 'exportar compartir export'], ['pgOrder', 'pages', 'mover reordenar move sort'], ['autoPages', 'autoPages', 'programa cambia sola app'], ['rsTitle', 'pages', 'original reset base anterior anteriores previous volver back'],
];
export interface Found { key: Key; name: string; to: Place; widget?: string }
export function find(text: string, t: T, has: (p: Place) => boolean, widgets: [string, Key][] = []): Found[] {
  const words = seekable(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const fits = (name: string, more = '') => { const all = seekable(`${name} ${more}`).split(/[^\p{L}\p{N}]+/u); return words.every((w) => all.some((x) => x.startsWith(w))); };
  const out: Found[] = options.filter(([key, to, more]) => has(to) && fits(t(key), `${t(['pages', 'add', 'fans', 'design'].includes(to) ? key : to as Key)} ${more}`)).map(([key, to]) => ({ key, name: t(key), to }));
  // What begins like what was written goes first.
  out.sort((a, b) => Number(seekable(b.name).startsWith(words[0])) - Number(seekable(a.name).startsWith(words[0])));
  return [...out, ...widgets.filter(([, key]) => fits(t(key))).map(([widget, key]): Found => ({ key, name: t(key), to: 'add', widget }))].slice(0, 9);
}

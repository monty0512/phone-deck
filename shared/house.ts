/** Home Assistant: what a house has and what may be done with it. The phone (HouseLink.java) and the agent (agent/house.ts) only carry the questions; this reads the answers. */
/** Not offered yet: nothing of it shows until this is true. Its widget, its lesson and its tests are ready. */
export const houseReady: boolean = false;
export type Kind = 'light' | 'switch' | 'climate' | 'cover' | 'lock' | 'alarm' | 'scene' | 'camera' | 'media' | 'sensor';
export interface Thing {
  id: string; kind: Kind; name: string; room: string;
  /** Home Assistant cannot reach it now. */
  away: boolean;
  on: boolean;
  /** As Home Assistant says it: 'locked', 'opening', 'heat'… */
  state: string;
  /** Brightness or how far open, 0 to 100; null when it has none. */
  level: number | null;
  /** Of a climate: what it is, what it should be and how far it can go. */
  temp: number | null; target: number | null; least: number; most: number; step: number;
  unit: string;
  /** It asks before opening or turning off: doors, locks and alarms. */
  guarded: boolean;
}
export interface House { connected: boolean; url: string }
/** A name of a Home Assistant entity. */
export const thingId = /^[a-z_]{2,30}\.[a-z0-9_]{1,200}$/;
export const areThings = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 60 && v.every((x) => typeof x === 'string' && thingId.test(x)) && new Set(v).size === v.length;

const kinds: Record<string, Kind> = { light: 'light', switch: 'switch', input_boolean: 'switch', fan: 'switch', vacuum: 'switch', climate: 'climate', cover: 'cover', lock: 'lock', alarm_control_panel: 'alarm', scene: 'scene', script: 'scene', camera: 'camera', media_player: 'media', sensor: 'sensor', binary_sensor: 'sensor' };
/** Of the sensors, those someone would look at. */
const seen = ['temperature', 'humidity', 'power', 'energy', 'carbon_dioxide', 'pm25', 'illuminance', 'door', 'window', 'motion', 'garage_door', 'moisture', 'smoke', 'occupancy', 'presence'];
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/* eslint-disable @typescript-eslint/no-explicit-any */
export function readThings(states: any, rooms: any): Thing[] {
  const at = new Map<string, string>((Array.isArray(rooms) ? rooms : []).filter((x: any) => Array.isArray(x) && x.length === 2).map(([id, name]: any) => [String(id), String(name)]));
  return (Array.isArray(states) ? states : []).flatMap((s: any): Thing[] => {
    const id = String(s?.entity_id ?? ''), kind = kinds[id.split('.')[0]], a = s?.attributes ?? {}, state = String(s?.state ?? '');
    if (!kind || !thingId.test(id) || (kind === 'sensor' && !seen.includes(a.device_class))) return [];
    const bright = num(a.brightness), open = num(a.current_position);
    return [{
      id, kind, name: String(a.friendly_name ?? id.split('.')[1].replaceAll('_', ' ')).slice(0, 80), room: at.get(id) ?? '', away: state === 'unavailable', state,
      on: kind === 'cover' ? state === 'open' || state === 'opening' : kind === 'lock' ? state === 'unlocked' || state === 'open' : kind === 'alarm' ? state.startsWith('armed') : kind === 'climate' ? !['off', 'unavailable', 'unknown'].includes(state) : ['on', 'playing', 'cleaning'].includes(state),
      level: kind === 'light' ? ((a.supported_color_modes ?? []).some((m: string) => m !== 'onoff') || bright !== null ? Math.round((bright ?? 0) / 2.55) : null) : kind === 'cover' ? open : null,
      temp: num(a.current_temperature), target: num(a.temperature), least: num(a.min_temp) ?? 7, most: num(a.max_temp) ?? 35, step: num(a.target_temp_step) ?? 0.5,
      unit: String(a.unit_of_measurement ?? ''), guarded: kind === 'lock' || kind === 'alarm' || (kind === 'cover' && ['garage', 'door', 'gate'].includes(a.device_class)),
    }];
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Everything a panel may ask of a house, with what goes with it. Anything else is refused where the key is kept (HouseLink.java says the same). */
const services = /^(light|switch|input_boolean|fan)\.turn_(on|off)$|^climate\.(turn_on|turn_off|set_temperature)$|^cover\.(open|close|stop)_cover$|^lock\.(lock|unlock)$|^alarm_control_panel\.alarm_(arm_home|arm_away|disarm)$|^(scene|script)\.turn_on$|^media_player\.media_play_pause$|^vacuum\.(start|return_to_base)$/;
export interface Do { service: string; id: string; brightness?: number; temperature?: number; code?: string }
/** The body Home Assistant gets, or null when it may not be asked. */
export function houseCall(v: unknown): { path: string; body: Record<string, unknown> } | null {
  const d = v as Do;
  if (typeof d?.service !== 'string' || !services.test(d.service) || typeof d.id !== 'string' || !thingId.test(d.id) || d.id.split('.')[0] !== d.service.split('.')[0]) return null;
  const body: Record<string, unknown> = { entity_id: d.id };
  if (d.brightness !== undefined) { if (d.service !== 'light.turn_on' || !Number.isInteger(d.brightness) || d.brightness < 1 || d.brightness > 100) return null; body.brightness_pct = d.brightness; }
  if (d.service === 'climate.set_temperature') { if (typeof d.temperature !== 'number' || !(d.temperature >= -50 && d.temperature <= 120)) return null; body.temperature = d.temperature; }
  if (d.code !== undefined) { if (!/^(alarm|lock)/.test(d.service) || typeof d.code !== 'string' || !/^\w{1,12}$/.test(d.code)) return null; body.code = d.code; }
  return { path: d.service.replace('.', '/'), body };
}
/** Which room each one is in; only someone who manages the house may ask. */
export const roomsTemplate = '{% set ns = namespace(r=[]) %}{% for s in states %}{% set a = area_name(s.entity_id) %}{% if a %}{% set ns.r = ns.r + [[s.entity_id, a]] %}{% endif %}{% endfor %}{{ ns.r | to_json }}';

/** The address as it is kept: no path, no user. '' when it is not one. */
export function houseUrl(text: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `http://${text.trim()}`);
    if (u.username || u.password || !u.hostname) return '';
    return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : u.protocol === 'http:' && !/:80(\/|$)/.test(text) ? ':8123' : ''}`;
  } catch { return ''; }
}
export const goodToken = (v: unknown): v is string => typeof v === 'string' && /^[\w.-]{20,1000}$/.test(v);

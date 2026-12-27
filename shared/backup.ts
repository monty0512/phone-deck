import { fullAlerts } from './alerts.ts';
import { finePages, type Page } from './layout.ts';
import type { Parcel } from './packages.ts';
import { isPicture } from './pictures.ts';
import type { Profile } from './profiles.ts';
import { groupsOf, mapGroups, systems, withGroups } from './systems.ts';
import type { AdminState, Control, Design, Settings } from './types.ts';

/** Everything someone set up, in one file. Without passwords, the keys that join phones and PC, or private calendar addresses. */
export interface Backup {
  app: 'phone-deck'; version: 1; at: number; from: string;
  settings: Partial<Settings>; pages: Page[]; control: Control; profiles: Profile[]; parcels: Parcel[];
  /** Devices with a design of their own, put back only on those still paired; from a phone, the systems and PCs that have one. */
  designs: { id: string; name: string; pages: Page[] | null; theme: string }[];
  /** Pages kept to add them again; not in the older ones. */
  kept?: Page[];
  /** The pictures its themes and its games use, by name. */
  pictures?: Record<string, string>;
}
/** The backup that keeps itself: whether it is on, when it was last written, and whether it could not be. */
export interface BackupState { on: boolean; at: number; failed: boolean }
type State = Pick<AdminState, 'settings' | 'pages' | 'control'> & { devices: Pick<AdminState['devices'][number], 'id' | 'name' | 'pages' | 'theme'>[] } & Partial<Pick<AdminState, 'system' | 'phone' | 'designs' | 'kept'>>;

/** The buttons without their secrets: the OBS password and the authorization of webhooks. */
function withoutSecrets(c: Control): Control {
  return {
    ...mapGroups(c, (groups) => groups.map((g) => ({ ...g, buttons: g.buttons.map((b) => ({ ...b, steps: b.steps.map((s) => (s.type === 'webhook' ? { ...s, auth: '' } : s)) })) }))),
    obs: { ...c.obs, password: '' },
  };
}

export function makeBackup(s: State, profiles: Profile[], parcels: Parcel[], from: string, at: number, pictures: Record<string, string> = {}): Backup {
  return {
    app: 'phone-deck', version: 1, at, from, settings: s.settings, pages: s.pages, control: withoutSecrets(s.control), profiles, parcels,
    designs: s.designs ? s.designs.filter((d) => d.pages).map((d) => ({ id: d.id, name: d.name, pages: d.pages, theme: '' }))
      : s.devices.filter((d) => d.pages || d.theme).map((d) => ({ id: d.id, name: d.name, pages: d.pages, theme: d.theme })),
    ...(s.kept?.length && { kept: s.kept }),
    ...(Object.keys(pictures).length && { pictures }),
  };
}

/** The file's content if it is a backup this version understands; the server checks every part again when it is put back. */
export function readBackup(text: string): Backup | null {
  let v: any;
  try { v = JSON.parse(text); } catch { return null; }
  const list = (x: unknown) => Array.isArray(x) && x.every((y) => typeof y === 'object' && y !== null);
  if (typeof v !== 'object' || v === null || v.app !== 'phone-deck' || v.version !== 1 || !Number.isFinite(v.at)) return null;
  if (typeof v.settings !== 'object' || v.settings === null || !list(v.pages) || !v.pages.length || !list(v.control?.groups) || typeof v.control.obs !== 'object' || v.control.obs === null) return null;
  for (const groups of [v.control.groups, v.control.mac ?? [], v.control.linux ?? []]) if (!list(groups) || !groups.every((g: any) => list(g.buttons) && g.buttons.every((b: any) => list(b.steps)))) return null;
  if (!list(v.profiles) || !list(v.parcels) || !list(v.designs) || !list(v.kept ?? [])) return null;
  if (v.pictures !== undefined && (typeof v.pictures !== 'object' || v.pictures === null || !Object.values(v.pictures).every(isPicture))) return null;
  // One made before the fine grid comes back with the sizes it had.
  try { return { ...v, pages: finePages(v.pages), designs: v.designs.map((d: Backup['designs'][number]) => ({ ...d, pages: d.pages && finePages(d.pages) })), from: String(v.from ?? '') }; } catch { return null; }
}

export type Change = [method: string, path: string, body: unknown];

/** On a phone: the designs of the backup, and none of those it did not have. */
const restoreDesigns = (b: Backup, now: Design[]): Change[] => {
  const put = b.designs.filter((d) => d.pages && /^(windows|mac|linux|pc-[0-9a-f]{12})$/.test(d.id));
  const path = (id: string, name: string) => `/api/admin/pages?device=${encodeURIComponent(id)}${id.startsWith('pc-') ? `&name=${encodeURIComponent(name)}` : ''}`;
  // A PC shows only its own design: without one in the backup it gets the one it would have shown.
  const shown = (d: Design) => (d.id.startsWith('pc-') ? put.find((x) => x.id === d.system)?.pages ?? b.pages : null);
  return [...put.map((d): Change => ['PUT', path(d.id, d.name), d.pages]), ...now.filter((d) => d.pages && !put.some((x) => x.id === d.id)).map((d): Change => ['PUT', path(d.id, d.id.startsWith('pc-') ? d.name : ''), shown(d)])];
};

/** What to send to leave everything as the backup says. Secrets that are still on this Phone Deck stay. */
export function restoreSteps(b: Backup, now: State): Change[] {
  // Made before every system had its own list: on an installed Phone Deck, those buttons were this PC's.
  if (now.system && !now.phone && !b.control.mac && !b.control.linux) b = { ...b, control: withGroups(b.control, now.system, b.control.groups) };
  const auth = new Map(systems.flatMap((s) => groupsOf(now.control, s) ?? []).flatMap((g) => g.buttons.flatMap((x) => x.steps.flatMap((s, i) => (s.type === 'webhook' ? [[`${x.id}:${i}:${s.url}`, s.auth] as const] : [])))));
  const control: Control = {
    ...mapGroups(b.control, (groups) => groups.map((g) => ({ ...g, buttons: g.buttons.map((x) => ({ ...x, steps: x.steps.map((s, i) => (s.type === 'webhook' && !s.auth ? { ...s, auth: auth.get(`${x.id}:${i}:${s.url}`) ?? '' } : s)) })) }))),
    obs: { ...b.control.obs, password: b.control.obs.password || now.control.obs.password },
  };
  // A newer Phone Deck may have saved settings this one does not have.
  const settings = Object.fromEntries(Object.entries(b.settings).filter(([k]) => k in now.settings).map(([k, v]) => [k, k === 'alerts' ? fullAlerts(v) : v]));
  return [
    // The same picture gets the same name, so its themes and its games find it.
    ...Object.values(b.pictures ?? {}).map((data): Change => ['POST', '/api/pictures', { data }]),
    ['PATCH', '/api/admin/settings', settings], ['PUT', '/api/admin/control', control], ['PUT', '/api/admin/pages', b.pages],
    ['POST', '/api/profiles', { list: b.profiles }], ['PUT', '/api/parcels', b.parcels],
    ...(b.kept ? [['PUT', '/api/admin/kept', finePages(b.kept)] as Change] : []),
    ...(now.designs ? restoreDesigns(b, now.designs) : []),
    ...b.designs.filter((d) => now.devices.some((x) => x.id === d.id)).flatMap((d): Change[] => [
      ['PUT', `/api/admin/pages?device=${encodeURIComponent(d.id)}`, d.pages], ['PATCH', `/api/admin/devices/${encodeURIComponent(d.id)}`, { theme: d.theme }]]),
  ];
}

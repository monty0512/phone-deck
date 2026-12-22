import type { AiState, CalendarEvent, Settings, Snapshot } from './types.ts';

/** Warnings about the PC. Each panel works them out from the readings it gets, so they are the same however the PC is connected. */
export const pcAlerts = ['gpuTemp', 'cpuTemp', 'mem', 'disk', 'net', 'download', 'meeting'] as const;
/** Claude's own: these come from what the AI widgets already know. */
export const aiAlerts = ['aiDone', 'aiAsk', 'aiLimit', 'aiReset'] as const;
export const alertKinds = [...pcAlerts, ...aiAlerts] as const;
export type AlertKind = (typeof alertKinds)[number];
/** `limit`: °C, %, free GB or minutes; 0 where there is nothing to set. With the three ways off, the alert is off. */
export interface AlertRule { limit: number; banner: boolean; vibrate: boolean; sound: boolean }
export type Alerts = Record<AlertKind, AlertRule>;
export const alertWays = ['banner', 'vibrate', 'sound'] as const;
/** What a limit can be, and the usual one. */
export const alertLimits: Record<AlertKind, { min: number; max: number } | null> = {
  gpuTemp: { min: 50, max: 110 }, cpuTemp: { min: 50, max: 110 }, mem: { min: 50, max: 99 }, disk: { min: 1, max: 500 }, net: null, download: null, meeting: { min: 1, max: 60 },
  aiDone: null, aiAsk: null, aiLimit: { min: 50, max: 99 }, aiReset: null,
};
const rule = (limit: number, vibrate = false, sound = false): AlertRule => ({ limit, banner: true, vibrate, sound });
export const defaultAlerts = (): Alerts => ({
  gpuTemp: rule(83, true), cpuTemp: rule(90, true), mem: rule(90), disk: rule(20), net: rule(0, true, true), download: rule(0, true), meeting: rule(5, true),
  aiDone: rule(0, true), aiAsk: rule(0, true, true), aiLimit: rule(80), aiReset: rule(0),
});
/** Alerts saved before some kinds existed get the usual ones for those. */
export const fullAlerts = (v: unknown): Alerts => ({ ...defaultAlerts(), ...(typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {}) });

export function isAlerts(v: unknown): v is Alerts {
  if (typeof v !== 'object' || v === null || Object.keys(v).length !== alertKinds.length) return false;
  return alertKinds.every((k) => {
    const r = (v as Alerts)[k], range = alertLimits[k];
    return typeof r === 'object' && r !== null && Object.keys(r).length === 4 && alertWays.every((w) => typeof r[w] === 'boolean')
      && Number.isInteger(r.limit) && (range ? r.limit >= range.min && r.limit <= range.max : r.limit === 0);
  });
}
export const alertOn = (r: AlertRule) => r.banner || r.vibrate || r.sound;

/** What the PC has to look at for these alerts: nothing is watched for one that is off. */
export function watchNeeds(s: Settings): { net: boolean; downloads: boolean } {
  const a = fullAlerts(s.alerts);
  return { net: alertOn(a.net), downloads: alertOn(a.download) };
}

/** `key` is the same while the same thing goes on. `text` depends on the kind: the drive or the file. `ends`: goes away by itself then. */
export interface Alert { key: string; kind: AlertKind; since: number; value: number; limit: number; text: string; back?: boolean; ends?: number; /** The session it is about. */ ref?: string; /** What Claude waits for, when it is not a permission. */ ask?: 'question' | 'plan'; /** The meeting it can join. */ join?: string }

/** Too hot or too full for this long before saying so: a moment's peak is nothing. */
const holdMs = 60_000;
/** How far back it has to go to be over, so a value on the edge does not come and go. */
const slack: Partial<Record<AlertKind, number>> = { gpuTemp: 3, cpuTemp: 3, mem: 3 };
const GB = 1024 ** 3;
const passing = 20_000;

/** Follows the readings and says what is wrong now. Times are the PC's own (Snapshot.t). The Android app does the same outside the panel (AlertWatch.java): change them together. */
export class AlertWatch {
  private readonly above = new Map<string, number>();
  private readonly on = new Map<string, Alert>();
  private online: boolean | null = null;
  private readonly files = new Set<string>();
  private first = true;
  private readonly states = new Map<string, string>();
  private readonly used = new Map<string, number>();
  private readonly joined = new Set<string>();
  private last = 0;

  /** Every alert that is on, newest first, and those that began with this reading. */
  read(s: Snapshot, rules: Alerts, ai: AiState | null = null, events: CalendarEvent[] = []): { all: Alert[]; fresh: Alert[] } {
    const now = s.t, fresh: Alert[] = [];
    // After a pause (the phone slept) nothing is known of the time in between.
    if (now - this.last > 15_000) this.above.clear();
    this.last = now;
    const start = (a: Alert) => { this.on.set(a.key, a); fresh.push(a); };

    const level = (key: string, kind: AlertKind, value: number | null | undefined, bad: (v: number) => boolean, over: (v: number) => boolean, hold: number, text = '') => {
      const r = rules[kind], was = this.on.get(key);
      if (value === null || value === undefined || !alertOn(r) || (was ? over(value) : !bad(value))) { this.above.delete(key); this.on.delete(key); return; }
      if (was) { this.on.set(key, { ...was, value, limit: r.limit }); return; }
      const since = this.above.get(key) ?? now;
      this.above.set(key, since);
      if (now - since >= hold) start({ key, kind, since, value, limit: r.limit, text });
    };
    const high = (kind: 'gpuTemp' | 'cpuTemp' | 'mem', value: number | null | undefined) =>
      level(kind, kind, value, (v) => v >= rules[kind].limit, (v) => v < rules[kind].limit - slack[kind]!, holdMs);
    high('gpuTemp', s.gpu?.temp);
    high('cpuTemp', s.cpu.temp);
    high('mem', s.mem.total ? (100 * s.mem.used) / s.mem.total : null);
    const drives = new Set(s.disks.map((d) => `disk:${d.name}`));
    for (const d of s.disks) {
      // A drive smaller than the limit (a recovery one, a USB stick) would always be "almost full".
      const free = d.total > rules.disk.limit * GB ? (d.total - d.used) / GB : null;
      level(`disk:${d.name}`, 'disk', free, (v) => v < rules.disk.limit, (v) => v > rules.disk.limit + 1, 0, d.name);
    }
    for (const key of [...this.on.keys()]) if (key.startsWith('disk:') && !drives.has(key)) this.on.delete(key);

    const net = alertOn(rules.net) ? s.watch?.online ?? null : null;
    if (net === null) { this.online = null; this.on.delete('net'); }
    else if (net !== this.online) {
      const before = this.online;
      this.online = net;
      if (before !== null) start({ key: 'net', kind: 'net', since: now, value: 0, limit: 0, text: '', back: net, ...(net ? { ends: now + passing } : {}) });
    }

    for (const f of s.watch?.files ?? []) {
      const key = `file:${f.at}:${f.name}`;
      if (this.files.has(key)) continue;
      this.files.add(key);
      // What had finished before this panel opened is not news.
      if (!this.first && alertOn(rules.download)) start({ key, kind: 'download', since: now, value: f.size, limit: 0, text: f.name, ends: now + passing });
    }
    if (this.files.size > 200) for (const key of [...this.files].slice(0, 100)) this.files.delete(key);
    this.first = false;

    // From some minutes before until it has begun; not once in a call, which is most likely that one, nor after it.
    const soon = new Set<string>();
    if (alertOn(rules.meeting)) for (const e of events) {
      if (e.start - now > rules.meeting.limit * 60_000) break;
      if (e.allDay || now >= e.start + 2 * 60_000 || now >= e.end) continue;
      const key = `meet:${e.id}:${e.start}`, value = Math.max(0, Math.ceil((e.start - now) / 60_000)), was = this.on.get(key);
      if (s.call) this.joined.add(key);
      if (this.joined.has(key)) continue;
      soon.add(key);
      if (was) this.on.set(key, { ...was, value });
      else start({ key, kind: 'meeting', since: now, value, limit: rules.meeting.limit, text: e.title, ...(e.join && { join: e.id }) });
    }
    for (const key of [...this.on.keys()]) if (key.startsWith('meet:') && !soon.has(key)) this.on.delete(key);

    if (ai) this.readAi(ai, rules, now, start);
    for (const [key, a] of this.on) if (a.ends && now >= a.ends) this.on.delete(key);
    return { all: [...this.on.values()].sort((a, b) => b.since - a.since), fresh };
  }

  private readAi(ai: AiState, rules: Alerts, now: number, start: (a: Alert) => void) {
    // Asking: once per question, until someone answers it here or on the computer.
    const asking = new Set<string>();
    if (alertOn(rules.aiAsk)) {
      const told = new Set<string>();
      const ask = (key: string, text: string, ref?: string, what?: Alert['ask']) => { asking.add(key); if (!this.on.has(key)) start({ key, kind: 'aiAsk', since: now, value: 0, limit: 0, text, ref, ...(what && { ask: what }) }); };
      for (const p of ai.permissions) { ask(`ask:${p.id}`, p.project, p.session, p.questions ? 'question' : p.plan !== undefined ? 'plan' : undefined); if (p.session) told.add(p.session); }
      for (const x of ai.sessions) if (x.state === 'waiting' && !told.has(x.id)) ask(`wait:${x.id}:${x.since}`, x.project, x.id);
    }
    for (const key of [...this.on.keys()]) if (/^(ask|wait):/.test(key) && !asking.has(key)) this.on.delete(key);

    for (const x of ai.sessions) {
      const was = this.states.get(x.id);
      this.states.set(x.id, x.state);
      // One that was already over when this panel opened is not news.
      if (x.state === 'done' && was && was !== 'done' && alertOn(rules.aiDone)) start({ key: `done:${x.id}`, kind: 'aiDone', since: now, value: 0, limit: 0, text: x.project, ref: x.id, ends: now + 60_000 });
      if (x.state !== 'done') this.on.delete(`done:${x.id}`);
    }
    const here = new Set(ai.sessions.map((x) => x.id));
    for (const id of [...this.states.keys()]) if (!here.has(id)) this.states.delete(id);

    if (ai.on.claude && !ai.claude) return;
    const quotas = ai.claude?.quotas ?? [], limits = new Set(quotas.map((q) => `limit:${q.label}`));
    for (const q of quotas) {
      const key = `limit:${q.label}`, was = this.used.get(q.label);
      this.used.set(q.label, q.percent);
      if (alertOn(rules.aiLimit) && q.percent >= rules.aiLimit.limit) {
        const on = this.on.get(key);
        if (on) this.on.set(key, { ...on, value: q.percent, limit: rules.aiLimit.limit });
        else start({ key, kind: 'aiLimit', since: now, value: q.percent, limit: rules.aiLimit.limit, text: q.label });
      } else this.on.delete(key);
      // Only worth saying when a good part of it had been used.
      if (was !== undefined && was >= 50 && q.percent < was - 20 && alertOn(rules.aiReset)) start({ key: `reset:${q.label}`, kind: 'aiReset', since: now, value: q.percent, limit: 0, text: q.label, back: true, ends: now + 5 * 60_000 });
    }
    for (const key of [...this.on.keys()]) if (key.startsWith('limit:') && !limits.has(key)) this.on.delete(key);
  }
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { safeName, type ClipItem, type Clipboard, type Files, type Note, type Timer, type TimerAction } from '../shared/desk.ts';
import type { Desktop } from './desktop.ts';

/** Turns the PC off, suspends or locks it at a set time, or once the music has stopped. */
export class ShutdownTimer {
  state: Timer | null = null;
  private quiet = 0;
  private tick: NodeJS.Timeout | null = null;
  private readonly run: (a: TimerAction) => Promise<boolean>;
  private readonly playing: () => Promise<boolean | null>;
  private readonly changed: () => void;
  constructor(run: (a: TimerAction) => Promise<boolean>, playing: () => Promise<boolean | null>, changed: () => void) {
    this.run = run; this.playing = playing; this.changed = changed;
  }

  set(action: TimerAction, minutes: number | null, afterMedia: boolean): Timer {
    const now = Date.now();
    this.state = { action, at: minutes === null ? null : now + minutes * 60_000, afterMedia, started: now };
    this.quiet = 0;
    this.watch();
    this.changed();
    return this.state;
  }

  cancel(): void {
    this.state = null;
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
    this.changed();
  }

  private watch(): void {
    if (this.tick) clearInterval(this.tick);
    this.tick = setInterval(() => void this.check(), 5000);
  }

  private async check(): Promise<void> {
    const s = this.state;
    if (!s) return;
    let due = s.at !== null && Date.now() >= s.at;
    if (!due && s.afterMedia) {
      // The music has to stay stopped for half a minute: a pause between songs is not the end.
      const playing = await this.playing().catch(() => null);
      this.quiet = playing === false ? this.quiet + 5 : 0;
      due = this.quiet >= 30;
    }
    if (!due || this.state !== s) return;
    this.cancel();
    await this.run(s.action).catch(() => false);
  }

  stop(): void { if (this.tick) clearInterval(this.tick); this.tick = null; }
}

/**
 * What was copied on the PC lately, read only while a panel asks for it, and what the phones sent.
 * Kept in memory only: nothing is written to disk.
 */
export class ClipBook {
  private items: ClipItem[] = [];
  private seq = -1;
  private next = 1;
  private hidden = false;
  private readAt = 0;
  private readonly desktop: Desktop;
  constructor(desktop: Desktop) { this.desktop = desktop; }

  private add(text: string, from: ClipItem['from']) {
    this.items = [{ id: this.next++, text, time: Date.now(), from }, ...this.items.filter((i) => i.text !== text)].slice(0, 8);
  }

  async read(): Promise<Clipboard> {
    if (this.desktop.clipRead && Date.now() - this.readAt > 1000) {
      this.readAt = Date.now();
      const r = await this.desktop.clipRead().catch(() => null);
      if (r && r.seq !== this.seq) {
        this.seq = r.seq;
        this.hidden = !!r.hidden;
        if (!r.hidden && r.text && r.text.trim()) this.add(r.text, this.items.some((i) => i.from === 'phone' && i.text === r.text) ? 'phone' : 'pc');
      }
    }
    return { items: this.items, hidden: this.hidden };
  }

  async write(text: string): Promise<boolean> {
    if (!this.desktop.clipWrite) return false;
    const ok = await this.desktop.clipWrite(text);
    if (ok) this.add(text, 'phone');
    return ok;
  }

  forget(): void { this.items = []; }
}

/** Files from the phones go to Downloads\Phone Deck; files in its "send to phone" folder can be taken by a phone. */
export class FileBox {
  readonly inbox = path.join(os.homedir(), 'Downloads', 'Phone Deck');
  private readonly lang: () => string;
  constructor(lang: () => string) { this.lang = lang; }

  get outbox(): string {
    // Named once, in the language Phone Deck had when it was first made.
    for (const name of ['Enviar al teléfono', 'Send to phone']) if (fs.existsSync(path.join(this.inbox, name))) return path.join(this.inbox, name);
    return path.join(this.inbox, this.lang() === 'es' ? 'Enviar al teléfono' : 'Send to phone');
  }

  list(): Files {
    fs.mkdirSync(this.outbox, { recursive: true });
    const outbox = fs.readdirSync(this.outbox, { withFileTypes: true }).filter((e) => e.isFile()).flatMap((e) => {
      try { const st = fs.statSync(path.join(this.outbox, e.name)); return [{ name: e.name, size: st.size, time: st.mtimeMs }]; } catch { return []; }
    }).sort((a, b) => b.time - a.time).slice(0, 50);
    return { outbox, folder: this.outbox };
  }

  /** The file in the outbox with exactly this name, or null. */
  find(name: string): string | null {
    const file = path.join(this.outbox, path.basename(name));
    return path.basename(name) === name && fs.existsSync(file) && fs.statSync(file).isFile() ? file : null;
  }

  /**
   * One piece of a file from a phone. Pieces come in order, each at most a few MB, so a phone
   * connected by command (which passes everything through its own small server) sends files the same way.
   * Returns the file's final name once the last piece is in, '' before that, or throws.
   */
  part(id: string, name: string, at: number, last: boolean, data: Buffer): string {
    if (!/^[\w-]{8,64}$/.test(id) || !Number.isSafeInteger(at) || at < 0) throw new Error('bad-part');
    fs.mkdirSync(this.inbox, { recursive: true });
    const temp = path.join(this.inbox, `.${id}.part`);
    const have = fs.existsSync(temp) ? fs.statSync(temp).size : 0;
    if (at !== have || have + data.length > 4 * 1024 ** 3) { fs.rmSync(temp, { force: true }); throw new Error('bad-part'); }
    fs.appendFileSync(temp, data);
    if (!last) return '';
    const clean = safeName(name), ext = path.extname(clean), stem = clean.slice(0, clean.length - ext.length);
    let file = path.join(this.inbox, clean);
    for (let i = 1; fs.existsSync(file); i++) file = path.join(this.inbox, `${stem} (${i})${ext}`);
    fs.renameSync(temp, file);
    return path.basename(file);
  }
}

export const readNotes = (v: unknown): Note[] => Array.isArray(v)
  ? v.filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string' && typeof n.done === 'boolean' && Number.isFinite(n.at))
    .slice(0, 300).map((n) => ({ id: n.id.slice(0, 40), text: n.text.slice(0, 500), done: n.done, at: n.at, ...(typeof n.from === 'string' && n.from && { from: n.from.slice(0, 120) }) }))
  : [];

/** What a panel asks to do with the notes. Returns the new list, or null when the request makes no sense. */
export function changeNotes(notes: Note[], op: any, newId: () => string): Note[] | null {
  switch (op?.op) {
    case 'add': {
      const text = typeof op.text === 'string' ? op.text.trim().slice(0, 500) : '';
      if (!text || notes.length >= 300) return null;
      const from = typeof op.from === 'string' ? op.from.trim().slice(0, 120) : '';
      return [{ id: newId(), text, done: false, at: Date.now(), ...(from && { from }) }, ...notes];
    }
    case 'toggle': return notes.some((n) => n.id === op.id) ? notes.map((n) => (n.id === op.id ? { ...n, done: !n.done, at: Date.now() } : n)) : null;
    case 'edit': {
      const text = typeof op.text === 'string' ? op.text.trim().slice(0, 500) : '';
      return text && notes.some((n) => n.id === op.id) ? notes.map((n) => (n.id === op.id ? { ...n, text } : n)) : null;
    }
    case 'remove': return notes.filter((n) => n.id !== op.id);
    case 'clear': return notes.filter((n) => !n.done);
  }
  return null;
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeBackup } from '../shared/backup.ts';
import type { BackupState } from '../shared/backup.ts';
import type { Store } from './config.ts';
import type { Pictures } from './pictures.ts';
import { picturesOf } from '../shared/pictures.ts';

const NAME = 'Phone Deck (auto).json';
const content = (text: string) => { try { return JSON.stringify({ ...JSON.parse(text), at: 0 }); } catch { return ''; } };

/** One file in Downloads with everything someone set up, replaced a moment after each change. Off until someone turns it on. */
export class AutoBackup {
  private wait: NodeJS.Timeout | undefined;
  private failed = false;
  private readonly store: Store;
  private readonly folder: string;
  private readonly delay: number;
  private readonly pictures: Pictures | undefined;

  constructor(store: Store, folder = process.env.DESKPILOT_DOWNLOADS ?? path.join(os.homedir(), 'Downloads'), delay = 3000, pictures?: Pictures) {
    this.pictures = pictures; this.store = store; this.folder = folder; this.delay = delay;
    store.onsave = () => this.soon();
    this.soon();
  }

  private get file() { return path.join(this.folder, NAME); }

  get state(): BackupState {
    let at = 0;
    try { at = Math.round(fs.statSync(this.file).mtimeMs); } catch { /* none yet */ }
    return { on: this.store.config.autoBackup, at, failed: this.failed };
  }

  set(on: boolean): void {
    this.store.config.autoBackup = on;
    this.store.save();
    if (on) this.write();
  }

  soon(): void {
    if (!this.store.config.autoBackup || this.wait) return;
    this.wait = setTimeout(() => this.write(), this.delay);
    this.wait.unref();
  }

  write(): void {
    clearTimeout(this.wait);
    this.wait = undefined;
    const c = this.store.config;
    if (!c.autoBackup) return;
    try {
      const text = JSON.stringify(makeBackup(c, c.profiles.list, c.parcels, '', Date.now(), Object.fromEntries(picturesOf(c.settings.themes).flatMap((id) => { const data = this.pictures?.get(id); return data ? [[id, data]] : []; }))), null, 1);
      let before = '';
      try { before = fs.readFileSync(this.file, 'utf8'); } catch { /* none yet */ }
      if (content(before) !== content(text)) {
        fs.mkdirSync(this.folder, { recursive: true });
        // The one there was stays whole until the new one is.
        fs.writeFileSync(this.file + '.tmp', text, { mode: 0o600 });
        fs.renameSync(this.file + '.tmp', this.file);
      }
      this.failed = false;
    } catch { this.failed = true; }
  }

  /** What was still waiting is written before Phone Deck closes. */
  stop(): void { if (this.wait) this.write(); }
}

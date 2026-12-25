import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isPicture, pictureId } from '../shared/pictures.ts';

/** The pictures behind themes, one file each, named by what is in it. The design only carries the name, so it stays small. Link.java keeps them the same way. */
export class Pictures {
  private readonly dir: string;
  constructor(home: string) { this.dir = path.join(home, 'pictures'); }

  get(id: string): string | null {
    if (!pictureId.test(id)) return null;
    try { return `data:image/jpeg;base64,${fs.readFileSync(path.join(this.dir, id)).toString('base64')}`; } catch { return null; }
  }
  /** Its name, or null if it is not a picture. */
  put(data: unknown): string | null {
    if (!isPicture(data)) return null;
    const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    const id = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 32), file = path.join(this.dir, id);
    if (!fs.existsSync(file)) { fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(file + '.part', bytes, { mode: 0o600 }); fs.renameSync(file + '.part', file); }
    return id;
  }
  /** Those no theme has used for a day go: `all` is everything that is kept, as text. */
  tidy(all: string): void {
    let names: string[] = [];
    try { names = fs.readdirSync(this.dir); } catch { return; }
    for (const n of names) {
      const file = path.join(this.dir, n);
      try { if (!all.includes(n) && Date.now() - fs.statSync(file).mtimeMs > 86_400_000) fs.unlinkSync(file); } catch { /* next time */ }
    }
  }
}

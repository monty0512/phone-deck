import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Button, Group } from '../shared/types.ts';

/** The app whose icon a button shows, when its icon is 'app'. */
export const iconTarget = (b: Button): string | null => {
  if (b.icon !== 'app') return null;
  const step = b.steps.find((s) => s.type === 'app');
  return step?.type === 'app' && step.target ? step.target : null;
};

/** Icons of the apps that buttons open, kept on disk so they are there at the next start. */
export class AppIcons {
  private readonly dir: string;
  private readonly read: (target: string) => Promise<Buffer | null>;
  private readonly known = new Map<string, { name: string; data: Buffer }>();

  constructor(dir: string, read: (target: string) => Promise<Buffer | null>) {
    this.dir = path.join(dir, 'icons');
    this.read = read;
  }

  private file(target: string) { return path.join(this.dir, `${createHash('sha1').update(`256:${target}`).digest('hex').slice(0, 20)}.png`); }

  get(target: string | null) { return target ? this.known.get(target) ?? null : null; }

  /** Gets the icons that are missing, or all of them again when `fresh`. True if any changed. */
  async load(groups: Group[], fresh: boolean): Promise<boolean> {
    let changed = false;
    const targets = new Set(groups.flatMap((g) => g.buttons.map(iconTarget)).filter((t): t is string => t !== null));
    for (const target of targets) {
      if (this.known.has(target) && !fresh) continue;
      const file = this.file(target);
      let data: Buffer | null = null;
      if (!fresh) try { data = fs.readFileSync(file); } catch { /* not kept yet */ }
      if (!data) {
        data = await this.read(target);
        if (data) { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(file, data); }
      }
      if (!data) continue;
      const name = createHash('sha1').update(data).digest('hex').slice(0, 12);
      if (this.known.get(target)?.name !== name) { this.known.set(target, { name, data }); changed = true; }
    }
    return changed;
  }
}

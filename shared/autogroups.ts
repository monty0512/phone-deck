import { AutoPager } from './autopages.ts';
import type { PanelGroup } from './types.ts';

/** The group that goes with the program in front, or null. */
export function wantedGroup(groups: PanelGroup[], front: string): string | null {
  const app = front.toLowerCase();
  return app ? (groups.find((g) => g.apps?.some((a) => a.toLowerCase() === app))?.id ?? null) : null;
}

/**
 * Which group a widget changes to by itself, with the same manners as the pages: the app's group when it comes up,
 * the one from before when it goes, and whatever someone tapped in between is left alone until the app changes.
 */
export class AutoGroup {
  private readonly pager = new AutoPager();
  next(groups: PanelGroup[], front: string, current: string): string | null {
    return this.pager.next(wantedGroup(groups, front), current, (id) => groups.some((g) => g.id === id));
  }
}

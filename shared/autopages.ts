/** Pages that open by themselves: one for any game, or one for each app in front. */
export const anyGame = '*game';
/** `app` is `anyGame` or the program's name as `Watched.front` gives it; `name` is only for showing. */
export interface AutoRule { app: string; name: string; page: string }
export interface AutoPages { on: boolean; rules: AutoRule[] }
export const defaultAutoPages = (): AutoPages => ({ on: false, rules: [] });
export const maxAutoRules = 20;

const str = (v: unknown, max: number, min = 1) => typeof v === 'string' && v.length >= min && v.length <= max;
export function isAutoPages(v: unknown): v is AutoPages {
  const a = v as AutoPages;
  return typeof a === 'object' && a !== null && Object.keys(a).length === 2 && typeof a.on === 'boolean' && Array.isArray(a.rules) && a.rules.length <= maxAutoRules
    && a.rules.every((r) => typeof r === 'object' && r !== null && Object.keys(r).length === 3 && str(r.app, 300) && str(r.name, 200, 0) && str(r.page, 60))
    && new Set(a.rules.map((r) => r.app)).size === a.rules.length;
}

/** The page the rules ask for now. An app of its own in front goes before "any game". */
export function wantedPage(a: AutoPages, front: string, playing: boolean): string | null {
  if (!a.on) return null;
  const own = front ? a.rules.find((r) => r.app.toLowerCase() === front.toLowerCase()) : undefined;
  return (own ?? (playing ? a.rules.find((r) => r.app === anyGame) : undefined))?.page ?? null;
}

/**
 * Decides when to change page. It goes to the page when its app comes up and back to the previous one when it goes;
 * if someone changed page by hand in between, it leaves them where they are.
 */
export class AutoPager {
  private seen: string | null = null;
  private times = 0;
  private active: string | null = null;
  private before: string | null = null;

  /** Called with every reading. The page to go to, or null to stay. */
  next(wanted: string | null, current: string, exists: (page: string) => boolean): string | null {
    if (wanted && !exists(wanted)) wanted = null;
    // Two readings in a row: passing over a window with Alt+Tab changes nothing.
    if (wanted !== this.seen) { this.seen = wanted; this.times = 1; return null; }
    if (++this.times < 2 || wanted === this.active) return null;
    const moved = this.active !== null && current !== this.active;
    if (wanted) {
      if (this.active === null || moved) this.before = current;
      this.active = wanted;
      return wanted === current ? null : wanted;
    }
    const back = this.before;
    this.active = this.before = null;
    return !moved && back && back !== current && exists(back) ? back : null;
  }
}

import { checkEvery, latestOf, newer, newsOf, releaseApi, releasesUrl, saidVersion } from '../../shared/update.ts';
import { native } from './dictation.ts';
import { fetchJson } from './net.ts';

type Kept = { at: number; latest: string; hidden: string; es?: string[]; en?: string[] };
type AppState = { own: boolean; version: string; at: number };

/**
 * Which is the last Phone Deck there is. When this page is the app's own, the app itself looks, downloads and installs;
 * otherwise what is updated is the PC, and the page only knows it and opens where it is.
 */
class Updates {
  readonly mine = __VERSION__;
  /** The first versions were called 1.0 to 1.2 before they became 0.1 to 0.3: what was kept about those no longer counts. */
  kept = $state.raw<Kept>((() => {
    const none = { at: 0, latest: '', hidden: '' };
    try { if (/"1\.[0-2]\./.test(localStorage.update)) delete localStorage.update; return { ...none, ...JSON.parse(localStorage.update) }; } catch { return none; }
  })());
  /** What the app knows, only when this page is its own. */
  app = $state.raw<AppState | null>(null);
  looking = $state(false);
  /** The newer version there is, as it is said; '' without one. */
  latest = $derived(this.app ? this.app.version : newer(this.kept.latest, this.mine) ? saidVersion(this.kept.latest) : '');
  /** When it was last looked for. */
  at = $derived(this.app ? this.app.at : this.kept.at);
  private tried = 0;

  constructor() { this.sync(); }
  /** Reads again what the app knows. */
  sync(): void {
    let is: AppState | null = null;
    try { is = native?.updateState ? JSON.parse(native.updateState()) : null; } catch { /* an app older than this page */ }
    this.app = is?.own ? is : null;
  }
  keep(patch: Partial<Kept>): void { this.kept = { ...this.kept, ...patch }; try { localStorage.update = JSON.stringify(this.kept); } catch { /* private browsing */ } }

  private async ask(): Promise<boolean> {
    try {
      const { status, data } = await fetchJson<unknown>(releaseApi), latest = latestOf(data);
      if (status !== 200 || !latest) return false;
      this.keep({ at: Date.now(), latest, ...newsOf(data) });
      return true;
    } catch { return false; }
  }
  /** By itself, every few hours; after a failure, once an hour. The app does its own. */
  async check(): Promise<void> {
    if (this.app || this.looking || document.hidden || Math.abs(Date.now() - this.kept.at) < checkEvery || Date.now() - this.tried < 3600_000) return;
    this.tried = Date.now();
    await this.ask();
  }
  /** Asked for by hand: whether GitHub answered. Who asks sees the answer there, so no window comes up later about it. */
  async look(): Promise<boolean> {
    if (this.looking) return false;
    this.looking = true;
    try {
      // Long enough to be seen.
      const [ok] = await Promise.all([this.app ? this.byApp() : this.ask(), new Promise((r) => setTimeout(r, 500))]);
      this.sync();
      if (ok && !this.app && this.latest) this.keep({ hidden: this.kept.latest });
      return ok;
    } finally { this.looking = false; }
  }
  private byApp(): Promise<boolean> {
    return new Promise((done) => {
      const end = (ok: boolean) => { clearTimeout(late); removeEventListener('phonedeck-looked', heard); done(ok); };
      const heard = (e: Event) => end((e as CustomEvent).detail === true), late = setTimeout(() => end(false), 40_000);
      addEventListener('phonedeck-looked', heard);
      native!.lookUpdate!();
    });
  }
  /** The page where it is downloaded. */
  get(): void { if (!native?.browse?.(releasesUrl)) window.open(releasesUrl, '_blank', 'noopener'); }
}
export const updates = new Updates();

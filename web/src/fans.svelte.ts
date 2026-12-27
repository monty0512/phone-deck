import type { Fan } from '../../shared/fans.ts';
import { saveSettings } from './edits.ts';

/** Who is followed, the same for every widget and for the Sports window. */
class Following {
  /** What was just chosen, until the settings come back with it: two quick stars do not undo each other. */
  private chosen = $state.raw<Fan[] | null>(null);
  private turn = 0;
  /** One after another: sent at once, an older one could arrive last. */
  private sending: Promise<unknown> = Promise.resolve();
  of(saved: Fan[]): Fan[] { return this.chosen ?? saved; }
  save(next: Fan[], failed: () => void): void {
    const mine = ++this.turn;
    this.chosen = next;
    const sent = this.sending.then(() => (mine === this.turn ? saveSettings({ fans: next }) : true));
    this.sending = sent;
    void sent.then((ok) => { if (!ok) failed(); setTimeout(() => { if (mine === this.turn) this.chosen = null; }, ok ? 1500 : 0); });
  }
}
export const followed = new Following();

/** What the Sports window opens at: a part of it, someone followed or a league. */
export type SportsTab = 'today' | 'mine' | 'table' | 'news';
export interface SportsAt { tab?: SportsTab; fan?: string; league?: string }
export const openSports = (at: SportsAt = {}) => dispatchEvent(new CustomEvent<SportsAt>('sports-open', { detail: at }));

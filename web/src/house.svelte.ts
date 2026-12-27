import { readThings, type Do, type House, type Thing } from '../../shared/house.ts';
import { api, ApiError } from './api.ts';

/** Home Assistant as every widget sees it: asked once for all of them, and only while one is in sight. */
class Home {
  things = $state.raw<Thing[]>([]);
  link = $state.raw<House | null>(null);
  /** '' while it answers; 'bad-token' or 'no-answer' when it does not. */
  trouble = $state('');
  private rooms: unknown = [];
  private roomsAt = 0;
  private users = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** What was just asked, shown at once: it takes the house a moment to say so itself. */
  private asked = new Map<string, { until: number; as: Partial<Thing> }>();

  async look(): Promise<void> {
    try {
      this.link = await api<House>('GET', '/api/house');
      if (!this.link.connected) { this.things = []; this.trouble = ''; return; }
      if (Date.now() - this.roomsAt > 10 * 60_000) { this.roomsAt = Date.now(); this.rooms = await api('GET', '/api/house/rooms').catch(() => this.rooms); }
      const now = Date.now(), list = readThings(await api('GET', '/api/house/states'), this.rooms);
      this.things = list.map((x) => { const a = this.asked.get(x.id); return a && a.until > now ? { ...x, ...a.as } : x; });
      this.trouble = '';
    } catch (e) { this.trouble = e instanceof ApiError && e.message === 'bad-token' ? 'bad-token' : 'no-answer'; }
  }
  /** In sight; the answer takes it out. */
  watch(): () => void {
    if (this.users++ === 0) this.turn();
    return () => { if (--this.users === 0) clearTimeout(this.timer); };
  }
  private turn() {
    clearTimeout(this.timer);
    void (document.hidden ? Promise.resolve() : this.look()).then(() => { if (this.users) this.timer = setTimeout(() => this.turn(), this.trouble ? 15_000 : 3000); });
  }
  async act(d: Do, as: Partial<Thing> = {}): Promise<boolean> {
    this.asked.set(d.id, { until: Date.now() + 4000, as });
    this.things = this.things.map((x) => (x.id === d.id ? { ...x, ...as } : x));
    const ok = await api<{ ok: boolean }>('POST', '/api/house/do', d).then((r) => r.ok, () => false);
    if (!ok) { this.asked.delete(d.id); void this.look(); }
    return ok;
  }
  fresh() { this.roomsAt = 0; return this.look(); }
}
export const home = new Home();

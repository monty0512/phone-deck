/** The PCs this phone knows, for the list under the name of the one on screen. Only the Android app has them. */
export interface PcEntry { id: string; name: string; /** `away`: connected a moment ago; `saved`: paired, not opened yet. */ state: 'on' | 'off' | 'away' | 'saved'; asks: boolean; /** It has a design only of its own. */ own?: boolean; /** Remembered: it can be connected from here, when it is `ready`. */ kept?: boolean; ready?: boolean; calling?: boolean }
interface State { viewing: string; list: PcEntry[]; command: string; /** The same for a Mac or Linux. */ shell?: string; until: number }
interface App { pcs?: () => string; openPc: (id: string) => void; addPc: () => string; addEnd: () => void; forgetPc: (id: string, design: boolean) => void;
  callPc?: (id: string, name: string) => void; keepPc?: (id: string) => void; options?: () => string; setOption?: (key: string, value: string) => void; openSettings?: () => void; leavePc?: () => void; finder?: () => void }
/** What the app does with this phone's own screen. */
export interface PhoneOptions { keepOn: boolean; dim: boolean; autoLock: boolean; notices: boolean; rotation: string; /** Connected with a command. */ linked: boolean }

const found = (globalThis as unknown as { PhoneDeckApp?: App }).PhoneDeckApp;
const app = found?.pcs ? found : null;

class Pcs {
  now = $state.raw<State | null>(null);
  /** The PC this page is showing. */
  shown = '';

  /** Reads the list again; true when the page has to show another PC. */
  sync(): boolean {
    if (!app) return false;
    const text = app.pcs!();
    if (!text) return false;
    if (text !== this.last) { this.last = text; this.now = JSON.parse(text); }
    const id = this.now!.viewing;
    if (id === this.shown) return false;
    this.shown = id;
    // Every request says which PC it is for, so nothing tapped here can reach another one.
    if (!id.startsWith('pc:')) document.cookie = id ? `pc=${id}; path=/; SameSite=Strict` : 'pc=; path=/; max-age=0';
    return true;
  }
  private last = '';

  /** Null outside the app, and in one older than this page. */
  options(): PhoneOptions | null { try { return app?.options ? JSON.parse(app.options()) : null; } catch { return null; } }
  setOption(key: string, value: string | boolean): PhoneOptions | null { app?.setOption?.(key, String(value)); return this.options(); }
  settings(): void { app?.openSettings?.(); }
  leave(): void { app?.leavePc?.(); }
  finder(): void { app?.finder?.(); }
  open(id: string): void { app?.openPc(id); }
  /** Asks a remembered PC to connect: its panel opens when it does. */
  call(p: PcEntry): void { app?.callPc?.(p.id, p.name); this.sync(); }
  /** Asks whether to remember the PC on screen. */
  keep(id: string): void { app?.keepPc?.(id); }
  /** Asks for a command for one more PC; '' or what is wrong. */
  add(): string { const wrong = app?.addPc() ?? ''; this.sync(); return wrong; }
  addEnd(): void { app?.addEnd(); }
  forget(id: string, design: boolean): void { app?.forgetPc(id, design); this.sync(); }
}
export const pcs = new Pcs();

/** What was silenced is kept for each PC. */
export const quietKey = (): string => (pcs.shown && !pcs.shown.startsWith('pc:') ? `alertQuiet:${pcs.shown}` : 'alertQuiet');

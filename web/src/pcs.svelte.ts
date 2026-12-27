/** The PCs this phone knows, for the list under the name of the one on screen. Only the Android app has them. */
export interface PcEntry { id: string; name: string; /** `away`: connected a moment ago; `saved`: paired, not opened yet. */ state: 'on' | 'off' | 'away' | 'saved'; asks: boolean; /** It has a design only of its own. */ own?: boolean; /** Remembered: it can be connected from here, when it is `ready`. */ kept?: boolean; ready?: boolean; calling?: boolean;
  system?: string; /** Off, and it can be turned on from here. */ wakes?: boolean; waking?: boolean; /** Asked for, and it did not answer. */ silent?: boolean }
interface State { viewing: string; list: PcEntry[]; command: string; /** The same for a Mac or Linux. */ shell?: string; until: number }
interface App { pcs?: () => string; openPc: (id: string) => void; addPc: () => string; addEnd: () => void; forgetPc: (id: string, design: boolean) => void;
  callPc?: (id: string, name: string) => void; keepPc?: (id: string) => void; options?: () => string; setOption?: (key: string, value: string) => void; openSettings?: () => void; leavePc?: () => void; finder?: () => void;
  wakePc?: (id: string) => void; joinPc?: (id: string) => void; stopPc?: (id: string) => void; dropPc?: (id: string) => void; namePc?: (id: string, name: string) => void; picking?: (on: boolean) => void; quit?: () => void }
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
  /** Whether the app can close itself. */
  readonly quits = !!app?.quit;
  /** Disconnects every PC and closes the app; what rings goes on. */
  quit(): void { app?.quit?.(); }
  finder(): void { app?.finder?.(); }
  open(id: string): void { app?.openPc(id); }
  /** Asks a remembered PC to connect: its panel opens when it does. */
  call(p: PcEntry): void { if (app?.joinPc) app.joinPc(p.id); else app?.callPc?.(p.id, p.name); this.sync(); }
  /** The app can do all that each card offers; one older than this page, only some. */
  readonly whole = !!app?.wakePc;
  wake(id: string): void { app?.wakePc?.(id); }
  /** Neither turned on nor called any more. */
  stop(id: string): void { app?.stopPc?.(id); }
  drop(id: string): void { if (app?.dropPc) app.dropPc(id); else app?.leavePc?.(); }
  /** What this phone calls it; '' gives it back its own name. */
  rename(id: string, name: string): void { app?.namePc?.(id, name); this.sync(); }
  /** The window with all of them is open: the last one can be disconnected without leaving it. */
  picking(on: boolean): void { app?.picking?.(on); }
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

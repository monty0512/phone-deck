/**
 * The screen lock of the Android app: Android's app pinning, which keeps the notification shade, home and
 * recent apps away until it is undone. A tap on the lock turns it on; holding it turns it off, so a stray
 * touch doesn't. Only in the app.
 */
type Bridge = { lock?: (on: boolean) => void; locked?: () => boolean };
const bridge = (globalThis as unknown as { PhoneDeckApp?: Bridge }).PhoneDeckApp;

export const canLock = typeof bridge?.lock === 'function';
/** While locked, Android refuses to open other apps. */
export const lockedNow = (): boolean => canLock && !!bridge!.locked?.();
/** How long the lock is held to open it. */
export const holdFor = 900;

export class ScreenLock {
  on = $state(lockedNow());
  holding = $state(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private spent = false;

  /** Results from the app: `asked` is what was asked for, `on` what Android did. */
  listen(say: (key: 'lockOn' | 'lockOff' | 'lockUnavailable') => void): () => void {
    const heard = (e: Event) => {
      const { on, asked } = (e as CustomEvent<{ on: boolean; asked: boolean }>).detail;
      this.on = on;
      say(on ? 'lockOn' : asked ? 'lockUnavailable' : 'lockOff');
    };
    addEventListener('phonedeck-lock', heard);
    return () => removeEventListener('phonedeck-lock', heard);
  }

  /** Android's own gesture can undo the lock too: what it says now is what shows. */
  sync(): void { if (canLock) this.on = lockedNow(); }

  down(): void {
    this.spent = false;
    if (!this.on) return;
    this.holding = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.holding = false; this.spent = true;
      navigator.vibrate?.(25);
      bridge?.lock?.(false);
    }, holdFor);
  }
  up(): void { clearTimeout(this.timer); this.holding = false; }

  /** A tap locks. While locked it only explains, unless it came from a keyboard or a screen reader, which can't hold. */
  click(e: MouseEvent, explain: () => void): void {
    if (this.spent) { this.spent = false; return; }
    if (!this.on) bridge?.lock?.(true);
    else if (e.detail === 0) bridge?.lock?.(false);
    else explain();
  }
}

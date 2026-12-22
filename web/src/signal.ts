import { native } from './dictation.ts';

/** A buzz for an alert. The app does it itself: a page may not vibrate before it is touched. */
export function buzz(): void {
  if (native?.buzz) native.buzz();
  else navigator.vibrate?.([120, 80, 120]);
}

/** Whether pressing a button is felt; the panel sets it from the settings. */
export const feel = { on: false };
/** A touch of vibration under the finger. */
export function tap(): void {
  if (!feel.on) return;
  if (native?.tick) native.tick();
  else navigator.vibrate?.(12);
}

let audio: AudioContext | undefined;
/** Two short notes, made here so there is no file to load. */
export function chime(good = false): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const start = audio.currentTime + 0.02;
    (good ? [660, 880] : [880, 587]).forEach((note, i) => {
      const o = audio!.createOscillator(), g = audio!.createGain(), at = start + i * 0.18;
      o.type = 'sine'; o.frequency.value = note;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      o.connect(g).connect(audio!.destination);
      o.start(at); o.stop(at + 0.32);
    });
  } catch { /* no sound on this device */ }
}

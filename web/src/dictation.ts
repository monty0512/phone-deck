/**
 * Speech to text for whatever asks last: the Android app uses the phone's own recognition
 * (a WebView has none); a browser uses its own where it has one.
 */
type Native = { clocks?: () => string; keepClocks?: (json: string) => void; answerClock?: (id: string, more: boolean) => void; listen: (lang: string) => void; speak?: (text: string, lang: string) => void; openHome?: () => boolean; updateState?: () => string; lookUpdate?: () => void; showUpdate?: () => void; albums?: () => string; photosIn?: (album: string) => string; place?: (lat: number, lon: number, lang: string) => string; copy?: (text: string) => void; paste?: () => string; saveStart?: (name: string) => string; saveChunk?: (id: string, b64: string) => boolean; saveEnd?: (id: string) => string; pictureStart?: (name: string) => string; shareStart?: (name: string) => string; shareEnd?: (id: string) => boolean; shareText?: (text: string) => void; device?: () => string; buzz?: () => void; tick?: () => void; rest?: (on: boolean) => void; browse?: (url: string) => boolean };
export const native = (globalThis as unknown as { PhoneDeckApp?: Native }).PhoneDeckApp;
const Speech = (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition;
export const canListen = !!native || !!Speech;

let owner: ((words: string) => void) | null = null;
addEventListener('dictation', (e) => {
  const take = owner;
  owner = null;
  take?.(String((e as CustomEvent).detail ?? '').trim());
});

/** Calls `heard` once with what was said ('' when nothing was), or `failed` when the microphone could not be used. */
export function listen(lang: string, heard: (words: string) => void, failed: () => void): void {
  const locale = lang === 'es' ? 'es-CO' : lang === 'en' ? 'en-US' : lang;
  owner = heard;
  if (native) { native.listen(locale); return; }
  if (!Speech) { owner = null; failed(); return; }
  const r = new Speech();
  r.lang = locale;
  r.interimResults = false;
  let said = '';
  r.onresult = (e: any) => { said = Array.from(e.results as ArrayLike<any>).map((x) => x[0].transcript).join(' ').trim(); };
  r.onend = () => { if (owner === heard) { owner = null; heard(said); } };
  r.onerror = () => { if (owner === heard) { owner = null; failed(); } };
  r.start();
}

/** Copies text on the phone. True when it worked. */
export async function copyHere(text: string): Promise<boolean> {
  if (native?.copy) { native.copy(text); return true; }
  try { await navigator.clipboard.writeText(text); return true; } catch { /* falls back below */ }
  const box = document.createElement('textarea');
  box.value = text;
  box.style.cssText = 'position:fixed;opacity:0';
  document.body.append(box);
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  return ok;
}

/** What the phone has copied, when the phone lets Phone Deck read it; null otherwise. */
export async function pasteHere(): Promise<string | null> {
  if (native?.paste) return native.paste() || null;
  try { return (await navigator.clipboard.readText()) || null; } catch { return null; }
}

/** Reads text aloud in a language: the phone's own voice in the app, the browser's elsewhere. */
export function speak(text: string, lang: string): void {
  if (native?.speak) { native.speak(text, lang); return; }
  const synth = (globalThis as any).speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  synth.speak(u);
}

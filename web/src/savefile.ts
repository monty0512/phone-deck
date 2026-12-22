import { native } from './dictation.ts';

const chunk = (blob: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(blob); });

async function send(id: string, blob: Blob): Promise<void> {
  if (!id) throw new Error('save');
  for (let at = 0; at < blob.size; at += 512 * 1024) if (!native!.saveChunk!(id, await chunk(blob.slice(at, at + 512 * 1024)))) throw new Error('save');
}

/**
 * Saves a file on this device: the Android app writes it itself (a WebView cannot download), a browser downloads as usual.
 * Says where it is when the app knows, '' when it is the browser's business. Throws if it could not.
 */
export async function saveHere(name: string, blob: Blob, picture = false): Promise<string> {
  if (!native?.saveStart) {
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return '';
  }
  const id = picture && native.pictureStart ? native.pictureStart(name) : native.saveStart(name);
  await send(id, blob);
  const where = native.saveEnd!(id);
  if (!where) throw new Error('save');
  return where;
}

export const canShare = !!native?.shareStart || (!native && typeof navigator.canShare === 'function');
/** Opens this device's own "share" menu with the file. */
export async function shareHere(name: string, blob: Blob): Promise<void> {
  if (native?.shareStart) {
    const id = native.shareStart(name);
    await send(id, blob);
    if (!native.shareEnd!(id)) throw new Error('share');
    return;
  }
  try { await navigator.share({ files: [new File([blob], name, { type: blob.type })] }); }
  catch (e) { if ((e as Error).name !== 'AbortError') throw e; }
}

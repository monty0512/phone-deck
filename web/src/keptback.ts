/** What was last read from outside, by this device: shown with its hour when it cannot be read again. */
export interface Back<V> { at: number; data: V }
const all = (place: string): Record<string, Back<unknown>> => { try { return JSON.parse(localStorage[place] ?? '{}') ?? {}; } catch { return {}; } };
export function recall<V>(place: string, id: string): Back<V> | null { const b = all(place)[id] as Back<V> | undefined; return b && typeof b.at === 'number' && Array.isArray(b.data) ? b : null; }
export function putBack(place: string, id: string, data: unknown[], most = 8): void {
  try { localStorage[place] = JSON.stringify(Object.fromEntries(Object.entries({ ...all(place), [id]: { at: Date.now(), data } }).sort((a, b) => b[1].at - a[1].at).slice(0, most))); } catch { /* no room, or private browsing */ }
}

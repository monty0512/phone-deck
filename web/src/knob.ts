/** What a knob controls is kept in its `source`: '' the general volume, 'mic', 'light', or an app's sound as "app:id|name". */
export const appSource = (id: string, name: string): string => `app:${id.replace(/\|/g, '')}|${name}`.slice(0, 200);
export function appOf(source: string): { id: string; name: string } | null {
  if (!source.startsWith('app:')) return null;
  const at = source.indexOf('|');
  const id = source.slice(4, at < 0 ? undefined : at);
  return { id, name: at < 0 ? id : source.slice(at + 1) };
}
/** The value after the finger goes from one angle to another: a whole turn of the knob is 270 degrees. */
export function turned(value: number, from: number, to: number): number {
  const by = ((to - from + 540) % 360) - 180;
  return Math.max(0, Math.min(100, value + by / 2.7));
}

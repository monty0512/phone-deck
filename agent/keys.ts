const modifiers: Record<string, number> = { ctrl: 0x11, shift: 0x10, alt: 0x12, win: 0x5b };
const named: Record<string, number> = {
  enter: 0x0d, esc: 0x1b, tab: 0x09, space: 0x20, backspace: 0x08, delete: 0x2e, insert: 0x2d, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22,
  left: 0x25, up: 0x26, right: 0x27, down: 0x28, printscreen: 0x2c, plus: 0xbb, '-': 0xbd, ',': 0xbc, '.': 0xbe,
};

export interface Shortcut { modifiers: string[]; key: string; codes: number[] }

/** "ctrl+shift+p" as Windows key codes, or null if it is not a shortcut we know. */
export function parseKeys(text: unknown): Shortcut | null {
  if (typeof text !== 'string' || text.length > 60) return null;
  const parts = text.toLowerCase().split('+').map((p) => p.trim());
  const key = parts.pop()!;
  if (parts.some((p) => !Object.hasOwn(modifiers, p)) || new Set(parts).size !== parts.length) return null;
  const f = /^f([1-9]|1\d|2[0-4])$/.exec(key);
  const code = /^[a-z0-9]$/.test(key) ? key.toUpperCase().charCodeAt(0) : f ? 0x6f + Number(f[1]) : Object.hasOwn(named, key) ? named[key] : 0;
  return code ? { modifiers: parts, key, codes: [...parts.map((p) => modifiers[p]), code] } : null;
}

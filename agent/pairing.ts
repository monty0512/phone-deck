import crypto from 'node:crypto';
import type { StoredDevice } from './config.ts';

const LIFETIME = 5 * 60_000;
const MAX_ATTEMPTS = 5;

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest();

/** A single 6-digit code at a time: it expires, works once, and dies after five wrong guesses. */
export class PairingCode {
  private current: { code: string; expiresAt: number; left: number } | null = null;
  private readonly now: () => number;

  constructor(now: () => number = Date.now) { this.now = now; }

  create(): { code: string; expiresAt: number } {
    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    this.current = { code, expiresAt: this.now() + LIFETIME, left: MAX_ATTEMPTS };
    return { code, expiresAt: this.current.expiresAt };
  }

  redeem(guess: unknown): 'ok' | 'wrong' | 'expired' {
    const c = this.current;
    if (!c || this.now() >= c.expiresAt) { this.current = null; return 'expired'; }
    if (typeof guess === 'string' && crypto.timingSafeEqual(sha256(guess), sha256(c.code))) {
      this.current = null;
      return 'ok';
    }
    if (--c.left <= 0) { this.current = null; return 'expired'; }
    return 'wrong';
  }
}

export function newDeviceKey(): { id: string; token: string; keyHash: string } {
  const id = crypto.randomBytes(8).toString('hex');
  const key = crypto.randomBytes(32).toString('base64url');
  return { id, token: `${id}.${key}`, keyHash: sha256(key).toString('hex') };
}

export function findDevice(devices: StoredDevice[], token: string | undefined): StoredDevice | null {
  const [id, key] = (token ?? '').split('.');
  const device = devices.find((d) => d.id === id);
  if (!device || !key) return null;
  const expected = Buffer.from(device.keyHash, 'hex');
  const actual = sha256(key);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual) ? device : null;
}

export function describeAgent(ua = ''): { name: string; browser: string } {
  const name = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone'
    : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android' : 'Android tablet')
    : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac / iPad' : /Linux/.test(ua) ? 'Linux' : '?';
  const browser = /Edg/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '?';
  return { name, browser };
}

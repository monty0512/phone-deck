import dns from 'node:dns/promises';
import net from 'node:net';
import { goodToken, houseCall, houseUrl, roomsTemplate, thingId, type House } from '../shared/house.ts';

export interface HouseKey { url: string; token: string }
export const readHouse = (v: unknown): HouseKey => { const h = v as HouseKey; return typeof h?.url === 'string' && houseUrl(h.url) === h.url && goodToken(h?.token) ? { url: h.url, token: h.token } : { url: '', token: '' }; };

const near = new net.BlockList();
for (const [a, n] of [['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['127.0.0.0', 8], ['169.254.0.0', 16], ['100.64.0.0', 10]] as const) near.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::1', 128], ['fc00::', 7], ['fe80::', 10]] as const) near.addSubnet(a, n, 'ipv6');

/** Talks to the person's own Home Assistant. Its key stays on this PC: a panel never gets it back. */
export class HouseLink {
  private readonly key: () => HouseKey;
  private readonly keep: (k: HouseKey) => void;
  constructor(key: () => HouseKey, keep: (k: HouseKey) => void) { this.key = key; this.keep = keep; }

  state(): House { const k = this.key(); return { connected: !!k.token, url: k.url }; }
  forget(): void { this.keep({ url: '', token: '' }); }

  /** Kept only once it has answered. */
  async connect(address: unknown, token: unknown): Promise<'ok' | 'bad-url' | 'bad-token' | 'needs-https' | 'no-answer'> {
    const url = typeof address === 'string' && address.length < 300 ? houseUrl(address) : '', t = typeof token === 'string' ? token.trim() : '';
    if (!url) return 'bad-url';
    if (!goodToken(t)) return 'bad-token';
    try {
      const r = await this.ask({ url, token: t }, 'GET', '/api/');
      if (r.status === 401 || r.status === 403) return 'bad-token';
      if (r.status !== 200 || !/API running/.test(r.body.toString())) return 'no-answer';
    } catch (e) { return (e as Error).message === 'needs-https' ? 'needs-https' : 'no-answer'; }
    this.keep({ url, token: t });
    return 'ok';
  }

  states() { return this.ask(this.key(), 'GET', '/api/states'); }
  rooms() { return this.ask(this.key(), 'POST', '/api/template', { template: roomsTemplate }); }
  camera(id: string) { if (!thingId.test(id) || !id.startsWith('camera.')) throw new Error('bad-id'); return this.ask(this.key(), 'GET', `/api/camera_proxy/${id}`); }
  async act(v: unknown): Promise<boolean | null> { const c = houseCall(v); return c && (await this.ask(this.key(), 'POST', `/api/services/${c.path}`, c.body)).status === 200; }

  private async ask(k: HouseKey, method: string, path: string, body?: object): Promise<{ status: number; type: string; body: Buffer }> {
    if (!k.url) throw new Error('not-connected');
    const url = new URL(k.url), host = url.hostname.replace(/^\[|\]$/g, '');
    // Without encryption the key would travel in the open: only inside the house.
    if (url.protocol === 'http:') { const a = await dns.lookup(host); if (!near.check(a.address, a.family === 6 ? 'ipv6' : 'ipv4')) throw new Error('needs-https'); }
    const r = await fetch(k.url + path, { method, redirect: 'error', signal: AbortSignal.timeout(8000), headers: { Authorization: `Bearer ${k.token}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    const data = Buffer.from(await r.arrayBuffer());
    if (data.length > 12_000_000) throw new Error('too-large');
    return { status: r.status, type: r.headers.get('content-type') ?? '', body: data };
  }
}

import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';

/**
 * Reads a public web page for a widget (news feeds, scores, service status, translations): https only, never an
 * address on this computer or the home network (checked where the connection is made, so a name can't be
 * pointed there later), at most `max` bytes, ten seconds, and only text or images.
 */
export type Fetched = { status: number; type: string; body: Buffer };

export function isPublic(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32)
      || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224);
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPublic(v.slice(7));
  return !(v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff'));
}

const lookup: net.LookupFunction = (host, options, done) => {
  dns.lookup(host, { all: true }, (error, list) => {
    if (error) return done(error, '', 4);
    const ok = list.filter((a) => isPublic(a.address));
    if (!ok.length) return done(new Error('not-public'), '', 4);
    if ((options as dns.LookupOptions).all) return (done as any)(null, ok);
    done(null, ok[0].address, ok[0].family);
  });
};

export function fetchPublic(raw: string, want: 'text' | 'image', max = 3_000_000, hops = 3): Promise<Fetched> {
  return new Promise((resolve, reject) => {
    let url: URL;
    try { url = new URL(raw); } catch { return reject(new Error('bad-url')); }
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return reject(new Error('bad-url'));
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, '')) && !isPublic(url.hostname.replace(/^\[|\]$/g, ''))) return reject(new Error('not-public'));
    const req = https.get(url, {
      lookup, timeout: 10_000,
      headers: { 'User-Agent': 'Mozilla/5.0 (PhoneDeck)', Accept: want === 'image' ? 'image/*' : '*/*', 'Accept-Encoding': 'gzip, deflate, br' },
    }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location && hops > 0) {
        res.resume();
        return fetchPublic(new URL(res.headers.location, url).toString(), want, max, hops - 1).then(resolve, reject);
      }
      const type = String(res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
      // Some picture servers say only "binary data": allowed for images, then told apart by their first bytes.
      const unnamed = want === 'image' && /^(application|binary)\/octet-stream$/.test(type);
      const fits = want === 'image' ? /^image\/(jpeg|png|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)$/.test(type) || unnamed
        : /^(text\/|application\/(json|xml|rss\+xml|atom\+xml|xhtml\+xml|manifest\+json|javascript)$)/.test(type) || type === '';
      if (!fits) { res.resume(); return reject(new Error('bad-type')); }
      const parts: Buffer[] = []; let size = 0;
      res.on('data', (c: Buffer) => { size += c.length; if (size > max) { req.destroy(); reject(new Error('too-big')); } else parts.push(c); });
      res.on('end', () => {
        // Some servers compress even when asked not to; unpacked here, still within the size limit.
        const raw = Buffer.concat(parts), how = String(res.headers['content-encoding'] ?? '').toLowerCase();
        try {
          const options = { maxOutputLength: max };
          const body = how === 'gzip' ? zlib.gunzipSync(raw, options) : how === 'deflate' ? zlib.inflateSync(raw, options) : how === 'br' ? zlib.brotliDecompressSync(raw, options) : raw;
          const named = unnamed ? sniffImage(body) : type || 'text/plain';
          if (!named) return reject(new Error('bad-type'));
          resolve({ status, type: named, body });
        } catch { reject(new Error('too-big')); }
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

/** The picture format of some bytes (JPEG, PNG, GIF or WebP), or '' when they are none of these. */
export function sniffImage(b: Buffer): string {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 6 && b.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return '';
}

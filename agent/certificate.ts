import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import selfsigned from 'selfsigned';

export interface Certificate { key: string; cert: string; fingerprint: string }

/** Loads this computer's certificate, creating it on first use or when it is about to expire. */
export async function loadCertificate(dir: string): Promise<Certificate> {
  const keyFile = path.join(dir, 'key.pem');
  const certFile = path.join(dir, 'cert.pem');
  try {
    const key = fs.readFileSync(keyFile, 'utf8');
    const cert = fs.readFileSync(certFile, 'utf8');
    const x = new crypto.X509Certificate(cert);
    if (Date.parse(x.validTo) > Date.now() + 7 * 86_400_000 && x.checkPrivateKey(crypto.createPrivateKey(key))) {
      return { key, cert, fingerprint: x.fingerprint256 };
    }
  } catch { /* missing or unreadable: make a new one */ }

  const made = await selfsigned.generate([{ name: 'commonName', value: 'DeskPilot' }], {
    keyType: 'ec', curve: 'P-256', algorithm: 'sha256',
    notAfterDate: new Date(Date.now() + 800 * 86_400_000),
  });
  fs.writeFileSync(keyFile, made.private, { mode: 0o600 });
  fs.writeFileSync(certFile, made.cert, { mode: 0o600 });
  return { key: made.private, cert: made.cert, fingerprint: new crypto.X509Certificate(made.cert).fingerprint256 };
}

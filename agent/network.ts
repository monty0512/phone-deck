import dgram from 'node:dgram';
import net from 'node:net';
import os from 'node:os';
import type { Connection } from '../shared/types.ts';

export type Origin = 'local' | 'wifi' | 'tailscale' | 'public';

const lan = new net.BlockList();
lan.addSubnet('10.0.0.0', 8);
lan.addSubnet('172.16.0.0', 12);
lan.addSubnet('192.168.0.0', 16);
lan.addSubnet('169.254.0.0', 16);
const tail = new net.BlockList();
tail.addSubnet('100.64.0.0', 10);

/** Where a connection comes from, judged by its source address. */
export function originOf(address: string | undefined): Origin {
  const ip = (address ?? '').replace(/^::ffff:/, '');
  if (!net.isIPv4(ip)) return 'public';
  if (ip.startsWith('127.')) return 'local';
  if (lan.check(ip)) return 'wifi';
  if (tail.check(ip)) return 'tailscale';
  return 'public';
}

export function isAllowed(address: string | undefined, c: Connection): boolean {
  const origin = originOf(address);
  return origin === 'local' || (origin === 'wifi' && c.wifi) || (origin === 'tailscale' && c.remote);
}

/** The address the system would use to go out. Connecting a UDP socket sends nothing. */
function preferredAddress(): Promise<string> {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4');
    const done = (v: string) => { try { s.close(); } catch { /* already closed */ } resolve(v); };
    s.once('error', () => done(''));
    s.connect(53, '1.1.1.1', () => done(s.address().address));
  });
}

/** The cards this PC reaches its network with, so a phone can wake it: the one it goes out through, and any other with an address of the house. */
export async function wakeAddresses(): Promise<string[]> {
  const first = await preferredAddress(), found: [boolean, string][] = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (virtual.test(name)) continue;
    const a = list?.find((a) => originOf(a.address) === 'wifi' && !a.address.startsWith('169.254.'));
    const mac = a?.mac.replaceAll(':', '').toLowerCase();
    if (a && mac && /^[0-9a-f]{12}$/.test(mac) && !/^0+$/.test(mac)) found.push([a.address === first, mac]);
  }
  return [...new Set(found.sort((a, b) => Number(b[0]) - Number(a[0])).map(([, m]) => m))].slice(0, 4);
}

const virtual = /vethernet|virtualbox|vmware|wsl|docker|^br-|^veth|hyper-v/i;

export async function localAddresses(): Promise<{ ip: string; via: 'wifi' | 'tailscale' }[]> {
  const first = await preferredAddress();
  const found: { ip: string; via: 'wifi' | 'tailscale' }[] = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (virtual.test(name)) continue;
    for (const a of list ?? []) {
      const via = originOf(a.address);
      if ((via === 'wifi' || via === 'tailscale') && !a.address.startsWith('169.254.')) found.push({ ip: a.address, via });
    }
  }
  return found.sort((a, b) => Number(b.ip === first) - Number(a.ip === first));
}

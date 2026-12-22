/** Packages being waited for: a name, who carries it and its tracking number. Tapping one opens its tracking page. */
export interface Parcel { id: string; name: string; carrier: Carrier; number: string }

export const carriers = ['servientrega', 'coordinadora', 'interrapidisimo', 'envia', 'tcc', 'deprisa', 'c472', 'dhl', 'fedex', 'ups', 'usps', 'amazon', 'other'] as const;
export type Carrier = (typeof carriers)[number];
export const carrierNames: Record<Carrier, string> = {
  servientrega: 'Servientrega', coordinadora: 'Coordinadora', interrapidisimo: 'Interrapidísimo', envia: 'Envía', tcc: 'TCC', deprisa: 'Deprisa', c472: '4-72',
  dhl: 'DHL', fedex: 'FedEx', ups: 'UPS', usps: 'USPS', amazon: 'Amazon', other: '17TRACK',
};

/**
 * Where to see a package. Most carriers take the number in the link; Interrapidísimo, TCC, Deprisa and 4-72
 * only have a search box (TCC and 4-72 behind a CAPTCHA), so for them `paste` is true: the panel copies the
 * number and opens their tracking page, ready to paste it.
 */
export function trackingUrl(p: Pick<Parcel, 'carrier' | 'number'>): { url: string; paste: boolean } {
  const n = encodeURIComponent(p.number);
  const go = (url: string, paste = false) => ({ url, paste });
  switch (p.carrier) {
    case 'servientrega': return go(`https://mobile.servientrega.com/WebSitePortal/RastreoEnvioDetalle.html?Guia=${n}`);
    case 'coordinadora': return go(`https://coordinadora.com/rastreo/rastreo-de-guia/detalle-de-rastreo-de-guia/?guia=${n}`);
    case 'envia': return go(`https://envia.co/rastreo?guia=${n}`);
    case 'interrapidisimo': return go('https://www.interrapidisimo.com/', true);
    case 'tcc': return go('https://tcc.com.co/rastreo/', true);
    case 'deprisa': return go('https://www.deprisa.com/es/rastrea', true);
    case 'c472': return go('https://www.4-72.com.co/', true);
    case 'dhl': return go(`https://www.dhl.com/global-en/home/tracking/tracking-express.html?submit=1&tracking-id=${n}`);
    case 'fedex': return go(`https://www.fedex.com/fedextrack/?trknbr=${n}`);
    case 'ups': return go(`https://www.ups.com/track?tracknum=${n}`);
    case 'usps': return go(`https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}`);
    case 'amazon': return go(`https://track.amazon.com/tracking/${n}`);
    default: return go(`https://t.17track.net/es#nums=${n}`);
  }
}

/**
 * The carrier a number surely belongs to, from its shape; null when several carriers use that shape
 * (ten or twelve digits are used by more than one), so the person chooses.
 */
export function guessCarrier(raw: string): Carrier | null {
  const n = raw.trim().replace(/[\s-]+/g, '').toUpperCase();
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return 'ups';
  if (/^TBA\d{9,14}$/.test(n)) return 'amazon';
  if (/^(9[1-5]\d{18,20}|[A-Z]{2}\d{9}US)$/.test(n)) return 'usps';
  if (/^\d{11}$/.test(n)) return 'coordinadora';
  if (/^(\d{15}|\d{20}|96\d{20}|\d{34})$/.test(n)) return 'fedex';
  if (/^(JJD\d{10,}|JVGL\d{10,}|GM\d{16,})$/.test(n)) return 'dhl';
  return null;
}

/** A saved list, checked: at most 40, each with a short name and a plausible number. Null when it isn't one. */
export function readParcels(x: unknown): Parcel[] | null {
  if (!Array.isArray(x) || x.length > 40) return null;
  const ids = new Set<string>(), out: Parcel[] = [];
  for (const p of x) {
    if (!p || typeof p !== 'object') return null;
    const { id, name, carrier, number } = p as Record<string, unknown>;
    if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id) || ids.has(id)) return null;
    if (typeof name !== 'string' || name.trim().length > 40) return null;
    if (!carriers.includes(carrier as Carrier)) return null;
    if (typeof number !== 'string' || !/^[A-Za-z0-9-]{4,40}$/.test(number.trim())) return null;
    ids.add(id);
    out.push({ id, name: name.trim(), carrier: carrier as Carrier, number: number.trim() });
  }
  return out;
}

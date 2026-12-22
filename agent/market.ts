import { intervalOf, isSymbol, readChart, readSearch, type Found, type Market, type MarketRange, type Quote } from '../shared/market.ts';

// Yahoo answers plain programs badly without a browser-like name.
const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Accept: 'application/json' };
const base = 'https://query1.finance.yahoo.com';

async function get(url: string): Promise<any> {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`http ${r.status}`);
  return r.json();
}

export async function chart(symbol: string, range: MarketRange): Promise<Quote | null> {
  if (!isSymbol(symbol)) return null;
  return readChart(symbol, await get(`${base}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${intervalOf[range]}&includePrePost=false`));
}

export async function searchSymbols(q: string): Promise<Found[]> {
  return readSearch(await get(`${base}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&listsCount=0`));
}

/** Prices are asked for only while a panel shows them, and at most once a minute. */
export class MarketWatch {
  private last: Market | null = null;
  private key = '';
  private pending: Promise<Market> | null = null;
  private readonly charts = new Map<string, { at: number; quote: Quote | null }>();

  async get(symbols: string[]): Promise<Market> {
    const key = symbols.join(',');
    if (this.last && this.key === key && Date.now() - this.last.at < 60_000) return this.last;
    this.pending ??= (async () => {
      const got = await Promise.all(symbols.map(async (s) => { try { return await chart(s, '1d'); } catch { return null; } }));
      const quotes = got.filter((q): q is Quote => q !== null);
      return { quotes, failed: symbols.filter((s) => !quotes.some((q) => q.symbol === s)), at: Date.now() };
    })().finally(() => { this.pending = null; });
    const m = await this.pending;
    this.last = m; this.key = key;
    return m;
  }

  /** The longer charts change slowly: five minutes is fresh enough. */
  async chart(symbol: string, range: MarketRange): Promise<Quote | null> {
    const id = `${symbol}:${range}`, kept = this.charts.get(id);
    if (kept && Date.now() - kept.at < 5 * 60_000) return kept.quote;
    const quote = await chart(symbol, range);
    if (this.charts.size > 100) this.charts.clear();
    this.charts.set(id, { at: Date.now(), quote });
    return quote;
  }
}

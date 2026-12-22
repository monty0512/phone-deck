/** Symbols as Yahoo Finance writes them: AAPL, VOO, BTC-USD, USDCOP=X (a currency pair), ^GSPC (an index). */
export const isSymbol = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9.=^-]{1,20}$/.test(v);
export const defaultMarket = ['AAPL', 'NVDA', 'VOO', 'BTC-USD', 'ETH-USD', 'USDCOP=X', 'EURUSD=X'];
export const marketRanges = ['1d', '5d', '1mo', '1y'] as const;
export type MarketRange = (typeof marketRanges)[number];
/** How finely each range is drawn. */
export const intervalOf: Record<MarketRange, string> = { '1d': '5m', '5d': '30m', '1mo': '1d', '1y': '1wk' };

/** One line of the market page. `type` is Yahoo's: EQUITY, ETF, CRYPTOCURRENCY, CURRENCY, INDEX, MUTUALFUND… */
export interface Quote {
  symbol: string; name: string; type: string; currency: string;
  price: number; change: number; pct: number; series: number[];
  /** The market for it is open now; crypto always is. */
  open: boolean;
}
export interface Market { quotes: Quote[]; failed: string[]; at: number }
export interface Found { symbol: string; name: string; type: string; exchange: string }

/** Reads Yahoo's chart answer into a quote. Null when it holds no price. */
export function readChart(symbol: string, body: any, now = Date.now()): Quote | null {
  const r = body?.chart?.result?.[0], m = r?.meta;
  if (!m || !Number.isFinite(m.regularMarketPrice)) return null;
  const price = m.regularMarketPrice as number;
  const before = Number.isFinite(m.chartPreviousClose) ? m.chartPreviousClose : Number.isFinite(m.previousClose) ? m.previousClose : price;
  const closes: unknown[] = r.indicators?.quote?.[0]?.close ?? [];
  const regular = m.currentTradingPeriod?.regular;
  const type = String(m.instrumentType ?? '');
  return {
    symbol, type, currency: String(m.currency ?? ''),
    name: String(m.shortName || m.longName || symbol).slice(0, 80),
    price, change: price - before, pct: before ? ((price - before) / before) * 100 : 0,
    series: closes.filter((c): c is number => typeof c === 'number' && Number.isFinite(c)).slice(-120),
    open: type === 'CRYPTOCURRENCY' || (regular ? now / 1000 >= regular.start && now / 1000 < regular.end : false),
  };
}

export function readSearch(body: any): Found[] {
  return (Array.isArray(body?.quotes) ? body.quotes : [])
    .filter((q: any) => isSymbol(q?.symbol) && q.quoteType && q.quoteType !== 'OPTION' && q.quoteType !== 'FUTURE')
    .slice(0, 10)
    .map((q: any) => ({ symbol: q.symbol, name: String(q.shortname || q.longname || q.symbol).slice(0, 80), type: String(q.quoteType), exchange: String(q.exchDisp ?? '') }));
}

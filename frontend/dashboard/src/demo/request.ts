import scenarios from './scenarios.json';
import { simulateDemo, type DemoSimulationInput } from './simulation';
import { MARKET_CATALOG } from '../investing/market-desk-data';
import { currencyNames } from '../common/fx-rates';

const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const SAMPLE_DATE = '2026-12-01T12:00:00.000Z';
const prices: Record<string, number> = {
  AAPL: 180,
  MSFT: 410,
  SPY: 500,
  VOO: 460,
  VTI: 260,
  QQQ: 430,
  NVDA: 120,
  GOOGL: 170,
  AMZN: 190,
  BTC: 65000,
  ETH: 3200,
  SOL: 140,
};
function price(symbol: string) {
  return prices[symbol] ?? 50 + ([...symbol].reduce((n, c) => n + c.charCodeAt(0), 0) % 200);
}
function chart(symbol: string, period = '1mo') {
  const days =
    ({ '1d': 1, '5d': 5, '1mo': 30, '6mo': 180, '1y': 365, '5y': 1825 } as Record<string, number>)[
      period
    ] ?? 30;
  const count = Math.min(250, Math.max(24, days));
  const seed = [...symbol].reduce((n, c) => n + c.charCodeAt(0), 0);
  const end = Date.parse(SAMPLE_DATE),
    start = end - days * 86400000;
  const points = Array.from({ length: count }, (_, i) => ({
    date: new Date(start + ((end - start) * i) / (count - 1)).toISOString(),
    close: price(symbol) * (0.85 + (0.15 * i) / (count - 1) + 0.025 * Math.sin(i * 0.43 + seed)),
  }));
  return {
    symbol,
    period,
    currency: 'USD',
    interval: days === 1 ? '5m' : '1d',
    fetched_at: SAMPLE_DATE,
    stale: false,
    adjusted: false,
    points,
    source: 'Fictional demo data',
  };
}

/** Explicit local data adapter. It never delegates to fetch or opens any connection. */
export const demoRequest: typeof fetch = async (input, init) => {
  if (init?.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw, 'https://demo.invalid');
  if (url.origin !== 'https://demo.invalid')
    return reply({ message: 'External requests are disabled.' }, 403);
  const route = url.pathname.replace(/^\/(demo|api\/v1)/, '');
  const method = init?.method ?? 'GET';
  if (route === '/simulate' && method === 'POST') {
    if (typeof init?.body !== 'string' || init.body.length > 250000)
      return reply({ message: 'Scenario too large.' }, 400);
    try {
      return reply(simulateDemo(JSON.parse(init.body) as DemoSimulationInput));
    } catch (error) {
      return reply({ message: error instanceof Error ? error.message : 'Invalid scenario' }, 400);
    }
  }
  if (method !== 'GET')
    return reply({ message: 'This portfolio demo has no server-side writes.' }, 405);
  const graphMatch = route.match(/^\/graph\/([123])$/);
  if (graphMatch)
    return reply({ success: true, data: scenarios[graphMatch[1] as '1' | '2' | '3'] });
  if (route === '/market/stocks' || route === '/market/stocks/search') {
    const query = (url.searchParams.get('q') ?? '').toUpperCase();
    return reply(
      MARKET_CATALOG.filter(
        (i) =>
          i.kind === 'stock' && (!query || `${i.symbol} ${i.name}`.toUpperCase().includes(query)),
      )
        .slice(0, 30)
        .map((i) => ({ ...i, currency: 'USD' })),
    );
  }
  const instrument = route.match(/^\/market\/(stocks|crypto)\/([A-Za-z0-9.^=-]{1,20})(\/chart)?$/);
  if (instrument) {
    const [, kind, symbol, isChart] = instrument;
    if (isChart) return reply(chart(symbol, url.searchParams.get('period') ?? '1mo'));
    const item = MARKET_CATALOG.find((i) => i.symbol === symbol);
    if (kind === 'crypto')
      return reply({
        symbol,
        name: item?.name ?? symbol,
        price: price(symbol),
        change_percent: 1.25,
        as_of: SAMPLE_DATE,
      });
    return reply({
      symbol,
      name: item?.name ?? symbol,
      latest_price: price(symbol),
      latest_date: SAMPLE_DATE,
      currency: 'USD',
      stats_start_date: '2025-12-01',
      stats_end_date: '2026-12-01',
      cagr: 0.07,
      expected_annual_return: 0.07,
      annual_volatility: 0.15,
      pays_dividend: false,
      dividend_frequency: null,
      dividend_per_share: 0,
      history: chart(symbol, '1y').points,
    });
  }
  if (route === '/market/currencies') {
    const rates: Record<string, number> = {
      EUR: 0.92,
      GBP: 0.79,
      JPY: 150,
      CAD: 1.36,
      AUD: 1.52,
      CHF: 0.89,
      MXN: 17,
      INR: 83,
      CNY: 7.2,
    };
    // FX widgets require a current timestamp to enable controls. These remain explicitly labeled sample rates.
    return reply(
      Object.entries(rates).map(([code, rate]) => ({
        code,
        name: currencyNames[code as keyof typeof currencyNames],
        per_usd: rate,
        usd_per_unit: 1 / rate,
        change_percent: 0,
        as_of: new Date().toISOString(),
        source: 'Illustrative demo rate',
      })),
    );
  }
  if (route === '/market/diversification') {
    const holdings = (url.searchParams.get('holdings') ?? '')
      .split(',')
      .slice(0, 100)
      .map((s) => {
        const [symbol, value] = s.split(':');
        return { symbol, value: Math.max(0, Number(value) || 0) };
      });
    const total = holdings.reduce((s, h) => s + h.value, 0);
    const groups = new Map<string, number>();
    for (const h of holdings) {
      const sector = MARKET_CATALOG.find((i) => i.symbol === h.symbol)?.sector ?? 'Unclassified';
      groups.set(sector, (groups.get(sector) ?? 0) + h.value);
    }
    const largest = total ? Math.max(...holdings.map((h) => h.value / total)) : 0;
    return reply({
      score: Math.round((1 - largest) * 100),
      rating: largest > 0.5 ? 'High concentration' : 'Illustrative allocation',
      total_value: total,
      by_type: total ? [{ name: 'Sample holdings', percent: 100 }] : [],
      by_sector: [...groups].map(([name, value]) => ({
        name,
        percent: total ? (value / total) * 100 : 0,
      })),
      warnings: [],
      unclassified: holdings
        .filter((h) => !MARKET_CATALOG.some((i) => i.symbol === h.symbol))
        .map((h) => h.symbol),
    });
  }
  // Account, feed, AI and unknown operations fail closed, without contacting a server.
  return reply({ message: 'This feature is unavailable in the public demo.' }, 404);
};

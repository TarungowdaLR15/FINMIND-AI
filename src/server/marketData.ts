import { computeATR, computeRSI, computeSMA, type OhlcBar } from '../shared/indicators.ts';

export interface InstrumentDef {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  region: string;
  currency: string;
  category:
    | 'index'
    | 'stock'
    | 'etf'
    | 'mutual_fund'
    | 'bond'
    | 'treasury'
    | 'commodity'
    | 'fx'
    | 'crypto'
    | 'derivatives';
  isSupported?: boolean;
  provider?: string;
  weight?: number;
}

export const INSTRUMENT_CATALOG: InstrumentDef[] = [
  // Indian Indices
  { symbol: '^NSEI', name: 'NIFTY 50', exchange: 'NSE', sector: 'Benchmark', region: 'India', currency: 'INR', category: 'index', weight: 10 },
  { symbol: '^NSEBANK', name: 'NIFTY BANK', exchange: 'NSE', sector: 'Banking', region: 'India', currency: 'INR', category: 'index', weight: 8 },
  { symbol: '^CNXIT', name: 'NIFTY IT', exchange: 'NSE', sector: 'IT', region: 'India', currency: 'INR', category: 'index', weight: 7 },
  { symbol: '^NSEMDCP50', name: 'NIFTY MIDCAP 50', exchange: 'NSE', sector: 'Midcap', region: 'India', currency: 'INR', category: 'index', weight: 6 },
  { symbol: '^BSESN', name: 'SENSEX', exchange: 'BSE', sector: 'Benchmark', region: 'India', currency: 'INR', category: 'index', weight: 9 },

  // US & Global Indices
  { symbol: '^GSPC', name: 'S&P 500', exchange: 'SPX', sector: 'Benchmark', region: 'US', currency: 'USD', category: 'index', weight: 10 },
  { symbol: '^IXIC', name: 'NASDAQ Composite', exchange: 'NASDAQ', sector: 'Technology', region: 'US', currency: 'USD', category: 'index', weight: 9 },
  { symbol: '^DJI', name: 'Dow Jones Industrial', exchange: 'NYSE', sector: 'Benchmark', region: 'US', currency: 'USD', category: 'index', weight: 8 },
  { symbol: '^FTSE', name: 'FTSE 100', exchange: 'LSE', sector: 'Benchmark', region: 'Europe', currency: 'GBP', category: 'index', weight: 6 },
  { symbol: '^GDAXI', name: 'DAX', exchange: 'XETRA', sector: 'Benchmark', region: 'Europe', currency: 'EUR', category: 'index', weight: 6 },
  { symbol: '^FCHI', name: 'CAC 40', exchange: 'EURONEXT', sector: 'Benchmark', region: 'Europe', currency: 'EUR', category: 'index', weight: 6 },
  { symbol: '^N225', name: 'Nikkei 225', exchange: 'TSE', sector: 'Benchmark', region: 'Asia', currency: 'JPY', category: 'index', weight: 7 },
  { symbol: '^HSI', name: 'Hang Seng', exchange: 'HKEX', sector: 'Benchmark', region: 'Asia', currency: 'HKD', category: 'index', weight: 6 },

  // ETFs (India & Global)
  { symbol: 'NIFTYBEES.NS', name: 'Nippon India ETF Nifty BeES', exchange: 'NSE', sector: 'Broad Market ETF', region: 'India', currency: 'INR', category: 'etf', weight: 7 },
  { symbol: 'BANKBEES.NS', name: 'Nippon India ETF Bank BeES', exchange: 'NSE', sector: 'Banking ETF', region: 'India', currency: 'INR', category: 'etf', weight: 5 },
  { symbol: 'GOLDBEES.NS', name: 'Nippon India ETF Gold BeES', exchange: 'NSE', sector: 'Gold ETF', region: 'India', currency: 'INR', category: 'etf', weight: 5 },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF', exchange: 'NYSE', sector: 'Broad Market ETF', region: 'US', currency: 'USD', category: 'etf', weight: 8 },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust', exchange: 'NASDAQ', sector: 'Technology ETF', region: 'US', currency: 'USD', category: 'etf', weight: 7 },
  { symbol: 'GLD', name: 'SPDR Gold Shares', exchange: 'NYSE', sector: 'Gold ETF', region: 'US', currency: 'USD', category: 'etf', weight: 6 },

  // Treasuries & Bonds
  { symbol: '^TNX', name: 'US 10-Year Treasury Yield', exchange: 'CBOE', sector: 'Sovereign Yield', region: 'US', currency: 'USD', category: 'treasury', weight: 7 },
  { symbol: '^TYX', name: 'US 30-Year Treasury Yield', exchange: 'CBOE', sector: 'Sovereign Yield', region: 'US', currency: 'USD', category: 'treasury', weight: 5 },
  { symbol: 'TLT', name: 'iShares 20+ Year Treasury Bond ETF', exchange: 'NASDAQ', sector: 'Treasury Bonds', region: 'US', currency: 'USD', category: 'bond', weight: 6 },

  // Commodities
  { symbol: 'GC=F', name: 'Gold Futures', exchange: 'COMEX', sector: 'Precious Metals', region: 'Commodities', currency: 'USD', category: 'commodity', weight: 7 },
  { symbol: 'SI=F', name: 'Silver Futures', exchange: 'COMEX', sector: 'Precious Metals', region: 'Commodities', currency: 'USD', category: 'commodity', weight: 5 },
  { symbol: 'BZ=F', name: 'Brent Crude Oil', exchange: 'ICE', sector: 'Energy', region: 'Commodities', currency: 'USD', category: 'commodity', weight: 7 },
  { symbol: 'CL=F', name: 'WTI Crude Oil', exchange: 'NYMEX', sector: 'Energy', region: 'Commodities', currency: 'USD', category: 'commodity', weight: 6 },
  { symbol: 'NG=F', name: 'Natural Gas Futures', exchange: 'NYMEX', sector: 'Energy', region: 'Commodities', currency: 'USD', category: 'commodity', weight: 5 },

  // Forex Pairs
  { symbol: 'INR=X', name: 'USD / INR', exchange: 'FX', sector: 'Currency', region: 'FX', currency: 'INR', category: 'fx', weight: 7 },
  { symbol: 'EURINR=X', name: 'EUR / INR', exchange: 'FX', sector: 'Currency', region: 'FX', currency: 'INR', category: 'fx', weight: 5 },
  { symbol: 'GBPINR=X', name: 'GBP / INR', exchange: 'FX', sector: 'Currency', region: 'FX', currency: 'INR', category: 'fx', weight: 4 },
  { symbol: 'EURUSD=X', name: 'EUR / USD', exchange: 'FX', sector: 'Currency', region: 'FX', currency: 'USD', category: 'fx', weight: 6 },
  { symbol: 'GBPUSD=X', name: 'GBP / USD', exchange: 'FX', sector: 'Currency', region: 'FX', currency: 'USD', category: 'fx', weight: 5 },
  { symbol: 'USDJPY=X', name: 'USD / JPY', exchange: 'FX', sector: 'Currency', region: 'FX', currency: 'JPY', category: 'fx', weight: 5 },

  // Supported Cryptocurrencies
  { symbol: 'BTC-USD', name: 'Bitcoin', exchange: 'CRYPTO', sector: 'Digital Asset', region: 'Crypto', currency: 'USD', category: 'crypto', provider: 'Yahoo Finance / CoinGecko', weight: 8 },
  { symbol: 'ETH-USD', name: 'Ethereum', exchange: 'CRYPTO', sector: 'Digital Asset', region: 'Crypto', currency: 'USD', category: 'crypto', provider: 'Yahoo Finance / CoinGecko', weight: 7 },
  { symbol: 'SOL-USD', name: 'Solana', exchange: 'CRYPTO', sector: 'Digital Asset', region: 'Crypto', currency: 'USD', category: 'crypto', provider: 'Yahoo Finance / CoinGecko', weight: 5 },

  // Major Indian Equities (NSE & BSE)
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries', exchange: 'NSE', sector: 'Energy', region: 'India', currency: 'INR', category: 'stock', weight: 10 },
  { symbol: 'TCS.NS', name: 'Tata Consultancy Services', exchange: 'NSE', sector: 'IT', region: 'India', currency: 'INR', category: 'stock', weight: 9 },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank', exchange: 'NSE', sector: 'Banking', region: 'India', currency: 'INR', category: 'stock', weight: 9 },
  { symbol: 'ICICIBANK.NS', name: 'ICICI Bank', exchange: 'NSE', sector: 'Banking', region: 'India', currency: 'INR', category: 'stock', weight: 8 },
  { symbol: 'BHARTIARTL.NS', name: 'Bharti Airtel', exchange: 'NSE', sector: 'Telecom', region: 'India', currency: 'INR', category: 'stock', weight: 7 },
  { symbol: 'INFY.NS', name: 'Infosys', exchange: 'NSE', sector: 'IT', region: 'India', currency: 'INR', category: 'stock', weight: 7 },
  { symbol: 'SBIN.NS', name: 'State Bank of India', exchange: 'NSE', sector: 'Banking', region: 'India', currency: 'INR', category: 'stock', weight: 7 },
  { symbol: 'ITC.NS', name: 'ITC Ltd', exchange: 'NSE', sector: 'FMCG', region: 'India', currency: 'INR', category: 'stock', weight: 6 },
  { symbol: 'LT.NS', name: 'Larsen & Toubro', exchange: 'NSE', sector: 'Infrastructure', region: 'India', currency: 'INR', category: 'stock', weight: 6 },
  { symbol: 'KOTAKBANK.NS', name: 'Kotak Mahindra Bank', exchange: 'NSE', sector: 'Banking', region: 'India', currency: 'INR', category: 'stock', weight: 5 },
  { symbol: 'HINDUNILVR.NS', name: 'Hindustan Unilever', exchange: 'NSE', sector: 'FMCG', region: 'India', currency: 'INR', category: 'stock', weight: 5 },
  { symbol: 'SUNPHARMA.NS', name: 'Sun Pharma', exchange: 'NSE', sector: 'Pharma', region: 'India', currency: 'INR', category: 'stock', weight: 5 },
  { symbol: 'MARUTI.NS', name: 'Maruti Suzuki', exchange: 'NSE', sector: 'Automobile', region: 'India', currency: 'INR', category: 'stock', weight: 5 },
  { symbol: 'M&M.NS', name: 'Mahindra & Mahindra', exchange: 'NSE', sector: 'Automobile', region: 'India', currency: 'INR', category: 'stock', weight: 5 },
  { symbol: 'TATASTEEL.NS', name: 'Tata Steel', exchange: 'NSE', sector: 'Metals', region: 'India', currency: 'INR', category: 'stock', weight: 4 },
  { symbol: 'NTPC.NS', name: 'NTPC Ltd', exchange: 'NSE', sector: 'Energy', region: 'India', currency: 'INR', category: 'stock', weight: 5 },
  { symbol: 'WIPRO.NS', name: 'Wipro Ltd', exchange: 'NSE', sector: 'IT', region: 'India', currency: 'INR', category: 'stock', weight: 4 },
  { symbol: 'RELIANCE.BO', name: 'Reliance Industries (BSE)', exchange: 'BSE', sector: 'Energy', region: 'India', currency: 'INR', category: 'stock', weight: 4 },

  // Major Global Equities (US)
  { symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ', sector: 'Technology', region: 'US', currency: 'USD', category: 'stock', weight: 10 },
  { symbol: 'MSFT', name: 'Microsoft Corp.', exchange: 'NASDAQ', sector: 'Technology', region: 'US', currency: 'USD', category: 'stock', weight: 10 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', exchange: 'NASDAQ', sector: 'Technology', region: 'US', currency: 'USD', category: 'stock', weight: 9 },
  { symbol: 'AMZN', name: 'Amazon.com', exchange: 'NASDAQ', sector: 'Consumer', region: 'US', currency: 'USD', category: 'stock', weight: 8 },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', exchange: 'NASDAQ', sector: 'Technology', region: 'US', currency: 'USD', category: 'stock', weight: 8 },
  { symbol: 'JPM', name: 'JPMorgan Chase', exchange: 'NYSE', sector: 'Banking', region: 'US', currency: 'USD', category: 'stock', weight: 6 },

  // Additional Verified Global Indices (7 Continents)
  { symbol: '^GSPTSE', name: 'S&P/TSX Composite', exchange: 'TSX', sector: 'Benchmark', region: 'Canada', currency: 'CAD', category: 'index', weight: 7 },
  { symbol: '^MXX', name: 'IPC Mexico', exchange: 'BMV', sector: 'Benchmark', region: 'Mexico', currency: 'MXN', category: 'index', weight: 5 },
  { symbol: '^BVSP', name: 'Ibovespa', exchange: 'B3', sector: 'Benchmark', region: 'Brazil', currency: 'BRL', category: 'index', weight: 6 },
  { symbol: '^SSMI', name: 'Swiss Market Index', exchange: 'SIX', sector: 'Benchmark', region: 'Switzerland', currency: 'CHF', category: 'index', weight: 6 },
  { symbol: '000001.SS', name: 'SSE Composite', exchange: 'SSE', sector: 'Benchmark', region: 'China', currency: 'CNY', category: 'index', weight: 7 },
  { symbol: '399001.SZ', name: 'SZSE Component', exchange: 'SZSE', sector: 'Benchmark', region: 'China', currency: 'CNY', category: 'index', weight: 6 },
  { symbol: '^KS11', name: 'KOSPI', exchange: 'KRX', sector: 'Benchmark', region: 'South Korea', currency: 'KRW', category: 'index', weight: 6 },
  { symbol: '^TWII', name: 'TAIEX', exchange: 'TWSE', sector: 'Benchmark', region: 'Taiwan', currency: 'TWD', category: 'index', weight: 6 },
  { symbol: '^STI', name: 'Straits Times Index', exchange: 'SGX', sector: 'Benchmark', region: 'Singapore', currency: 'SGD', category: 'index', weight: 5 },
  { symbol: '^JKSE', name: 'IDX Composite', exchange: 'IDX', sector: 'Benchmark', region: 'Indonesia', currency: 'IDR', category: 'index', weight: 5 },
  { symbol: '^KLSE', name: 'FTSE Bursa KLCI', exchange: 'BURSA', sector: 'Benchmark', region: 'Malaysia', currency: 'MYR', category: 'index', weight: 4 },
  { symbol: '^TASI.SR', name: 'Tadawul All Share', exchange: 'TADAWUL', sector: 'Benchmark', region: 'Saudi Arabia', currency: 'SAR', category: 'index', weight: 6 },
  { symbol: '^TA125.TA', name: 'TA-125 Index', exchange: 'TASE', sector: 'Benchmark', region: 'Israel', currency: 'ILS', category: 'index', weight: 4 },
  { symbol: '^J203.JO', name: 'FTSE/JSE All Share', exchange: 'JSE', sector: 'Benchmark', region: 'South Africa', currency: 'ZAR', category: 'index', weight: 5 },
  { symbol: '^AXJO', name: 'S&P/ASX 200', exchange: 'ASX', sector: 'Benchmark', region: 'Australia', currency: 'AUD', category: 'index', weight: 6 },
  { symbol: '^NZ50', name: 'S&P/NZX 50', exchange: 'NZX', sector: 'Benchmark', region: 'New Zealand', currency: 'NZD', category: 'index', weight: 4 },

  // Flagship International Equities (Verified HTTP 200)
  { symbol: 'SHOP.TO', name: 'Shopify Inc.', exchange: 'TSX', sector: 'Technology', region: 'Canada', currency: 'CAD', category: 'stock', weight: 6 },
  { symbol: 'WALMEX.MX', name: 'Walmart de México', exchange: 'BMV', sector: 'Consumer', region: 'Mexico', currency: 'MXN', category: 'stock', weight: 4 },
  { symbol: 'PETR4.SA', name: 'Petrobras', exchange: 'B3', sector: 'Energy', region: 'Brazil', currency: 'BRL', category: 'stock', weight: 5 },
  { symbol: 'NESN.SW', name: 'Nestlé S.A.', exchange: 'SIX', sector: 'Consumer', region: 'Switzerland', currency: 'CHF', category: 'stock', weight: 6 },
  { symbol: '7203.T', name: 'Toyota Motor Corp.', exchange: 'TSE', sector: 'Automobile', region: 'Japan', currency: 'JPY', category: 'stock', weight: 7 },
  { symbol: '0700.HK', name: 'Tencent Holdings', exchange: 'HKEX', sector: 'Technology', region: 'Hong Kong', currency: 'HKD', category: 'stock', weight: 7 },
  { symbol: '2222.SR', name: 'Saudi Aramco', exchange: 'TADAWUL', sector: 'Energy', region: 'Saudi Arabia', currency: 'SAR', category: 'stock', weight: 7 },
  { symbol: 'NPN.JO', name: 'Naspers Ltd', exchange: 'JSE', sector: 'Technology', region: 'South Africa', currency: 'ZAc', category: 'stock', weight: 5 },
  { symbol: 'BHP.AX', name: 'BHP Group', exchange: 'ASX', sector: 'Metals', region: 'Australia', currency: 'AUD', category: 'stock', weight: 6 },

  // Honestly flagged restricted / license-required / 404 categories
  { symbol: '^DFMGI', name: 'DFM General Index', exchange: 'DFM', sector: 'Benchmark', region: 'UAE', currency: 'AED', category: 'index', isSupported: false, provider: 'Upstream HTTP 404 (MENA license required)', weight: 1 },
  { symbol: '^ADI', name: 'FTSE ADX General Index', exchange: 'ADX', sector: 'Benchmark', region: 'UAE', currency: 'AED', category: 'index', isSupported: false, provider: 'Upstream HTTP 404 (MENA license required)', weight: 1 },
  { symbol: 'NSE:FO_CHAIN', name: 'NSE Futures & Options Live Chain', exchange: 'NSE', sector: 'Derivatives', region: 'India', currency: 'INR', category: 'derivatives', isSupported: false, provider: 'Requires Licensed Exchange Feed', weight: 1 },
  { symbol: 'AMFI:DIRECT_MF', name: 'AMFI Direct Mutual Fund NAV Feed', exchange: 'AMFI', sector: 'Mutual Funds', region: 'India', currency: 'INR', category: 'mutual_fund', isSupported: false, provider: 'Blocked in Sandbox Network', weight: 1 },
  { symbol: 'IN:CORP_BONDS', name: 'Indian Corporate Bond Quotes', exchange: 'NSE/BSE', sector: 'Fixed Income', region: 'India', currency: 'INR', category: 'bond', isSupported: false, provider: 'Requires Institutional Feed', weight: 1 },
];

export interface OhlcResponse {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  timezone: string;
  instrumentType: string;
  regularMarketPrice: number | null;
  previousClose: number | null;
  change: number | null;
  changePct: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  regularMarketTime: string | null;
  interval: string;
  range: string;
  provider: string;
  dataStatus: 'delayed' | 'historical' | 'unavailable';
  bars: OhlcBar[];
}

export interface ScreenerRow {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  region: string;
  currency: string;
  weight: number;
  price: number | null;
  change: number | null;
  changePct: number | null;
  periodReturnPct: number | null;
  volume: number | null;
  high52w: number | null;
  low52w: number | null;
  rsi14: number | null;
  sma50: number | null;
  atr14: number | null;
  trend: 'Above SMA50' | 'Below SMA50' | 'Insufficient Data';
  asOf: string | null;
  status: 'delayed' | 'historical' | 'unavailable';
}

const VALID_INTERVALS = new Set(['1m', '5m', '15m', '30m', '60m', '1d', '1wk', '1mo']);
const VALID_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max']);

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const MAX_CACHE_ENTRIES = 400;
const cache = new Map<string, CacheEntry<unknown>>();
const inFlightOhlc = new Map<string, Promise<OhlcResponse>>();

function getCached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

interface YahooChartPayload {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        currency?: string;
        exchangeName?: string;
        fullExchangeName?: string;
        instrumentType?: string;
        timezone?: string;
        exchangeTimezoneName?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
        regularMarketTime?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

export async function fetchYahooOhlc(
  rawSymbol: string,
  range = '6mo',
  interval = '1d'
): Promise<OhlcResponse> {
  const symbol = rawSymbol.trim().toUpperCase();
  const safeInterval = VALID_INTERVALS.has(interval) ? interval : '1d';
  const safeRange = VALID_RANGES.has(range) ? range : '6mo';
  const cacheKey = `ohlc:${symbol}:${safeRange}:${safeInterval}`;
  const cached = getCached<OhlcResponse>(cacheKey);
  if (cached) return cached;

  const existingFlight = inFlightOhlc.get(cacheKey);
  if (existingFlight) return existingFlight;

  const runFetch = async (): Promise<OhlcResponse> => {
  const catalogMatch = INSTRUMENT_CATALOG.find((i) => i.symbol.toUpperCase() === symbol);

  if (catalogMatch?.isSupported === false) {
    return {
      symbol,
      name: catalogMatch.name,
      exchange: catalogMatch.exchange,
      currency: catalogMatch.currency,
      timezone: 'UTC',
      instrumentType: catalogMatch.category,
      regularMarketPrice: null,
      previousClose: null,
      change: null,
      changePct: null,
      fiftyTwoWeekHigh: null,
      fiftyTwoWeekLow: null,
      regularMarketTime: null,
      interval: safeInterval,
      range: safeRange,
      provider: catalogMatch.provider || 'Unsupported Feed',
      dataStatus: 'unavailable',
      bars: [],
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(safeInterval)}&range=${encodeURIComponent(safeRange)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; FINMIND-AI/2.0)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Upstream status ${res.status}`);
    }

    const json = (await res.json()) as YahooChartPayload;
    const result = json.chart?.result?.[0];
    if (!result || !result.meta) {
      throw new Error('No chart result returned');
    }

    const meta = result.meta;
    const timestamps = result.timestamp ?? [];
    const quote = result.indicators?.quote?.[0];

    const bars: OhlcBar[] = [];
    const seenTime = new Set<number>();
    if (quote && timestamps.length > 0) {
      for (let i = 0; i < timestamps.length; i++) {
        const t = timestamps[i];
        const o = quote.open?.[i];
        const h = quote.high?.[i];
        const l = quote.low?.[i];
        const c = quote.close?.[i];
        const v = quote.volume?.[i] ?? 0;
        if (
          typeof t !== 'number' ||
          typeof o !== 'number' ||
          typeof h !== 'number' ||
          typeof l !== 'number' ||
          typeof c !== 'number' ||
          !Number.isFinite(o) ||
          !Number.isFinite(h) ||
          !Number.isFinite(l) ||
          !Number.isFinite(c) ||
          seenTime.has(t)
        ) {
          continue;
        }
        seenTime.add(t);
        bars.push({
          time: t,
          open: Number(o.toFixed(4)),
          high: Number(h.toFixed(4)),
          low: Number(l.toFixed(4)),
          close: Number(c.toFixed(4)),
          volume: typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0,
        });
      }
    }
    bars.sort((a, b) => a.time - b.time);

    const price =
      typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
        ? meta.regularMarketPrice
        : bars.length > 0
          ? bars[bars.length - 1].close
          : null;

    const prevClose =
      typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose)
        ? meta.previousClose
        : typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)
          ? meta.chartPreviousClose
          : bars.length > 1
            ? bars[bars.length - 2].close
            : null;

    const change = price !== null && prevClose !== null ? Number((price - prevClose).toFixed(4)) : null;
    const changePct =
      change !== null && prevClose !== null && prevClose !== 0
        ? Number(((change / prevClose) * 100).toFixed(2))
        : null;

    const out: OhlcResponse = {
      symbol: meta.symbol || symbol,
      name: catalogMatch?.name || meta.symbol || symbol,
      exchange: meta.fullExchangeName || meta.exchangeName || catalogMatch?.exchange || 'Market',
      currency: meta.currency || catalogMatch?.currency || 'USD',
      timezone: meta.exchangeTimezoneName || meta.timezone || 'UTC',
      instrumentType: meta.instrumentType || catalogMatch?.category || 'EQUITY',
      regularMarketPrice: price,
      previousClose: prevClose,
      change,
      changePct,
      fiftyTwoWeekHigh:
        typeof meta.fiftyTwoWeekHigh === 'number' ? meta.fiftyTwoWeekHigh : null,
      fiftyTwoWeekLow:
        typeof meta.fiftyTwoWeekLow === 'number' ? meta.fiftyTwoWeekLow : null,
      regularMarketTime:
        typeof meta.regularMarketTime === 'number'
          ? new Date(meta.regularMarketTime * 1000).toISOString()
          : bars.length > 0
            ? new Date(bars[bars.length - 1].time * 1000).toISOString()
            : null,
      interval: safeInterval,
      range: safeRange,
      provider: 'Yahoo Finance Chart Feed (Delayed)',
      dataStatus: bars.length > 0 ? (safeInterval.includes('m') ? 'delayed' : 'historical') : 'unavailable',
      bars,
    };

    const ttl = safeInterval.includes('m') ? 60_000 : 180_000;
    setCached(cacheKey, out, ttl);
    return out;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const unavailable: OhlcResponse = {
      symbol,
      name: catalogMatch?.name || symbol,
      exchange: catalogMatch?.exchange || 'Unknown',
      currency: catalogMatch?.currency || 'USD',
      timezone: 'UTC',
      instrumentType: catalogMatch?.category || 'EQUITY',
      regularMarketPrice: null,
      previousClose: null,
      change: null,
      changePct: null,
      fiftyTwoWeekHigh: null,
      fiftyTwoWeekLow: null,
      regularMarketTime: null,
      interval: safeInterval,
      range: safeRange,
      provider: 'Yahoo Finance Chart Feed',
      dataStatus: 'unavailable',
      bars: [],
    };
    if (msg.includes('404')) {
      setCached(cacheKey, unavailable, 600_000);
      console.warn(`Market OHLC unavailable (404) for ${symbol}; cached as unavailable.`);
    } else {
      console.error(`Market OHLC fetch failed for ${symbol}:`, msg);
    }
    return unavailable;
  } finally {
    clearTimeout(timer);
  }
  };

  const flight = runFetch().finally(() => {
    inFlightOhlc.delete(cacheKey);
  });
  inFlightOhlc.set(cacheKey, flight);
  return flight;
}

async function runWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function fetchBatchScreenerRows(
  universe: 'indices' | 'india' | 'us' | 'all',
  periodRange: '5d' | '1mo' | '3mo' | '6mo' = '3mo'
): Promise<ScreenerRow[]> {
  const cacheKey = `batch:${universe}:${periodRange}`;
  const cached = getCached<ScreenerRow[]>(cacheKey);
  if (cached) return cached;

  const list = INSTRUMENT_CATALOG.filter((i) => {
    if (i.isSupported === false) return false;
    if (universe === 'indices') return i.category === 'index' || i.category === 'commodity' || i.category === 'fx';
    if (universe === 'india') return i.region === 'India' && i.category === 'stock';
    if (universe === 'us') return i.region === 'US' && i.category === 'stock';
    return i.category === 'stock';
  });

  const rows = await runWithConcurrency(list, 6, async (inst): Promise<ScreenerRow> => {
    const ohlc = await fetchYahooOhlc(inst.symbol, periodRange, '1d');
    const bars = ohlc.bars;
    const rsiArr = computeRSI(bars, 14);
    const sma50Arr = computeSMA(bars, 50);
    const atrArr = computeATR(bars, 14);
    const latestRsi = rsiArr.length > 0 ? rsiArr[rsiArr.length - 1].value : null;
    const latestSma50 = sma50Arr.length > 0 ? sma50Arr[sma50Arr.length - 1].value : null;
    const latestAtr = atrArr.length > 0 ? atrArr[atrArr.length - 1].value : null;
    const lastVol = bars.length > 0 ? bars[bars.length - 1].volume : null;

    // 1-day change calculated from last two daily bars when available
    let dayChange = ohlc.change;
    let dayChangePct = ohlc.changePct;
    if (bars.length >= 2) {
      const last = bars[bars.length - 1].close;
      const prev = bars[bars.length - 2].close;
      if (prev > 0) {
        dayChange = Number((last - prev).toFixed(2));
        dayChangePct = Number((((last - prev) / prev) * 100).toFixed(2));
      }
    }

    let periodReturnPct: number | null = null;
    if (bars.length >= 2 && bars[0].close > 0) {
      periodReturnPct = Number((((bars[bars.length - 1].close - bars[0].close) / bars[0].close) * 100).toFixed(2));
    }

    let trend: ScreenerRow['trend'] = 'Insufficient Data';
    if (ohlc.regularMarketPrice !== null && latestSma50 !== null) {
      trend = ohlc.regularMarketPrice >= latestSma50 ? 'Above SMA50' : 'Below SMA50';
    }

    return {
      symbol: inst.symbol,
      name: inst.name,
      exchange: inst.exchange,
      sector: inst.sector,
      region: inst.region,
      currency: inst.currency,
      weight: inst.weight ?? 5,
      price: ohlc.regularMarketPrice,
      change: dayChange,
      changePct: dayChangePct,
      periodReturnPct,
      volume: lastVol,
      high52w: ohlc.fiftyTwoWeekHigh,
      low52w: ohlc.fiftyTwoWeekLow,
      rsi14: latestRsi,
      sma50: latestSma50,
      atr14: latestAtr,
      trend,
      asOf: ohlc.regularMarketTime,
      status: ohlc.dataStatus,
    };
  });

  setCached(cacheKey, rows, 120_000);
  return rows;
}

export async function searchSymbols(query: string): Promise<Array<{
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  currency: string;
}>> {
  const q = query.trim().toLowerCase();
  const localMatches = INSTRUMENT_CATALOG.filter(
    (i) =>
      !q ||
      i.symbol.toLowerCase().includes(q) ||
      i.name.toLowerCase().includes(q) ||
      i.sector.toLowerCase().includes(q)
  ).map((i) => ({
    symbol: i.symbol,
    name: i.name,
    exchange: i.exchange,
    sector: i.sector,
    currency: i.currency,
  }));

  if (!q || localMatches.length >= 6) return localMatches.slice(0, 12);

  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query.trim())}&quotesCount=8&newsCount=0`,
      { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FINMIND-AI/2.0)' } }
    );
    if (!res.ok) return localMatches;
    const json = (await res.json()) as {
      quotes?: Array<{ symbol?: string; shortname?: string; longname?: string; exchange?: string; sector?: string }>;
    };
    const seen = new Set(localMatches.map((m) => m.symbol.toUpperCase()));
    const merged = [...localMatches];
    for (const item of json.quotes ?? []) {
      if (!item.symbol || seen.has(item.symbol.toUpperCase())) continue;
      seen.add(item.symbol.toUpperCase());
      merged.push({
        symbol: item.symbol,
        name: item.shortname || item.longname || item.symbol,
        exchange: item.exchange || 'Market',
        sector: item.sector || 'Equity',
        currency: item.symbol.endsWith('.NS') || item.symbol.endsWith('.BO') ? 'INR' : 'USD',
      });
    }
    return merged.slice(0, 12);
  } catch {
    return localMatches;
  }
}

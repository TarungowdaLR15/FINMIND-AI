export type Continent =
  | 'North America'
  | 'South America'
  | 'Europe'
  | 'Asia'
  | 'Middle East'
  | 'Africa'
  | 'Oceania';

export type ExchangeSupportLevel =
  | 'delayed'
  | 'partial'
  | 'historical_only'
  | 'not_supported';

export interface GlobalExchangeDef {
  mic: string; // ISO 10383 Market Identifier Code
  code: string;
  name: string;
  country: string;
  continent: Continent;
  currency: string;
  timezone: string;
  openTime: string; // HH:MM local time
  closeTime: string; // HH:MM local time
  tradingDays: number[]; // 0=Sun..6=Sat
  benchmarkSymbol: string;
  benchmarkName: string;
  provider: string;
  supportLevel: ExchangeSupportLevel;
  intradayAvailable: boolean;
  notes: string;
}

export const GLOBAL_EXCHANGES: GlobalExchangeDef[] = [
  // North America
  {
    mic: 'XNYS',
    code: 'NYSE',
    name: 'New York Stock Exchange',
    country: 'United States',
    continent: 'North America',
    currency: 'USD',
    timezone: 'America/New_York',
    openTime: '09:30',
    closeTime: '16:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^DJI',
    benchmarkName: 'Dow Jones Industrial',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Equities, ETFs & indices verified via delayed public chart feed.',
  },
  {
    mic: 'XNAS',
    code: 'NASDAQ',
    name: 'Nasdaq Stock Market',
    country: 'United States',
    continent: 'North America',
    currency: 'USD',
    timezone: 'America/New_York',
    openTime: '09:30',
    closeTime: '16:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^IXIC',
    benchmarkName: 'NASDAQ Composite',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'US equities, ETFs & tech benchmarks verified via delayed feed.',
  },
  {
    mic: 'XTSE',
    code: 'TSX',
    name: 'Toronto Stock Exchange',
    country: 'Canada',
    continent: 'North America',
    currency: 'CAD',
    timezone: 'America/Toronto',
    openTime: '09:30',
    closeTime: '16:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^GSPTSE',
    benchmarkName: 'S&P/TSX Composite',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for index & .TO equities.',
  },
  {
    mic: 'XMEX',
    code: 'BMV',
    name: 'Bolsa Mexicana de Valores',
    country: 'Mexico',
    continent: 'North America',
    currency: 'MXN',
    timezone: 'America/Mexico_City',
    openTime: '08:30',
    closeTime: '15:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^MXX',
    benchmarkName: 'IPC Mexico',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^MXX & .MX equities.',
  },

  // South America
  {
    mic: 'BVMF',
    code: 'B3',
    name: 'Brasil, Bolsa, Balcão',
    country: 'Brazil',
    continent: 'South America',
    currency: 'BRL',
    timezone: 'America/Sao_Paulo',
    openTime: '10:00',
    closeTime: '17:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^BVSP',
    benchmarkName: 'Ibovespa',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^BVSP & .SA equities.',
  },

  // Europe
  {
    mic: 'XLON',
    code: 'LSE',
    name: 'London Stock Exchange',
    country: 'United Kingdom',
    continent: 'Europe',
    currency: 'GBP',
    timezone: 'Europe/London',
    openTime: '08:00',
    closeTime: '16:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^FTSE',
    benchmarkName: 'FTSE 100',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^FTSE & .L equities.',
  },
  {
    mic: 'XPAR',
    code: 'EURONEXT',
    name: 'Euronext Paris',
    country: 'France',
    continent: 'Europe',
    currency: 'EUR',
    timezone: 'Europe/Paris',
    openTime: '09:00',
    closeTime: '17:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^FCHI',
    benchmarkName: 'CAC 40',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^FCHI & .PA equities.',
  },
  {
    mic: 'XETR',
    code: 'XETRA',
    name: 'Deutsche Börse XETRA',
    country: 'Germany',
    continent: 'Europe',
    currency: 'EUR',
    timezone: 'Europe/Berlin',
    openTime: '09:00',
    closeTime: '17:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^GDAXI',
    benchmarkName: 'DAX 40',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^GDAXI & .DE equities.',
  },
  {
    mic: 'XSWX',
    code: 'SIX',
    name: 'SIX Swiss Exchange',
    country: 'Switzerland',
    continent: 'Europe',
    currency: 'CHF',
    timezone: 'Europe/Zurich',
    openTime: '09:00',
    closeTime: '17:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^SSMI',
    benchmarkName: 'SMI',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^SSMI & .SW equities.',
  },

  // Asia
  {
    mic: 'XNSE',
    code: 'NSE',
    name: 'National Stock Exchange of India',
    country: 'India',
    continent: 'Asia',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    openTime: '09:15',
    closeTime: '15:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^NSEI',
    benchmarkName: 'NIFTY 50',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Cash equities, ETFs & indices verified. F&O chain requires licensed feed.',
  },
  {
    mic: 'XBOM',
    code: 'BSE',
    name: 'Bombay Stock Exchange',
    country: 'India',
    continent: 'Asia',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    openTime: '09:15',
    closeTime: '15:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^BSESN',
    benchmarkName: 'SENSEX',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^BSESN & .BO equities.',
  },
  {
    mic: 'XTKS',
    code: 'TSE',
    name: 'Tokyo Stock Exchange',
    country: 'Japan',
    continent: 'Asia',
    currency: 'JPY',
    timezone: 'Asia/Tokyo',
    openTime: '09:00',
    closeTime: '15:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^N225',
    benchmarkName: 'Nikkei 225',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^N225 & .T equities.',
  },
  {
    mic: 'XHKG',
    code: 'HKEX',
    name: 'Hong Kong Exchanges & Clearing',
    country: 'Hong Kong',
    continent: 'Asia',
    currency: 'HKD',
    timezone: 'Asia/Hong_Kong',
    openTime: '09:30',
    closeTime: '16:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^HSI',
    benchmarkName: 'Hang Seng',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^HSI & .HK equities.',
  },
  {
    mic: 'XSHG',
    code: 'SSE',
    name: 'Shanghai Stock Exchange',
    country: 'China',
    continent: 'Asia',
    currency: 'CNY',
    timezone: 'Asia/Shanghai',
    openTime: '09:30',
    closeTime: '15:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '000001.SS',
    benchmarkName: 'SSE Composite',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: false,
    notes: 'Verified HTTP 200 daily/delayed index data.',
  },
  {
    mic: 'XSHE',
    code: 'SZSE',
    name: 'Shenzhen Stock Exchange',
    country: 'China',
    continent: 'Asia',
    currency: 'CNY',
    timezone: 'Asia/Shanghai',
    openTime: '09:30',
    closeTime: '15:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '399001.SZ',
    benchmarkName: 'SZSE Component',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: false,
    notes: 'Verified HTTP 200 daily/delayed index data.',
  },
  {
    mic: 'XKRX',
    code: 'KRX',
    name: 'Korea Exchange',
    country: 'South Korea',
    continent: 'Asia',
    currency: 'KRW',
    timezone: 'Asia/Seoul',
    openTime: '09:00',
    closeTime: '15:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^KS11',
    benchmarkName: 'KOSPI',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^KS11.',
  },
  {
    mic: 'XTAI',
    code: 'TWSE',
    name: 'Taiwan Stock Exchange',
    country: 'Taiwan',
    continent: 'Asia',
    currency: 'TWD',
    timezone: 'Asia/Taipei',
    openTime: '09:00',
    closeTime: '13:30',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^TWII',
    benchmarkName: 'TAIEX',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^TWII.',
  },
  {
    mic: 'XSES',
    code: 'SGX',
    name: 'Singapore Exchange',
    country: 'Singapore',
    continent: 'Asia',
    currency: 'SGD',
    timezone: 'Asia/Singapore',
    openTime: '09:00',
    closeTime: '17:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^STI',
    benchmarkName: 'Straits Times Index',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^STI.',
  },
  {
    mic: 'XIDX',
    code: 'IDX',
    name: 'Indonesia Stock Exchange',
    country: 'Indonesia',
    continent: 'Asia',
    currency: 'IDR',
    timezone: 'Asia/Jakarta',
    openTime: '09:00',
    closeTime: '16:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^JKSE',
    benchmarkName: 'IDX Composite',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^JKSE.',
  },
  {
    mic: 'XKLS',
    code: 'BURSA',
    name: 'Bursa Malaysia',
    country: 'Malaysia',
    continent: 'Asia',
    currency: 'MYR',
    timezone: 'Asia/Kuala_Lumpur',
    openTime: '09:00',
    closeTime: '17:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^KLSE',
    benchmarkName: 'FTSE Bursa KLCI',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^KLSE.',
  },

  // Middle East
  {
    mic: 'XSAU',
    code: 'TADAWUL',
    name: 'Saudi Exchange (Tadawul)',
    country: 'Saudi Arabia',
    continent: 'Middle East',
    currency: 'SAR',
    timezone: 'Asia/Riyadh',
    openTime: '10:00',
    closeTime: '15:00',
    tradingDays: [0, 1, 2, 3, 4], // Sun-Thu
    benchmarkSymbol: '^TASI.SR',
    benchmarkName: 'TASI All Share',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^TASI.SR & .SR equities.',
  },
  {
    mic: 'XTAE',
    code: 'TASE',
    name: 'Tel Aviv Stock Exchange',
    country: 'Israel',
    continent: 'Middle East',
    currency: 'ILS',
    timezone: 'Asia/Jerusalem',
    openTime: '09:59',
    closeTime: '17:25',
    tradingDays: [0, 1, 2, 3, 4], // Sun-Thu
    benchmarkSymbol: '^TA125.TA',
    benchmarkName: 'TA-125',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^TA125.TA.',
  },
  {
    mic: 'XDFM',
    code: 'DFM',
    name: 'Dubai Financial Market',
    country: 'UAE',
    continent: 'Middle East',
    currency: 'AED',
    timezone: 'Asia/Dubai',
    openTime: '10:00',
    closeTime: '15:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^DFMGI',
    benchmarkName: 'DFM General Index',
    provider: 'Not Connected (404 Upstream)',
    supportLevel: 'not_supported',
    intradayAvailable: false,
    notes: 'Public chart feed returned HTTP 404. Requires licensed MENA feed.',
  },
  {
    mic: 'XADS',
    code: 'ADX',
    name: 'Abu Dhabi Securities Exchange',
    country: 'UAE',
    continent: 'Middle East',
    currency: 'AED',
    timezone: 'Asia/Dubai',
    openTime: '10:00',
    closeTime: '15:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^ADI',
    benchmarkName: 'FTSE ADX General',
    provider: 'Not Connected (404 Upstream)',
    supportLevel: 'not_supported',
    intradayAvailable: false,
    notes: 'Public chart feed returned HTTP 404. Requires licensed MENA feed.',
  },

  // Africa
  {
    mic: 'XJSE',
    code: 'JSE',
    name: 'Johannesburg Stock Exchange',
    country: 'South Africa',
    continent: 'Africa',
    currency: 'ZAR',
    timezone: 'Africa/Johannesburg',
    openTime: '09:00',
    closeTime: '17:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^J203.JO',
    benchmarkName: 'FTSE/JSE All Share',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^J203.JO & .JO equities.',
  },

  // Oceania
  {
    mic: 'XASX',
    code: 'ASX',
    name: 'Australian Securities Exchange',
    country: 'Australia',
    continent: 'Oceania',
    currency: 'AUD',
    timezone: 'Australia/Sydney',
    openTime: '10:00',
    closeTime: '16:00',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^AXJO',
    benchmarkName: 'S&P/ASX 200',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^AXJO & .AX equities.',
  },
  {
    mic: 'XNZE',
    code: 'NZX',
    name: "New Zealand's Exchange",
    country: 'New Zealand',
    continent: 'Oceania',
    currency: 'NZD',
    timezone: 'Pacific/Auckland',
    openTime: '10:00',
    closeTime: '16:45',
    tradingDays: [1, 2, 3, 4, 5],
    benchmarkSymbol: '^NZ50',
    benchmarkName: 'S&P/NZX 50',
    provider: 'Yahoo Finance (Delayed)',
    supportLevel: 'delayed',
    intradayAvailable: true,
    notes: 'Verified HTTP 200 delayed OHLCV for ^NZ50.',
  },
];

export interface ExchangeSessionStatus {
  status: 'OPEN' | 'CLOSED' | 'WEEKEND' | 'UNAVAILABLE';
  localTime: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function computeExchangeSessionStatus(
  exchange: GlobalExchangeDef,
  now: Date = new Date()
): ExchangeSessionStatus {
  if (exchange.supportLevel === 'not_supported') {
    return { status: 'UNAVAILABLE', localTime: '—' };
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: exchange.timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const wdStr = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
    const hh = Number(parts.find((p) => p.type === 'hour')?.value || '0') % 24;
    const mm = Number(parts.find((p) => p.type === 'minute')?.value || '0');
    const dayIdx = WEEKDAY_MAP[wdStr] ?? 1;
    const localTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

    if (!exchange.tradingDays.includes(dayIdx)) {
      return { status: 'WEEKEND', localTime };
    }
    const [oh, om] = exchange.openTime.split(':').map(Number);
    const [ch, cm] = exchange.closeTime.split(':').map(Number);
    const nowMins = hh * 60 + mm;
    const openMins = oh * 60 + om;
    const closeMins = ch * 60 + cm;

    return {
      status: nowMins >= openMins && nowMins < closeMins ? 'OPEN' : 'CLOSED',
      localTime,
    };
  } catch {
    return { status: 'CLOSED', localTime: '—' };
  }
}

export const CONTINENTS: Continent[] = [
  'North America',
  'South America',
  'Europe',
  'Asia',
  'Middle East',
  'Africa',
  'Oceania',
];

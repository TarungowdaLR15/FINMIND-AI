export interface ExchangeMeta {
  mic: string;
  code: string;
  name: string;
  country: string;
  countryCode: string;
  region:
    | 'North America'
    | 'South America'
    | 'Europe'
    | 'Asia'
    | 'Middle East'
    | 'Africa'
    | 'Oceania';
  currency: string;
  timezone: string;
  openTime: string;
  closeTime: string;
  yahooSuffix: string;
  quoteStatus: 'delayed' | 'historical_only' | 'not_supported';
  officialDirStatus: 'verified' | 'partial' | 'missing_official_source';
  officialDirSource: string;
}

/**
 * Comprehensive ISO 10383 MIC directory covering all 87+ exchanges discovered
 * in open reference sources, plus explicit quote-provider & directory honesty flags.
 */
export const EXCHANGE_DIRECTORY: Record<string, ExchangeMeta> = {
  // ── North America ──────────────────────────────────────────────────────────
  NYSE: {
    mic: 'XNYS', code: 'NYSE', name: 'New York Stock Exchange', country: 'United States', countryCode: 'US',
    region: 'North America', currency: 'USD', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'delayed', officialDirStatus: 'verified', officialDirSource: 'SEC EDGAR + Adanos FTDB',
  },
  NASDAQ: {
    mic: 'XNAS', code: 'NASDAQ', name: 'Nasdaq Stock Market', country: 'United States', countryCode: 'US',
    region: 'North America', currency: 'USD', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'delayed', officialDirStatus: 'verified', officialDirSource: 'SEC EDGAR + Adanos FTDB',
  },
  'NYSE ARCA': {
    mic: 'ARCX', code: 'NYSE ARCA', name: 'NYSE Arca', country: 'United States', countryCode: 'US',
    region: 'North America', currency: 'USD', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'delayed', officialDirStatus: 'verified', officialDirSource: 'SEC EDGAR + Adanos FTDB',
  },
  'NYSE MKT': {
    mic: 'XASE', code: 'NYSE MKT', name: 'NYSE American (MKT)', country: 'United States', countryCode: 'US',
    region: 'North America', currency: 'USD', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'delayed', officialDirStatus: 'verified', officialDirSource: 'SEC EDGAR + Adanos FTDB',
  },
  BATS: {
    mic: 'BATS', code: 'BATS', name: 'Cboe BZX Exchange (BATS)', country: 'United States', countryCode: 'US',
    region: 'North America', currency: 'USD', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Cboe BZX)',
  },
  OTC: {
    mic: 'OTCM', code: 'OTC', name: 'US OTC Markets', country: 'United States', countryCode: 'US',
    region: 'North America', currency: 'USD', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (OTC)',
  },
  NMFQS: {
    mic: 'XNMF', code: 'NMFQS', name: 'Nasdaq Mutual Fund Quotation Service', country: 'United States', countryCode: 'US',
    region: 'North America', currency: 'USD', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  TSX: {
    mic: 'XTSE', code: 'TSX', name: 'Toronto Stock Exchange', country: 'Canada', countryCode: 'CA',
    region: 'North America', currency: 'CAD', timezone: 'America/Toronto', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '.TO', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (TMX)',
  },
  TSXV: {
    mic: 'XTSX', code: 'TSXV', name: 'TSX Venture Exchange', country: 'Canada', countryCode: 'CA',
    region: 'North America', currency: 'CAD', timezone: 'America/Toronto', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '.V', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (TSXV)',
  },
  NEO: {
    mic: 'NEOE', code: 'NEO', name: 'Cboe Canada (NEO)', country: 'Canada', countryCode: 'CA',
    region: 'North America', currency: 'CAD', timezone: 'America/Toronto', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '.NE', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (NEO)',
  },
  BMV: {
    mic: 'XMEX', code: 'BMV', name: 'Bolsa Mexicana de Valores', country: 'Mexico', countryCode: 'MX',
    region: 'North America', currency: 'MXN', timezone: 'America/Mexico_City', openTime: '08:30', closeTime: '15:00',
    yahooSuffix: '.MX', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (BMV)',
  },

  // ── South America ──────────────────────────────────────────────────────────
  B3: {
    mic: 'BVMF', code: 'B3', name: 'Brasil, Bolsa, Balcão (B3)', country: 'Brazil', countryCode: 'BR',
    region: 'South America', currency: 'BRL', timezone: 'America/Sao_Paulo', openTime: '10:00', closeTime: '17:00',
    yahooSuffix: '.SA', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (B3)',
  },
  BCBA: {
    mic: 'XBUE', code: 'BCBA', name: 'Bolsa de Comercio de Buenos Aires (BYMA)', country: 'Argentina', countryCode: 'AR',
    region: 'South America', currency: 'ARS', timezone: 'America/Argentina/Buenos_Aires', openTime: '11:00', closeTime: '17:00',
    yahooSuffix: '.BA', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (BYMA)',
  },
  SSE_CL: {
    mic: 'XSGO', code: 'SSE_CL', name: 'Santiago Stock Exchange', country: 'Chile', countryCode: 'CL',
    region: 'South America', currency: 'CLP', timezone: 'America/Santiago', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '.SN', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (BCS)',
  },
  BVL: {
    mic: 'XLIM', code: 'BVL', name: 'Bolsa de Valores de Lima', country: 'Peru', countryCode: 'PE',
    region: 'South America', currency: 'PEN', timezone: 'America/Lima', openTime: '09:00', closeTime: '16:00',
    yahooSuffix: '.LM', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (BVL)',
  },
  BVC: {
    mic: 'XBOG', code: 'BVC', name: 'Bolsa de Valores de Colombia', country: 'Colombia', countryCode: 'CO',
    region: 'South America', currency: 'COP', timezone: 'America/Bogota', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '.CL', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (BVC)',
  },

  // ── Europe ─────────────────────────────────────────────────────────────────
  LSE: {
    mic: 'XLON', code: 'LSE', name: 'London Stock Exchange', country: 'United Kingdom', countryCode: 'GB',
    region: 'Europe', currency: 'GBP', timezone: 'Europe/London', openTime: '08:00', closeTime: '16:30',
    yahooSuffix: '.L', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (LSE)',
  },
  Euronext: {
    mic: 'XPAR', code: 'Euronext', name: 'Euronext Paris / Core', country: 'France', countryCode: 'FR',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Paris', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.PA', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Euronext)',
  },
  AMS: {
    mic: 'XAMS', code: 'AMS', name: 'Euronext Amsterdam', country: 'Netherlands', countryCode: 'NL',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Amsterdam', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.AS', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (AMS)',
  },
  XETRA: {
    mic: 'XETR', code: 'XETRA', name: 'Deutsche Börse XETRA', country: 'Germany', countryCode: 'DE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Berlin', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.DE', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (XETRA)',
  },
  FSX: {
    mic: 'XFRA', code: 'FSX', name: 'Frankfurt Stock Exchange', country: 'Germany', countryCode: 'DE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Berlin', openTime: '08:00', closeTime: '22:00',
    yahooSuffix: '.F', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Frankfurt)',
  },
  XSTU: {
    mic: 'XSTU', code: 'XSTU', name: 'Börse Stuttgart', country: 'Germany', countryCode: 'DE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Berlin', openTime: '08:00', closeTime: '22:00',
    yahooSuffix: '.SG', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Stuttgart)',
  },
  Munich: {
    mic: 'XMUN', code: 'Munich', name: 'Börse München', country: 'Germany', countryCode: 'DE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Berlin', openTime: '08:00', closeTime: '20:00',
    yahooSuffix: '.MU', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Munich)',
  },
  XDUS: {
    mic: 'XDUS', code: 'XDUS', name: 'Börse Düsseldorf', country: 'Germany', countryCode: 'DE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Berlin', openTime: '08:00', closeTime: '20:00',
    yahooSuffix: '.DU', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Düsseldorf)',
  },
  XHAN: {
    mic: 'XHAN', code: 'XHAN', name: 'Börse Hannover', country: 'Germany', countryCode: 'DE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Berlin', openTime: '08:00', closeTime: '20:00',
    yahooSuffix: '.HA', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  XHAM: {
    mic: 'XHAM', code: 'XHAM', name: 'Börse Hamburg', country: 'Germany', countryCode: 'DE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Berlin', openTime: '08:00', closeTime: '20:00',
    yahooSuffix: '.HM', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  SIX: {
    mic: 'XSWX', code: 'SIX', name: 'SIX Swiss Exchange', country: 'Switzerland', countryCode: 'CH',
    region: 'Europe', currency: 'CHF', timezone: 'Europe/Zurich', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.SW', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (SIX)',
  },
  'Borsa Italiana': {
    mic: 'XMIL', code: 'Borsa Italiana', name: 'Borsa Italiana (Milan)', country: 'Italy', countryCode: 'IT',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Rome', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.MI', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Milan)',
  },
  BME: {
    mic: 'XMAD', code: 'BME', name: 'Bolsa de Madrid (BME)', country: 'Spain', countryCode: 'ES',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Madrid', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.MC', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Madrid)',
  },
  STO: {
    mic: 'XSTO', code: 'STO', name: 'Nasdaq Stockholm', country: 'Sweden', countryCode: 'SE',
    region: 'Europe', currency: 'SEK', timezone: 'Europe/Stockholm', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.ST', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Stockholm)',
  },
  OSL: {
    mic: 'XOSL', code: 'OSL', name: 'Oslo Børs', country: 'Norway', countryCode: 'NO',
    region: 'Europe', currency: 'NOK', timezone: 'Europe/Oslo', openTime: '09:00', closeTime: '16:25',
    yahooSuffix: '.OL', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Oslo)',
  },
  CPH: {
    mic: 'XCSE', code: 'CPH', name: 'Nasdaq Copenhagen', country: 'Denmark', countryCode: 'DK',
    region: 'Europe', currency: 'DKK', timezone: 'Europe/Copenhagen', openTime: '09:00', closeTime: '17:00',
    yahooSuffix: '.CO', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Copenhagen)',
  },
  HEL: {
    mic: 'XHEL', code: 'HEL', name: 'Nasdaq Helsinki', country: 'Finland', countryCode: 'FI',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Helsinki', openTime: '10:00', closeTime: '18:30',
    yahooSuffix: '.HE', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Helsinki)',
  },
  ICE_IS: {
    mic: 'XICE', code: 'ICE_IS', name: 'Nasdaq Iceland', country: 'Iceland', countryCode: 'IS',
    region: 'Europe', currency: 'ISK', timezone: 'Atlantic/Reykjavik', openTime: '09:30', closeTime: '15:30',
    yahooSuffix: '.IC', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  VSE: {
    mic: 'XWBO', code: 'VSE', name: 'Wiener Börse (Vienna)', country: 'Austria', countryCode: 'AT',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Vienna', openTime: '09:00', closeTime: '17:30',
    yahooSuffix: '.VI', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Vienna)',
  },
  WSE: {
    mic: 'XWAR', code: 'WSE', name: 'Warsaw Stock Exchange', country: 'Poland', countryCode: 'PL',
    region: 'Europe', currency: 'PLN', timezone: 'Europe/Warsaw', openTime: '09:00', closeTime: '17:05',
    yahooSuffix: '.WA', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Warsaw)',
  },
  ATHEX: {
    mic: 'XATH', code: 'ATHEX', name: 'Athens Exchange', country: 'Greece', countryCode: 'GR',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Athens', openTime: '10:15', closeTime: '17:20',
    yahooSuffix: '.AT', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  BIST: {
    mic: 'XIST', code: 'BIST', name: 'Borsa Istanbul', country: 'Turkey', countryCode: 'TR',
    region: 'Europe', currency: 'TRY', timezone: 'Europe/Istanbul', openTime: '10:00', closeTime: '18:00',
    yahooSuffix: '.IS', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (BIST)',
  },
  BVB: {
    mic: 'XBSE', code: 'BVB', name: 'Bucharest Stock Exchange', country: 'Romania', countryCode: 'RO',
    region: 'Europe', currency: 'RON', timezone: 'Europe/Bucharest', openTime: '10:00', closeTime: '17:45',
    yahooSuffix: '.RO', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  BSE_HU: {
    mic: 'XBUD', code: 'BSE_HU', name: 'Budapest Stock Exchange', country: 'Hungary', countryCode: 'HU',
    region: 'Europe', currency: 'HUF', timezone: 'Europe/Budapest', openTime: '09:00', closeTime: '17:00',
    yahooSuffix: '.BD', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  PSE_CZ: {
    mic: 'XPRA', code: 'PSE_CZ', name: 'Prague Stock Exchange', country: 'Czechia', countryCode: 'CZ',
    region: 'Europe', currency: 'CZK', timezone: 'Europe/Prague', openTime: '09:00', closeTime: '16:20',
    yahooSuffix: '.PR', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  ZSE: {
    mic: 'XZAG', code: 'ZSE', name: 'Zagreb Stock Exchange', country: 'Croatia', countryCode: 'HR',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Zagreb', openTime: '09:00', closeTime: '16:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  ISE: {
    mic: 'XDUB', code: 'ISE', name: 'Euronext Dublin (ISE)', country: 'Ireland', countryCode: 'IE',
    region: 'Europe', currency: 'EUR', timezone: 'Europe/Dublin', openTime: '08:00', closeTime: '16:30',
    yahooSuffix: '.IR', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },

  // ── Asia ───────────────────────────────────────────────────────────────────
  NSE_IN: {
    mic: 'XNSE', code: 'NSE_IN', name: 'National Stock Exchange of India', country: 'India', countryCode: 'IN',
    region: 'Asia', currency: 'INR', timezone: 'Asia/Kolkata', openTime: '09:15', closeTime: '15:30',
    yahooSuffix: '.NS', quoteStatus: 'delayed', officialDirStatus: 'verified', officialDirSource: 'NSE EQUITY_L.csv + Adanos FTDB',
  },
  BSE_IN: {
    mic: 'XBOM', code: 'BSE_IN', name: 'Bombay Stock Exchange', country: 'India', countryCode: 'IN',
    region: 'Asia', currency: 'INR', timezone: 'Asia/Kolkata', openTime: '09:15', closeTime: '15:30',
    yahooSuffix: '.BO', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (BSE direct API 403)',
  },
  TSE: {
    mic: 'XTKS', code: 'TSE', name: 'Tokyo Stock Exchange (JPX)', country: 'Japan', countryCode: 'JP',
    region: 'Asia', currency: 'JPY', timezone: 'Asia/Tokyo', openTime: '09:00', closeTime: '15:30',
    yahooSuffix: '.T', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (JPX)',
  },
  HKEX: {
    mic: 'XHKG', code: 'HKEX', name: 'Hong Kong Exchanges & Clearing', country: 'Hong Kong', countryCode: 'HK',
    region: 'Asia', currency: 'HKD', timezone: 'Asia/Hong_Kong', openTime: '09:30', closeTime: '16:00',
    yahooSuffix: '.HK', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (HKEX)',
  },
  SSE: {
    mic: 'XSHG', code: 'SSE', name: 'Shanghai Stock Exchange', country: 'China', countryCode: 'CN',
    region: 'Asia', currency: 'CNY', timezone: 'Asia/Shanghai', openTime: '09:30', closeTime: '15:00',
    yahooSuffix: '.SS', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (SSE)',
  },
  SZSE: {
    mic: 'XSHE', code: 'SZSE', name: 'Shenzhen Stock Exchange', country: 'China', countryCode: 'CN',
    region: 'Asia', currency: 'CNY', timezone: 'Asia/Shanghai', openTime: '09:30', closeTime: '15:00',
    yahooSuffix: '.SZ', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (SZSE)',
  },
  KRX: {
    mic: 'XKRX', code: 'KRX', name: 'Korea Exchange (KOSPI)', country: 'South Korea', countryCode: 'KR',
    region: 'Asia', currency: 'KRW', timezone: 'Asia/Seoul', openTime: '09:00', closeTime: '15:30',
    yahooSuffix: '.KS', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (KRX)',
  },
  KOSDAQ: {
    mic: 'XKOS', code: 'KOSDAQ', name: 'Korea Exchange (KOSDAQ)', country: 'South Korea', countryCode: 'KR',
    region: 'Asia', currency: 'KRW', timezone: 'Asia/Seoul', openTime: '09:00', closeTime: '15:30',
    yahooSuffix: '.KQ', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (KOSDAQ)',
  },
  TWSE: {
    mic: 'XTAI', code: 'TWSE', name: 'Taiwan Stock Exchange', country: 'Taiwan', countryCode: 'TW',
    region: 'Asia', currency: 'TWD', timezone: 'Asia/Taipei', openTime: '09:00', closeTime: '13:30',
    yahooSuffix: '.TW', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (TWSE)',
  },
  TPEX: {
    mic: 'ROCO', code: 'TPEX', name: 'Taipei Exchange (TPEx)', country: 'Taiwan', countryCode: 'TW',
    region: 'Asia', currency: 'TWD', timezone: 'Asia/Taipei', openTime: '09:00', closeTime: '13:30',
    yahooSuffix: '.TWO', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (TPEx)',
  },
  SGX: {
    mic: 'XSES', code: 'SGX', name: 'Singapore Exchange', country: 'Singapore', countryCode: 'SG',
    region: 'Asia', currency: 'SGD', timezone: 'Asia/Singapore', openTime: '09:00', closeTime: '17:00',
    yahooSuffix: '.SI', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (SGX)',
  },
  Bursa: {
    mic: 'XKLS', code: 'Bursa', name: 'Bursa Malaysia', country: 'Malaysia', countryCode: 'MY',
    region: 'Asia', currency: 'MYR', timezone: 'Asia/Kuala_Lumpur', openTime: '09:00', closeTime: '17:00',
    yahooSuffix: '.KL', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Bursa)',
  },
  SET: {
    mic: 'XBKK', code: 'SET', name: 'Stock Exchange of Thailand', country: 'Thailand', countryCode: 'TH',
    region: 'Asia', currency: 'THB', timezone: 'Asia/Bangkok', openTime: '10:00', closeTime: '16:30',
    yahooSuffix: '.BK', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (SET)',
  },
  BK: {
    mic: 'XBKF', code: 'BK', name: 'Thailand Foreign Board (BK)', country: 'Thailand', countryCode: 'TH',
    region: 'Asia', currency: 'THB', timezone: 'Asia/Bangkok', openTime: '10:00', closeTime: '16:30',
    yahooSuffix: '.BK', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  IDX: {
    mic: 'XIDX', code: 'IDX', name: 'Indonesia Stock Exchange', country: 'Indonesia', countryCode: 'ID',
    region: 'Asia', currency: 'IDR', timezone: 'Asia/Jakarta', openTime: '09:00', closeTime: '16:00',
    yahooSuffix: '.JK', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (IDX)',
  },
  PSE: {
    mic: 'XPHS', code: 'PSE', name: 'Philippine Stock Exchange', country: 'Philippines', countryCode: 'PH',
    region: 'Asia', currency: 'PHP', timezone: 'Asia/Manila', openTime: '09:30', closeTime: '15:00',
    yahooSuffix: '.PS', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (PSE)',
  },
  PSX: {
    mic: 'XKAR', code: 'PSX', name: 'Pakistan Stock Exchange', country: 'Pakistan', countryCode: 'PK',
    region: 'Asia', currency: 'PKR', timezone: 'Asia/Karachi', openTime: '09:30', closeTime: '15:30',
    yahooSuffix: '.KA', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  CSE_LK: {
    mic: 'XCOL', code: 'CSE_LK', name: 'Colombo Stock Exchange', country: 'Sri Lanka', countryCode: 'LK',
    region: 'Asia', currency: 'LKR', timezone: 'Asia/Colombo', openTime: '09:30', closeTime: '14:30',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  HOSE: {
    mic: 'XSTC', code: 'HOSE', name: 'Ho Chi Minh Stock Exchange', country: 'Vietnam', countryCode: 'VN',
    region: 'Asia', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh', openTime: '09:00', closeTime: '15:00',
    yahooSuffix: '.VN', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  HNX: {
    mic: 'XHNX', code: 'HNX', name: 'Hanoi Stock Exchange', country: 'Vietnam', countryCode: 'VN',
    region: 'Asia', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh', openTime: '09:00', closeTime: '15:00',
    yahooSuffix: '.VN', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  UPCOM: {
    mic: 'XUPC', code: 'UPCOM', name: 'Vietnam UPCoM Market', country: 'Vietnam', countryCode: 'VN',
    region: 'Asia', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh', openTime: '09:00', closeTime: '15:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },

  // ── Oceania ────────────────────────────────────────────────────────────────
  ASX: {
    mic: 'XASX', code: 'ASX', name: 'Australian Securities Exchange', country: 'Australia', countryCode: 'AU',
    region: 'Oceania', currency: 'AUD', timezone: 'Australia/Sydney', openTime: '10:00', closeTime: '16:00',
    yahooSuffix: '.AX', quoteStatus: 'delayed', officialDirStatus: 'verified', officialDirSource: 'ASXListedCompanies.csv + Adanos FTDB',
  },
  NZX: {
    mic: 'XNZE', code: 'NZX', name: "New Zealand's Exchange", country: 'New Zealand', countryCode: 'NZ',
    region: 'Oceania', currency: 'NZD', timezone: 'Pacific/Auckland', openTime: '10:00', closeTime: '16:45',
    yahooSuffix: '.NZ', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (NZX)',
  },

  // ── Middle East ────────────────────────────────────────────────────────────
  TADAWUL: {
    mic: 'XSAU', code: 'TADAWUL', name: 'Saudi Exchange (Tadawul)', country: 'Saudi Arabia', countryCode: 'SA',
    region: 'Middle East', currency: 'SAR', timezone: 'Asia/Riyadh', openTime: '10:00', closeTime: '15:00',
    yahooSuffix: '.SR', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Tadawul)',
  },
  TASE: {
    mic: 'XTAE', code: 'TASE', name: 'Tel Aviv Stock Exchange', country: 'Israel', countryCode: 'IL',
    region: 'Middle East', currency: 'ILS', timezone: 'Asia/Jerusalem', openTime: '09:59', closeTime: '17:25',
    yahooSuffix: '.TA', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (TASE)',
  },
  ADX: {
    mic: 'XADS', code: 'ADX', name: 'Abu Dhabi Securities Exchange', country: 'United Arab Emirates', countryCode: 'AE',
    region: 'Middle East', currency: 'AED', timezone: 'Asia/Dubai', openTime: '10:00', closeTime: '15:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Licensed quotes req.)',
  },
  DFM: {
    mic: 'XDFM', code: 'DFM', name: 'Dubai Financial Market', country: 'United Arab Emirates', countryCode: 'AE',
    region: 'Middle East', currency: 'AED', timezone: 'Asia/Dubai', openTime: '10:00', closeTime: '15:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (Licensed quotes req.)',
  },
  QSE: {
    mic: 'DSMD', code: 'QSE', name: 'Qatar Stock Exchange', country: 'Qatar', countryCode: 'QA',
    region: 'Middle East', currency: 'QAR', timezone: 'Asia/Qatar', openTime: '09:30', closeTime: '13:15',
    yahooSuffix: '.QA', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (QSE)',
  },
  MSX: {
    mic: 'XMUS', code: 'MSX', name: 'Muscat Stock Exchange', country: 'Oman', countryCode: 'OM',
    region: 'Middle East', currency: 'OMR', timezone: 'Asia/Muscat', openTime: '10:00', closeTime: '13:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  BHB: {
    mic: 'XBAH', code: 'BHB', name: 'Bahrain Bourse', country: 'Bahrain', countryCode: 'BH',
    region: 'Middle East', currency: 'BHD', timezone: 'Asia/Bahrain', openTime: '09:30', closeTime: '13:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },

  // ── Africa ─────────────────────────────────────────────────────────────────
  JSE: {
    mic: 'XJSE', code: 'JSE', name: 'Johannesburg Stock Exchange', country: 'South Africa', countryCode: 'ZA',
    region: 'Africa', currency: 'ZAR', timezone: 'Africa/Johannesburg', openTime: '09:00', closeTime: '17:00',
    yahooSuffix: '.JO', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (JSE)',
  },
  EGX: {
    mic: 'XCAI', code: 'EGX', name: 'Egyptian Exchange', country: 'Egypt', countryCode: 'EG',
    region: 'Africa', currency: 'EGP', timezone: 'Africa/Cairo', openTime: '10:00', closeTime: '14:30',
    yahooSuffix: '.CA', quoteStatus: 'delayed', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (EGX)',
  },
  NGX: {
    mic: 'XNSA', code: 'NGX', name: 'Nigerian Exchange Group', country: 'Nigeria', countryCode: 'NG',
    region: 'Africa', currency: 'NGN', timezone: 'Africa/Lagos', openTime: '10:00', closeTime: '14:30',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB (NGX)',
  },
  CSE_MA: {
    mic: 'XCAS', code: 'CSE_MA', name: 'Casablanca Stock Exchange', country: 'Morocco', countryCode: 'MA',
    region: 'Africa', currency: 'MAD', timezone: 'Africa/Casablanca', openTime: '09:30', closeTime: '15:30',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  NSE_KE: {
    mic: 'XNAI', code: 'NSE_KE', name: 'Nairobi Securities Exchange', country: 'Kenya', countryCode: 'KE',
    region: 'Africa', currency: 'KES', timezone: 'Africa/Nairobi', openTime: '09:00', closeTime: '15:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  SEM: {
    mic: 'XMAU', code: 'SEM', name: 'Stock Exchange of Mauritius', country: 'Mauritius', countryCode: 'MU',
    region: 'Africa', currency: 'MUR', timezone: 'Indian/Mauritius', openTime: '09:00', closeTime: '13:30',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  BSE_BW: {
    mic: 'XBOT', code: 'BSE_BW', name: 'Botswana Stock Exchange', country: 'Botswana', countryCode: 'BW',
    region: 'Africa', currency: 'BWP', timezone: 'Africa/Gaborone', openTime: '09:00', closeTime: '14:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  ZSE_ZW: {
    mic: 'XZIM', code: 'ZSE_ZW', name: 'Zimbabwe Stock Exchange', country: 'Zimbabwe', countryCode: 'ZW',
    region: 'Africa', currency: 'ZWL', timezone: 'Africa/Harare', openTime: '09:30', closeTime: '14:30',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  LUSE: {
    mic: 'XLUS', code: 'LUSE', name: 'Lusaka Securities Exchange', country: 'Zambia', countryCode: 'ZM',
    region: 'Africa', currency: 'ZMW', timezone: 'Africa/Lusaka', openTime: '10:00', closeTime: '14:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  GSE: {
    mic: 'XGHA', code: 'GSE', name: 'Ghana Stock Exchange', country: 'Ghana', countryCode: 'GH',
    region: 'Africa', currency: 'GHS', timezone: 'Africa/Accra', openTime: '10:00', closeTime: '15:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  DSE_TZ: {
    mic: 'XDAR', code: 'DSE_TZ', name: 'Dar es Salaam Stock Exchange', country: 'Tanzania', countryCode: 'TZ',
    region: 'Africa', currency: 'TZS', timezone: 'Africa/Dar_es_Salaam', openTime: '10:00', closeTime: '14:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  MSE_MW: {
    mic: 'XMSW', code: 'MSE_MW', name: 'Malawi Stock Exchange', country: 'Malawi', countryCode: 'MW',
    region: 'Africa', currency: 'MWK', timezone: 'Africa/Blantyre', openTime: '09:00', closeTime: '14:30',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  USE_UG: {
    mic: 'XUGA', code: 'USE_UG', name: 'Uganda Securities Exchange', country: 'Uganda', countryCode: 'UG',
    region: 'Africa', currency: 'UGX', timezone: 'Africa/Kampala', openTime: '09:30', closeTime: '12:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
  RSE: {
    mic: 'XRWA', code: 'RSE', name: 'Rwanda Stock Exchange', country: 'Rwanda', countryCode: 'RW',
    region: 'Africa', currency: 'RWF', timezone: 'Africa/Kigali', openTime: '09:00', closeTime: '12:00',
    yahooSuffix: '', quoteStatus: 'not_supported', officialDirStatus: 'partial', officialDirSource: 'Adanos FTDB',
  },
};

export function resolveExchangeMeta(code: string, fallbackCountry = '', fallbackCountryCode = ''): ExchangeMeta {
  const exact = EXCHANGE_DIRECTORY[code];
  if (exact) return exact;
  const cleanCode = (code || 'UNKNOWN').trim().toUpperCase().slice(0, 12);
  return {
    mic: `X${cleanCode.replace(/[^A-Z0-9]/g, '').padEnd(3, 'X').slice(0, 3)}`,
    code,
    name: code,
    country: fallbackCountry || 'Global',
    countryCode: fallbackCountryCode || '',
    region: 'Europe',
    currency: 'USD',
    timezone: 'UTC',
    openTime: '',
    closeTime: '',
    yahooSuffix: '',
    quoteStatus: 'not_supported',
    officialDirStatus: 'missing_official_source',
    officialDirSource: 'Unverified Reference',
  };
}

export function buildYahooSymbol(exchangeCode: string, ticker: string): string {
  const meta = EXCHANGE_DIRECTORY[exchangeCode];
  if (!meta || meta.quoteStatus === 'not_supported') return '';
  const clean = ticker.trim().toUpperCase();
  if (!clean) return '';
  if (meta.yahooSuffix === '') {
    // US stocks use '-' instead of '.' for class shares on Yahoo (e.g. BRK.B -> BRK-B)
    return clean.replace(/\./g, '-');
  }
  // HKEX expects 4-digit zero-padded tickers on Yahoo (e.g. 700 -> 0700.HK)
  if (exchangeCode === 'HKEX' && /^\d+$/.test(clean)) {
    return `${clean.padStart(4, '0')}.HK`;
  }
  if (clean.endsWith(meta.yahooSuffix.toUpperCase())) return clean;
  return `${clean}${meta.yahooSuffix}`;
}

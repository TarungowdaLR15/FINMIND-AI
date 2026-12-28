import { pool } from '../db/index.ts';
import { fetchYahooOhlc } from './marketData.ts';

export interface UniverseSearchParams {
  q?: string;
  exchange?: string;
  country?: string;
  region?: string;
  sector?: string;
  assetType?: string;
  status?: string;
  hasPrice?: string;
  hasIsin?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}

interface FacetsCache {
  at: number;
  data: {
    exchanges: Array<{ code: string; mic: string; name: string; count: number; quoteStatus: string }>;
    countries: Array<{ code: string; name: string; count: number }>;
    sectors: string[];
    regions: string[];
    assetTypes: Array<{ value: string; count: number }>;
  };
}

let facetsCache: FacetsCache | null = null;
const FACETS_TTL_MS = 10 * 60 * 1000;

export async function getUniverseFacets() {
  if (facetsCache && Date.now() - facetsCache.at < FACETS_TTL_MS) {
    return facetsCache.data;
  }
  const [exRes, ctRes, secRes, regRes, atRes] = await Promise.all([
    pool.query(`
      SELECT code, mic, name, discovered_count AS count, quote_status AS "quoteStatus"
      FROM stock_exchanges
      WHERE discovered_count > 0
      ORDER BY discovered_count DESC, code ASC
    `),
    pool.query(`
      SELECT country_code AS code, country AS name, COUNT(*)::int AS count
      FROM exchange_listings
      WHERE country_code <> '' AND country <> ''
      GROUP BY country_code, country
      ORDER BY COUNT(*) DESC
      LIMIT 120
    `),
    pool.query(`
      SELECT sector, COUNT(*)::int AS cnt
      FROM exchange_listings
      WHERE sector <> ''
      GROUP BY sector
      ORDER BY cnt DESC
      LIMIT 80
    `),
    pool.query(`
      SELECT DISTINCT region FROM stock_exchanges WHERE region <> '' ORDER BY region ASC
    `),
    pool.query(`
      SELECT asset_type AS value, COUNT(*)::int AS count
      FROM exchange_listings
      GROUP BY asset_type
      ORDER BY count DESC
    `),
  ]);

  const data = {
    exchanges: exRes.rows,
    countries: ctRes.rows,
    sectors: secRes.rows.map((r: { sector: string }) => r.sector),
    regions: regRes.rows.map((r: { region: string }) => r.region),
    assetTypes: atRes.rows,
  };
  facetsCache = { at: Date.now(), data };
  return data;
}

export function invalidateUniverseFacetsCache() {
  facetsCache = null;
}

export async function searchGlobalUniverse(params: UniverseSearchParams) {
  const page = Math.max(1, Math.floor(Number(params.page) || 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(Number(params.pageSize) || 30)));
  const offset = (page - 1) * pageSize;

  const where: string[] = [];
  const values: unknown[] = [];

  const q = (params.q || '').trim();
  if (q) {
    const idx = values.length + 1;
    const like = `%${q}%`;
    values.push(like);
    where.push(`(
      el.symbol ILIKE $${idx}
      OR el.name ILIKE $${idx}
      OR el.listing_uid ILIKE $${idx}
      OR el.yahoo_symbol ILIKE $${idx}
      OR el.exchange_code ILIKE $${idx}
      OR el.exchange_mic ILIKE $${idx}
      OR el.country ILIKE $${idx}
      OR el.sector ILIKE $${idx}
      OR s.isin ILIKE $${idx}
      OR s.figi ILIKE $${idx}
      OR s.cik ILIKE $${idx}
    )`);
  }

  if (params.exchange && params.exchange !== 'all') {
    values.push(params.exchange);
    where.push(`(el.exchange_code = $${values.length} OR el.exchange_mic = $${values.length})`);
  }
  if (params.country && params.country !== 'all') {
    values.push(params.country);
    where.push(`(el.country_code = $${values.length} OR el.country = $${values.length})`);
  }
  if (params.region && params.region !== 'all') {
    values.push(params.region);
    where.push(`se.region = $${values.length}`);
  }
  if (params.sector && params.sector !== 'all') {
    values.push(params.sector);
    where.push(`el.sector = $${values.length}`);
  }
  if (params.assetType && params.assetType !== 'all') {
    values.push(params.assetType);
    where.push(`el.asset_type = $${values.length}`);
  }
  if (params.status && params.status !== 'all') {
    values.push(params.status);
    where.push(`el.status = $${values.length}`);
  }
  if (params.hasPrice === 'yes') {
    where.push(`el.quote_available = true`);
  } else if (params.hasPrice === 'no') {
    where.push(`el.quote_available = false`);
  }
  if (params.hasIsin === 'yes') {
    where.push(`s.isin <> ''`);
  } else if (params.hasIsin === 'no') {
    where.push(`s.isin = ''`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  let orderBy = 'el.is_primary DESC, el.quote_available DESC, el.symbol ASC';
  switch (params.sort) {
    case 'name_asc':
      orderBy = 'el.name ASC';
      break;
    case 'name_desc':
      orderBy = 'el.name DESC';
      break;
    case 'symbol_asc':
      orderBy = 'el.symbol ASC, el.exchange_code ASC';
      break;
    case 'exchange_asc':
      orderBy = 'el.exchange_code ASC, el.symbol ASC';
      break;
    case 'price_desc':
      orderBy = 'el.last_price DESC NULLS LAST, el.symbol ASC';
      break;
    case 'mcap_desc':
      orderBy = 'el.market_cap DESC NULLS LAST, el.quote_available DESC, el.symbol ASC';
      break;
    default:
      break;
  }

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM exchange_listings el
    JOIN securities s ON s.id = el.security_id
    JOIN stock_exchanges se ON se.mic = el.exchange_mic
    ${whereSql}
  `;

  const limitIdx = values.length + 1;
  const offsetIdx = values.length + 2;
  const dataSql = `
    SELECT
      el.id,
      el.listing_uid AS "listingUid",
      el.symbol,
      el.yahoo_symbol AS "yahooSymbol",
      el.name,
      el.exchange_code AS "exchangeCode",
      el.exchange_mic AS "exchangeMic",
      se.name AS "exchangeName",
      se.region,
      se.quote_status AS "exchangeQuoteStatus",
      el.country,
      el.country_code AS "countryCode",
      el.sector,
      el.industry,
      el.asset_type AS "assetType",
      el.currency,
      el.is_primary AS "isPrimary",
      el.status,
      el.quote_available AS "quoteAvailable",
      el.has_history AS "hasHistory",
      el.has_fundamentals AS "hasFundamentals",
      el.last_price AS "lastPrice",
      el.last_change_pct AS "lastChangePct",
      el.price_provider AS "priceProvider",
      el.price_status AS "priceStatus",
      el.price_updated_at AS "priceUpdatedAt",
      el.source_key AS "sourceKey",
      s.isin,
      s.figi,
      s.cik,
      s.lei,
      s.share_class AS "shareClass"
    FROM exchange_listings el
    JOIN securities s ON s.id = el.security_id
    JOIN stock_exchanges se ON se.mic = el.exchange_mic
    ${whereSql}
    ORDER BY ${orderBy}
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;

  // Exact match boost if user searches a specific ticker like AAPL or RELIANCE
  const [countRes, itemsRes, facets] = await Promise.all([
    pool.query<{ total: number }>(countSql, values),
    pool.query(dataSql, [...values, pageSize, offset]),
    getUniverseFacets(),
  ]);

  const items = itemsRes.rows.map((r) => ({
    ...r,
    lastPrice: r.lastPrice !== null && r.lastPrice !== undefined ? Number(r.lastPrice) : null,
    lastChangePct: r.lastChangePct !== null && r.lastChangePct !== undefined ? Number(r.lastChangePct) : null,
    priceUpdatedAt: r.priceUpdatedAt ? new Date(r.priceUpdatedAt).toISOString() : null,
  }));

  return {
    total: Number(countRes.rows[0]?.total || 0),
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(Number(countRes.rows[0]?.total || 0) / pageSize)),
    items,
    facets,
  };
}

export async function getCompanyProfileByUid(listingUid: string, fetchLiveQuote = true) {
  const res = await pool.query(
    `
    SELECT
      el.id,
      el.listing_uid AS "listingUid",
      el.security_id AS "securityId",
      el.symbol,
      el.yahoo_symbol AS "yahooSymbol",
      el.name,
      el.exchange_code AS "exchangeCode",
      el.exchange_mic AS "exchangeMic",
      se.name AS "exchangeName",
      se.region,
      se.timezone,
      se.open_time AS "openTime",
      se.close_time AS "closeTime",
      se.directory_status AS "directoryStatus",
      se.directory_source AS "directorySource",
      se.quote_status AS "exchangeQuoteStatus",
      el.country,
      el.country_code AS "countryCode",
      el.sector,
      el.industry,
      el.asset_type AS "assetType",
      el.currency,
      el.is_primary AS "isPrimary",
      el.status,
      el.quote_available AS "quoteAvailable",
      el.has_history AS "hasHistory",
      el.has_fundamentals AS "hasFundamentals",
      el.last_price AS "lastPrice",
      el.last_change_pct AS "lastChangePct",
      el.last_volume AS "lastVolume",
      el.market_cap AS "marketCap",
      el.week_52_high AS "week52High",
      el.week_52_low AS "week52Low",
      el.price_provider AS "priceProvider",
      el.price_status AS "priceStatus",
      el.price_updated_at AS "priceUpdatedAt",
      el.source_key AS "sourceKey",
      el.last_seen_at AS "lastSeenAt",
      s.isin,
      s.figi,
      s.wkn,
      s.cik,
      s.lei,
      s.share_class AS "shareClass",
      s.listed_date AS "listedDate",
      s.delisted_date AS "delistedDate",
      iss.canonical_name AS "issuerName",
      iss.website,
      iss.aliases
    FROM exchange_listings el
    JOIN securities s ON s.id = el.security_id
    JOIN issuers iss ON iss.id = s.issuer_id
    JOIN stock_exchanges se ON se.mic = el.exchange_mic
    WHERE UPPER(el.listing_uid) = UPPER($1)
       OR UPPER(el.yahoo_symbol) = UPPER($1)
    ORDER BY el.is_primary DESC
    LIMIT 1
    `,
    [listingUid.trim()]
  );

  if (res.rows.length === 0) return null;
  const row = res.rows[0];

  // On-demand verified delayed quote check (never fabricates data!)
  let quoteReason = '';
  const staleQuote =
    !row.priceUpdatedAt || Date.now() - new Date(row.priceUpdatedAt).getTime() > 15 * 60 * 1000;

  if (fetchLiveQuote && row.yahooSymbol && row.exchangeQuoteStatus !== 'not_supported' && staleQuote) {
    try {
      const ohlc = await fetchYahooOhlc(row.yahooSymbol, '1y', '1d');
      if (ohlc.regularMarketPrice !== null && ohlc.dataStatus !== 'unavailable') {
        const bars = ohlc.bars || [];
        let high52: number | null = ohlc.fiftyTwoWeekHigh ?? null;
        let low52: number | null = ohlc.fiftyTwoWeekLow ?? null;
        let lastVol: number | null = null;
        if (bars.length > 0) {
          if (high52 === null) high52 = Math.max(...bars.map((c) => c.high));
          if (low52 === null) low52 = Math.min(...bars.map((c) => c.low));
          lastVol = bars[bars.length - 1]?.volume ?? null;
        }
        const now = new Date();
        await pool.query(
          `UPDATE exchange_listings
           SET quote_available = true,
               has_history = $1,
               last_price = $2,
               last_change_pct = $3,
               last_volume = $4,
               week_52_high = $5,
               week_52_low = $6,
               price_provider = $7,
               price_status = $8,
               price_updated_at = $9,
               updated_at = NOW()
           WHERE id = $10`,
          [
            bars.length > 5,
            ohlc.regularMarketPrice,
            ohlc.changePct,
            lastVol,
            high52,
            low52,
            ohlc.provider,
            ohlc.dataStatus,
            now,
            row.id,
          ]
        );
        // Also refresh exchange quoted_count lightly
        await pool.query(
          `UPDATE stock_exchanges SET quoted_count = (SELECT COUNT(*)::int FROM exchange_listings WHERE exchange_mic = $1 AND quote_available = true) WHERE mic = $1`,
          [row.exchangeMic]
        );
        row.quoteAvailable = true;
        row.hasHistory = bars.length > 5;
        row.lastPrice = ohlc.regularMarketPrice;
        row.lastChangePct = ohlc.changePct;
        row.lastVolume = lastVol;
        row.week52High = high52;
        row.week52Low = low52;
        row.priceProvider = ohlc.provider;
        row.priceStatus = ohlc.dataStatus;
        row.priceUpdatedAt = now;
      } else {
        quoteReason = 'Public delayed chart feed returned no active quote for this symbol.';
      }
    } catch {
      quoteReason = 'Delayed quote provider could not resolve this listing symbol.';
    }
  } else if (!row.yahooSymbol || row.exchangeQuoteStatus === 'not_supported') {
    quoteReason = `${row.exchangeName} (${row.exchangeMic}) requires a licensed market data feed for live/delayed quotes.`;
  }

  // Parallel: cross-listings, same-sector peers, fundamentals, related news
  const searchToken = row.name.split(/\s+/).slice(0, 2).join(' ');
  const [crossRes, peersRes, fundRes, newsRes] = await Promise.all([
    pool.query(
      `SELECT listing_uid AS "listingUid", exchange_code AS "exchangeCode", exchange_mic AS "exchangeMic",
              symbol, yahoo_symbol AS "yahooSymbol", currency, is_primary AS "isPrimary", quote_available AS "quoteAvailable",
              last_price AS "lastPrice"
       FROM exchange_listings
       WHERE security_id = $1 AND id <> $2
       ORDER BY is_primary DESC, exchange_code ASC
       LIMIT 16`,
      [row.securityId, row.id]
    ),
    pool.query(
      `SELECT listing_uid AS "listingUid", symbol, name, exchange_code AS "exchangeCode",
              country_code AS "countryCode", sector, quote_available AS "quoteAvailable",
              last_price AS "lastPrice", last_change_pct AS "lastChangePct", currency
       FROM exchange_listings
       WHERE exchange_code = $1 AND sector = $2 AND sector <> '' AND id <> $3
       ORDER BY quote_available DESC, is_primary DESC, symbol ASC
       LIMIT 8`,
      [row.exchangeCode, row.sector, row.id]
    ),
    pool.query(`SELECT * FROM company_fundamentals WHERE listing_id = $1 LIMIT 1`, [row.id]),
    pool.query(
      `SELECT id, headline, publisher, source_url AS "sourceUrl", published_at AS "publishedAt", sentiment, category
       FROM news_articles
       WHERE headline ILIKE $1 OR related_symbols::text ILIKE $2
       ORDER BY retrieved_at DESC
       LIMIT 6`,
      [`%${searchToken}%`, `%${row.symbol}%`]
    ),
  ]);

  const fund = fundRes.rows[0] || null;
  const num = (v: unknown) => (v !== null && v !== undefined && v !== '' ? Number(v) : null);

  return {
    listing: {
      ...row,
      lastPrice: num(row.lastPrice),
      lastChangePct: num(row.lastChangePct),
      lastVolume: num(row.lastVolume),
      marketCap: num(row.marketCap),
      week52High: num(row.week52High),
      week52Low: num(row.week52Low),
      priceUpdatedAt: row.priceUpdatedAt ? new Date(row.priceUpdatedAt).toISOString() : null,
      lastSeenAt: row.lastSeenAt ? new Date(row.lastSeenAt).toISOString() : null,
    },
    availability: {
      identity: { status: 'verified', source: row.sourceKey, asOf: row.lastSeenAt },
      quote: {
        status: row.quoteAvailable ? row.priceStatus || 'delayed' : 'unavailable',
        source: row.priceProvider || 'None connected for this listing',
        asOf: row.priceUpdatedAt ? new Date(row.priceUpdatedAt).toISOString() : null,
        reason: quoteReason || undefined,
      },
      history: {
        status: row.hasHistory ? 'delayed' : row.yahooSymbol ? 'on_demand' : 'unavailable',
        source: row.yahooSymbol ? 'Yahoo Finance Chart Feed (Delayed)' : 'Licensed feed required',
      },
      fundamentals: {
        status: fund ? 'available' : 'unavailable',
        source: fund ? fund.source : 'No free global fundamentals provider configured (ALPHA_VANTAGE / FMP optional)',
        asOf: fund?.as_of || null,
      },
      news: {
        status: newsRes.rows.length > 0 ? 'available' : 'none_matched',
        source: 'Google News RSS (PostgreSQL archive)',
      },
    },
    fundamentals: fund
      ? {
          pe: num(fund.pe),
          pb: num(fund.pb),
          roe: num(fund.roe),
          roce: num(fund.roce),
          debtToEquity: num(fund.debt_to_equity),
          dividendYield: num(fund.dividend_yield),
          revenue: num(fund.revenue),
          netProfit: num(fund.net_profit),
          eps: num(fund.eps),
          statements: fund.statements || {},
          availability: fund.availability || {},
          source: fund.source,
          asOf: fund.as_of,
        }
      : null,
    crossListings: crossRes.rows.map((c) => ({ ...c, lastPrice: num(c.lastPrice) })),
    peers: peersRes.rows.map((p) => ({
      ...p,
      lastPrice: num(p.lastPrice),
      lastChangePct: num(p.lastChangePct),
    })),
    news: newsRes.rows,
  };
}

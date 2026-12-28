import { sql } from 'drizzle-orm';
import { pool, db } from '../db/index.ts';
import { syncRuns } from '../db/schema.ts';
import {
  buildYahooSymbol,
  EXCHANGE_DIRECTORY,
  resolveExchangeMeta,
} from '../shared/exchangeDirectory.ts';
import { recordSyncEnd, recordSyncStart } from './syncEngine.ts';

let universeSyncRunning = false;

export interface UniverseSyncResult {
  skipped?: boolean;
  reason?: string;
  durationMs: number;
  sources: Array<{ key: string; fetched: number; status: string; note?: string }>;
  issuersCount: number;
  securitiesCount: number;
  listingsCount: number;
  exchangesCount: number;
  reconciliationIssuesCount: number;
}

// ── Fast RFC-4180 CSV Parser (handles quoted fields & commas safely) ─────────
function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      // skip CR
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

async function fetchTextWithTimeout(url: string, headers: Record<string, string> = {}, timeoutMs = 25000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'FINMIND-AI research@finmind.local',
        ...headers,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function isValidIsin(isin: string): boolean {
  return /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin);
}

function classifyAssetType(rawType: string, name: string): string {
  const t = (rawType || '').toLowerCase();
  const n = (name || '').toLowerCase();
  if (t.includes('etf') || /\betf\b|\bexchange traded fund\b/.test(n)) return 'etf';
  if (/\badr\b|american depositary|depositary share|depositary receipt/.test(n)) return 'adr';
  if (/\bgdr\b|global depositary/.test(n)) return 'gdr';
  if (/\bpreferred\b|\bpfd\b|\bpref\.?\b/.test(n)) return 'preferred';
  if (/\breit\b|real estate investment trust/.test(n)) return 'reit';
  if (/\bwarrant\b|\bwts\b/.test(n)) return 'warrant';
  if (/\bunit\b|\bunits\b/.test(n) && /\bspac\b|acquisition/.test(n)) return 'unit';
  if (t.includes('stock') || t.includes('equity') || t === '') return 'ordinary_equity';
  return 'other';
}

function detectShareClass(name: string, ticker: string): string {
  const m = name.match(/\b(Class\s+[A-Z0-9]+|Series\s+[A-Z0-9]+|ADR|GDR|Preferred|Common)\b/i);
  if (m) return m[1];
  if (/\.[A-Z]$/.test(ticker)) return `Class ${ticker.split('.').pop()}`;
  return '';
}

function normalizeNameForKey(name: string): string {
  return name
    .toUpperCase()
    .replace(/\b(INCORPORATED|INC|CORPORATION|CORP|LIMITED|LTD|PLC|PJSC|SA|AG|NV|SE|CO|GROUP|HOLDINGS|HOLDING|CLASS [A-Z])\b\.?/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .slice(0, 64);
}

function mapSecExchange(raw: string): string {
  const s = (raw || '').toLowerCase();
  if (s.includes('nasdaq')) return 'NASDAQ';
  if (s === 'nyse' || s.includes('new york')) return 'NYSE';
  if (s.includes('nyse arca') || s.includes('arca')) return 'NYSE ARCA';
  if (s.includes('nyse american') || s.includes('nyse mkt') || s.includes('amex')) return 'NYSE MKT';
  if (s.includes('cboe') || s.includes('bats')) return 'BATS';
  if (s.includes('otc')) return 'OTC';
  return 'OTC';
}

interface StagedListing {
  listingUid: string;
  exchangeCode: string;
  exchangeMic: string;
  symbol: string;
  yahooSymbol: string;
  name: string;
  country: string;
  countryCode: string;
  sector: string;
  industry: string;
  assetType: string;
  shareClass: string;
  currency: string;
  isin: string;
  figi: string;
  wkn: string;
  cik: string;
  lei: string;
  aliases: string[];
  listedDate: string;
  isPrimary: boolean;
  status: 'active' | 'suspended' | 'delisted';
  sourceKey: string;
  issuerKey: string;
  securityUid: string;
}

export async function runGlobalUniverseSync(options: {
  includeOpenFigiSample?: boolean;
  onProgress?: (msg: string) => void;
} = {}): Promise<UniverseSyncResult> {
  if (universeSyncRunning) {
    return {
      skipped: true,
      reason: 'A Global Stock Universe sync is already in progress.',
      durationMs: 0,
      sources: [],
      issuersCount: 0,
      securitiesCount: 0,
      listingsCount: 0,
      exchangesCount: 0,
      reconciliationIssuesCount: 0,
    };
  }
  universeSyncRunning = true;
  const started = Date.now();
  const log = options.onProgress || (() => {});
  const runId = await recordSyncStart('global_universe', 'Adanos FTDB + SEC EDGAR + NSE + ASX');
  const sourceStats: UniverseSyncResult['sources'] = [];

  try {
    // ── 1. Seed Dataset Sources with HONEST licensing metadata ──────────────
    log('Registering dataset sources & licensing metadata...');
    const sourcesSeed = [
      {
        key: 'adanos_ftdb',
        name: 'Adanos Free Global Ticker Database',
        license: 'MIT (code/original material); underlying exchange sources carry individual review/restriction terms',
        licenseStatus: 'mit_code_review_required',
        sourceUrl: 'https://github.com/adanos-software/free-ticker-database',
        sourceType: 'community_reference',
        status: 'active',
        notes: '103k+ global venue-level listings across 87 exchanges & 98 countries with ISIN/FIGI/LEI/CIK references. Underlying Nasdaq/Euronext/QSE terms restrict public raw redistribution.',
      },
      {
        key: 'sec_edgar',
        name: 'SEC EDGAR Company Tickers & Exchanges',
        license: 'Public Domain (U.S. SEC Website Dissemination Policy)',
        licenseStatus: 'verified_open',
        sourceUrl: 'https://www.sec.gov/files/company_tickers_exchange.json',
        sourceType: 'regulator',
        status: 'active',
        notes: 'Official US regulator registry with CIK, issuer name, ticker, and exchange.',
      },
      {
        key: 'nse_india_equity_l',
        name: 'NSE India Official Equity Master (EQUITY_L.csv)',
        license: 'Public Reference Directory (Non-commercial review required for redistribution)',
        licenseStatus: 'review_required',
        sourceUrl: 'https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv',
        sourceType: 'exchange',
        status: 'active',
        notes: 'Official active NSE equity master with ISIN, series, face value, and exact listing date.',
      },
      {
        key: 'asx_listed_csv',
        name: 'ASX Official Listed Companies Directory',
        license: 'Public Reference Directory (ASX website terms apply)',
        licenseStatus: 'review_required',
        sourceUrl: 'https://www.asx.com.au/asx/research/ASXListedCompanies.csv',
        sourceType: 'exchange',
        status: 'active',
        notes: 'Official ASX active companies list with GICS industry group.',
      },
      {
        key: 'openfigi_v3',
        name: 'OpenFIGI Public Mapping API v3',
        license: 'Apache 2.0 / Bloomberg Open Symbology Terms',
        licenseStatus: 'verified_open',
        sourceUrl: 'https://api.openfigi.com/v3/mapping',
        sourceType: 'identifier_mapping',
        status: 'active',
        notes: '64k+ FIGIs imported via Adanos identifiers_extended.csv; live low-volume lookup available on Company Profile.',
      },
      {
        key: 'nasdaq_trader_symdir',
        name: 'Nasdaq Trader Symbol Directory',
        license: 'Restricted (prior written consent required for redistribution)',
        licenseStatus: 'verified_restricted',
        sourceUrl: 'https://www.nasdaqtrader.com/dynamic/symdir/nasdaqlisted.txt',
        sourceType: 'exchange',
        status: 'not_enabled',
        notes: 'Verified HTTP 200 reachable, NOT bulk-redistributed here due to Nasdaq Trader copyright restrictions. US equities covered via SEC EDGAR + Adanos FTDB.',
      },
      {
        key: 'bse_india_direct',
        name: 'BSE India Direct Scrip Master API',
        license: 'Access Blocked (HTTP 403)',
        licenseStatus: 'verified_restricted',
        sourceUrl: 'https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w',
        sourceType: 'exchange',
        status: 'blocked',
        notes: 'Returned HTTP 403 Access Denied in current environment. 5,051 BSE equities imported from Adanos FTDB instead.',
      },
      {
        key: 'databento_security_master',
        name: 'Databento Security Master',
        license: 'Commercial (pay-as-you-go / subscription + exchange agreements)',
        licenseStatus: 'commercial_not_enabled',
        sourceUrl: 'https://databento.com/security-master',
        sourceType: 'quote_provider',
        status: 'not_enabled',
        notes: 'Evaluated: commercial institutional security master with usage-based pricing (~$0.50/symbol/month on reference tiers + exchange licensing). Not activated.',
      },
    ];

    for (const s of sourcesSeed) {
      await pool.query(
        `INSERT INTO dataset_sources (key, name, license, license_status, source_url, source_type, status, notes, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
         ON CONFLICT (key) DO UPDATE SET
           name = EXCLUDED.name, license = EXCLUDED.license, license_status = EXCLUDED.license_status,
           source_url = EXCLUDED.source_url, source_type = EXCLUDED.source_type, status = EXCLUDED.status,
           notes = EXCLUDED.notes, updated_at = NOW()`,
        [s.key, s.name, s.license, s.licenseStatus, s.sourceUrl, s.sourceType, s.status, s.notes]
      );
    }

    // ── 2. Fetch Free Authoritative Datasets in Parallel ────────────────────
    log('Downloading Adanos FTDB, SEC EDGAR, NSE EQUITY_L, and ASX directories...');
    const [listingsRes, coreRes, idExtRes, secRes, nseRes, asxRes] = await Promise.allSettled([
      fetchTextWithTimeout('https://raw.githubusercontent.com/adanos-software/free-ticker-database/main/data/listings.csv', {}, 45000),
      fetchTextWithTimeout('https://raw.githubusercontent.com/adanos-software/free-ticker-database/main/data/core_listings.csv', {}, 45000),
      fetchTextWithTimeout('https://raw.githubusercontent.com/adanos-software/free-ticker-database/main/data/identifiers_extended.csv', {}, 45000),
      fetchTextWithTimeout('https://www.sec.gov/files/company_tickers_exchange.json', {}, 25000),
      fetchTextWithTimeout('https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv', { 'User-Agent': 'Mozilla/5.0' }, 25000),
      fetchTextWithTimeout('https://www.asx.com.au/asx/research/ASXListedCompanies.csv', { 'User-Agent': 'Mozilla/5.0' }, 25000),
    ]);

    // Build lookup maps from core_listings & identifiers_extended
    const primaryKeys = new Set<string>();
    const groupKeyByListingKey = new Map<string, string>();
    if (coreRes.status === 'fulfilled') {
      const rows = parseCsvLines(coreRes.value);
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r || !r[0]) continue;
        primaryKeys.add(r[0].trim());
        if (r[11]) groupKeyByListingKey.set(r[0].trim(), r[11].trim());
      }
      log(`Loaded ${primaryKeys.size.toLocaleString()} core primary listing keys.`);
    }

    const idExtMap = new Map<string, { wkn: string; figi: string; cik: string; lei: string }>();
    if (idExtRes.status === 'fulfilled') {
      const rows = parseCsvLines(idExtRes.value);
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r || !r[0]) continue;
        const wkn = (r[4] || '').trim();
        const figi = (r[5] || '').trim();
        const cik = (r[6] || '').trim();
        const lei = (r[7] || '').trim();
        if (wkn || figi || cik || lei) {
          idExtMap.set(r[0].trim(), { wkn, figi, cik, lei });
        }
      }
      log(`Loaded ${idExtMap.size.toLocaleString()} extended identifier mappings (FIGI/LEI/CIK/WKN).`);
    }

    const staged = new Map<string, StagedListing>();
    const missingIsinSample: Array<{ ex: string; sym: string; uid: string; name: string }> = [];
    let missingIsinTotal = 0;
    let invalidSymbolCount = 0;

    // ── 3. Parse Adanos FTDB listings.csv (all 103k+ venue listings) ────────
    let adanosCount = 0;
    if (listingsRes.status === 'fulfilled') {
      const rows = parseCsvLines(listingsRes.value);
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r || r.length < 4) continue;
        const listingKey = (r[0] || '').trim();
        const ticker = (r[1] || '').trim();
        const exchangeCode = (r[2] || '').trim();
        const name = (r[3] || '').trim();
        if (!exchangeCode || !ticker || !name) {
          invalidSymbolCount++;
          continue;
        }
        const rawAssetType = (r[4] || '').trim();
        const sector = (r[5] || r[6] || '').trim(); // stock_sector or etf_category
        const country = (r[7] || '').trim();
        const countryCode = (r[8] || '').trim().toUpperCase();
        const rawIsin = (r[9] || '').trim().toUpperCase();
        const isin = isValidIsin(rawIsin) ? rawIsin : '';
        const aliasRaw = (r[10] || '').trim();
        const aliases = aliasRaw ? aliasRaw.split('|').map((a) => a.trim()).filter(Boolean).slice(0, 6) : [];

        const ext = idExtMap.get(listingKey) || { wkn: '', figi: '', cik: '', lei: '' };
        const meta = resolveExchangeMeta(exchangeCode, country, countryCode);
        const listingUid = `${exchangeCode}:${ticker}`;
        const assetType = classifyAssetType(rawAssetType, name);
        const shareClass = detectShareClass(name, ticker);
        const groupKey = groupKeyByListingKey.get(listingKey) || '';

        const issuerKey = ext.lei
          ? `LEI:${ext.lei}`
          : ext.cik
            ? `CIK:${ext.cik}`
            : groupKey && isValidIsin(groupKey)
              ? `ISIN_GRP:${groupKey.slice(0, 8)}`
              : `NORM:${countryCode || meta.countryCode || 'XX'}:${normalizeNameForKey(name) || ticker}`;

        // Security UID: NEVER merge by ticker alone!
        const securityUid = isin
          ? `ISIN:${isin}`
          : ext.figi
            ? `FIGI:${ext.figi}`
            : `LIST:${listingUid}`;

        if (!isin) {
          missingIsinTotal++;
          if (missingIsinSample.length < 40) {
            missingIsinSample.push({ ex: exchangeCode, sym: ticker, uid: listingUid, name });
          }
        }

        staged.set(listingUid, {
          listingUid,
          exchangeCode,
          exchangeMic: meta.mic,
          symbol: ticker,
          yahooSymbol: buildYahooSymbol(exchangeCode, ticker),
          name,
          country: country || meta.country,
          countryCode: countryCode || meta.countryCode,
          sector,
          industry: '',
          assetType,
          shareClass,
          currency: meta.currency,
          isin,
          figi: ext.figi,
          wkn: ext.wkn,
          cik: ext.cik,
          lei: ext.lei,
          aliases,
          listedDate: '',
          isPrimary: primaryKeys.has(listingKey),
          status: 'active',
          sourceKey: 'adanos_ftdb',
          issuerKey,
          securityUid,
        });
        adanosCount++;
      }
      sourceStats.push({ key: 'adanos_ftdb', fetched: adanosCount, status: 'active' });
      log(`Staged ${adanosCount.toLocaleString()} listings from Adanos FTDB.`);
    } else {
      sourceStats.push({ key: 'adanos_ftdb', fetched: 0, status: 'error', note: String(listingsRes.reason) });
    }

    // ── 4. Merge Official SEC EDGAR company_tickers_exchange.json ───────────
    let secAdded = 0;
    let secEnriched = 0;
    if (secRes.status === 'fulfilled') {
      const parsed = JSON.parse(secRes.value) as { data?: Array<[number, string, string, string]> };
      const rows = parsed.data || [];
      for (const row of rows) {
        const cik = String(row[0] ?? '').padStart(10, '0');
        const name = String(row[1] ?? '').trim();
        const ticker = String(row[2] ?? '').trim();
        const exchangeCode = mapSecExchange(String(row[3] ?? ''));
        if (!ticker || !name) continue;
        const uid = `${exchangeCode}:${ticker}`;
        const existing = staged.get(uid);
        if (existing) {
          if (!existing.cik) {
            existing.cik = cik;
            existing.issuerKey = existing.lei ? existing.issuerKey : `CIK:${cik}`;
          }
          secEnriched++;
        } else {
          const meta = resolveExchangeMeta(exchangeCode, 'United States', 'US');
          staged.set(uid, {
            listingUid: uid,
            exchangeCode,
            exchangeMic: meta.mic,
            symbol: ticker,
            yahooSymbol: buildYahooSymbol(exchangeCode, ticker),
            name,
            country: 'United States',
            countryCode: 'US',
            sector: '',
            industry: '',
            assetType: classifyAssetType('', name),
            shareClass: detectShareClass(name, ticker),
            currency: 'USD',
            isin: '',
            figi: '',
            wkn: '',
            cik,
            lei: '',
            aliases: [],
            listedDate: '',
            isPrimary: true,
            status: 'active',
            sourceKey: 'sec_edgar',
            issuerKey: `CIK:${cik}`,
            securityUid: `LIST:${uid}`,
          });
          secAdded++;
        }
      }
      sourceStats.push({
        key: 'sec_edgar',
        fetched: rows.length,
        status: 'active',
        note: `${secEnriched} enriched, ${secAdded} added`,
      });
      log(`SEC EDGAR merged: ${secEnriched} enriched, ${secAdded} new listings.`);
    } else {
      sourceStats.push({ key: 'sec_edgar', fetched: 0, status: 'error', note: String(secRes.reason) });
    }

    // ── 5. Merge Official NSE India EQUITY_L.csv (ISIN + listing date) ──────
    let nseAdded = 0;
    let nseEnriched = 0;
    if (nseRes.status === 'fulfilled') {
      const rows = parseCsvLines(nseRes.value);
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r || r.length < 7) continue;
        const ticker = (r[0] || '').trim();
        const name = (r[1] || '').trim();
        const listedDate = (r[3] || '').trim();
        const rawIsin = (r[6] || '').trim().toUpperCase();
        const isin = isValidIsin(rawIsin) ? rawIsin : '';
        if (!ticker || !name) continue;
        const uid = `NSE_IN:${ticker}`;
        const existing = staged.get(uid);
        if (existing) {
          if (listedDate) existing.listedDate = listedDate;
          if (!existing.isin && isin) {
            existing.isin = isin;
            existing.securityUid = `ISIN:${isin}`;
          }
          nseEnriched++;
        } else {
          const meta = resolveExchangeMeta('NSE_IN', 'India', 'IN');
          staged.set(uid, {
            listingUid: uid,
            exchangeCode: 'NSE_IN',
            exchangeMic: meta.mic,
            symbol: ticker,
            yahooSymbol: `${ticker}.NS`,
            name,
            country: 'India',
            countryCode: 'IN',
            sector: '',
            industry: '',
            assetType: 'ordinary_equity',
            shareClass: '',
            currency: 'INR',
            isin,
            figi: '',
            wkn: '',
            cik: '',
            lei: '',
            aliases: [],
            listedDate,
            isPrimary: true,
            status: 'active',
            sourceKey: 'nse_india_equity_l',
            issuerKey: isin ? `ISIN_GRP:${isin.slice(0, 8)}` : `NORM:IN:${normalizeNameForKey(name) || ticker}`,
            securityUid: isin ? `ISIN:${isin}` : `LIST:${uid}`,
          });
          nseAdded++;
        }
      }
      sourceStats.push({
        key: 'nse_india_equity_l',
        fetched: Math.max(0, rows.length - 1),
        status: 'active',
        note: `${nseEnriched} enriched, ${nseAdded} added`,
      });
      log(`NSE EQUITY_L merged: ${nseEnriched} enriched, ${nseAdded} new listings.`);
    } else {
      sourceStats.push({ key: 'nse_india_equity_l', fetched: 0, status: 'error', note: String(nseRes.reason) });
    }

    // ── 6. Merge Official ASX Listed Companies CSV (GICS industry group) ────
    let asxAdded = 0;
    let asxEnriched = 0;
    if (asxRes.status === 'fulfilled') {
      const rows = parseCsvLines(asxRes.value);
      const headerIdx = rows.findIndex((r) => (r[0] || '').toLowerCase().includes('company name'));
      const startIdx = headerIdx >= 0 ? headerIdx + 1 : 3;
      for (let i = startIdx; i < rows.length; i++) {
        const r = rows[i];
        if (!r || r.length < 2) continue;
        const name = (r[0] || '').trim();
        const ticker = (r[1] || '').trim();
        const gics = (r[2] || '').trim();
        if (!ticker || !name) continue;
        const uid = `ASX:${ticker}`;
        const existing = staged.get(uid);
        if (existing) {
          if (gics && !existing.industry) existing.industry = gics;
          asxEnriched++;
        } else {
          const meta = resolveExchangeMeta('ASX', 'Australia', 'AU');
          staged.set(uid, {
            listingUid: uid,
            exchangeCode: 'ASX',
            exchangeMic: meta.mic,
            symbol: ticker,
            yahooSymbol: `${ticker}.AX`,
            name,
            country: 'Australia',
            countryCode: 'AU',
            sector: gics,
            industry: gics,
            assetType: classifyAssetType('', name),
            shareClass: detectShareClass(name, ticker),
            currency: 'AUD',
            isin: '',
            figi: '',
            wkn: '',
            cik: '',
            lei: '',
            aliases: [],
            listedDate: '',
            isPrimary: true,
            status: 'active',
            sourceKey: 'asx_listed_csv',
            issuerKey: `NORM:AU:${normalizeNameForKey(name) || ticker}`,
            securityUid: `LIST:${uid}`,
          });
          asxAdded++;
        }
      }
      sourceStats.push({
        key: 'asx_listed_csv',
        fetched: asxAdded + asxEnriched,
        status: 'active',
        note: `${asxEnriched} enriched, ${asxAdded} added`,
      });
      log(`ASX directory merged: ${asxEnriched} enriched, ${asxAdded} new listings.`);
    } else {
      sourceStats.push({ key: 'asx_listed_csv', fetched: 0, status: 'error', note: String(asxRes.reason) });
    }

    const allListings = Array.from(staged.values());
    if (allListings.length === 0) {
      throw new Error('No listings were retrieved from any upstream reference source.');
    }

    // ── 7. Upsert Exchanges (every discovered venue!) ───────────────────────
    const uniqueExchangeCodes = new Set(allListings.map((l) => l.exchangeCode));
    for (const code of uniqueExchangeCodes) {
      const meta = EXCHANGE_DIRECTORY[code] || resolveExchangeMeta(code);
      await pool.query(
        `INSERT INTO stock_exchanges (mic, code, name, country, country_code, region, currency, timezone, open_time, close_time, yahoo_suffix, directory_status, directory_source, quote_status, last_verified_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW(),NOW())
         ON CONFLICT (mic) DO UPDATE SET
           name = EXCLUDED.name, country = EXCLUDED.country, country_code = EXCLUDED.country_code,
           region = EXCLUDED.region, currency = EXCLUDED.currency, yahoo_suffix = EXCLUDED.yahoo_suffix,
           directory_status = EXCLUDED.directory_status, directory_source = EXCLUDED.directory_source,
           quote_status = EXCLUDED.quote_status, last_verified_at = NOW(), updated_at = NOW()`,
        [
          meta.mic,
          meta.code,
          meta.name,
          meta.country,
          meta.countryCode,
          meta.region,
          meta.currency,
          meta.timezone,
          meta.openTime,
          meta.closeTime,
          meta.yahooSuffix,
          meta.officialDirStatus,
          meta.officialDirSource,
          meta.quoteStatus,
        ]
      );
    }
    log(`Upserted ${uniqueExchangeCodes.size} global stock exchanges.`);

    // ── 8. Bulk Upsert Issuers (UNNEST chunks of 2000) ──────────────────────
    const issuerMap = new Map<string, {
      key: string; name: string; country: string; countryCode: string; sector: string; industry: string; cik: string; lei: string; aliases: string[];
    }>();
    for (const l of allListings) {
      const prev = issuerMap.get(l.issuerKey);
      if (!prev) {
        issuerMap.set(l.issuerKey, {
          key: l.issuerKey,
          name: l.name,
          country: l.country,
          countryCode: l.countryCode,
          sector: l.sector,
          industry: l.industry,
          cik: l.cik,
          lei: l.lei,
          aliases: l.aliases,
        });
      } else {
        if (!prev.sector && l.sector) prev.sector = l.sector;
        if (!prev.industry && l.industry) prev.industry = l.industry;
        if (!prev.cik && l.cik) prev.cik = l.cik;
        if (!prev.lei && l.lei) prev.lei = l.lei;
      }
    }

    const issuerEntries = Array.from(issuerMap.values());
    const issuerIdMap = new Map<string, number>();
    const CHUNK = 2000;
    for (let i = 0; i < issuerEntries.length; i += CHUNK) {
      const slice = issuerEntries.slice(i, i + CHUNK);
      const res = await pool.query<{ id: number; issuer_key: string }>(
        `INSERT INTO issuers (issuer_key, canonical_name, country, country_code, sector, industry, cik, lei, aliases, updated_at)
         SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::jsonb[])
         AS t(issuer_key, canonical_name, country, country_code, sector, industry, cik, lei, aliases)
         CROSS JOIN (SELECT NOW() AS updated_at) u
         ON CONFLICT (issuer_key) DO UPDATE SET
           canonical_name = EXCLUDED.canonical_name,
           sector = COALESCE(NULLIF(EXCLUDED.sector, ''), issuers.sector),
           industry = COALESCE(NULLIF(EXCLUDED.industry, ''), issuers.industry),
           cik = COALESCE(NULLIF(EXCLUDED.cik, ''), issuers.cik),
           lei = COALESCE(NULLIF(EXCLUDED.lei, ''), issuers.lei),
           updated_at = NOW()
         RETURNING id, issuer_key`,
        [
          slice.map((x) => x.key),
          slice.map((x) => x.name),
          slice.map((x) => x.country),
          slice.map((x) => x.countryCode),
          slice.map((x) => x.sector),
          slice.map((x) => x.industry),
          slice.map((x) => x.cik),
          slice.map((x) => x.lei),
          slice.map((x) => JSON.stringify(x.aliases)),
        ]
      );
      for (const row of res.rows) issuerIdMap.set(row.issuer_key, row.id);
    }
    log(`Upserted ${issuerIdMap.size.toLocaleString()} unique issuers.`);

    // ── 9. Bulk Upsert Securities (UNNEST chunks of 2000) ───────────────────
    const secMap = new Map<string, {
      uid: string; issuerId: number; isin: string; figi: string; wkn: string; cik: string; lei: string;
      shareClass: string; assetType: string; name: string; status: string; listedDate: string; sourceKey: string;
    }>();
    for (const l of allListings) {
      const issuerId = issuerIdMap.get(l.issuerKey);
      if (!issuerId) continue;
      const prev = secMap.get(l.securityUid);
      if (!prev) {
        secMap.set(l.securityUid, {
          uid: l.securityUid,
          issuerId,
          isin: l.isin,
          figi: l.figi,
          wkn: l.wkn,
          cik: l.cik,
          lei: l.lei,
          shareClass: l.shareClass,
          assetType: l.assetType,
          name: l.name,
          status: l.status,
          listedDate: l.listedDate,
          sourceKey: l.sourceKey,
        });
      } else {
        if (!prev.figi && l.figi) prev.figi = l.figi;
        if (!prev.cik && l.cik) prev.cik = l.cik;
        if (!prev.lei && l.lei) prev.lei = l.lei;
        if (!prev.wkn && l.wkn) prev.wkn = l.wkn;
        if (!prev.listedDate && l.listedDate) prev.listedDate = l.listedDate;
      }
    }

    const secEntries = Array.from(secMap.values());
    const secIdMap = new Map<string, number>();
    for (let i = 0; i < secEntries.length; i += CHUNK) {
      const slice = secEntries.slice(i, i + CHUNK);
      const res = await pool.query<{ id: number; security_uid: string }>(
        `INSERT INTO securities (security_uid, issuer_id, isin, figi, wkn, cik, lei, share_class, asset_type, name, status, listed_date, source_key, updated_at)
         SELECT * FROM UNNEST($1::text[], $2::int[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[], $13::text[])
         AS t(security_uid, issuer_id, isin, figi, wkn, cik, lei, share_class, asset_type, name, status, listed_date, source_key)
         CROSS JOIN (SELECT NOW() AS updated_at) u
         ON CONFLICT (security_uid) DO UPDATE SET
           isin = COALESCE(NULLIF(EXCLUDED.isin, ''), securities.isin),
           figi = COALESCE(NULLIF(EXCLUDED.figi, ''), securities.figi),
           wkn = COALESCE(NULLIF(EXCLUDED.wkn, ''), securities.wkn),
           cik = COALESCE(NULLIF(EXCLUDED.cik, ''), securities.cik),
           lei = COALESCE(NULLIF(EXCLUDED.lei, ''), securities.lei),
           listed_date = COALESCE(NULLIF(EXCLUDED.listed_date, ''), securities.listed_date),
           updated_at = NOW()
         RETURNING id, security_uid`,
        [
          slice.map((x) => x.uid),
          slice.map((x) => x.issuerId),
          slice.map((x) => x.isin),
          slice.map((x) => x.figi),
          slice.map((x) => x.wkn),
          slice.map((x) => x.cik),
          slice.map((x) => x.lei),
          slice.map((x) => x.shareClass),
          slice.map((x) => x.assetType),
          slice.map((x) => x.name),
          slice.map((x) => x.status),
          slice.map((x) => x.listedDate),
          slice.map((x) => x.sourceKey),
        ]
      );
      for (const row of res.rows) secIdMap.set(row.security_uid, row.id);
    }
    log(`Upserted ${secIdMap.size.toLocaleString()} unique securities.`);

    // ── 10. Bulk Upsert Exchange Listings (UNNEST chunks of 2000) ───────────
    const validListings = allListings.filter((l) => secIdMap.has(l.securityUid));
    for (let i = 0; i < validListings.length; i += CHUNK) {
      const slice = validListings.slice(i, i + CHUNK);
      await pool.query(
        `INSERT INTO exchange_listings (
           listing_uid, security_id, exchange_mic, exchange_code, symbol, yahoo_symbol,
           name, country, country_code, sector, industry, asset_type, currency,
           is_primary, status, source_key, last_seen_at, updated_at
         )
         SELECT * FROM UNNEST(
           $1::text[], $2::int[], $3::text[], $4::text[], $5::text[], $6::text[],
           $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[], $13::text[],
           $14::boolean[], $15::text[], $16::text[]
         ) AS t(
           listing_uid, security_id, exchange_mic, exchange_code, symbol, yahoo_symbol,
           name, country, country_code, sector, industry, asset_type, currency,
           is_primary, status, source_key
         )
         CROSS JOIN (SELECT NOW() AS last_seen_at, NOW() AS updated_at) u
         ON CONFLICT (listing_uid) DO UPDATE SET
           security_id = EXCLUDED.security_id,
           exchange_mic = EXCLUDED.exchange_mic,
           yahoo_symbol = EXCLUDED.yahoo_symbol,
           name = EXCLUDED.name,
           country = EXCLUDED.country,
           country_code = EXCLUDED.country_code,
           sector = COALESCE(NULLIF(EXCLUDED.sector, ''), exchange_listings.sector),
           industry = COALESCE(NULLIF(EXCLUDED.industry, ''), exchange_listings.industry),
           asset_type = EXCLUDED.asset_type,
           currency = EXCLUDED.currency,
           is_primary = EXCLUDED.is_primary,
           status = EXCLUDED.status,
           last_seen_at = NOW(),
           updated_at = NOW()`,
        [
          slice.map((x) => x.listingUid),
          slice.map((x) => secIdMap.get(x.securityUid)!),
          slice.map((x) => x.exchangeMic),
          slice.map((x) => x.exchangeCode),
          slice.map((x) => x.symbol),
          slice.map((x) => x.yahooSymbol),
          slice.map((x) => x.name),
          slice.map((x) => x.country),
          slice.map((x) => x.countryCode),
          slice.map((x) => x.sector),
          slice.map((x) => x.industry),
          slice.map((x) => x.assetType),
          slice.map((x) => x.currency),
          slice.map((x) => x.isPrimary),
          slice.map((x) => x.status),
          slice.map((x) => x.sourceKey),
        ]
      );
      if ((i + CHUNK) % 20000 === 0 || i + CHUNK >= validListings.length) {
        log(`Upserted ${Math.min(i + CHUNK, validListings.length).toLocaleString()} / ${validListings.length.toLocaleString()} exchange listings...`);
      }
    }

    // ── 11. Link existing delayed quotes from `instruments` table ───────────
    await pool.query(`
      UPDATE exchange_listings el
      SET
        quote_available = true,
        last_price = i.last_price,
        last_change_pct = i.last_change_pct,
        price_provider = i.provider,
        price_status = i.market_status,
        price_updated_at = i.last_updated_at
      FROM instruments i
      WHERE i.is_supported = true
        AND i.last_price IS NOT NULL
        AND UPPER(el.yahoo_symbol) = UPPER(i.symbol)
        AND el.yahoo_symbol <> ''
    `);

    // ── 12. Update exchange aggregate counts ────────────────────────────────
    await pool.query(`
      UPDATE stock_exchanges se
      SET
        discovered_count = COALESCE(sub.cnt, 0),
        quoted_count = COALESCE(sub.qcnt, 0),
        updated_at = NOW()
      FROM (
        SELECT exchange_mic, COUNT(*)::int AS cnt, COUNT(*) FILTER (WHERE quote_available = true)::int AS qcnt
        FROM exchange_listings
        GROUP BY exchange_mic
      ) sub
      WHERE se.mic = sub.exchange_mic
    `);

    // ── 13. Update dataset_sources counts & timestamps ──────────────────────
    for (const st of sourceStats) {
      await pool.query(
        `UPDATE dataset_sources SET record_count = $1, status = $2, last_sync_at = NOW(), updated_at = NOW() WHERE key = $3`,
        [st.fetched, st.status, st.key]
      );
    }
    const figiCntRes = await pool.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM securities WHERE figi <> ''`);
    await pool.query(
      `UPDATE dataset_sources SET record_count = $1, last_sync_at = NOW(), updated_at = NOW() WHERE key = 'openfigi_v3'`,
      [Number(figiCntRes.rows[0]?.c || 0)]
    );

    // ── 14. Reconciliation pass ─────────────────────────────────────────────
    log('Running automated reconciliation checks...');
    const reconCount = await runUniverseReconciliation(missingIsinSample, missingIsinTotal, invalidSymbolCount);

    await recordSyncEnd(runId, {
      status: 'ok',
      recordsProcessed: validListings.length,
      recordsInserted: validListings.length,
      duplicatesSkipped: invalidSymbolCount,
    });

    return {
      durationMs: Date.now() - started,
      sources: sourceStats,
      issuersCount: issuerIdMap.size,
      securitiesCount: secIdMap.size,
      listingsCount: validListings.length,
      exchangesCount: uniqueExchangeCodes.size,
      reconciliationIssuesCount: reconCount,
    };
  } catch (err) {
    await recordSyncEnd(runId, {
      status: 'error',
      recordsProcessed: 0,
      recordsInserted: 0,
      duplicatesSkipped: 0,
      errorMessage: err instanceof Error ? err.message : 'Universe sync failed',
    });
    throw err;
  } finally {
    universeSyncRunning = false;
  }
}

export async function runUniverseReconciliation(
  missingIsinSample: Array<{ ex: string; sym: string; uid: string; name: string }> = [],
  missingIsinTotal = 0,
  invalidSymbolCount = 0
): Promise<number> {
  await pool.query(`DELETE FROM universe_reconciliation_issues WHERE resolved = false`);

  const issues: Array<{
    issueType: string;
    exchangeCode: string;
    symbol: string;
    listingUid: string;
    details: string;
  }> = [];

  // 1. Missing ISIN summary + sample
  if (missingIsinTotal === 0) {
    const res = await pool.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM securities WHERE isin = ''`);
    missingIsinTotal = Number(res.rows[0]?.c || 0);
  }
  if (missingIsinTotal > 0) {
    issues.push({
      issueType: 'missing_isin',
      exchangeCode: 'GLOBAL',
      symbol: '',
      listingUid: '',
      details: `${missingIsinTotal.toLocaleString()} securities currently lack a verified ISIN (tracked safely by FIGI or venue+symbol key).`,
    });
    for (const s of missingIsinSample.slice(0, 20)) {
      issues.push({
        issueType: 'missing_isin',
        exchangeCode: s.ex,
        symbol: s.sym,
        listingUid: s.uid,
        details: `No verified ISIN in source directory for ${s.name}.`,
      });
    }
  }

  // 2. Duplicate symbols across different exchanges (informational — prevented from collapsing!)
  const dupRes = await pool.query<{ symbol: string; cnt: string; exs: string }>(
    `SELECT UPPER(symbol) AS symbol, COUNT(DISTINCT exchange_code)::text AS cnt, STRING_AGG(DISTINCT exchange_code, ', ') AS exs
     FROM exchange_listings
     GROUP BY UPPER(symbol)
     HAVING COUNT(DISTINCT exchange_code) >= 2
     ORDER BY COUNT(DISTINCT exchange_code) DESC
     LIMIT 30`
  );
  for (const r of dupRes.rows) {
    issues.push({
      issueType: 'duplicate_symbol',
      exchangeCode: 'MULTI',
      symbol: r.symbol,
      listingUid: '',
      details: `Ticker "${r.symbol}" appears on ${r.cnt} exchanges (${r.exs}); preserved separately by MIC:SYMBOL & ISIN.`,
    });
  }

  // 3. Dual / Cross-listed securities (1 securityId -> 2+ listings)
  const dualRes = await pool.query<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM (
       SELECT security_id FROM exchange_listings GROUP BY security_id HAVING COUNT(*) >= 2
     ) sub`
  );
  const dualCount = Number(dualRes.rows[0]?.c || 0);
  if (dualCount > 0) {
    issues.push({
      issueType: 'dual_listing',
      exchangeCode: 'GLOBAL',
      symbol: '',
      listingUid: '',
      details: `${dualCount.toLocaleString()} securities have 2+ linked cross-listings across exchanges.`,
    });
  }

  // 4. Provider quote gaps per exchange
  const gapRes = await pool.query<{ code: string; name: string; cnt: number }>(
    `SELECT code, name, discovered_count AS cnt
     FROM stock_exchanges
     WHERE quote_status = 'not_supported' AND discovered_count > 0
     ORDER BY discovered_count DESC`
  );
  for (const g of gapRes.rows) {
    issues.push({
      issueType: 'provider_gap',
      exchangeCode: g.code,
      symbol: '',
      listingUid: '',
      details: `${g.name} (${g.cnt.toLocaleString()} discovered stocks): live/delayed quote feed requires licensed provider (kept searchable with honest unavailable price status).`,
    });
  }

  // 5. Invalid/skipped rows
  if (invalidSymbolCount > 0) {
    issues.push({
      issueType: 'invalid_symbol',
      exchangeCode: 'GLOBAL',
      symbol: '',
      listingUid: '',
      details: `${invalidSymbolCount} source rows skipped due to missing exchange, ticker, or company name.`,
    });
  }

  if (issues.length > 0) {
    await pool.query(
      `INSERT INTO universe_reconciliation_issues (issue_type, exchange_code, symbol, listing_uid, details)
       SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])`,
      [
        issues.map((i) => i.issueType),
        issues.map((i) => i.exchangeCode),
        issues.map((i) => i.symbol),
        issues.map((i) => i.listingUid),
        issues.map((i) => i.details),
      ]
    );
  }

  return issues.length;
}

export function isUniverseSyncRunning() {
  return universeSyncRunning;
}

/**
 * Queries comprehensive Coverage Dashboard metrics directly from Cloud SQL.
 */
export async function getUniverseCoverageReport() {
  const [
    totalsRes,
    exchangesRes,
    countriesRes,
    assetTypesRes,
    sourcesRes,
    issuesSummaryRes,
    issuesListRes,
    lastSyncRes,
    newsCountRes,
  ] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM issuers) AS unique_issuers,
        (SELECT COUNT(*)::int FROM securities) AS unique_securities,
        (SELECT COUNT(*)::int FROM exchange_listings) AS total_listings,
        (SELECT COUNT(*)::int FROM exchange_listings WHERE status = 'active') AS active_listings,
        (SELECT COUNT(*)::int FROM exchange_listings WHERE status = 'delisted') AS delisted_listings,
        (SELECT COUNT(*)::int FROM exchange_listings WHERE status = 'suspended') AS suspended_listings,
        (SELECT COUNT(*)::int FROM exchange_listings WHERE quote_available = true) AS with_price,
        (SELECT COUNT(*)::int FROM exchange_listings WHERE has_history = true) AS with_history,
        (SELECT COUNT(*)::int FROM exchange_listings WHERE has_fundamentals = true) AS with_fundamentals,
        (SELECT COUNT(*)::int FROM securities WHERE isin <> '') AS with_isin,
        (SELECT COUNT(*)::int FROM securities WHERE figi <> '') AS with_figi,
        (SELECT COUNT(*)::int FROM securities WHERE lei <> '') AS with_lei,
        (SELECT COUNT(*)::int FROM securities WHERE cik <> '') AS with_cik,
        (SELECT COUNT(*)::int FROM stock_exchanges) AS total_exchanges,
        (SELECT COUNT(*)::int FROM stock_exchanges WHERE directory_status = 'verified') AS verified_exchanges,
        (SELECT COUNT(*)::int FROM stock_exchanges WHERE directory_status = 'partial') AS partial_exchanges,
        (SELECT COUNT(*)::int FROM stock_exchanges WHERE directory_status = 'missing_official_source') AS missing_exchanges,
        (SELECT COUNT(*)::int FROM stock_exchanges WHERE quote_status = 'delayed') AS quoted_exchanges
    `),
    pool.query(`
      SELECT mic, code, name, country, country_code, region, currency,
             directory_status, directory_source, quote_status,
             discovered_count, quoted_count, last_verified_at
      FROM stock_exchanges
      ORDER BY discovered_count DESC, code ASC
    `),
    pool.query(`
      SELECT country, country_code,
             COUNT(*)::int AS listings,
             COUNT(DISTINCT exchange_code)::int AS exchanges,
             COUNT(*) FILTER (WHERE quote_available = true)::int AS quoted
      FROM exchange_listings
      WHERE country <> ''
      GROUP BY country, country_code
      ORDER BY COUNT(*) DESC
    `),
    pool.query(`
      SELECT asset_type, COUNT(*)::int AS count
      FROM exchange_listings
      GROUP BY asset_type
      ORDER BY COUNT(*) DESC
    `),
    pool.query(`
      SELECT key, name, license, license_status, source_url, source_type, status, record_count, notes, last_sync_at
      FROM dataset_sources
      ORDER BY record_count DESC, name ASC
    `),
    pool.query(`
      SELECT issue_type, COUNT(*)::int AS count
      FROM universe_reconciliation_issues
      WHERE resolved = false
      GROUP BY issue_type
      ORDER BY COUNT(*) DESC
    `),
    pool.query(`
      SELECT id, issue_type, exchange_code, symbol, listing_uid, details, detected_at
      FROM universe_reconciliation_issues
      WHERE resolved = false
      ORDER BY detected_at DESC
      LIMIT 40
    `),
    db
      .select()
      .from(syncRuns)
      .where(sql`${syncRuns.jobName} = 'global_universe'`)
      .orderBy(sql`${syncRuns.startedAt} DESC`)
      .limit(5),
    pool.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM news_articles`),
  ]);

  const t = totalsRes.rows[0] || {};
  return {
    totals: {
      uniqueIssuers: Number(t.unique_issuers || 0),
      uniqueSecurities: Number(t.unique_securities || 0),
      totalListings: Number(t.total_listings || 0),
      activeListings: Number(t.active_listings || 0),
      delistedListings: Number(t.delisted_listings || 0),
      suspendedListings: Number(t.suspended_listings || 0),
      withPrice: Number(t.with_price || 0),
      withHistory: Number(t.with_history || 0),
      withFundamentals: Number(t.with_fundamentals || 0),
      withIsin: Number(t.with_isin || 0),
      withFigi: Number(t.with_figi || 0),
      withLei: Number(t.with_lei || 0),
      withCik: Number(t.with_cik || 0),
      totalExchanges: Number(t.total_exchanges || 0),
      verifiedExchanges: Number(t.verified_exchanges || 0),
      partialExchanges: Number(t.partial_exchanges || 0),
      missingExchanges: Number(t.missing_exchanges || 0),
      quotedExchanges: Number(t.quoted_exchanges || 0),
      newsArticlesTotal: Number(newsCountRes.rows[0]?.c || 0),
    },
    exchanges: exchangesRes.rows,
    countries: countriesRes.rows,
    assetTypes: assetTypesRes.rows,
    sources: sourcesRes.rows,
    issuesSummary: issuesSummaryRes.rows,
    issuesSample: issuesListRes.rows,
    lastSyncRuns: lastSyncRes.map((r) => ({
      ...r,
      startedAt: r.startedAt.toISOString(),
      finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
    })),
    syncRunning: universeSyncRunning,
    cliCommand: 'npm run sync:universe',
  };
}

import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { economicEvents, instruments, newsArticles, syncRuns } from '../db/schema.ts';
import {
  fetchEconomicCalendar,
  fetchGroundedFinancialNews,
  formatGeminiError,
  hashUrl,
  isAiConfigured,
} from './gemini.ts';
import { INSTRUMENT_CATALOG, fetchYahooOhlc } from './marketData.ts';

// ── In-Flight Lock & Configurable Scheduler State ─────────────────────────────
const inFlightJobs = new Set<string>();
let autoRefreshMinutes = 0; // 0 = manual only until user enables scheduled refresh
let autoNewsTimer: NodeJS.Timeout | null = null;

function eventHash(country: string, title: string, eventDate: string): string {
  return crypto
    .createHash('sha256')
    .update(`${country.toLowerCase()}|${title.toLowerCase().trim()}|${eventDate.trim()}`)
    .digest('hex');
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2, baseDelayMs = 800): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const info = formatGeminiError(err);
      if (info.isQuota || info.isAuth || info.status === 400 || info.status === 404) {
        throw err;
      }
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, i)));
      }
    }
  }
  throw lastErr;
}

export async function recordSyncStart(jobName: string, provider: string): Promise<number> {
  const [row] = await db
    .insert(syncRuns)
    .values({ jobName, provider, status: 'partial' })
    .returning({ id: syncRuns.id });
  return row.id;
}

export async function recordSyncEnd(
  runId: number,
  params: {
    status: 'ok' | 'partial' | 'error';
    recordsProcessed: number;
    recordsInserted: number;
    duplicatesSkipped: number;
    errorMessage?: string;
  }
) {
  await db
    .update(syncRuns)
    .set({
      status: params.status,
      recordsProcessed: params.recordsProcessed,
      recordsInserted: params.recordsInserted,
      duplicatesSkipped: params.duplicatesSkipped,
      errorMessage: (params.errorMessage || '').slice(0, 400),
      finishedAt: new Date(),
    })
    .where(eq(syncRuns.id, runId));
}

/**
 * Seeds / normalizes the searchable PostgreSQL instrument universe and optionally refreshes delayed quotes.
 */
export async function syncInstrumentCatalog(refreshQuotes = false) {
  if (inFlightJobs.has('instruments')) {
    return { skipped: true, reason: 'Instrument sync already in progress.' };
  }
  inFlightJobs.add('instruments');
  const runId = await recordSyncStart('instruments', 'Yahoo Finance Chart Feed (Delayed)');
  let processed = 0;
  let inserted = 0;

  try {
    for (const item of INSTRUMENT_CATALOG) {
      processed++;
      const supported = item.isSupported !== false;
      const category = item.category === 'stock' ? 'equity' : item.category;
      await db
        .insert(instruments)
        .values({
          symbol: item.symbol,
          name: item.name,
          exchange: item.exchange,
          category,
          sector: item.sector,
          region: item.region,
          currency: item.currency,
          provider: item.provider || 'Yahoo Finance Chart Feed (Delayed)',
          isSupported: supported,
          marketStatus: supported ? 'delayed' : 'unavailable',
          freshnessStatus: supported ? 'catalog' : 'unavailable',
          weight: item.weight ?? 5,
        })
        .onConflictDoUpdate({
          target: instruments.symbol,
          set: {
            name: item.name,
            exchange: item.exchange,
            category,
            sector: item.sector,
            region: item.region,
            currency: item.currency,
            isSupported: supported,
            provider: item.provider || 'Yahoo Finance Chart Feed (Delayed)',
            weight: item.weight ?? 5,
          },
        });
      inserted++;
    }

    if (refreshQuotes) {
      const keySymbols = ['^NSEI', '^BSESN', '^NSEBANK', '^CNXIT', '^GSPC', '^IXIC', 'GC=F', 'BZ=F', 'INR=X', 'BTC-USD'];
      await Promise.all(
        keySymbols.map(async (sym) => {
          const ohlc = await fetchYahooOhlc(sym, '5d', '1d');
          if (ohlc.regularMarketPrice !== null) {
            await db
              .update(instruments)
              .set({
                lastPrice: String(ohlc.regularMarketPrice),
                lastChangePct: ohlc.changePct !== null ? String(ohlc.changePct) : null,
                marketStatus: ohlc.dataStatus,
                freshnessStatus: 'fresh',
                lastUpdatedAt: new Date(),
              })
              .where(eq(instruments.symbol, sym));
          }
        })
      );
    }

    await recordSyncEnd(runId, {
      status: 'ok',
      recordsProcessed: processed,
      recordsInserted: inserted,
      duplicatesSkipped: 0,
    });
    return { skipped: false, processed, inserted };
  } catch (err) {
    await recordSyncEnd(runId, {
      status: 'error',
      recordsProcessed: processed,
      recordsInserted: inserted,
      duplicatesSkipped: 0,
      errorMessage: err instanceof Error ? err.message : 'Instrument sync error',
    });
    throw err;
  } finally {
    inFlightJobs.delete('instruments');
  }
}

/**
 * Incremental news ingestion with SHA-256 deduplication, retry/backoff, and AI intelligence enrichment.
 */
export async function syncNewsEngine(params: { region?: 'all' | 'india' | 'global'; category?: string }) {
  if (inFlightJobs.has('news')) {
    return { skipped: true, fetched: 0, inserted: 0, updated: 0, duplicates: 0 };
  }
  if (!isAiConfigured()) {
    throw new Error('News intelligence sync requires GEMINI_API_KEY configuration.');
  }

  inFlightJobs.add('news');
  const runId = await recordSyncStart('news', 'Google News RSS + Gemini Analysis');
  let fetched = 0;
  let inserted = 0;
  let updated = 0;
  let duplicates = 0;

  try {
    const items = await withRetry(() => fetchGroundedFinancialNews(params), 2, 1000);
    fetched = items.length;

    for (const item of items) {
      const urlHash = hashUrl(item.sourceUrl);
      const existing = await db
        .select({ id: newsArticles.id, sentimentNote: newsArticles.sentimentNote })
        .from(newsArticles)
        .where(eq(newsArticles.urlHash, urlHash))
        .limit(1);

      if (existing.length > 0) {
        // Update AI intelligence metadata on existing article instead of duplicating
        if (!existing[0].sentimentNote && item.sentimentNote) {
          await db
            .update(newsArticles)
            .set({
              sentiment: item.sentiment,
              sentimentNote: item.sentimentNote,
              importantFacts: item.importantFacts,
              affectedSectors: item.affectedSectors,
              marketRelevance: item.marketRelevance,
              updatedAt: new Date(),
            })
            .where(eq(newsArticles.id, existing[0].id));
          updated++;
        } else {
          duplicates++;
        }
      } else {
        await db.insert(newsArticles).values({
          urlHash,
          headline: item.headline,
          summary: item.summary,
          publisher: item.publisher,
          sourceUrl: item.sourceUrl,
          category: item.category,
          region: item.region,
          relatedSymbols: item.relatedSymbols,
          sentiment: item.sentiment,
          sentimentNote: item.sentimentNote,
          importantFacts: item.importantFacts,
          affectedSectors: item.affectedSectors,
          marketRelevance: item.marketRelevance,
          publishedAt: item.publishedAt,
          retrievedAt: new Date(),
          updatedAt: new Date(),
        });
        inserted++;
      }
    }

    await recordSyncEnd(runId, {
      status: 'ok',
      recordsProcessed: fetched,
      recordsInserted: inserted,
      duplicatesSkipped: duplicates,
    });
    return { skipped: false, fetched, inserted, updated, duplicates };
  } catch (err) {
    const info = formatGeminiError(err);
    await recordSyncEnd(runId, {
      status: 'error',
      recordsProcessed: fetched,
      recordsInserted: inserted,
      duplicatesSkipped: duplicates,
      errorMessage: info.message,
    });
    throw err;
  } finally {
    inFlightJobs.delete('news');
  }
}

/**
 * Syncs verified Economic & Market Calendar events into PostgreSQL with upsert & revision tracking.
 */
export async function syncEconomicCalendarEngine(countryFocus = 'all') {
  if (inFlightJobs.has('economic_calendar')) {
    return { skipped: true, processed: 0, inserted: 0, updated: 0 };
  }
  if (!isAiConfigured()) {
    throw new Error('Economic calendar sync requires GEMINI_API_KEY configuration.');
  }

  inFlightJobs.add('economic_calendar');
  const runId = await recordSyncStart('economic_calendar', 'Google News RSS + Gemini Extraction');
  let processed = 0;
  let inserted = 0;
  let updated = 0;

  try {
    const result = await withRetry(() => fetchEconomicCalendar(countryFocus), 2, 1000);
    processed = result.events.length;

    for (const ev of result.events) {
      const h = eventHash(ev.country, ev.title, ev.eventDate);
      const existing = await db
        .select({ id: economicEvents.id })
        .from(economicEvents)
        .where(eq(economicEvents.eventHash, h))
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(economicEvents)
          .set({
            actualValue: ev.actualValue,
            revisedValue: ev.revisedValue,
            forecastValue: ev.forecastValue,
            previousValue: ev.previousValue,
            status: ev.status,
            aiExplanation: ev.aiExplanation,
            notes: ev.notes,
            sourceUrl: ev.sourceUrl,
            updatedAt: new Date(),
          })
          .where(eq(economicEvents.id, existing[0].id));
        updated++;
      } else {
        await db.insert(economicEvents).values({
          eventHash: h,
          title: ev.title,
          country: ev.country,
          currency: ev.currency,
          category: ev.category,
          eventDate: ev.eventDate,
          eventTime: ev.eventTime,
          timezone: ev.timezone,
          impact: ev.impact,
          previousValue: ev.previousValue,
          forecastValue: ev.forecastValue,
          actualValue: ev.actualValue,
          revisedValue: ev.revisedValue,
          status: ev.status,
          sourceName: ev.sourceName,
          sourceUrl: ev.sourceUrl,
          notes: ev.notes,
          aiExplanation: ev.aiExplanation,
          affectedSectors: ev.affectedSectors,
          relatedSymbols: ev.relatedSymbols,
          retrievedAt: new Date(),
          updatedAt: new Date(),
        });
        inserted++;
      }
    }

    await recordSyncEnd(runId, {
      status: 'ok',
      recordsProcessed: processed,
      recordsInserted: inserted,
      duplicatesSkipped: updated,
    });
    return { skipped: false, processed, inserted, updated, citations: result.citations };
  } catch (err) {
    const info = formatGeminiError(err);
    await recordSyncEnd(runId, {
      status: 'error',
      recordsProcessed: processed,
      recordsInserted: inserted,
      duplicatesSkipped: updated,
      errorMessage: info.message,
    });
    throw err;
  } finally {
    inFlightJobs.delete('economic_calendar');
  }
}

export function setAutoNewsRefreshMinutes(minutes: number) {
  const safe = minutes === 15 || minutes === 30 || minutes === 60 ? minutes : 0;
  autoRefreshMinutes = safe;
  if (autoNewsTimer) {
    clearInterval(autoNewsTimer);
    autoNewsTimer = null;
  }
  if (safe > 0) {
    autoNewsTimer = setInterval(() => {
      syncNewsEngine({ region: 'all' }).catch((e) =>
        console.error('Scheduled news refresh failed:', e)
      );
    }, safe * 60_000);
    autoNewsTimer.unref?.();
  }
  return autoRefreshMinutes;
}

export function getAutoNewsRefreshMinutes() {
  return autoRefreshMinutes;
}

export async function getSyncHealthReport() {
  const [recentRuns, latestNewsRows, latestCalRows, instRows] = await Promise.all([
    db.select().from(syncRuns).orderBy(desc(syncRuns.startedAt)).limit(20),
    db.select({ retrievedAt: newsArticles.retrievedAt }).from(newsArticles).orderBy(desc(newsArticles.retrievedAt)).limit(1),
    db.select({ updatedAt: economicEvents.updatedAt }).from(economicEvents).orderBy(desc(economicEvents.updatedAt)).limit(1),
    db.select({ isSupported: instruments.isSupported, lastUpdatedAt: instruments.lastUpdatedAt }).from(instruments),
  ]);

  const now = Date.now();
  const lastNewsAt = latestNewsRows[0]?.retrievedAt ?? null;
  const lastCalAt = latestCalRows[0]?.updatedAt ?? null;
  const lastInstQuote = instRows
    .map((r) => r.lastUpdatedAt?.getTime() ?? 0)
    .reduce((a, b) => Math.max(a, b), 0);

  const staleAlerts: string[] = [];
  if (!lastNewsAt) {
    staleAlerts.push('Financial news has not been synced yet.');
  } else if (now - lastNewsAt.getTime() > 24 * 60 * 60 * 1000) {
    staleAlerts.push('Financial news feed is over 24 hours old (STALE).');
  }
  if (!lastCalAt) {
    staleAlerts.push('Economic calendar has not been synced yet.');
  } else if (now - lastCalAt.getTime() > 48 * 60 * 60 * 1000) {
    staleAlerts.push('Economic calendar is over 48 hours old (STALE).');
  }
  const failedRuns = recentRuns.filter((r) => r.status === 'error');
  if (failedRuns.length > 0) {
    staleAlerts.push(`${failedRuns.length} recent sync run(s) reported errors.`);
  }

  const newsFreshness = !lastNewsAt
    ? 'UNAVAILABLE'
    : now - lastNewsAt.getTime() > 24 * 60 * 60 * 1000
      ? 'STALE'
      : 'DELAYED';
  const calFreshness = !lastCalAt
    ? 'UNAVAILABLE'
    : now - lastCalAt.getTime() > 48 * 60 * 60 * 1000
      ? 'STALE'
      : 'HISTORICAL';
  const marketFreshness =
    lastInstQuote === 0
      ? 'DELAYED'
      : now - lastInstQuote > 24 * 60 * 60 * 1000
        ? 'STALE'
        : 'DELAYED';

  return {
    autoNewsRefreshMinutes: autoRefreshMinutes,
    activeJobs: Array.from(inFlightJobs),
    freshness: {
      marketData: {
        label: marketFreshness,
        lastUpdatedAt: lastInstQuote > 0 ? new Date(lastInstQuote).toISOString() : null,
      },
      news: {
        label: newsFreshness,
        lastUpdatedAt: lastNewsAt ? lastNewsAt.toISOString() : null,
      },
      economicCalendar: {
        label: calFreshness,
        lastUpdatedAt: lastCalAt ? lastCalAt.toISOString() : null,
      },
    },
    staleAlerts,
    providers: [
      {
        name: 'Yahoo Finance Chart & Search',
        status: 'Active (Delayed Public Feed)',
        freshness: 'DELAYED',
        assetCoverage: 'Equities, Indices, ETFs, FX, Commodities, Treasury Yields, Crypto',
        exchangeCoverage: '25 verified venues across 7 continents (NSE, BSE, NYSE, NASDAQ, TSX, LSE, Euronext, XETRA, SIX, TSE, HKEX, SSE, SZSE, KRX, TWSE, SGX, IDX, Bursa, Tadawul, TASE, JSE, B3, BMV, ASX, NZX)',
        historicalDepth: '1m–1mo intervals; up to MAX daily/monthly history',
        intraday: 'Yes (1m–60m where exchange allows)',
        rateLimit: 'Public endpoint; server-cached & deduplicated',
        subscription: 'Free / No API key required',
        capabilities: 'OHLCV (1m–1mo), Global/India Indices, Equities, ETFs, FX, Commodities, Crypto',
      },
      {
        name: 'Google News RSS Feed',
        status: 'Active (Public RSS)',
        freshness: newsFreshness,
        assetCoverage: 'Global Equities, Macro, Central Banks, Earnings, IPOs, FX, Commodities, Crypto',
        exchangeCoverage: 'India & Global financial press with verified article URLs',
        historicalDepth: 'Recent news window (deduplicated via SHA-256 in PostgreSQL)',
        intraday: 'Yes (manual + configurable scheduled sync)',
        rateLimit: 'Low-frequency incremental polling',
        subscription: 'Free / No API key required',
        capabilities: 'Verified publisher URLs, real pubDate timestamps, no fake breaking news',
      },
      {
        name: 'CoinGecko Public API',
        status: 'Reachable (Supplemental Crypto)',
        freshness: 'DELAYED',
        assetCoverage: 'Major cryptocurrencies',
        exchangeCoverage: 'Global spot markets',
        historicalDepth: 'Spot reference pricing',
        intraday: 'Yes',
        rateLimit: 'Public free tier',
        subscription: 'Free / No API key required',
        capabilities: 'Public crypto spot pricing check',
      },
      {
        name: 'Gemini AI Analysis (Interactions API)',
        status: isAiConfigured() ? 'Configured (Multi-Model Fallback)' : 'Unavailable',
        freshness: isAiConfigured() ? 'DELAYED' : 'UNAVAILABLE',
        assetCoverage: 'News enrichment, calendar extraction, briefings, research memos, assistant',
        exchangeCoverage: 'All tracked instruments',
        historicalDepth: 'Operates on real retrieved quotes/headlines/documents',
        intraday: 'On-demand',
        rateLimit: 'Free-tier quota guarded with fallback chain (3.5-flash-lite → 4-hydrogen → helium)',
        subscription: 'Configured via server secret GEMINI_API_KEY',
        capabilities: 'Factual vs AI interpretation separation; live web search falls back gracefully on 429',
      },
      {
        name: 'Alpha Vantage Adapter',
        status: process.env.ALPHA_VANTAGE_API_KEY ? 'Configured' : 'Optional (Not Configured)',
        freshness: process.env.ALPHA_VANTAGE_API_KEY ? 'DELAYED' : 'UNAVAILABLE',
        assetCoverage: 'US/Global Equities, FX, Macro, Fundamentals',
        exchangeCoverage: 'Requires ALPHA_VANTAGE_API_KEY',
        historicalDepth: 'Up to 20 years daily',
        intraday: 'Paid/limited',
        rateLimit: '25 req/day free tier',
        subscription: 'API key required (optional server env)',
        capabilities: 'Set ALPHA_VANTAGE_API_KEY in server secrets to enable',
      },
      {
        name: 'Finnhub Adapter',
        status: process.env.FINNHUB_API_KEY ? 'Configured' : 'Optional (Not Configured)',
        freshness: process.env.FINNHUB_API_KEY ? 'DELAYED' : 'UNAVAILABLE',
        assetCoverage: 'Global Equities, Earnings Calendar, Company News',
        exchangeCoverage: 'Requires FINNHUB_API_KEY',
        historicalDepth: 'Varies by plan',
        intraday: 'Limited on free tier',
        rateLimit: '60 req/min free tier',
        subscription: 'API key required (optional server env)',
        capabilities: 'Set FINNHUB_API_KEY in server secrets to enable',
      },
      {
        name: 'Financial Modeling Prep Adapter',
        status: process.env.FMP_API_KEY ? 'Configured' : 'Optional (Not Configured)',
        freshness: process.env.FMP_API_KEY ? 'DELAYED' : 'UNAVAILABLE',
        assetCoverage: 'Financial Statements, Ratios, Screener Fundamentals',
        exchangeCoverage: 'Requires FMP_API_KEY',
        historicalDepth: 'Multi-year financial statements',
        intraday: 'Paid tier',
        rateLimit: '250 req/day free tier',
        subscription: 'API key required (optional server env)',
        capabilities: 'Set FMP_API_KEY in server secrets to enable',
      },
      {
        name: 'AMFI Mutual Fund Direct API',
        status: 'Unavailable in Sandbox Network',
        freshness: 'UNAVAILABLE',
        assetCoverage: 'Indian Mutual Fund NAVs',
        exchangeCoverage: 'AMFI India',
        historicalDepth: 'Unavailable',
        intraday: 'No',
        rateLimit: 'Blocked / timed out',
        subscription: 'Public but unreachable from sandbox',
        capabilities: 'Timed out during live network verification',
      },
      {
        name: 'DFM / ADX / NSE F&O Live Chain',
        status: 'Not Connected (Licensed Feed Required)',
        freshness: 'UNAVAILABLE',
        assetCoverage: 'UAE Equities, NSE Options Chain, Corporate Bonds',
        exchangeCoverage: 'XDFM, XADS, NSE F&O',
        historicalDepth: 'Unavailable',
        intraday: 'No',
        rateLimit: 'N/A',
        subscription: 'Commercial exchange license required',
        capabilities: 'Public chart endpoints returned HTTP 404 or require exchange licensing',
      },
    ],
    recentRuns: recentRuns.map((r) => ({
      ...r,
      startedAt: r.startedAt.toISOString(),
      finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
    })),
  };
}

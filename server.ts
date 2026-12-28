import 'dotenv/config';
import express, { type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  aiConversations,
  aiMessages,
  alertRules,
  budgetEntries,
  financialGoals,
  getCommandCenterSummary,
  getUserPortfoliosWithHoldings,
  getUserVirtualAccounts,
  getUserWatchlistsWithItems,
  investmentJournal,
  learningProgress,
  logAudit,
  marketBriefings,
  marketSnapshots,
  newsArticles,
  notifications,
  portfolios,
  portfolioTransactions,
  savedArticles,
  simulatedOrders,
  uploadedDocuments,
  upsertUserFromToken,
  users,
  virtualAccounts,
  watchlistItems,
  watchlists,
} from './src/server/dbService.ts';
import {
  chartDrawings,
  chartLayouts,
  economicEvents,
  instruments,
} from './src/db/schema.ts';
import {
  analyzeUploadedDocument,
  fetchGroundedMarketSnapshot,
  formatGeminiError,
  generateGroundedBriefing,
  isAiConfigured,
  researchCompanyGrounded,
  runFinmindAssistant,
} from './src/server/gemini.ts';
import {
  fetchBatchScreenerRows,
  fetchYahooOhlc,
  searchSymbols,
} from './src/server/marketData.ts';
import {
  GLOBAL_EXCHANGES,
  computeExchangeSessionStatus,
} from './src/shared/globalExchanges.ts';
import {
  getAutoNewsRefreshMinutes,
  getSyncHealthReport,
  setAutoNewsRefreshMinutes,
  syncEconomicCalendarEngine,
  syncInstrumentCatalog,
  syncNewsEngine,
} from './src/server/syncEngine.ts';
import {
  getUniverseCoverageReport,
  isUniverseSyncRunning,
  runGlobalUniverseSync,
  runUniverseReconciliation,
} from './src/server/universeSync.ts';
import {
  getCompanyProfileByUid,
  invalidateUniverseFacetsCache,
  searchGlobalUniverse,
} from './src/server/universeService.ts';
import { ACADEMY_LESSONS } from './src/shared/academyCurriculum.ts';
import { formatCurrency } from './src/shared/financeMath.ts';
import { runBacktestStrategy } from './src/shared/indicators.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '4mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

async function getDbUser(req: AuthRequest) {
  const token = req.user!;
  return upsertUserFromToken({
    uid: token.uid,
    email: token.email ?? '',
    displayName: typeof token.name === 'string' ? token.name : undefined,
    photoUrl: typeof token.picture === 'string' ? token.picture : undefined,
  });
}

function sendError(res: Response, status: number, message: string) {
  res.status(status).json({ error: message });
}

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'finmind-ai', timestamp: new Date().toISOString() });
});

// ── User Profile & Preferences ────────────────────────────────────────────────
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    res.json({ user });
  } catch (err) {
    console.error('GET /api/me:', err);
    sendError(res, 500, 'Could not load your profile.');
  }
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  appMode: z.enum(['learn', 'pro']).optional(),
  experienceLevel: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  preferredCurrency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
  primaryMarket: z.enum(['IN', 'US', 'GLOBAL']).optional(),
  onboardingCompleted: z.boolean().optional(),
  aiMemoryConsent: z.boolean().optional(),
  followedSectors: z.array(z.string().trim().max(40)).max(20).optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid profile settings.');
    const user = await getDbUser(req);
    const [updated] = await db
      .update(users)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(users.id, user.id))
      .returning();
    await logAudit(user.id, 'UPDATE', 'profile', `Updated preferences (${Object.keys(parsed.data).join(', ')})`);
    res.json({ user: updated });
  } catch (err) {
    console.error('PATCH /api/me:', err);
    sendError(res, 500, 'Could not update your profile.');
  }
});

// ── Command Center Dashboard ──────────────────────────────────────────────────
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const summary = await getCommandCenterSummary(user.id);
    res.json({ summary, aiAvailable: isAiConfigured() });
  } catch (err) {
    console.error('GET /api/dashboard:', err);
    sendError(res, 500, 'Failed to load command center summary.');
  }
});

// ── Data Source Health Overview ───────────────────────────────────────────────
app.get('/api/data-health', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const [latestSnap, latestNews, latestBriefing] = await Promise.all([
      db.select().from(marketSnapshots).orderBy(desc(marketSnapshots.retrievedAt)).limit(1),
      db.select().from(newsArticles).orderBy(desc(newsArticles.retrievedAt)).limit(1),
      db.select().from(marketBriefings).orderBy(desc(marketBriefings.generatedAt)).limit(1),
    ]);
    res.json({
      sources: [
        {
          name: 'Search-Grounded Market Snapshots',
          status: isAiConfigured() ? (latestSnap[0] ? 'Active (On-Demand)' : 'Ready to Sync') : 'Unavailable',
          freshness: latestSnap[0]?.retrievedAt.toISOString() ?? null,
          mode: 'Search-grounded (not tick-by-tick live exchange feed)',
        },
        {
          name: 'Financial News Ingestion',
          status: isAiConfigured() ? (latestNews[0] ? 'Active (Deduplicated)' : 'Ready to Sync') : 'Unavailable',
          freshness: latestNews[0]?.retrievedAt.toISOString() ?? null,
          mode: 'Verified URL attribution with SHA-256 deduplication',
        },
        {
          name: 'Daily Market Briefings',
          status: isAiConfigured() ? (latestBriefing[0] ? 'Active' : 'Ready to Generate') : 'Unavailable',
          freshness: latestBriefing[0]?.generatedAt.toISOString() ?? null,
          mode: 'Evidence-backed session summaries',
        },
        {
          name: 'AI Research & Finance Tutor',
          status: isAiConfigured() ? 'Configured' : 'Unavailable',
          freshness: null,
          mode: 'Server-side reasoning with strict transparency',
        },
        {
          name: 'Historical OHLCV & Screener Feed',
          status: 'Active (Delayed Public Feed)',
          freshness: new Date().toISOString(),
          mode: 'Verified candlestick OHLCV candles via Yahoo Finance chart API (server-cached)',
        },
        {
          name: 'Personal Wealth & Simulation Ledger',
          status: 'Active',
          freshness: new Date().toISOString(),
          mode: 'User-entered PostgreSQL decimal records (Real & Simulated separated)',
        },
      ],
    });
  } catch (err) {
    console.error('GET /api/data-health:', err);
    sendError(res, 500, 'Could not load source status.');
  }
});

// ── Real OHLCV Charts, Heatmap, Screener & Symbol Search ─────────────────────
app.get('/api/markets/ohlc', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const symbol = String(req.query.symbol || '^NSEI').trim();
    if (!symbol || symbol.length > 24) return sendError(res, 400, 'Invalid symbol.');
    const range = String(req.query.range || '6mo');
    const interval = String(req.query.interval || '1d');
    const data = await fetchYahooOhlc(symbol, range, interval);
    res.json(data);
  } catch (err) {
    console.error('GET /api/markets/ohlc:', err);
    sendError(res, 502, 'Could not retrieve historical OHLCV data.');
  }
});

app.get('/api/markets/heatmap', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const uRaw = String(req.query.universe || 'india');
    const universe = (['indices', 'india', 'us', 'all'].includes(uRaw) ? uRaw : 'india') as
      | 'indices'
      | 'india'
      | 'us'
      | 'all';
    const rRaw = String(req.query.range || '1mo');
    const periodRange = (['5d', '1mo', '3mo', '6mo'].includes(rRaw) ? rRaw : '1mo') as
      | '5d'
      | '1mo'
      | '3mo'
      | '6mo';
    const rows = await fetchBatchScreenerRows(universe, periodRange);
    res.json({
      universe,
      range: periodRange,
      provider: 'Yahoo Finance Chart Feed (Delayed)',
      retrievedAt: new Date().toISOString(),
      rows,
    });
  } catch (err) {
    console.error('GET /api/markets/heatmap:', err);
    sendError(res, 502, 'Could not load market heatmap.');
  }
});

app.get('/api/markets/screener', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const uRaw = String(req.query.universe || 'india');
    const universe = (['indices', 'india', 'us', 'all'].includes(uRaw) ? uRaw : 'india') as
      | 'indices'
      | 'india'
      | 'us'
      | 'all';
    const rows = await fetchBatchScreenerRows(universe, '3mo');
    res.json({
      universe,
      provider: 'Yahoo Finance Chart Feed (Delayed)',
      retrievedAt: new Date().toISOString(),
      rows,
    });
  } catch (err) {
    console.error('GET /api/markets/screener:', err);
    sendError(res, 502, 'Could not load screener data.');
  }
});

app.get('/api/markets/search', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const q = String(req.query.q || '');
    const results = await searchSymbols(q);
    res.json({ results });
  } catch (err) {
    console.error('GET /api/markets/search:', err);
    sendError(res, 500, 'Symbol search failed.');
  }
});

app.get('/api/markets/calendar', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const country = String(req.query.country || 'All');
    const impact = String(req.query.impact || 'All');
    const category = String(req.query.category || 'All');
    const q = String(req.query.q || '').trim().toLowerCase();

    let rows = await db
      .select()
      .from(economicEvents)
      .orderBy(asc(economicEvents.eventDate), desc(economicEvents.updatedAt))
      .limit(200);

    if (country !== 'All') rows = rows.filter((e) => e.country.toLowerCase() === country.toLowerCase());
    if (impact !== 'All') rows = rows.filter((e) => e.impact.toLowerCase() === impact.toLowerCase());
    if (category !== 'All') rows = rows.filter((e) => e.category.toLowerCase() === category.toLowerCase());
    if (q) {
      rows = rows.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.country.toLowerCase().includes(q) ||
          e.notes.toLowerCase().includes(q)
      );
    }

    res.json({
      events: rows.map((r) => ({
        ...r,
        retrievedAt: r.retrievedAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('GET /api/markets/calendar:', err);
    sendError(res, 500, 'Could not load economic calendar.');
  }
});

app.post('/api/markets/calendar/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const countryFocus = String(req.body?.country || 'all');
    const out = await syncEconomicCalendarEngine(countryFocus);
    await logAudit(user.id, 'SYNC', 'economic_calendar', `Processed ${out.processed}, inserted ${out.inserted}`);
    res.json(out);
  } catch (err) {
    const info = formatGeminiError(err);
    console.error('POST /api/markets/calendar/sync:', info.status, info.message);
    sendError(res, info.status, info.message);
  }
});

// ── Phase 2: Instruments Universe, Sync Engine, Chart Drawings & Layouts ──────
app.get('/api/instruments', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    let rows = await db.select().from(instruments).orderBy(desc(instruments.weight), asc(instruments.symbol));
    if (rows.length === 0) {
      await syncInstrumentCatalog(false);
      rows = await db.select().from(instruments).orderBy(desc(instruments.weight), asc(instruments.symbol));
    }

    const category = String(req.query.category || 'all');
    const region = String(req.query.region || 'all');
    const q = String(req.query.q || '').trim().toLowerCase();

    if (category !== 'all') rows = rows.filter((i) => i.category === category);
    if (region !== 'all') rows = rows.filter((i) => i.region.toLowerCase() === region.toLowerCase());
    if (q) {
      rows = rows.filter(
        (i) =>
          i.symbol.toLowerCase().includes(q) ||
          i.name.toLowerCase().includes(q) ||
          i.sector.toLowerCase().includes(q) ||
          i.exchange.toLowerCase().includes(q)
      );
    }

    res.json({
      instruments: rows.map((i) => ({
        ...i,
        lastPrice: i.lastPrice !== null ? Number(i.lastPrice) : null,
        lastChangePct: i.lastChangePct !== null ? Number(i.lastChangePct) : null,
        lastUpdatedAt: i.lastUpdatedAt ? i.lastUpdatedAt.toISOString() : null,
      })),
    });
  } catch (err) {
    console.error('GET /api/instruments:', err);
    sendError(res, 500, 'Could not load instrument database.');
  }
});

app.post('/api/instruments/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const refreshQuotes = Boolean(req.body?.refreshQuotes);
    const result = await syncInstrumentCatalog(refreshQuotes);
    await logAudit(user.id, 'SYNC', 'instruments', `Synced catalog (quotes=${refreshQuotes})`);
    res.json(result);
  } catch (err) {
    console.error('POST /api/instruments/sync:', err);
    sendError(res, 502, 'Instrument sync failed.');
  }
});

app.get('/api/sync/health', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const report = await getSyncHealthReport();
    res.json(report);
  } catch (err) {
    console.error('GET /api/sync/health:', err);
    sendError(res, 500, 'Could not load sync health.');
  }
});

// ── Complete Global Stock Universe (Decoupled Security Master) ────────────────
app.get('/api/universe/search', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const result = await searchGlobalUniverse({
      q: String(req.query.q || ''),
      exchange: String(req.query.exchange || 'all'),
      country: String(req.query.country || 'all'),
      region: String(req.query.region || 'all'),
      sector: String(req.query.sector || 'all'),
      assetType: String(req.query.assetType || 'all'),
      status: String(req.query.status || 'all'),
      hasPrice: String(req.query.hasPrice || 'all'),
      hasIsin: String(req.query.hasIsin || 'all'),
      sort: String(req.query.sort || 'default'),
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 30),
    });
    res.json(result);
  } catch (err) {
    console.error('GET /api/universe/search:', err);
    sendError(res, 500, 'Could not search Global Stock Universe.');
  }
});

app.get('/api/universe/profile/:listingUid', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const listingUid = decodeURIComponent(String(req.params.listingUid || ''));
    const fetchLiveQuote = req.query.quote !== 'false';
    const profile = await getCompanyProfileByUid(listingUid, fetchLiveQuote);
    if (!profile) return sendError(res, 404, `Stock listing "${listingUid}" not found in master database.`);
    res.json(profile);
  } catch (err) {
    console.error('GET /api/universe/profile:', err);
    sendError(res, 500, 'Could not load company profile.');
  }
});

app.get('/api/universe/coverage', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const report = await getUniverseCoverageReport();
    res.json(report);
  } catch (err) {
    console.error('GET /api/universe/coverage:', err);
    sendError(res, 500, 'Could not load Stock Universe Coverage report.');
  }
});

app.post('/api/universe/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    if (isUniverseSyncRunning()) {
      return res.status(202).json({ started: false, skipped: true, message: 'Universe sync is already running.' });
    }
    await logAudit(user.id, 'SYNC', 'global_universe', 'Triggered incremental Global Stock Universe sync');
    // Fire-and-forget so HTTP doesn't time out during 107k-row ingest; client polls /api/universe/coverage
    runGlobalUniverseSync()
      .then(() => invalidateUniverseFacetsCache())
      .catch((e) => console.error('Background universe sync failed:', e));
    res.status(202).json({ started: true, message: 'Global Stock Universe sync started in background.' });
  } catch (err) {
    console.error('POST /api/universe/sync:', err);
    sendError(res, 500, 'Could not start Global Stock Universe sync.');
  }
});

app.post('/api/universe/reconcile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const count = await runUniverseReconciliation();
    await logAudit(user.id, 'RECONCILE', 'global_universe', `Reconciliation logged ${count} issue(s)`);
    res.json({ issuesLogged: count });
  } catch (err) {
    console.error('POST /api/universe/reconcile:', err);
    sendError(res, 500, 'Could not run reconciliation checks.');
  }
});

// ── Global Exchanges (ISO 10383 MIC) & Global Overview ────────────────────────
app.get('/api/exchanges', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const continentFilter = String(req.query.continent || 'All');
    const now = new Date();
    const list = GLOBAL_EXCHANGES
      .filter((e) => continentFilter === 'All' || e.continent === continentFilter)
      .map((ex) => ({
        ...ex,
        session: computeExchangeSessionStatus(ex, now),
      }));
    res.json({
      asOf: now.toISOString(),
      exchanges: list,
      summary: {
        total: GLOBAL_EXCHANGES.length,
        connected: GLOBAL_EXCHANGES.filter((e) => e.supportLevel !== 'not_supported').length,
        notSupported: GLOBAL_EXCHANGES.filter((e) => e.supportLevel === 'not_supported').length,
      },
    });
  } catch (err) {
    console.error('GET /api/exchanges:', err);
    sendError(res, 500, 'Could not load global exchanges registry.');
  }
});

app.get('/api/markets/global-overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const now = new Date();
    const benchmarks = GLOBAL_EXCHANGES.filter((e) => e.supportLevel !== 'not_supported');
    const crossAssetDefs = [
      { symbol: 'INR=X', name: 'USD / INR', group: 'fx', currency: 'INR' },
      { symbol: 'EURUSD=X', name: 'EUR / USD', group: 'fx', currency: 'USD' },
      { symbol: 'GBPUSD=X', name: 'GBP / USD', group: 'fx', currency: 'USD' },
      { symbol: 'USDJPY=X', name: 'USD / JPY', group: 'fx', currency: 'JPY' },
      { symbol: 'GC=F', name: 'Gold Futures', group: 'commodities', currency: 'USD' },
      { symbol: 'SI=F', name: 'Silver Futures', group: 'commodities', currency: 'USD' },
      { symbol: 'BZ=F', name: 'Brent Crude', group: 'commodities', currency: 'USD' },
      { symbol: 'NG=F', name: 'Natural Gas', group: 'commodities', currency: 'USD' },
      { symbol: '^TNX', name: 'US 10Y Treasury Yield', group: 'bonds', currency: 'USD' },
      { symbol: '^TYX', name: 'US 30Y Treasury Yield', group: 'bonds', currency: 'USD' },
      { symbol: 'BTC-USD', name: 'Bitcoin', group: 'crypto', currency: 'USD' },
      { symbol: 'ETH-USD', name: 'Ethereum', group: 'crypto', currency: 'USD' },
    ];

    const [idxQuotes, crossQuotes] = await Promise.all([
      Promise.allSettled(
        benchmarks.map(async (ex) => {
          const q = await fetchYahooOhlc(ex.benchmarkSymbol, '5d', '1d');
          return {
            mic: ex.mic,
            exchange: ex.code,
            country: ex.country,
            continent: ex.continent,
            symbol: ex.benchmarkSymbol,
            name: ex.benchmarkName,
            currency: q.currency || ex.currency,
            price: q.regularMarketPrice,
            changePct: q.changePct,
            asOf: q.regularMarketTime,
            provider: 'Yahoo Finance (Delayed)',
            freshness: q.regularMarketPrice !== null ? 'DELAYED' : 'UNAVAILABLE',
            session: computeExchangeSessionStatus(ex, now),
          };
        })
      ),
      Promise.allSettled(
        crossAssetDefs.map(async (a) => {
          const q = await fetchYahooOhlc(a.symbol, '5d', '1d');
          return {
            ...a,
            currency: q.currency || a.currency,
            price: q.regularMarketPrice,
            changePct: q.changePct,
            asOf: q.regularMarketTime,
            provider: 'Yahoo Finance (Delayed)',
            freshness: q.regularMarketPrice !== null ? 'DELAYED' : 'UNAVAILABLE',
          };
        })
      ),
    ]);

    const indices = idxQuotes
      .filter((r) => r.status === 'fulfilled')
      .map((r) => r.value);

    const validChanges = indices.filter((i) => i.changePct !== null);
    const advancers = validChanges.filter((i) => (i.changePct ?? 0) > 0).length;
    const decliners = validChanges.filter((i) => (i.changePct ?? 0) < 0).length;
    const unchanged = validChanges.length - advancers - decliners;

    const sortedByChange = [...validChanges].sort(
      (a, b) => (b.changePct ?? 0) - (a.changePct ?? 0)
    );

    const crossAssets = crossQuotes
      .filter((r) => r.status === 'fulfilled')
      .map((r) => r.value);

    res.json({
      retrievedAt: now.toISOString(),
      provider: 'Yahoo Finance Chart API (Delayed)',
      breadth: { advancers, decliners, unchanged, total: validChanges.length },
      topGainers: sortedByChange.slice(0, 5),
      topLosers: [...sortedByChange].reverse().slice(0, 5),
      indices,
      fx: crossAssets.filter((x) => x.group === 'fx'),
      commodities: crossAssets.filter((x) => x.group === 'commodities'),
      bonds: crossAssets.filter((x) => x.group === 'bonds'),
      crypto: crossAssets.filter((x) => x.group === 'crypto'),
    });
  } catch (err) {
    console.error('GET /api/markets/global-overview:', err);
    sendError(res, 502, 'Could not load global market overview.');
  }
});

app.post('/api/sync/config', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const mins = Number(req.body?.autoNewsRefreshMinutes ?? 0);
    const activeMins = setAutoNewsRefreshMinutes(mins);
    await logAudit(user.id, 'CONFIG', 'sync', `Set news auto-refresh to ${activeMins}m`);
    res.json({ autoNewsRefreshMinutes: activeMins });
  } catch (err) {
    console.error('POST /api/sync/config:', err);
    sendError(res, 400, 'Invalid sync interval.');
  }
});

app.get('/api/charts/drawings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const symbol = String(req.query.symbol || '^NSEI').trim().toUpperCase();
    const rows = await db
      .select()
      .from(chartDrawings)
      .where(and(eq(chartDrawings.userId, user.id), eq(chartDrawings.symbol, symbol)))
      .orderBy(asc(chartDrawings.createdAt));
    res.json({
      drawings: rows.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })),
    });
  } catch (err) {
    console.error('GET /api/charts/drawings:', err);
    sendError(res, 500, 'Could not load chart drawings.');
  }
});

app.post('/api/charts/drawings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      symbol: z.string().trim().min(1).max(24).transform((s) => s.toUpperCase()),
      drawingType: z.string().trim().min(1).max(40),
      payload: z.record(z.string(), z.unknown()),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid drawing data.');
    const [created] = await db
      .insert(chartDrawings)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    res.status(201).json({ drawing: { ...created, createdAt: created.createdAt.toISOString() } });
  } catch (err) {
    console.error('POST /api/charts/drawings:', err);
    sendError(res, 500, 'Could not save drawing.');
  }
});

app.delete('/api/charts/drawings/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid drawing ID.');
    await db
      .delete(chartDrawings)
      .where(and(eq(chartDrawings.id, id), eq(chartDrawings.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/charts/drawings/:id:', err);
    sendError(res, 500, 'Could not delete drawing.');
  }
});

app.delete('/api/charts/drawings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const symbol = String(req.query.symbol || '').trim().toUpperCase();
    if (!symbol) return sendError(res, 400, 'Symbol required.');
    await db
      .delete(chartDrawings)
      .where(and(eq(chartDrawings.userId, user.id), eq(chartDrawings.symbol, symbol)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/charts/drawings:', err);
    sendError(res, 500, 'Could not clear drawings.');
  }
});

app.get('/api/charts/layouts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(chartLayouts)
      .where(eq(chartLayouts.userId, user.id))
      .orderBy(desc(chartLayouts.updatedAt));
    res.json({
      layouts: rows.map((l) => ({ ...l, updatedAt: l.updatedAt.toISOString() })),
    });
  } catch (err) {
    console.error('GET /api/charts/layouts:', err);
    sendError(res, 500, 'Could not load saved layouts.');
  }
});

app.post('/api/charts/layouts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      name: z.string().trim().min(1).max(60),
      symbol: z.string().trim().min(1).max(24).transform((s) => s.toUpperCase()),
      chartType: z.string().trim().max(24).default('candlestick'),
      timeframe: z.string().trim().max(16).default('6mo'),
      indicators: z.record(z.string(), z.unknown()).default({}),
      compareSymbol: z.string().trim().max(24).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid layout payload.');
    const [created] = await db
      .insert(chartLayouts)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    res.status(201).json({ layout: { ...created, updatedAt: created.updatedAt.toISOString() } });
  } catch (err) {
    console.error('POST /api/charts/layouts:', err);
    sendError(res, 500, 'Could not save chart layout.');
  }
});

app.delete('/api/charts/layouts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid layout ID.');
    await db
      .delete(chartLayouts)
      .where(and(eq(chartLayouts.id, id), eq(chartLayouts.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/charts/layouts/:id:', err);
    sendError(res, 500, 'Could not delete layout.');
  }
});

app.post('/api/portfolios/quotes', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const schema = z.object({
      symbols: z.array(z.string().trim().min(1).max(24)).max(30),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid symbol list.');
    const quotes: Record<string, { price: number | null; currency: string; changePct: number | null; asOf: string | null }> = {};
    await Promise.all(
      parsed.data.symbols.map(async (sym) => {
        const resOhlc = await fetchYahooOhlc(sym, '5d', '1d');
        quotes[sym.toUpperCase()] = {
          price: resOhlc.regularMarketPrice,
          currency: resOhlc.currency,
          changePct: resOhlc.changePct,
          asOf: resOhlc.regularMarketTime,
        };
      })
    );
    res.json({ quotes, provider: 'Yahoo Finance Chart Feed (Delayed)', retrievedAt: new Date().toISOString() });
  } catch (err) {
    console.error('POST /api/portfolios/quotes:', err);
    sendError(res, 502, 'Could not fetch live holding quotes.');
  }
});

app.post('/api/lab/backtest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      symbol: z.string().trim().min(1).max(24),
      range: z.enum(['6mo', '1y', '2y', '5y']).default('2y'),
      strategy: z.enum(['sma_crossover', 'rsi_reversion', 'buy_and_hold']).default('sma_crossover'),
      initialCapital: z.number().positive().max(100_000_000).default(100000),
      feeBps: z.number().min(0).max(200).default(10),
      fastSma: z.number().int().min(2).max(100).default(20),
      slowSma: z.number().int().min(5).max(250).default(50),
      rsiLow: z.number().int().min(5).max(50).default(30),
      rsiHigh: z.number().int().min(50).max(95).default(70),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid backtest parameters.');

    const ohlc = await fetchYahooOhlc(parsed.data.symbol, parsed.data.range, '1d');
    if (ohlc.bars.length < 30) {
      return sendError(res, 404, `Insufficient verified historical candles returned for ${parsed.data.symbol}.`);
    }

    const backtest = runBacktestStrategy({
      bars: ohlc.bars,
      strategy: parsed.data.strategy,
      initialCapital: parsed.data.initialCapital,
      feeBps: parsed.data.feeBps,
      fastSma: parsed.data.fastSma,
      slowSma: parsed.data.slowSma,
      rsiLow: parsed.data.rsiLow,
      rsiHigh: parsed.data.rsiHigh,
    });

    await logAudit(user.id, 'BACKTEST', 'lab', `${ohlc.symbol} ${parsed.data.strategy} (${parsed.data.range})`);
    res.json({
      symbol: ohlc.symbol,
      name: ohlc.name,
      currency: ohlc.currency,
      provider: ohlc.provider,
      barsCount: ohlc.bars.length,
      startDate: new Date(ohlc.bars[0].time * 1000).toISOString().slice(0, 10),
      endDate: new Date(ohlc.bars[ohlc.bars.length - 1].time * 1000).toISOString().slice(0, 10),
      ...backtest,
    });
  } catch (err) {
    console.error('POST /api/lab/backtest:', err);
    sendError(res, 502, 'Backtest failed to run against historical feed.');
  }
});

// ── Markets & Company Research ────────────────────────────────────────────────
app.get('/api/markets/snapshot', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const regionParam = String(req.query.region || 'all');
    const cacheKey = ['all', 'india', 'global'].includes(regionParam) ? regionParam : 'all';
    const rows = await db
      .select()
      .from(marketSnapshots)
      .where(eq(marketSnapshots.cacheKey, cacheKey))
      .limit(1);

    if (!rows[0]) {
      return res.json({ snapshot: null });
    }
    res.json({
      snapshot: {
        region: rows[0].region,
        provider: rows[0].provider,
        dataStatus: rows[0].dataStatus,
        retrievedAt: rows[0].retrievedAt.toISOString(),
        ...rows[0].payload,
      },
    });
  } catch (err) {
    console.error('GET /api/markets/snapshot:', err);
    sendError(res, 500, 'Could not load market snapshot.');
  }
});

app.post('/api/markets/snapshot/refresh', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const regionRaw = String(req.body?.region || 'all');
    const region = (['all', 'india', 'global'].includes(regionRaw) ? regionRaw : 'all') as
      | 'all'
      | 'india'
      | 'global';

    const data = await fetchGroundedMarketSnapshot(region);
    const payload = { indices: data.indices, citations: data.citations, note: data.note };
    const status = data.indices.some((i) => i.price !== null) ? 'delayed' : 'unavailable';

    const [saved] = await db
      .insert(marketSnapshots)
      .values({
        cacheKey: region,
        region,
        payload,
        provider: 'Yahoo Finance (Delayed)',
        dataStatus: status,
        retrievedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: marketSnapshots.cacheKey,
        set: {
          payload,
          provider: 'Yahoo Finance (Delayed)',
          dataStatus: status,
          retrievedAt: new Date(),
        },
      })
      .returning();

    await logAudit(user.id, 'REFRESH', 'market_snapshot', `Refreshed ${region} snapshot (${data.indices.length} instruments)`);
    res.json({
      snapshot: {
        region: saved.region,
        provider: saved.provider,
        dataStatus: saved.dataStatus,
        retrievedAt: saved.retrievedAt.toISOString(),
        ...payload,
      },
    });
  } catch (err) {
    const info = formatGeminiError(err);
    console.error('POST /api/markets/snapshot/refresh:', info.status, info.message);
    sendError(res, info.status, info.message);
  }
});

app.post('/api/markets/research', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const symbolSchema = z.object({ symbol: z.string().trim().min(1).max(60) });
    const parsed = symbolSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Please enter a valid company name or ticker.');

    const result = await researchCompanyGrounded(parsed.data.symbol);
    await logAudit(user.id, 'RESEARCH', 'company', parsed.data.symbol);
    res.json({ symbol: parsed.data.symbol, ...result, retrievedAt: new Date().toISOString() });
  } catch (err) {
    const info = formatGeminiError(err);
    console.error('POST /api/markets/research:', info.status, info.message);
    sendError(res, info.status, info.message);
  }
});

// ── Daily Financial News & Briefings ──────────────────────────────────────────
app.get('/api/news', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const regionFilter = req.query.region ? String(req.query.region) : undefined;
    const categoryFilter = req.query.category ? String(req.query.category) : undefined;
    const savedOnly = req.query.saved === 'true';

    const articles = await db
      .select()
      .from(newsArticles)
      .orderBy(desc(newsArticles.retrievedAt))
      .limit(100);

    const saved = await db
      .select()
      .from(savedArticles)
      .where(eq(savedArticles.userId, user.id));
    const savedMap = new Map(saved.map((s) => [s.articleId, s]));

    let enriched = articles.map((a) => ({
      id: a.id,
      headline: a.headline,
      summary: a.summary,
      publisher: a.publisher,
      sourceUrl: a.sourceUrl,
      category: a.category,
      region: a.region,
      relatedSymbols: a.relatedSymbols,
      sentiment: a.sentiment,
      sentimentNote: a.sentimentNote,
      importantFacts: a.importantFacts,
      affectedSectors: a.affectedSectors,
      marketRelevance: a.marketRelevance,
      publishedAt: a.publishedAt,
      retrievedAt: a.retrievedAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      isSaved: savedMap.has(a.id),
      isRead: savedMap.get(a.id)?.isRead ?? false,
    }));

    const q = String(req.query.q || '').trim().toLowerCase();
    const sectorFilter = String(req.query.sector || '').trim().toLowerCase();

    if (regionFilter && regionFilter !== 'all') {
      enriched = enriched.filter((a) => a.region === regionFilter);
    }
    if (categoryFilter && categoryFilter !== 'All') {
      enriched = enriched.filter((a) => a.category.toLowerCase() === categoryFilter.toLowerCase());
    }
    if (sectorFilter && sectorFilter !== 'all') {
      enriched = enriched.filter((a) =>
        (a.affectedSectors || []).some((s) => s.toLowerCase().includes(sectorFilter))
      );
    }
    if (q) {
      enriched = enriched.filter(
        (a) =>
          a.headline.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.publisher.toLowerCase().includes(q) ||
          a.relatedSymbols.some((s) => s.toLowerCase().includes(q))
      );
    }
    if (savedOnly) {
      enriched = enriched.filter((a) => a.isSaved);
    }

    res.json({
      articles: enriched,
      autoNewsRefreshMinutes: getAutoNewsRefreshMinutes(),
      lastRetrievedAt: articles[0]?.retrievedAt.toISOString() ?? null,
    });
  } catch (err) {
    console.error('GET /api/news:', err);
    sendError(res, 500, 'Could not load news feed.');
  }
});

app.post('/api/news/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const regionRaw = String(req.body?.region || 'all');
    const region = (['all', 'india', 'global'].includes(regionRaw) ? regionRaw : 'all') as
      | 'all'
      | 'india'
      | 'global';
    const category = req.body?.category ? String(req.body.category) : undefined;

    const result = await syncNewsEngine({ region, category });
    await logAudit(
      user.id,
      'SYNC',
      'news',
      `Inserted ${result.inserted}, updated ${result.updated}, skipped ${result.duplicates}`
    );
    res.json(result);
  } catch (err) {
    const info = formatGeminiError(err);
    console.error('POST /api/news/sync:', info.status, info.message);
    sendError(res, info.status, info.message);
  }
});

app.post('/api/news/:id/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const articleId = parseId(req.params.id);
    if (!articleId) return sendError(res, 400, 'Invalid article ID.');

    await db
      .insert(savedArticles)
      .values({ userId: user.id, articleId, isRead: Boolean(req.body?.isRead) })
      .onConflictDoUpdate({
        target: [savedArticles.userId, savedArticles.articleId],
        set: { isRead: Boolean(req.body?.isRead) },
      });
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/news/:id/save:', err);
    sendError(res, 500, 'Could not save article.');
  }
});

app.delete('/api/news/:id/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const articleId = parseId(req.params.id);
    if (!articleId) return sendError(res, 400, 'Invalid article ID.');

    await db
      .delete(savedArticles)
      .where(and(eq(savedArticles.userId, user.id), eq(savedArticles.articleId, articleId)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/news/:id/save:', err);
    sendError(res, 500, 'Could not remove saved article.');
  }
});

app.get('/api/briefings', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getDbUser(req);
    const rows = await db
      .select()
      .from(marketBriefings)
      .orderBy(desc(marketBriefings.generatedAt))
      .limit(10);
    res.json({
      briefings: rows.map((b) => ({
        ...b,
        generatedAt: b.generatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('GET /api/briefings:', err);
    sendError(res, 500, 'Could not load briefings.');
  }
});

app.post('/api/briefings/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const sessionSchema = z.object({ sessionType: z.enum(['pre_open', 'intraday', 'post_close']) });
    const parsed = sessionSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid briefing session type.');

    const generated = await generateGroundedBriefing(parsed.data.sessionType);
    const [saved] = await db
      .insert(marketBriefings)
      .values({
        sessionType: parsed.data.sessionType,
        title: generated.title,
        summary: generated.summary,
        keyPoints: generated.keyPoints,
        citations: generated.citations,
        provider: 'Yahoo Finance + Google News RSS + Gemini',
      })
      .returning();

    await logAudit(user.id, 'GENERATE', 'market_briefing', parsed.data.sessionType);
    res.json({ briefing: { ...saved, generatedAt: saved.generatedAt.toISOString() } });
  } catch (err) {
    const info = formatGeminiError(err);
    console.error('POST /api/briefings/generate:', info.status, info.message);
    sendError(res, info.status, info.message);
  }
});

// ── Watchlists ────────────────────────────────────────────────────────────────
app.get('/api/watchlists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const data = await getUserWatchlistsWithItems(user.id);
    res.json({ watchlists: data });
  } catch (err) {
    console.error('GET /api/watchlists:', err);
    sendError(res, 500, 'Could not load watchlists.');
  }
});

app.post('/api/watchlists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({ name: z.string().trim().min(1).max(60) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Please enter a valid watchlist name.');
    const [created] = await db
      .insert(watchlists)
      .values({ userId: user.id, name: parsed.data.name })
      .returning();
    res.status(201).json({ watchlist: { ...created, createdAt: created.createdAt.toISOString(), items: [] } });
  } catch (err) {
    console.error('POST /api/watchlists:', err);
    sendError(res, 500, 'Could not create watchlist.');
  }
});

app.delete('/api/watchlists/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid watchlist ID.');
    await db.delete(watchlists).where(and(eq(watchlists.id, id), eq(watchlists.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/watchlists/:id:', err);
    sendError(res, 500, 'Could not delete watchlist.');
  }
});

app.post('/api/watchlists/:id/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const watchlistId = parseId(req.params.id);
    if (!watchlistId) return sendError(res, 400, 'Invalid watchlist ID.');

    const ownerCheck = await db
      .select()
      .from(watchlists)
      .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, user.id)))
      .limit(1);
    if (!ownerCheck[0]) return sendError(res, 404, 'Watchlist not found.');

    const schema = z.object({
      symbol: z.string().trim().min(1).max(24).transform((s) => s.toUpperCase()),
      name: z.string().trim().min(1).max(100),
      exchange: z.string().trim().max(16).default('NSE'),
      sector: z.string().trim().max(48).default('General'),
      currency: z.string().trim().max(8).default('INR'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Please fill in symbol and instrument name.');

    const [item] = await db
      .insert(watchlistItems)
      .values({ watchlistId, userId: user.id, ...parsed.data })
      .onConflictDoNothing({ target: [watchlistItems.watchlistId, watchlistItems.symbol] })
      .returning();

    res.status(201).json({ item: item ?? null });
  } catch (err) {
    console.error('POST /api/watchlists/:id/items:', err);
    sendError(res, 500, 'Could not add instrument.');
  }
});

app.delete('/api/watchlists/:id/items/:itemId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const itemId = parseId(req.params.itemId);
    if (!itemId) return sendError(res, 400, 'Invalid item ID.');
    await db
      .delete(watchlistItems)
      .where(and(eq(watchlistItems.id, itemId), eq(watchlistItems.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/watchlists/:id/items/:itemId:', err);
    sendError(res, 500, 'Could not remove instrument.');
  }
});

// ── Real Portfolios & Transactions ────────────────────────────────────────────
app.get('/api/portfolios', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const list = await getUserPortfoliosWithHoldings(user.id);
    res.json({ portfolios: list });
  } catch (err) {
    console.error('GET /api/portfolios:', err);
    sendError(res, 500, 'Could not load portfolios.');
  }
});

app.post('/api/portfolios', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      name: z.string().trim().min(1).max(80),
      description: z.string().trim().max(240).default(''),
      currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).default('INR'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid portfolio details.');

    const [created] = await db
      .insert(portfolios)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    await logAudit(user.id, 'CREATE', 'portfolio', created.name);
    res.status(201).json({ portfolio: created });
  } catch (err) {
    console.error('POST /api/portfolios:', err);
    sendError(res, 500, 'Could not create portfolio.');
  }
});

app.delete('/api/portfolios/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid portfolio ID.');
    await db.delete(portfolios).where(and(eq(portfolios.id, id), eq(portfolios.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/portfolios/:id:', err);
    sendError(res, 500, 'Could not delete portfolio.');
  }
});

app.post('/api/portfolios/:id/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const portfolioId = parseId(req.params.id);
    if (!portfolioId) return sendError(res, 400, 'Invalid portfolio ID.');

    const ownerCheck = await db
      .select()
      .from(portfolios)
      .where(and(eq(portfolios.id, portfolioId), eq(portfolios.userId, user.id)))
      .limit(1);
    if (!ownerCheck[0]) return sendError(res, 404, 'Portfolio not found.');

    const schema = z.object({
      symbol: z.string().trim().min(1).max(24).transform((s) => s.toUpperCase()),
      assetName: z.string().trim().min(1).max(100),
      assetClass: z
        .enum(['equity', 'mutual_fund', 'etf', 'bond', 'gold', 'cash', 'digital_asset'])
        .default('equity'),
      sector: z.string().trim().max(48).default('General'),
      txType: z.enum(['buy', 'sell']),
      quantity: z.number().positive(),
      price: z.number().min(0),
      fees: z.number().min(0).default(0),
      executedAt: z.string().min(4),
      notes: z.string().trim().max(240).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Please verify transaction symbol, quantity, price, and date.');

    const dt = new Date(parsed.data.executedAt);
    if (Number.isNaN(dt.getTime())) return sendError(res, 400, 'Invalid execution date.');

    const [created] = await db
      .insert(portfolioTransactions)
      .values({
        portfolioId,
        userId: user.id,
        symbol: parsed.data.symbol,
        assetName: parsed.data.assetName,
        assetClass: parsed.data.assetClass,
        sector: parsed.data.sector,
        txType: parsed.data.txType,
        quantity: String(parsed.data.quantity),
        price: String(parsed.data.price),
        fees: String(parsed.data.fees),
        currency: ownerCheck[0].currency,
        executedAt: dt,
        notes: parsed.data.notes,
      })
      .returning();

    await logAudit(user.id, 'CREATE', 'transaction', `${parsed.data.txType.toUpperCase()} ${parsed.data.quantity} ${parsed.data.symbol}`);
    res.status(201).json({ transaction: created });
  } catch (err) {
    console.error('POST /api/portfolios/:id/transactions:', err);
    sendError(res, 500, 'Could not record transaction.');
  }
});

app.delete('/api/portfolios/:id/transactions/:txId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const txId = parseId(req.params.txId);
    if (!txId) return sendError(res, 400, 'Invalid transaction ID.');
    await db
      .delete(portfolioTransactions)
      .where(and(eq(portfolioTransactions.id, txId), eq(portfolioTransactions.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/portfolios/:id/transactions/:txId:', err);
    sendError(res, 500, 'Could not remove transaction.');
  }
});

// ── Financial Goals & Budget ──────────────────────────────────────────────────
app.get('/api/goals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(financialGoals)
      .where(eq(financialGoals.userId, user.id))
      .orderBy(asc(financialGoals.targetDate));
    res.json({ goals: rows });
  } catch (err) {
    console.error('GET /api/goals:', err);
    sendError(res, 500, 'Could not load goals.');
  }
});

app.post('/api/goals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      title: z.string().trim().min(1).max(80),
      category: z.enum(['emergency', 'retirement', 'education', 'home', 'wealth', 'debt']).default('wealth'),
      targetAmount: z.number().positive(),
      currentAmount: z.number().min(0).default(0),
      monthlyContribution: z.number().min(0).default(0),
      expectedReturnPct: z.number().min(0).max(40).default(10),
      targetDate: z.string().min(8).max(16),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid goal values.');

    const [created] = await db
      .insert(financialGoals)
      .values({
        userId: user.id,
        title: parsed.data.title,
        category: parsed.data.category,
        targetAmount: String(parsed.data.targetAmount),
        currentAmount: String(parsed.data.currentAmount),
        monthlyContribution: String(parsed.data.monthlyContribution),
        expectedReturnPct: String(parsed.data.expectedReturnPct),
        targetDate: parsed.data.targetDate,
      })
      .returning();
    res.status(201).json({ goal: created });
  } catch (err) {
    console.error('POST /api/goals:', err);
    sendError(res, 500, 'Could not save goal.');
  }
});

app.delete('/api/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid goal ID.');
    await db.delete(financialGoals).where(and(eq(financialGoals.id, id), eq(financialGoals.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/goals/:id:', err);
    sendError(res, 500, 'Could not delete goal.');
  }
});

app.get('/api/budget', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(budgetEntries)
      .where(eq(budgetEntries.userId, user.id))
      .orderBy(desc(budgetEntries.entryDate), desc(budgetEntries.id));
    res.json({ entries: rows });
  } catch (err) {
    console.error('GET /api/budget:', err);
    sendError(res, 500, 'Could not load budget entries.');
  }
});

app.post('/api/budget', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      title: z.string().trim().min(1).max(80),
      entryType: z.enum(['income', 'expense', 'liability']),
      category: z.string().trim().min(1).max(40).default('General'),
      amount: z.number().positive(),
      entryDate: z.string().min(8).max(16),
      notes: z.string().trim().max(200).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid cash-flow entry.');

    const [created] = await db
      .insert(budgetEntries)
      .values({
        userId: user.id,
        title: parsed.data.title,
        entryType: parsed.data.entryType,
        category: parsed.data.category,
        amount: String(parsed.data.amount),
        entryDate: parsed.data.entryDate,
        notes: parsed.data.notes,
      })
      .returning();
    res.status(201).json({ entry: created });
  } catch (err) {
    console.error('POST /api/budget:', err);
    sendError(res, 500, 'Could not save entry.');
  }
});

app.delete('/api/budget/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid entry ID.');
    await db.delete(budgetEntries).where(and(eq(budgetEntries.id, id), eq(budgetEntries.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/budget/:id:', err);
    sendError(res, 500, 'Could not delete entry.');
  }
});

// ── Learning Academy Progress ─────────────────────────────────────────────────
app.get('/api/learning/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(learningProgress)
      .where(eq(learningProgress.userId, user.id));
    res.json({
      progress: rows.map((r) => ({
        lessonSlug: r.lessonSlug,
        completed: r.completed,
        quizScore: r.quizScore,
        quizTotal: r.quizTotal,
        completedAt: r.completedAt?.toISOString() ?? null,
      })),
      totalLessons: ACADEMY_LESSONS.length,
    });
  } catch (err) {
    console.error('GET /api/learning/progress:', err);
    sendError(res, 500, 'Could not load learning progress.');
  }
});

app.post('/api/learning/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      lessonSlug: z.string().trim().min(1).max(80),
      completed: z.boolean(),
      quizScore: z.number().int().min(0).optional(),
      quizTotal: z.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid progress payload.');

    const [saved] = await db
      .insert(learningProgress)
      .values({
        userId: user.id,
        lessonSlug: parsed.data.lessonSlug,
        completed: parsed.data.completed,
        quizScore: parsed.data.quizScore ?? null,
        quizTotal: parsed.data.quizTotal ?? null,
        completedAt: parsed.data.completed ? new Date() : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [learningProgress.userId, learningProgress.lessonSlug],
        set: {
          completed: parsed.data.completed,
          quizScore: parsed.data.quizScore ?? null,
          quizTotal: parsed.data.quizTotal ?? null,
          completedAt: parsed.data.completed ? new Date() : null,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ progress: saved });
  } catch (err) {
    console.error('POST /api/learning/progress:', err);
    sendError(res, 500, 'Could not save progress.');
  }
});

// ── AI Research Conversations ─────────────────────────────────────────────────
app.get('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.userId, user.id))
      .orderBy(desc(aiConversations.updatedAt));
    res.json({
      conversations: rows.map((c) => ({
        id: c.id,
        title: c.title,
        persona: c.persona,
        explanationLevel: c.explanationLevel,
        updatedAt: c.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('GET /api/ai/conversations:', err);
    sendError(res, 500, 'Could not load conversations.');
  }
});

app.post('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      title: z.string().trim().min(1).max(120).default('New Research Thread'),
      persona: z.enum(['analyst', 'tutor', 'research', 'portfolio', 'document']).default('analyst'),
      explanationLevel: z.enum(['simple', 'detailed', 'professional']).default('detailed'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid conversation parameters.');

    const [created] = await db
      .insert(aiConversations)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    res.status(201).json({
      conversation: { ...created, updatedAt: created.updatedAt.toISOString() },
    });
  } catch (err) {
    console.error('POST /api/ai/conversations:', err);
    sendError(res, 500, 'Could not start conversation.');
  }
});

app.get('/api/ai/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const convId = parseId(req.params.id);
    if (!convId) return sendError(res, 400, 'Invalid conversation ID.');

    const owner = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, convId), eq(aiConversations.userId, user.id)))
      .limit(1);
    if (!owner[0]) return sendError(res, 404, 'Conversation not found.');

    const rows = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, convId), eq(aiMessages.userId, user.id)))
      .orderBy(asc(aiMessages.createdAt));

    res.json({
      messages: rows.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    });
  } catch (err) {
    console.error('GET /api/ai/conversations/:id/messages:', err);
    sendError(res, 500, 'Could not load messages.');
  }
});

app.post('/api/ai/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const convId = parseId(req.params.id);
    if (!convId) return sendError(res, 400, 'Invalid conversation ID.');

    const schema = z.object({
      content: z.string().trim().min(1).max(4000),
      documentId: z.number().int().positive().optional(),
      explanationLevel: z.enum(['simple', 'detailed', 'professional']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Please enter a valid message.');

    const convRows = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, convId), eq(aiConversations.userId, user.id)))
      .limit(1);
    const conv = convRows[0];
    if (!conv) return sendError(res, 404, 'Conversation not found.');

    // Save user message first
    const [userMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId: convId,
        userId: user.id,
        role: 'user',
        content: parsed.data.content,
        citations: [],
      })
      .returning();

    // Assemble grounded workspace context if consented
    const contextParts: string[] = [];
    if (user.aiMemoryConsent) {
      contextParts.push(`User experience level: ${user.experienceLevel}. Preferred currency: ${user.preferredCurrency}.`);
      if (conv.persona === 'portfolio') {
        const pList = await getUserPortfoliosWithHoldings(user.id);
        if (pList.length > 0) {
          const summaryLines = pList.map(
            (p) =>
              `Portfolio "${p.name}" (${p.currency}): Total Cost Basis ${formatCurrency(p.totalInvested, p.currency)}, Realized P&L ${formatCurrency(p.totalRealizedPnl, p.currency)}, HHI Concentration ${p.concentrationHhi}, Holdings: ${p.holdings
                .map((h) => `${h.symbol} (${h.allocationPct}%, ${h.sector})`)
                .join(', ') || 'None'}`
          );
          contextParts.push(summaryLines.join('\n'));
        } else {
          contextParts.push('User currently has zero real portfolios recorded.');
        }
      }
      if (conv.persona === 'document' && parsed.data.documentId) {
        const docRows = await db
          .select()
          .from(uploadedDocuments)
          .where(and(eq(uploadedDocuments.id, parsed.data.documentId), eq(uploadedDocuments.userId, user.id)))
          .limit(1);
        if (docRows[0]) {
          contextParts.push(
            `Uploaded Document "${docRows[0].title}" (${docRows[0].fileName}):\n${docRows[0].extractedText.slice(0, 14000)}`
          );
        }
      }
    }

    const priorMsgs = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, convId), eq(aiMessages.userId, user.id)))
      .orderBy(asc(aiMessages.createdAt));

    const history = priorMsgs
      .filter((m) => m.id !== userMsg.id)
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    const level = (parsed.data.explanationLevel || conv.explanationLevel) as
      | 'simple'
      | 'detailed'
      | 'professional';

    const reply = await runFinmindAssistant({
      persona: conv.persona as 'analyst' | 'tutor' | 'research' | 'portfolio' | 'document',
      explanationLevel: level,
      history,
      userMessage: parsed.data.content,
      contextSummary: contextParts.join('\n\n'),
      useSearch: conv.persona === 'analyst' || conv.persona === 'research',
    });

    const [assistantMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId: convId,
        userId: user.id,
        role: 'assistant',
        content: reply.content,
        citations: reply.citations,
      })
      .returning();

    const newTitle =
      priorMsgs.length <= 1 ? parsed.data.content.slice(0, 64) : conv.title;

    await db
      .update(aiConversations)
      .set({ title: newTitle, explanationLevel: level, updatedAt: new Date() })
      .where(eq(aiConversations.id, convId));

    res.json({
      userMessage: { ...userMsg, createdAt: userMsg.createdAt.toISOString() },
      assistantMessage: { ...assistantMsg, createdAt: assistantMsg.createdAt.toISOString() },
      conversationTitle: newTitle,
    });
  } catch (err) {
    const info = formatGeminiError(err);
    console.error('POST /api/ai/conversations/:id/messages:', info.status, info.message);
    sendError(res, info.status, info.message);
  }
});

app.delete('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid conversation ID.');
    await db
      .delete(aiConversations)
      .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/ai/conversations/:id:', err);
    sendError(res, 500, 'Could not delete conversation.');
  }
});

// ── Document Intelligence ─────────────────────────────────────────────────────
app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select({
        id: uploadedDocuments.id,
        title: uploadedDocuments.title,
        docType: uploadedDocuments.docType,
        fileName: uploadedDocuments.fileName,
        summary: uploadedDocuments.summary,
        keyMetrics: uploadedDocuments.keyMetrics,
        createdAt: uploadedDocuments.createdAt,
      })
      .from(uploadedDocuments)
      .where(eq(uploadedDocuments.userId, user.id))
      .orderBy(desc(uploadedDocuments.createdAt));

    res.json({
      documents: rows.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })),
    });
  } catch (err) {
    console.error('GET /api/documents:', err);
    sendError(res, 500, 'Could not load documents.');
  }
});

app.post('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      title: z.string().trim().min(1).max(120),
      docType: z
        .enum(['annual_report', 'quarterly_result', 'investor_presentation', 'financial_statement', 'factsheet', 'note'])
        .default('quarterly_result'),
      fileName: z.string().trim().min(1).max(140),
      extractedText: z.string().trim().min(20).max(120000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'Please provide a title, file name, and at least 20 characters of document text.');
    }

    const analysis = await analyzeUploadedDocument({
      title: parsed.data.title,
      docType: parsed.data.docType,
      extractedText: parsed.data.extractedText,
    });

    const [created] = await db
      .insert(uploadedDocuments)
      .values({
        userId: user.id,
        title: parsed.data.title,
        docType: parsed.data.docType,
        fileName: parsed.data.fileName,
        extractedText: parsed.data.extractedText,
        summary: analysis.summary,
        keyMetrics: analysis.keyMetrics,
      })
      .returning();

    await logAudit(user.id, 'UPLOAD', 'document', created.title);
    res.status(201).json({
      document: {
        id: created.id,
        title: created.title,
        docType: created.docType,
        fileName: created.fileName,
        summary: created.summary,
        keyMetrics: created.keyMetrics,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    const info = formatGeminiError(err);
    console.error('POST /api/documents:', info.status, info.message);
    sendError(res, info.status, info.message);
  }
});

app.delete('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid document ID.');
    await db
      .delete(uploadedDocuments)
      .where(and(eq(uploadedDocuments.id, id), eq(uploadedDocuments.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/documents/:id:', err);
    sendError(res, 500, 'Could not delete document.');
  }
});

// ── Alerts & Notifications ────────────────────────────────────────────────────
app.get('/api/alerts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(alertRules)
      .where(eq(alertRules.userId, user.id))
      .orderBy(desc(alertRules.createdAt));
    res.json({ alerts: rows.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })) });
  } catch (err) {
    console.error('GET /api/alerts:', err);
    sendError(res, 500, 'Could not load alerts.');
  }
});

app.post('/api/alerts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      symbol: z.string().trim().min(1).max(24).transform((s) => s.toUpperCase()),
      conditionType: z.enum([
        'price_above',
        'price_below',
        'news_event',
        'portfolio_concentration',
        'goal_milestone',
      ]),
      thresholdValue: z.string().trim().min(1).max(40),
      notes: z.string().trim().max(200).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid alert rule.');

    const [created] = await db
      .insert(alertRules)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    res.status(201).json({ alert: { ...created, createdAt: created.createdAt.toISOString() } });
  } catch (err) {
    console.error('POST /api/alerts:', err);
    sendError(res, 500, 'Could not create alert.');
  }
});

app.patch('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid alert ID.');
    const isActive = Boolean(req.body?.isActive);
    const [updated] = await db
      .update(alertRules)
      .set({ isActive })
      .where(and(eq(alertRules.id, id), eq(alertRules.userId, user.id)))
      .returning();
    res.json({ alert: updated });
  } catch (err) {
    console.error('PATCH /api/alerts/:id:', err);
    sendError(res, 500, 'Could not update alert.');
  }
});

app.delete('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid alert ID.');
    await db.delete(alertRules).where(and(eq(alertRules.id, id), eq(alertRules.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/alerts/:id:', err);
    sendError(res, 500, 'Could not delete alert.');
  }
});

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(40);
    res.json({
      notifications: rows.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
    });
  } catch (err) {
    console.error('GET /api/notifications:', err);
    sendError(res, 500, 'Could not load notifications.');
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, user.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/notifications/read-all:', err);
    sendError(res, 500, 'Could not update notifications.');
  }
});

// ── Paper Trading Lab (SIMULATED) ─────────────────────────────────────────────
app.get('/api/lab/accounts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const accounts = await getUserVirtualAccounts(user.id);
    res.json({ accounts });
  } catch (err) {
    console.error('GET /api/lab/accounts:', err);
    sendError(res, 500, 'Could not load simulated accounts.');
  }
});

app.post('/api/lab/accounts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      name: z.string().trim().min(1).max(60),
      startingCapital: z.number().positive().max(1_000_000_000),
      currency: z.enum(['INR', 'USD']).default('INR'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid virtual account details.');

    const [created] = await db
      .insert(virtualAccounts)
      .values({
        userId: user.id,
        name: parsed.data.name,
        startingCapital: String(parsed.data.startingCapital),
        cashBalance: String(parsed.data.startingCapital),
        currency: parsed.data.currency,
      })
      .returning();
    await logAudit(user.id, 'CREATE', 'virtual_account', `${created.name} (SIMULATED)`);
    res.status(201).json({ account: created });
  } catch (err) {
    console.error('POST /api/lab/accounts:', err);
    sendError(res, 500, 'Could not create simulated account.');
  }
});

app.post('/api/lab/accounts/:id/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const accountId = parseId(req.params.id);
    if (!accountId) return sendError(res, 400, 'Invalid account ID.');

    const schema = z.object({
      symbol: z.string().trim().min(1).max(24).transform((s) => s.toUpperCase()),
      assetName: z.string().trim().min(1).max(80),
      side: z.enum(['buy', 'sell']),
      quantity: z.number().positive(),
      fillPrice: z.number().positive(),
      fees: z.number().min(0).default(0),
      notes: z.string().trim().max(200).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Please enter valid order symbol, quantity, and price.');

    const result = await db.transaction(async (tx) => {
      const accRows = await tx
        .select()
        .from(virtualAccounts)
        .where(and(eq(virtualAccounts.id, accountId), eq(virtualAccounts.userId, user.id)))
        .limit(1);
      const account = accRows[0];
      if (!account) return { error: 'Simulated account not found.', status: 404 as const };

      const cash = Number(account.cashBalance);
      const orderValue = parsed.data.quantity * parsed.data.fillPrice;
      const totalBuyCost = orderValue + parsed.data.fees;
      const totalSellProceeds = Math.max(0, orderValue - parsed.data.fees);

      if (parsed.data.side === 'buy') {
        if (totalBuyCost > cash) {
          return {
            error: `Insufficient simulated cash (${formatCurrency(cash, account.currency)} available).`,
            status: 400 as const,
          };
        }
        await tx
          .update(virtualAccounts)
          .set({ cashBalance: String(Math.round((cash - totalBuyCost) * 100) / 100) })
          .where(eq(virtualAccounts.id, accountId));
      } else {
        const existingOrders = await tx
          .select()
          .from(simulatedOrders)
          .where(and(eq(simulatedOrders.accountId, accountId), eq(simulatedOrders.symbol, parsed.data.symbol)));
        const heldQty = existingOrders.reduce(
          (q, o) => q + (o.side === 'buy' ? Number(o.quantity) : -Number(o.quantity)),
          0
        );
        if (parsed.data.quantity > heldQty + 1e-8) {
          return {
            error: `Insufficient simulated shares of ${parsed.data.symbol} (${heldQty} held).`,
            status: 400 as const,
          };
        }
        await tx
          .update(virtualAccounts)
          .set({ cashBalance: String(Math.round((cash + totalSellProceeds) * 100) / 100) })
          .where(eq(virtualAccounts.id, accountId));
      }

      const [order] = await tx
        .insert(simulatedOrders)
        .values({
          accountId,
          userId: user.id,
          symbol: parsed.data.symbol,
          assetName: parsed.data.assetName,
          side: parsed.data.side,
          quantity: String(parsed.data.quantity),
          fillPrice: String(parsed.data.fillPrice),
          fees: String(parsed.data.fees),
          priceSource: 'user_entered_simulated',
          notes: parsed.data.notes,
        })
        .returning();

      return { order, status: 201 as const };
    });

    if ('error' in result) {
      return sendError(res, result.status, result.error ?? 'Order could not be placed.');
    }
    res.status(201).json({ order: result.order });
  } catch (err) {
    console.error('POST /api/lab/accounts/:id/orders:', err);
    sendError(res, 500, 'Could not place simulated order.');
  }
});

app.delete('/api/lab/accounts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid account ID.');
    await db
      .delete(virtualAccounts)
      .where(and(eq(virtualAccounts.id, id), eq(virtualAccounts.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/lab/accounts/:id:', err);
    sendError(res, 500, 'Could not delete simulated account.');
  }
});

// ── Investment Journal ────────────────────────────────────────────────────────
app.get('/api/journal', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const rows = await db
      .select()
      .from(investmentJournal)
      .where(eq(investmentJournal.userId, user.id))
      .orderBy(desc(investmentJournal.createdAt));
    res.json({
      entries: rows.map((j) => ({
        ...j,
        createdAt: j.createdAt.toISOString(),
        updatedAt: j.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('GET /api/journal:', err);
    sendError(res, 500, 'Could not load journal.');
  }
});

app.post('/api/journal', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const schema = z.object({
      symbol: z.string().trim().max(24).default(''),
      title: z.string().trim().min(1).max(120),
      thesis: z.string().trim().min(5).max(4000),
      risks: z.string().trim().max(2000).default(''),
      lessons: z.string().trim().max(2000).default(''),
      sentiment: z.enum(['bullish', 'neutral', 'bearish']).default('neutral'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Please enter a title and investment thesis.');

    const [created] = await db
      .insert(investmentJournal)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    res.status(201).json({
      entry: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('POST /api/journal:', err);
    sendError(res, 500, 'Could not save journal entry.');
  }
});

app.delete('/api/journal/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUser(req);
    const id = parseId(req.params.id);
    if (!id) return sendError(res, 400, 'Invalid entry ID.');
    await db
      .delete(investmentJournal)
      .where(and(eq(investmentJournal.id, id), eq(investmentJournal.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/journal/:id:', err);
    sendError(res, 500, 'Could not delete journal entry.');
  }
});

// ── Clean Monorepo Source Bundle Download ────────────────────────────────────
app.get('/downloads/finmind-ai-2.0.zip', (_req, res) => {
  const zipPath = path.resolve(__dirname, 'public', 'downloads', 'finmind-ai-2.0.zip');
  res.download(zipPath, 'finmind-ai-2.0.zip', (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ error: 'Export bundle not found.' });
    }
  });
});

// ── Vite Dev / Production Static Serving ──────────────────────────────────────
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FINMIND AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

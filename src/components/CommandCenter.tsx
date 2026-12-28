import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
  type UTCTimestamp,
} from 'lightweight-charts';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ArrowRight,
  BookOpen,
  CandlestickChart,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { ACADEMY_LESSONS } from '../shared/academyCurriculum.ts';
import { formatCurrency, formatNumber } from '../shared/financeMath.ts';
import type { OhlcBar } from '../shared/indicators.ts';
import type {
  BriefingItem,
  MarketSnapshotResponse,
  NavSection,
  NewsArticleItem,
  PortfolioSummary,
  UserProfile,
} from '../shared/types.ts';
import {
  EmptyState,
  ErrorBanner,
  formatTimestamp,
  Panel,
  SectionHeader,
} from './UiPrimitives.tsx';

interface DashboardSummary {
  totalInvested: number;
  totalRealizedPnl: number;
  portfoliosCount: number;
  holdingsCount: number;
  goalsCount: number;
  totalIncome: number;
  totalExpenses: number;
  totalLiabilities: number;
  savingsRate: number | null;
  lessonsCompleted: number;
  watchlistItemsCount: number;
  unreadNotifications: number;
  journalCount: number;
  documentsCount: number;
  simAccountsCount: number;
  conversationsCount: number;
  latestNews: NewsArticleItem[];
  latestBriefing: BriefingItem | null;
  marketSnapshot: MarketSnapshotResponse | null;
}

interface MoverRow {
  symbol: string;
  name: string;
  price: number | null;
  currency: string;
  periodReturnPct: number | null;
  changePct: number | null;
}

const MINI_CHARTS = [
  { symbol: '^NSEI', label: 'NIFTY 50' },
  { symbol: '^BSESN', label: 'SENSEX' },
  { symbol: '^GSPC', label: 'S&P 500' },
  { symbol: 'RELIANCE.NS', label: 'RELIANCE' },
];

const DONUT_COLORS = ['#35BFFF', '#648BFF', '#20C997', '#FFB84D', '#FF5968', '#91A2B9'];

export function CommandCenter({
  user,
  onNavigate,
  onOpenChart,
}: {
  user: UserProfile;
  onNavigate: (target: NavSection) => void;
  onOpenChart: (symbol: string) => void;
}) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [portfolios, setPortfolios] = useState<PortfolioSummary[]>([]);
  const [movers, setMovers] = useState<MoverRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Mini Candlestick state
  const [miniSymbol, setMiniSymbol] = useState('^NSEI');
  const [miniBars, setMiniBars] = useState<OhlcBar[]>([]);
  const [miniQuote, setMiniQuote] = useState<{ price: number | null; changePct: number | null; currency: string } | null>(null);
  const [miniLoading, setMiniLoading] = useState(true);
  const miniChartRef = useRef<HTMLDivElement>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dRes, pRes] = await Promise.all([
        authFetch('/api/dashboard'),
        authFetch('/api/portfolios'),
      ]);
      const dJson = await dRes.json();
      const pJson = await pRes.json();
      if (!dRes.ok) throw new Error(dJson.error || 'Could not load dashboard.');
      setData(dJson.summary);
      setPortfolios(pJson.portfolios || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load command center.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    authFetch('/api/markets/heatmap?universe=india&range=1mo')
      .then((r) => r.json())
      .then((j) => setMovers(j.rows || []))
      .catch(() => setMovers([]));
  }, []);

  useEffect(() => {
    let active = true;
    setMiniLoading(true);
    authFetch(`/api/markets/ohlc?symbol=${encodeURIComponent(miniSymbol)}&range=3mo&interval=1d`)
      .then((r) => r.json())
      .then((j) => {
        if (!active) return;
        setMiniBars(j.bars || []);
        setMiniQuote({
          price: j.regularMarketPrice ?? null,
          changePct: j.changePct ?? null,
          currency: j.currency || 'INR',
        });
      })
      .catch(() => {
        if (active) setMiniBars([]);
      })
      .finally(() => {
        if (active) setMiniLoading(false);
      });
    return () => {
      active = false;
    };
  }, [miniSymbol]);

  useEffect(() => {
    if (!miniChartRef.current || miniBars.length === 0) return;
    const chart = createChart(miniChartRef.current, {
      width: miniChartRef.current.clientWidth,
      height: 250,
      layout: {
        background: { type: ColorType.Solid, color: '#0B1220' },
        textColor: '#91A2B9',
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 10,
      },
      grid: {
        vertLines: { color: '#1B283C' },
        horzLines: { color: '#1B283C' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#26364C' },
      timeScale: { borderColor: '#26364C' },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#20C997',
      downColor: '#FF5968',
      borderUpColor: '#20C997',
      borderDownColor: '#FF5968',
      wickUpColor: '#20C997',
      wickDownColor: '#FF5968',
    });
    series.setData(
      miniBars.map((b) => ({
        time: b.time as UTCTimestamp,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );
    chart.timeScale().fitContent();

    const onResize = () => {
      if (miniChartRef.current) chart.applyOptions({ width: miniChartRef.current.clientWidth });
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.remove();
    };
  }, [miniBars]);

  const allocationSlices = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of portfolios) {
      for (const h of p.holdings) {
        const key = h.assetClass.replace('_', ' ').toUpperCase();
        map.set(key, (map.get(key) ?? 0) + h.investedCost);
      }
    }
    const total = Array.from(map.values()).reduce((a, b) => a + b, 0);
    return Array.from(map.entries())
      .map(([name, value]) => ({
        name,
        value: Number(value.toFixed(2)),
        pct: total > 0 ? Number(((value / total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [portfolios]);

  const topMovers = useMemo(() => {
    const valid = movers.filter((m) => m.periodReturnPct !== null);
    const sorted = [...valid].sort((a, b) => (b.periodReturnPct ?? 0) - (a.periodReturnPct ?? 0));
    const gainers = sorted.slice(0, 3);
    const losers = sorted.slice(-3).reverse();
    return { gainers, losers };
  }, [movers]);

  const isLearn = user.appMode === 'learn';
  const nextLesson =
    ACADEMY_LESSONS[Math.min(data?.lessonsCompleted ?? 0, ACADEMY_LESSONS.length - 1)];

  return (
    <div className="space-y-5">
      <SectionHeader
        title={`Financial Command Center`}
        subtitle={
          isLearn
            ? `Welcome back, ${user.displayName || 'Investor'} · Learn Mode · Live delayed charts, grounded news, and progressive lessons.`
            : `Welcome back, ${user.displayName || 'Investor'} · Pro Mode · Candlesticks, verified movers, and real ledger analytics.`
        }
        action={
          <>
            <button
              type="button"
              onClick={() => onOpenChart(miniSymbol)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#101A2A] px-3.5 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#162338] cursor-pointer whitespace-nowrap"
            >
              <CandlestickChart className="h-3.5 w-3.5 text-[#35BFFF]" />
              <span>Advanced Charts</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('heatmap')}
              className="rounded-lg border border-[#26364C] bg-[#101A2A] px-3.5 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#162338] cursor-pointer whitespace-nowrap"
            >
              Heatmap
            </button>
            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer whitespace-nowrap"
            >
              FINMIND AI
            </button>
          </>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      {/* Top KPI Strip */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-[#26364C] bg-[#101A2A]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('allocation')}
            className="rounded-xl border border-[#26364C] bg-[#101A2A] p-4 text-left transition-colors hover:bg-[#162338] cursor-pointer"
          >
            <p className="text-xs text-[#91A2B9]">Real Portfolio Cost Basis</p>
            <p className="mt-1.5 font-num text-2xl font-semibold text-[#EDF4FF]">
              {data && data.portfoliosCount > 0
                ? formatCurrency(data.totalInvested, user.preferredCurrency)
                : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[#91A2B9]">
              {data && data.portfoliosCount > 0
                ? `${data.portfoliosCount} portfolio · ${data.holdingsCount} holdings`
                : 'Record holdings to view donut mix'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('performance')}
            className="rounded-xl border border-[#26364C] bg-[#101A2A] p-4 text-left transition-colors hover:bg-[#162338] cursor-pointer"
          >
            <p className="text-xs text-[#91A2B9]">Realized P&amp;L (Closed)</p>
            <p
              className={`mt-1.5 font-num text-2xl font-semibold ${
                !data || data.portfoliosCount === 0
                  ? 'text-[#EDF4FF]'
                  : data.totalRealizedPnl > 0
                    ? 'text-[#20C997]'
                    : data.totalRealizedPnl < 0
                      ? 'text-[#FF5968]'
                      : 'text-[#EDF4FF]'
              }`}
            >
              {data && data.portfoliosCount > 0
                ? formatCurrency(data.totalRealizedPnl, user.preferredCurrency)
                : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[#91A2B9]">
              {data?.savingsRate !== null && data?.savingsRate !== undefined
                ? `Savings rate ${data.savingsRate}%`
                : 'From PostgreSQL ledger'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('academy')}
            className="rounded-xl border border-[#26364C] bg-[#101A2A] p-4 text-left transition-colors hover:bg-[#162338] cursor-pointer"
          >
            <p className="text-xs text-[#91A2B9]">Academy Progress</p>
            <p className="mt-1.5 font-num text-2xl font-semibold text-[#EDF4FF]">
              {data?.lessonsCompleted ?? 0} / {ACADEMY_LESSONS.length}
            </p>
            <p className="mt-1 text-[11px] text-[#91A2B9]">Structured curriculum completed</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('watchlists')}
            className="rounded-xl border border-[#26364C] bg-[#101A2A] p-4 text-left transition-colors hover:bg-[#162338] cursor-pointer"
          >
            <p className="text-xs text-[#91A2B9]">Watchlist &amp; Research</p>
            <p className="mt-1.5 font-num text-2xl font-semibold text-[#EDF4FF]">
              {data?.watchlistItemsCount ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-[#91A2B9]">
              {data?.documentsCount ?? 0} docs · {data?.journalCount ?? 0} journal entries
            </p>
          </button>
        </div>
      )}

      {/* Primary Visual Row: Mini Candlestick Chart + Allocation Donut */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel className="overflow-hidden lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26364C]/80 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {MINI_CHARTS.map((c) => (
                <button
                  key={c.symbol}
                  type="button"
                  onClick={() => setMiniSymbol(c.symbol)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    miniSymbol === c.symbol
                      ? 'bg-[#162338] text-[#35BFFF]'
                      : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 font-num text-xs">
              {miniQuote?.price !== null && miniQuote?.price !== undefined ? (
                <span className="text-[#EDF4FF] font-semibold">
                  {miniQuote.currency} {formatNumber(miniQuote.price, 2)}
                </span>
              ) : null}
              {miniQuote?.changePct !== null && miniQuote?.changePct !== undefined ? (
                <span className={miniQuote.changePct >= 0 ? 'text-[#20C997]' : 'text-[#FF5968]'}>
                  {miniQuote.changePct >= 0 ? '+' : ''}
                  {miniQuote.changePct.toFixed(2)}%
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => onOpenChart(miniSymbol)}
                className="inline-flex items-center gap-1 text-[#35BFFF] hover:underline cursor-pointer"
              >
                <span>Full Chart</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="bg-[#0B1220] p-2">
            {miniLoading ? (
              <div className="flex h-[250px] items-center justify-center text-xs text-[#91A2B9]">
                Loading real daily candles for {miniSymbol}...
              </div>
            ) : miniBars.length === 0 ? (
              <div className="flex h-[250px] items-center justify-center text-xs text-[#91A2B9]">
                <button
                  type="button"
                  onClick={() => setMiniSymbol('^NSEI')}
                  className="inline-flex items-center gap-1.5 text-[#35BFFF] hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Candle feed unavailable — retry NIFTY 50</span>
                </button>
              </div>
            ) : (
              <div ref={miniChartRef} className="w-full" />
            )}
          </div>
          <div className="flex items-center justify-between border-t border-[#26364C]/60 px-5 py-2 text-[11px] text-[#91A2B9]">
            <span>3-month daily OHLC candlesticks · Yahoo Finance Chart Feed (Delayed)</span>
            <span>{miniBars.length} bars</span>
          </div>
        </Panel>

        <Panel className="p-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#EDF4FF]">Asset Allocation</h2>
              <button
                type="button"
                onClick={() => onNavigate('allocation')}
                className="text-xs text-[#35BFFF] hover:underline cursor-pointer"
              >
                Analytics →
              </button>
            </div>
            {allocationSlices.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No holdings yet"
                  description="Log trades in your Portfolio Ledger to view live allocation donut slices."
                  actionLabel="Add Holdings"
                  onAction={() => onNavigate('wealth')}
                />
              </div>
            ) : (
              <>
                <div className="mt-2 h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={allocationSlices}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={72}
                        paddingAngle={2}
                      >
                        {allocationSlices.map((s, idx) => (
                          <Cell key={s.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v: unknown) => [formatCurrency(Number(v), user.preferredCurrency), 'Cost Basis']}
                        contentStyle={{ backgroundColor: '#101A2A', borderColor: '#26364C', borderRadius: 8, fontSize: 11 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  {allocationSlices.slice(0, 4).map((s, idx) => (
                    <div key={s.name} className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-[#CBD7E6]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                        />
                        {s.name}
                      </span>
                      <span className="font-num text-[#EDF4FF]">{s.pct}%</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </Panel>
      </div>

      {/* Market Movers Strip (1M NSE verified returns) */}
      <Panel className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
              Verified India Equity Movers (1M)
            </h2>
            <p className="text-xs text-[#91A2B9]">
              Click any stock to open interactive candlesticks and technical indicators.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button type="button" onClick={() => onNavigate('screener')} className="text-[#CBD7E6] hover:text-[#35BFFF] cursor-pointer">
              Screener
            </button>
            <button type="button" onClick={() => onNavigate('heatmap')} className="text-[#35BFFF] hover:underline cursor-pointer">
              Full Heatmap →
            </button>
          </div>
        </div>

        {topMovers.gainers.length === 0 ? (
          <p className="py-4 text-xs text-[#91A2B9]">Loading verified NSE movers...</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {[...topMovers.gainers, ...topMovers.losers].map((m) => {
              const pct = m.periodReturnPct ?? 0;
              const up = pct >= 0;
              return (
                <button
                  key={m.symbol}
                  type="button"
                  onClick={() => onOpenChart(m.symbol)}
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] p-3 text-left transition-colors hover:border-[#35BFFF]/60 hover:bg-[#162338] cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-num text-xs font-semibold text-[#EDF4FF]">
                      {m.symbol.replace('.NS', '')}
                    </span>
                    <span className={`font-num text-[11px] font-semibold ${up ? 'text-[#20C997]' : 'text-[#FF5968]'}`}>
                      {up ? '▲ +' : '▼ '}
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#91A2B9]">{m.name}</p>
                  <p className="mt-2 font-num text-xs text-[#CBD7E6]">
                    {m.price !== null ? `${m.currency} ${formatNumber(m.price, 2)}` : '—'}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Learn Mode Banner */}
      {isLearn ? (
        <Panel className="overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="flex flex-col justify-between p-6 md:col-span-8">
              <div>
                <p className="text-xs font-medium text-[#35BFFF]">Recommended next lesson</p>
                <h2 className="mt-1 font-display text-lg font-semibold text-[#EDF4FF]">
                  Level {nextLesson.level}: {nextLesson.title}
                </h2>
                <p className="mt-1.5 text-sm text-[#91A2B9]">{nextLesson.simpleExplanation}</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('academy')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Open Academy</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('backtest')}
                  className="rounded-lg border border-[#26364C] px-4 py-2 text-xs text-[#EDF4FF] hover:bg-[#162338] cursor-pointer"
                >
                  Try Strategy Backtesting
                </button>
              </div>
            </div>
            <div className="hidden md:block md:col-span-4">
              <img
                src="/src/assets/images/academy_wealth_visual_1798448513474.jpg"
                alt="Long-term wealth compounding"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </Panel>
      ) : null}

      {/* Briefing + News Wire */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel className="p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#EDF4FF]">Latest Briefing</h2>
            <button type="button" onClick={() => onNavigate('briefing')} className="text-xs text-[#35BFFF] hover:underline cursor-pointer">
              Open briefings →
            </button>
          </div>
          {data?.latestBriefing ? (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-[#35BFFF]">{formatTimestamp(data.latestBriefing.generatedAt)}</p>
              <p className="font-display text-sm font-semibold text-[#EDF4FF]">{data.latestBriefing.title}</p>
              <p className="text-xs leading-relaxed text-[#91A2B9]">{data.latestBriefing.summary}</p>
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState
                title="No briefing generated yet"
                description="Generate an evidence-backed Pre-Open, Intraday, or Post-Close briefing from the Briefing desk."
                actionLabel="Go to Briefings"
                onAction={() => onNavigate('briefing')}
              />
            </div>
          )}
        </Panel>

        <Panel className="p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#EDF4FF]">Financial News Wire</h2>
            <button type="button" onClick={() => onNavigate('news')} className="text-xs text-[#35BFFF] hover:underline cursor-pointer">
              Open news desk →
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {!data?.latestNews?.length ? (
              <EmptyState
                title="No news articles synced yet"
                description="Sync verified Indian and global financial headlines with source attribution."
                actionLabel="Open News Desk"
                onAction={() => onNavigate('news')}
              />
            ) : (
              data.latestNews.slice(0, 4).map((item) => (
                <a
                  key={item.id}
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block border-b border-[#26364C]/50 pb-3 last:border-b-0 last:pb-0 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-[#EDF4FF] group-hover:text-[#35BFFF] transition-colors leading-snug">
                      {item.headline}
                    </p>
                    <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-[#91A2B9]" />
                  </div>
                  <p className="mt-1 text-xs text-[#91A2B9]">
                    {item.publisher} · {item.category} · {item.publishedAt}
                  </p>
                </a>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency } from '../shared/financeMath.ts';
import type { NavSection, PortfolioSummary } from '../shared/types.ts';
import { EmptyState, ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

type AnalyticsMode = 'allocation' | 'performance' | 'risk' | 'mutualfunds';
type Dimension = 'asset' | 'sector' | 'stock' | 'currency' | 'mutual_fund';

const SLICE_COLORS = ['#35BFFF', '#648BFF', '#20C997', '#FFB84D', '#FF5968', '#A78BFA', '#38BDF8', '#91A2B9'];

interface LiveQuote {
  price: number | null;
  currency: string;
  changePct: number | null;
  asOf: string | null;
}

export function PortfolioAnalyticsView({
  mode = 'allocation',
  currency = 'INR',
  onNavigate,
  onOpenChart,
}: {
  mode?: AnalyticsMode;
  currency?: string;
  onNavigate: (target: NavSection) => void;
  onOpenChart: (symbol: string) => void;
}) {
  const [portfolios, setPortfolios] = useState<PortfolioSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | 'all'>('all');
  const [dimension, setDimension] = useState<Dimension>(mode === 'mutualfunds' ? 'mutual_fund' : 'asset');
  const [drillFilter, setDrillFilter] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  const [quotesTime, setQuotesTime] = useState<string | null>(null);
  const [fetchingQuotes, setFetchingQuotes] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'mutualfunds') setDimension('mutual_fund');
    else if (dimension === 'mutual_fund' && mode === 'allocation') setDimension('asset');
  }, [mode]);

  useEffect(() => {
    setLoading(true);
    authFetch('/api/portfolios')
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Could not load portfolios.');
        setPortfolios(j.portfolios || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load portfolios.'))
      .finally(() => setLoading(false));
  }, []);

  const scopedPortfolios = useMemo(() => {
    if (selectedId === 'all') return portfolios;
    return portfolios.filter((p) => p.id === selectedId);
  }, [portfolios, selectedId]);

  const allHoldings = useMemo(() => {
    return scopedPortfolios.flatMap((p) => p.holdings);
  }, [scopedPortfolios]);

  const displayCurrency =
    selectedId !== 'all'
      ? portfolios.find((p) => p.id === selectedId)?.currency || currency
      : portfolios[0]?.currency || currency;

  const totalCostBasis = useMemo(
    () => allHoldings.reduce((s, h) => s + h.investedCost, 0),
    [allHoldings]
  );

  const totalRealizedPnl = useMemo(
    () => scopedPortfolios.reduce((s, p) => s + p.totalRealizedPnl, 0),
    [scopedPortfolios]
  );

  const fetchLiveQuotes = async () => {
    const syms = Array.from(new Set(allHoldings.map((h) => h.symbol.toUpperCase())));
    if (syms.length === 0) return;
    setFetchingQuotes(true);
    setError(null);
    try {
      const res = await authFetch('/api/portfolios/quotes', {
        method: 'POST',
        body: JSON.stringify({ symbols: syms }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not fetch quotes.');
      setQuotes(json.quotes || {});
      setQuotesTime(json.retrievedAt || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live quote sync failed.');
    } finally {
      setFetchingQuotes(false);
    }
  };

  const enrichedHoldings = useMemo(() => {
    return allHoldings.map((h) => {
      const q = quotes[h.symbol.toUpperCase()];
      const canMark = q && q.price !== null && q.currency === h.currency;
      const marketValue = canMark ? h.quantity * (q.price as number) : null;
      const unrealizedPnl = marketValue !== null ? marketValue - h.investedCost : null;
      const unrealizedPct =
        unrealizedPnl !== null && h.investedCost > 0
          ? (unrealizedPnl / h.investedCost) * 100
          : null;
      return {
        ...h,
        livePrice: q?.price ?? null,
        liveChangePct: q?.changePct ?? null,
        marketValue,
        unrealizedPnl,
        unrealizedPct,
        effectiveValue: marketValue ?? h.investedCost,
      };
    });
  }, [allHoldings, quotes]);

  const totalEffectiveValue = useMemo(
    () => enrichedHoldings.reduce((s, h) => s + h.effectiveValue, 0),
    [enrichedHoldings]
  );

  const hasAnyMarkToMarket = enrichedHoldings.some((h) => h.marketValue !== null);
  const totalUnrealized = useMemo(() => {
    if (!hasAnyMarkToMarket) return null;
    return enrichedHoldings.reduce((s, h) => s + (h.unrealizedPnl ?? 0), 0);
  }, [enrichedHoldings, hasAnyMarkToMarket]);

  // Concentration (HHI) across holdings
  const hhi = useMemo(() => {
    if (totalEffectiveValue <= 0) return 0;
    return Math.round(
      enrichedHoldings.reduce((sum, h) => {
        const w = (h.effectiveValue / totalEffectiveValue) * 100;
        return sum + w * w;
      }, 0)
    );
  }, [enrichedHoldings, totalEffectiveValue]);

  const topHolding = useMemo(() => {
    if (enrichedHoldings.length === 0) return null;
    return [...enrichedHoldings].sort((a, b) => b.effectiveValue - a.effectiveValue)[0];
  }, [enrichedHoldings]);

  // Dynamic allocation series for Pie & Donut chart
  const chartData = useMemo(() => {
    const source =
      dimension === 'mutual_fund'
        ? enrichedHoldings.filter((h) => h.assetClass === 'mutual_fund' || h.assetClass === 'etf')
        : enrichedHoldings;

    const map = new Map<string, number>();
    for (const h of source) {
      let key = h.assetClass.replace('_', ' ');
      if (dimension === 'sector') key = h.sector || 'Unclassified';
      else if (dimension === 'stock' || dimension === 'mutual_fund') key = h.symbol;
      else if (dimension === 'currency') key = h.currency || displayCurrency;
      map.set(key, (map.get(key) ?? 0) + h.effectiveValue);
    }

    const total = Array.from(map.values()).reduce((a, b) => a + b, 0);
    return Array.from(map.entries())
      .map(([name, value]) => ({
        name: name.toUpperCase(),
        rawKey: name,
        value: Number(value.toFixed(2)),
        pct: total > 0 ? Number(((value / total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [enrichedHoldings, dimension, displayCurrency]);

  const drilledHoldings = useMemo(() => {
    const base =
      dimension === 'mutual_fund'
        ? enrichedHoldings.filter((h) => h.assetClass === 'mutual_fund' || h.assetClass === 'etf')
        : enrichedHoldings;
    if (!drillFilter) return base;
    return base.filter((h) => {
      if (dimension === 'asset') return h.assetClass.replace('_', ' ').toUpperCase() === drillFilter;
      if (dimension === 'sector') return (h.sector || 'Unclassified').toUpperCase() === drillFilter;
      if (dimension === 'currency') return (h.currency || displayCurrency).toUpperCase() === drillFilter;
      return h.symbol.toUpperCase() === drillFilter;
    });
  }, [enrichedHoldings, dimension, drillFilter, displayCurrency]);

  const titleByMode: Record<AnalyticsMode, string> = {
    allocation: 'Asset Allocation & Portfolio Mix',
    performance: 'Portfolio Performance & Mark-to-Market',
    risk: 'Risk & Concentration Analytics',
    mutualfunds: 'Mutual Funds, ETFs & SIP Exposure',
  };

  const subtitleByMode: Record<AnalyticsMode, string> = {
    allocation: 'Interactive pie and donut breakdowns built strictly from your PostgreSQL holdings ledger. Click any slice to drill into positions.',
    performance: 'Compare ledger cost basis and realized P&L against optional delayed market quotes.',
    risk: 'Inspect Herfindahl–Hirschman Index (HHI) concentration, single-stock exposure, and sector tilt.',
    mutualfunds: 'Dedicated view of recorded mutual fund and ETF holdings with allocation mix and SIP calculator shortcut.',
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={titleByMode[mode]}
        subtitle={subtitleByMode[mode]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {portfolios.length > 0 ? (
              <select
                value={selectedId === 'all' ? 'all' : String(selectedId)}
                onChange={(e) => {
                  setSelectedId(e.target.value === 'all' ? 'all' : Number(e.target.value));
                  setDrillFilter(null);
                }}
                className="rounded-lg border border-[#26364C] bg-[#101A2A] px-3 py-2 text-xs text-[#EDF4FF] outline-none"
              >
                <option value="all">All Portfolios ({portfolios.length})</option>
                {portfolios.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name} ({p.currency})
                  </option>
                ))}
              </select>
            ) : null}
            {allHoldings.length > 0 ? (
              <button
                type="button"
                onClick={fetchLiveQuotes}
                disabled={fetchingQuotes}
                className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-3.5 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${fetchingQuotes ? 'animate-spin' : ''}`} />
                <span>{fetchingQuotes ? 'Updating Quotes...' : 'Fetch Live Quotes'}</span>
              </button>
            ) : null}
          </div>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      {loading ? (
        <div className="py-16 text-center text-sm text-[#91A2B9]">Loading portfolio ledger...</div>
      ) : portfolios.length === 0 || allHoldings.length === 0 ? (
        <Panel className="p-8">
          <EmptyState
            title="No recorded holdings yet"
            description="Add real buy/sell transactions in your Portfolio Ledger to unlock interactive asset allocation donut charts, sector drill-downs, and HHI concentration analytics. FINMIND AI never invents holdings."
            actionLabel="Open Portfolio Ledger"
            onAction={() => onNavigate('wealth')}
            secondaryAction={
              <button
                type="button"
                onClick={() => onNavigate('calculators')}
                className="rounded-lg border border-[#26364C] px-4 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#162338] cursor-pointer"
              >
                Open SIP Calculator
              </button>
            }
          />
        </Panel>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Panel className="p-5">
              <p className="text-xs text-[#91A2B9]">
                {hasAnyMarkToMarket ? 'Valuation (Cost + Marked)' : 'Total Cost Basis'}
              </p>
              <p className="mt-1.5 font-num text-2xl font-semibold text-[#EDF4FF]">
                {formatCurrency(totalEffectiveValue, displayCurrency)}
              </p>
              <p className="mt-1 text-xs text-[#91A2B9]">
                Cost basis {formatCurrency(totalCostBasis, displayCurrency)}
              </p>
            </Panel>

            <Panel className="p-5">
              <p className="text-xs text-[#91A2B9]">Realized P&amp;L (Closed)</p>
              <p
                className={`mt-1.5 font-num text-2xl font-semibold ${
                  totalRealizedPnl > 0
                    ? 'text-[#20C997]'
                    : totalRealizedPnl < 0
                      ? 'text-[#FF5968]'
                      : 'text-[#EDF4FF]'
                }`}
              >
                {formatCurrency(totalRealizedPnl, displayCurrency)}
              </p>
              <p className="mt-1 text-xs text-[#91A2B9]">
                {allHoldings.length} open positions
              </p>
            </Panel>

            <Panel className="p-5">
              <p className="text-xs text-[#91A2B9]">Unrealized P&amp;L (Delayed)</p>
              <p
                className={`mt-1.5 font-num text-2xl font-semibold ${
                  totalUnrealized === null
                    ? 'text-[#EDF4FF]'
                    : totalUnrealized > 0
                      ? 'text-[#20C997]'
                      : totalUnrealized < 0
                        ? 'text-[#FF5968]'
                        : 'text-[#EDF4FF]'
                }`}
              >
                {totalUnrealized !== null ? formatCurrency(totalUnrealized, displayCurrency) : '—'}
              </p>
              <p className="mt-1 text-xs text-[#91A2B9]">
                {quotesTime ? `Synced ${formatTimestamp(quotesTime)}` : 'Click Fetch Live Quotes'}
              </p>
            </Panel>

            <Panel className="p-5">
              <p className="text-xs text-[#91A2B9]">Concentration Index (HHI)</p>
              <p className="mt-1.5 font-num text-2xl font-semibold text-[#EDF4FF]">
                {hhi.toLocaleString('en-IN')}
              </p>
              <p
                className={`mt-1 text-xs ${
                  hhi >= 2500 ? 'text-[#FF5968]' : hhi >= 1500 ? 'text-[#FFB84D]' : 'text-[#20C997]'
                }`}
              >
                {hhi >= 2500 ? 'High concentration' : hhi >= 1500 ? 'Moderate concentration' : 'Well diversified'}
              </p>
            </Panel>
          </div>

          {/* Interactive Allocation Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Panel className="p-5 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
                  Interactive Donut Breakdown
                </h2>
                <div className="flex flex-wrap gap-1">
                  {([
                    { id: 'asset', label: 'Asset' },
                    { id: 'sector', label: 'Sector' },
                    { id: 'stock', label: 'Symbol' },
                    { id: 'mutual_fund', label: 'MF / ETF' },
                    { id: 'currency', label: 'Currency' },
                  ] as const).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setDimension(d.id);
                        setDrillFilter(null);
                      }}
                      className={`rounded-md px-2 py-1 text-xs cursor-pointer ${
                        dimension === d.id
                          ? 'bg-[#162338] font-medium text-[#35BFFF]'
                          : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {chartData.length === 0 ? (
                <div className="py-16 text-center text-xs text-[#91A2B9]">
                  No holdings match the selected allocation dimension.
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 items-center">
                  <div className="h-64 sm:col-span-7">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={chartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={58}
                          outerRadius={96}
                          paddingAngle={2}
                          onClick={(entry) => {
                            if (entry?.name) {
                              setDrillFilter((prev) => (prev === entry.name ? null : String(entry.name)));
                            }
                          }}
                        >
                          {chartData.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={SLICE_COLORS[idx % SLICE_COLORS.length]}
                              opacity={!drillFilter || drillFilter === entry.name ? 1 : 0.35}
                              className="cursor-pointer outline-none"
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: unknown) => [
                            formatCurrency(Number(value), displayCurrency),
                            'Allocation',
                          ]}
                          contentStyle={{
                            backgroundColor: '#101A2A',
                            borderColor: '#26364C',
                            borderRadius: 8,
                            color: '#EDF4FF',
                            fontSize: 12,
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2 sm:col-span-5 max-h-64 overflow-y-auto pr-1">
                    {chartData.map((entry, idx) => {
                      const active = drillFilter === entry.name;
                      return (
                        <button
                          key={entry.name}
                          type="button"
                          onClick={() => setDrillFilter(active ? null : entry.name)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                            active ? 'bg-[#162338] text-[#EDF4FF]' : 'hover:bg-[#162338]/60 text-[#CBD7E6]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
                            />
                            <span className="truncate font-medium">{entry.name}</span>
                          </div>
                          <span className="font-num shrink-0 text-[#EDF4FF]">{entry.pct}%</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </Panel>

            {/* Exposure Bar Chart */}
            <Panel className="p-5 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
                  Weight Distribution (%)
                </h2>
                {topHolding ? (
                  <span className="font-num text-xs text-[#91A2B9]">
                    Top: {topHolding.symbol} (
                    {totalEffectiveValue > 0
                      ? ((topHolding.effectiveValue / totalEffectiveValue) * 100).toFixed(1)
                      : '0'}
                    %)
                  </span>
                ) : null}
              </div>

              <div className="mt-4 h-64">
                {chartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-[#91A2B9]">
                    No data for current filter.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData.slice(0, 8)} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E2D42" />
                      <XAxis dataKey="name" tick={{ fill: '#91A2B9', fontSize: 11 }} interval={0} angle={-15} textAnchor="end" />
                      <YAxis tick={{ fill: '#91A2B9', fontSize: 11 }} unit="%" />
                      <Tooltip
                        formatter={(value: unknown) => [`${Number(value).toFixed(1)}%`, 'Weight']}
                        contentStyle={{
                          backgroundColor: '#101A2A',
                          borderColor: '#26364C',
                          borderRadius: 8,
                          color: '#EDF4FF',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="pct" radius={[4, 4, 0, 0]}>
                        {chartData.slice(0, 8).map((entry, idx) => (
                          <Cell key={entry.name} fill={SLICE_COLORS[idx % SLICE_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Panel>
          </div>

          {/* Drill-down Holdings Table */}
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26364C] bg-[#0B1220] px-5 py-3">
              <p className="text-xs font-medium text-[#EDF4FF]">
                Positions {drillFilter ? `· Filtered: ${drillFilter}` : `(${drilledHoldings.length})`}
              </p>
              <div className="flex items-center gap-3">
                {drillFilter ? (
                  <button
                    type="button"
                    onClick={() => setDrillFilter(null)}
                    className="text-xs text-[#35BFFF] hover:underline cursor-pointer"
                  >
                    Clear filter
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onNavigate('wealth')}
                  className="text-xs text-[#91A2B9] hover:text-[#EDF4FF] cursor-pointer"
                >
                  Manage ledger →
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#26364C]/80 text-[#91A2B9]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Symbol</th>
                    <th className="px-3 py-3 font-medium">Class / Sector</th>
                    <th className="px-3 py-3 text-right font-medium">Qty</th>
                    <th className="px-3 py-3 text-right font-medium">Avg Cost</th>
                    <th className="px-3 py-3 text-right font-medium">Delayed Quote</th>
                    <th className="px-3 py-3 text-right font-medium">Cost Basis</th>
                    <th className="px-5 py-3 text-right font-medium">Unrealized P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26364C]/50">
                  {drilledHoldings.map((h) => (
                    <tr key={`${h.symbol}-${h.currency}`} className="hover:bg-[#162338]/50">
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenChart(h.symbol)}
                          className="font-num font-semibold text-[#35BFFF] hover:underline cursor-pointer"
                        >
                          {h.symbol}
                        </button>
                        <p className="text-[11px] text-[#91A2B9]">{h.assetName}</p>
                      </td>
                      <td className="px-3 py-3 text-[#CBD7E6] capitalize">
                        {h.assetClass.replace('_', ' ')} · {h.sector}
                      </td>
                      <td className="px-3 py-3 text-right font-num text-[#EDF4FF]">{h.quantity}</td>
                      <td className="px-3 py-3 text-right font-num text-[#CBD7E6]">
                        {formatCurrency(h.averageCost, h.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-num text-[#EDF4FF]">
                        {h.livePrice !== null ? formatCurrency(h.livePrice, h.currency) : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-num text-[#EDF4FF]">
                        {formatCurrency(h.investedCost, h.currency)}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-num ${
                          h.unrealizedPnl === null
                            ? 'text-[#91A2B9]'
                            : h.unrealizedPnl > 0
                              ? 'text-[#20C997]'
                              : h.unrealizedPnl < 0
                                ? 'text-[#FF5968]'
                                : 'text-[#EDF4FF]'
                        }`}
                      >
                        {h.unrealizedPnl !== null
                          ? `${formatCurrency(h.unrealizedPnl, h.currency)} (${h.unrealizedPct?.toFixed(1)}%)`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

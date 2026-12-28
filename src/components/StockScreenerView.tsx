import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, CandlestickChart, RefreshCw, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatNumber } from '../shared/financeMath.ts';
import { EmptyState, ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

interface ScreenerRow {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  region: string;
  currency: string;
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

type SortKey = 'symbol' | 'price' | 'changePct' | 'periodReturnPct' | 'rsi14' | 'atr14' | 'volume';

export function StockScreenerView({
  onOpenChart,
}: {
  onOpenChart: (symbol: string) => void;
}) {
  const [universe, setUniverse] = useState<'india' | 'us' | 'all'>('india');
  const [sector, setSector] = useState('All');
  const [trend, setTrend] = useState<'All' | 'Above SMA50' | 'Below SMA50'>('All');
  const [rsiBand, setRsiBand] = useState<'All' | 'oversold' | 'neutral' | 'overbought'>('All');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('periodReturnPct');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [rows, setRows] = useState<ScreenerRow[]>([]);
  const [meta, setMeta] = useState<{ provider: string; retrievedAt: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (u: typeof universe) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/markets/screener?universe=${u}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load screener.');
      setRows(json.rows || []);
      setMeta({ provider: json.provider || 'Yahoo Finance Chart Feed', retrievedAt: json.retrievedAt });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load screener data.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(universe);
  }, [universe, load]);

  const sectors = useMemo(() => {
    const s = new Set(rows.map((r) => r.sector));
    return ['All', ...Array.from(s).sort()];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (sector !== 'All' && r.sector !== sector) return false;
      if (trend !== 'All' && r.trend !== trend) return false;
      if (rsiBand === 'oversold' && (r.rsi14 === null || r.rsi14 >= 35)) return false;
      if (rsiBand === 'neutral' && (r.rsi14 === null || r.rsi14 < 35 || r.rsi14 > 65)) return false;
      if (rsiBand === 'overbought' && (r.rsi14 === null || r.rsi14 <= 65)) return false;
      if (q && !r.symbol.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q) && !r.sector.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortKey === 'symbol') {
        return sortDir === 'asc'
          ? a.symbol.localeCompare(b.symbol)
          : b.symbol.localeCompare(a.symbol);
      }
      const av = a[sortKey] ?? -Infinity;
      const bv = b[sortKey] ?? -Infinity;
      return sortDir === 'asc' ? av - bv : bv - av;
    });
  }, [rows, sector, trend, rsiBand, search, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Technical Stock Screener"
        subtitle="Filter liquid Indian and US equities using real computed RSI(14), SMA(50) trend, ATR(14), and 3-month return from verified daily OHLCV candles."
        action={
          <button
            type="button"
            onClick={() => load(universe)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#101A2A] px-3.5 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#162338] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <Panel className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2">
            <Search className="h-3.5 w-3.5 text-[#91A2B9]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticker or name..."
              className="w-full bg-transparent text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none"
            />
          </div>

          <select
            value={universe}
            onChange={(e) => {
              setUniverse(e.target.value as typeof universe);
              setSector('All');
            }}
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none"
          >
            <option value="india">India Equities (NSE)</option>
            <option value="us">US Mega-Cap (NASDAQ/NYSE)</option>
            <option value="all">All Tracked Equities</option>
          </select>

          <select
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none"
          >
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Sectors' : s}
              </option>
            ))}
          </select>

          <select
            value={trend}
            onChange={(e) => setTrend(e.target.value as typeof trend)}
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none"
          >
            <option value="All">Trend: All</option>
            <option value="Above SMA50">Above SMA50</option>
            <option value="Below SMA50">Below SMA50</option>
          </select>

          <select
            value={rsiBand}
            onChange={(e) => setRsiBand(e.target.value as typeof rsiBand)}
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none"
          >
            <option value="All">RSI(14): All</option>
            <option value="oversold">Oversold (&lt; 35)</option>
            <option value="neutral">Neutral (35 – 65)</option>
            <option value="overbought">Overbought (&gt; 65)</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#91A2B9]">
          <span className="font-num">{filtered.length} matching instruments</span>
          {meta ? (
            <span>
              {meta.provider} · {formatTimestamp(meta.retrievedAt)}
            </span>
          ) : null}
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-sm text-[#91A2B9]">Computing screener indicators...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No equities match your technical filters"
              description="Broaden your RSI band, trend filter, or sector selection."
              actionLabel="Reset Filters"
              onAction={() => {
                setSector('All');
                setTrend('All');
                setRsiBand('All');
                setSearch('');
              }}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#26364C] bg-[#0B1220] text-[#91A2B9]">
                <tr>
                  <th className="px-4 py-3 font-medium">
                    <button type="button" onClick={() => toggleSort('symbol')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#EDF4FF]">
                      <span>Instrument</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 font-medium">Sector</th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button type="button" onClick={() => toggleSort('price')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#EDF4FF]">
                      <span>Price</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button type="button" onClick={() => toggleSort('changePct')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#EDF4FF]">
                      <span>1D %</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button type="button" onClick={() => toggleSort('periodReturnPct')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#EDF4FF]">
                      <span>3M %</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button type="button" onClick={() => toggleSort('rsi14')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#EDF4FF]">
                      <span>RSI(14)</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 font-medium">SMA50 Trend</th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button type="button" onClick={() => toggleSort('atr14')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#EDF4FF]">
                      <span>ATR(14)</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right font-medium">Chart</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26364C]/50">
                {filtered.map((r) => (
                  <tr key={r.symbol} className="hover:bg-[#162338]/60 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-num font-semibold text-[#EDF4FF]">{r.symbol}</p>
                      <p className="text-[11px] text-[#91A2B9]">
                        {r.name} · {r.exchange}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-[#CBD7E6]">{r.sector}</td>
                    <td className="px-3 py-3 text-right font-num text-[#EDF4FF]">
                      {r.price !== null ? `${r.currency} ${formatNumber(r.price, 2)}` : 'Unavailable'}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-num ${
                        (r.changePct ?? 0) > 0
                          ? 'text-[#20C997]'
                          : (r.changePct ?? 0) < 0
                            ? 'text-[#FF5968]'
                            : 'text-[#91A2B9]'
                      }`}
                    >
                      {r.changePct !== null ? `${r.changePct > 0 ? '+' : ''}${r.changePct.toFixed(2)}%` : '—'}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-num ${
                        (r.periodReturnPct ?? 0) > 0
                          ? 'text-[#20C997]'
                          : (r.periodReturnPct ?? 0) < 0
                            ? 'text-[#FF5968]'
                            : 'text-[#91A2B9]'
                      }`}
                    >
                      {r.periodReturnPct !== null
                        ? `${r.periodReturnPct > 0 ? '+' : ''}${r.periodReturnPct.toFixed(2)}%`
                        : '—'}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-num font-medium ${
                        r.rsi14 !== null && r.rsi14 >= 70
                          ? 'text-[#FF5968]'
                          : r.rsi14 !== null && r.rsi14 <= 30
                            ? 'text-[#20C997]'
                            : 'text-[#CBD7E6]'
                      }`}
                    >
                      {r.rsi14 !== null ? r.rsi14.toFixed(1) : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          r.trend === 'Above SMA50'
                            ? 'text-[#20C997]'
                            : r.trend === 'Below SMA50'
                              ? 'text-[#FF5968]'
                              : 'text-[#91A2B9]'
                        }
                      >
                        {r.trend}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-num text-[#CBD7E6]">
                      {r.atr14 !== null ? r.atr14.toFixed(2) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenChart(r.symbol)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#26364C] bg-[#0B1220] px-2.5 py-1 text-[11px] font-medium text-[#35BFFF] hover:bg-[#162338] cursor-pointer whitespace-nowrap"
                      >
                        <CandlestickChart className="h-3.5 w-3.5" />
                        <span>Chart</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

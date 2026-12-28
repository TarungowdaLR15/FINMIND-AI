import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatNumber } from '../shared/financeMath.ts';
import { EmptyState, ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

interface HeatmapRow {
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
  rsi14: number | null;
  status: 'delayed' | 'historical' | 'unavailable';
}

function tileColor(pct: number | null): string {
  if (pct === null) return 'bg-[#162338] border-[#26364C] text-[#91A2B9]';
  if (pct >= 8) return 'bg-[#0C5A46] border-[#20C997]/60 text-[#E7FFF7]';
  if (pct >= 3) return 'bg-[#0D4639] border-[#20C997]/45 text-[#E7FFF7]';
  if (pct > 0) return 'bg-[#0E312B] border-[#20C997]/30 text-[#C6F6E7]';
  if (pct === 0) return 'bg-[#162338] border-[#26364C] text-[#CBD7E6]';
  if (pct <= -8) return 'bg-[#641F2B] border-[#FF5968]/60 text-[#FFECEF]';
  if (pct <= -3) return 'bg-[#4E1B25] border-[#FF5968]/45 text-[#FFECEF]';
  return 'bg-[#351720] border-[#FF5968]/30 text-[#FFD0D6]';
}

export function MarketHeatmapView({
  onOpenChart,
}: {
  onOpenChart: (symbol: string) => void;
}) {
  const [universe, setUniverse] = useState<'india' | 'us' | 'indices' | 'all'>('india');
  const [range, setRange] = useState<'5d' | '1mo' | '3mo' | '6mo'>('1mo');
  const [metric, setMetric] = useState<'period' | 'day'>('period');
  const [sectorFilter, setSectorFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<HeatmapRow[]>([]);
  const [meta, setMeta] = useState<{ provider: string; retrievedAt: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (u: typeof universe, r: typeof range) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/markets/heatmap?universe=${u}&range=${r}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load market heatmap.');
      setRows(json.rows || []);
      setMeta({ provider: json.provider || 'Yahoo Finance Chart Feed', retrievedAt: json.retrievedAt });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load market heatmap.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(universe, range);
  }, [universe, range, load]);

  const sectors = useMemo(() => {
    const set = new Set(rows.map((r) => r.sector));
    return ['All', ...Array.from(set).sort()];
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (sectorFilter !== 'All' && r.sector !== sectorFilter) return false;
      if (q && !r.symbol.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q) && !r.sector.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, sectorFilter, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, HeatmapRow[]>();
    for (const r of filteredRows) {
      const list = map.get(r.sector) ?? [];
      list.push(r);
      map.set(r.sector, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [filteredRows]);

  const advancers = filteredRows.filter((r) => ((metric === 'period' ? r.periodReturnPct : r.changePct) ?? 0) > 0).length;
  const decliners = filteredRows.filter((r) => ((metric === 'period' ? r.periodReturnPct : r.changePct) ?? 0) < 0).length;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Market Heatmap"
        subtitle="Sector-grouped equity and index performance calculated from verified historical OHLCV data. Click any tile to launch Advanced Charts."
        action={
          <button
            type="button"
            onClick={() => load(universe, range)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#101A2A] px-3.5 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#162338] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      {/* Controls */}
      <Panel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {([
              { id: 'india', label: 'India Equities' },
              { id: 'us', label: 'US Mega-Cap' },
              { id: 'indices', label: 'Indices & Macro' },
              { id: 'all', label: 'All Stocks' },
            ] as const).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setUniverse(u.id);
                  setSectorFilter('All');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  universe === u.id
                    ? 'bg-[#35BFFF] text-[#080D18]'
                    : 'border border-[#26364C] bg-[#0B1220] text-[#91A2B9] hover:text-[#EDF4FF]'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#26364C] bg-[#0B1220] p-0.5">
              {(['5d', '1mo', '3mo', '6mo'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded px-2.5 py-1 font-num text-xs uppercase cursor-pointer ${
                    range === r ? 'bg-[#162338] text-[#35BFFF] font-semibold' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-[#26364C] bg-[#0B1220] p-0.5">
              <button
                type="button"
                onClick={() => setMetric('period')}
                className={`rounded px-2.5 py-1 text-xs cursor-pointer ${
                  metric === 'period' ? 'bg-[#162338] text-[#EDF4FF] font-medium' : 'text-[#91A2B9]'
                }`}
              >
                Period %
              </button>
              <button
                type="button"
                onClick={() => setMetric('day')}
                className={`rounded px-2.5 py-1 text-xs cursor-pointer ${
                  metric === 'day' ? 'bg-[#162338] text-[#EDF4FF] font-medium' : 'text-[#91A2B9]'
                }`}
              >
                1D %
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#26364C]/60 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#0B1220] px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-[#91A2B9]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter ticker or sector..."
                className="w-44 bg-transparent text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none"
              />
            </div>

            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none"
            >
              {sectors.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? 'All Sectors' : s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-4 font-num text-xs text-[#91A2B9]">
            <span>
              Advancers <strong className="text-[#20C997]">{advancers}</strong>
            </span>
            <span>
              Decliners <strong className="text-[#FF5968]">{decliners}</strong>
            </span>
            {meta ? (
              <span className="hidden sm:inline">
                {meta.provider} · {formatTimestamp(meta.retrievedAt)}
              </span>
            ) : null}
          </div>
        </div>
      </Panel>

      {/* Heatmap Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-[#26364C] bg-[#101A2A]" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <EmptyState
          title="No heatmap tiles match your filter"
          description="Try clearing the search query or selecting All Sectors."
          actionLabel="Reset Filters"
          onAction={() => {
            setSectorFilter('All');
            setQuery('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {grouped.map(([sector, items]) => (
            <Panel key={sector} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#EDF4FF]">{sector}</h2>
                <span className="text-xs text-[#91A2B9]">{items.length} instruments</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {items.map((row) => {
                  const pct = metric === 'period' ? row.periodReturnPct : row.changePct;
                  const pctLabel =
                    pct === null
                      ? 'Unavailable'
                      : `${pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : ''}${pct.toFixed(2)}%`;
                  return (
                    <button
                      key={row.symbol}
                      type="button"
                      onClick={() => onOpenChart(row.symbol)}
                      style={{ flexGrow: Math.max(row.weight, 4), minWidth: '142px' }}
                      className={`group flex flex-col justify-between rounded-lg border p-3 text-left transition-transform hover:-translate-y-0.5 cursor-pointer ${tileColor(pct)}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-num text-xs font-bold tracking-tight">
                          {row.symbol.replace('.NS', '')}
                        </span>
                        <span className="text-[10px] opacity-80">{row.exchange}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] opacity-85">{row.name}</p>
                      <div className="mt-3 flex items-baseline justify-between gap-2 font-num">
                        <span className="text-xs font-semibold">{pctLabel}</span>
                        <span className="text-[11px] opacity-90">
                          {row.price !== null ? formatNumber(row.price, 1) : '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Panel>
          ))}
        </div>
      )}

      {/* Accessible Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#91A2B9]">
        <span>
          Tile color &amp; directional symbol (▲/▼) reflect {metric === 'period' ? `${range.toUpperCase()} cumulative return` : '1-day close-to-close return'}. Size reflects relative catalog weight.
        </span>
        <div className="flex items-center gap-1.5 font-num">
          <span className="rounded bg-[#641F2B] px-1.5 py-0.5 text-[#FFECEF]">≤ -8%</span>
          <span className="rounded bg-[#351720] px-1.5 py-0.5 text-[#FFD0D6]">-3%</span>
          <span className="rounded bg-[#162338] px-1.5 py-0.5 text-[#CBD7E6]">0%</span>
          <span className="rounded bg-[#0E312B] px-1.5 py-0.5 text-[#C6F6E7]">+3%</span>
          <span className="rounded bg-[#0C5A46] px-1.5 py-0.5 text-[#E7FFF7]">≥ +8%</span>
        </div>
      </div>
    </div>
  );
}

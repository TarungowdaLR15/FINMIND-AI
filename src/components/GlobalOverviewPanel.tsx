import { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Globe, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatNumber } from '../shared/financeMath.ts';
import { CONTINENTS, type ExchangeSessionStatus, type GlobalExchangeDef } from '../shared/globalExchanges.ts';
import { ErrorBanner, formatTimestamp, Panel } from './UiPrimitives.tsx';

interface OverviewIndex {
  mic: string;
  exchange: string;
  country: string;
  continent: string;
  symbol: string;
  name: string;
  currency: string;
  price: number | null;
  changePct: number | null;
  asOf: string | null;
  provider: string;
  freshness: string;
  session: ExchangeSessionStatus;
}

interface CrossAssetRow {
  symbol: string;
  name: string;
  group: string;
  currency: string;
  price: number | null;
  changePct: number | null;
  asOf: string | null;
  provider: string;
  freshness: string;
}

interface GlobalOverviewResponse {
  retrievedAt: string;
  provider: string;
  breadth: { advancers: number; decliners: number; unchanged: number; total: number };
  topGainers: OverviewIndex[];
  topLosers: OverviewIndex[];
  indices: OverviewIndex[];
  fx: CrossAssetRow[];
  commodities: CrossAssetRow[];
  bonds: CrossAssetRow[];
  crypto: CrossAssetRow[];
}

interface ExchangeWithSession extends GlobalExchangeDef {
  session: ExchangeSessionStatus;
}

function sessionColor(status: string) {
  if (status === 'OPEN') return 'text-[#20C997]';
  if (status === 'UNAVAILABLE') return 'text-[#FF5968]';
  return 'text-[#91A2B9]';
}

export function GlobalOverviewPanel({
  onOpenChart,
}: {
  onOpenChart?: (symbol: string) => void;
}) {
  const [continent, setContinent] = useState<string>('All');
  const [overview, setOverview] = useState<GlobalOverviewResponse | null>(null);
  const [exchanges, setExchanges] = useState<ExchangeWithSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, exRes] = await Promise.all([
        authFetch('/api/markets/global-overview'),
        authFetch('/api/exchanges'),
      ]);
      const [ovJson, exJson] = await Promise.all([ovRes.json(), exRes.json()]);
      if (!ovRes.ok) throw new Error(ovJson.error || 'Could not load global overview.');
      setOverview(ovJson);
      setExchanges(exJson.exchanges || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load global market overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const visibleIndices = useMemo(() => {
    if (!overview) return [];
    if (continent === 'All') return overview.indices;
    return overview.indices.filter((i) => i.continent === continent);
  }, [overview, continent]);

  const visibleExchanges = useMemo(() => {
    if (continent === 'All') return exchanges;
    return exchanges.filter((e) => e.continent === continent);
  }, [exchanges, continent]);

  const renderCrossGroup = (title: string, rows: CrossAssetRow[]) => (
    <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#91A2B9]">
        {title}
      </h3>
      <div className="mt-3 divide-y divide-[#26364C]/50">
        {rows.map((r) => {
          const up = (r.changePct ?? 0) > 0;
          const down = (r.changePct ?? 0) < 0;
          return (
            <div key={r.symbol} className="flex items-center justify-between gap-2 py-2 text-xs">
              <div className="min-w-0">
                {onOpenChart ? (
                  <button
                    type="button"
                    onClick={() => onOpenChart(r.symbol)}
                    className="truncate font-medium text-[#EDF4FF] hover:text-[#35BFFF] cursor-pointer"
                  >
                    {r.name}
                  </button>
                ) : (
                  <span className="truncate font-medium text-[#EDF4FF]">{r.name}</span>
                )}
                <p className="font-num text-[10px] text-[#6C809B]">
                  {r.currency} · {r.freshness}
                </p>
              </div>
              <div className="text-right font-num shrink-0">
                <p className="text-[#EDF4FF]">
                  {r.price !== null ? formatNumber(r.price, r.price > 100 ? 2 : 4) : 'Unavailable'}
                </p>
                {r.changePct !== null ? (
                  <p className={up ? 'text-[#20C997]' : down ? 'text-[#FF5968]' : 'text-[#91A2B9]'}>
                    {up ? '+' : ''}
                    {r.changePct.toFixed(2)}%
                  </p>
                ) : (
                  <p className="text-[#6C809B]">—</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <Panel className="p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-[#EDF4FF]">
              <Globe className="h-4 w-4 text-[#35BFFF]" aria-hidden="true" />
              <span>Global Markets Matrix (7 Continents · ISO 10383 MIC)</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#91A2B9]">
              Verified delayed quotes across 25 connected global venues plus honest disclosure of 2 unconnected MENA venues (DFM, ADX).
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#162338] px-3 py-1.5 text-xs font-medium text-[#EDF4FF] hover:bg-[#1E2F49] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Loading...' : 'Refresh Global'}</span>
          </button>
        </div>

        {/* Continent Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', ...CONTINENTS].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setContinent(c)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  continent === c
                    ? 'bg-[#162338] text-[#35BFFF]'
                    : 'text-[#91A2B9] hover:bg-[#0B1220] hover:text-[#EDF4FF]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          {overview ? (
            <span className="font-num text-[11px] text-[#91A2B9]">
              Breadth: <span className="text-[#20C997]">{overview.breadth.advancers} ▲</span> ·{' '}
              <span className="text-[#FF5968]">{overview.breadth.decliners} ▼</span> ·{' '}
              {overview.breadth.unchanged} flat · Updated {formatTimestamp(overview.retrievedAt)}
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-lg bg-[#162338]" />
            ))}
          </div>
        ) : overview ? (
          <>
            {/* Top Gainers / Losers */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#20C997]">
                  Top Benchmark Gainers (1D · Delayed)
                </p>
                <div className="mt-2.5 space-y-1.5">
                  {overview.topGainers.map((g) => (
                    <div key={g.symbol} className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenChart?.(g.symbol)}
                        className="text-[#EDF4FF] hover:text-[#35BFFF] cursor-pointer"
                      >
                        {g.name} <span className="text-[#6C809B]">({g.exchange})</span>
                      </button>
                      <span className="inline-flex items-center gap-0.5 font-num text-[#20C997]">
                        <ArrowUpRight className="h-3 w-3" />+{(g.changePct ?? 0).toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FF5968]">
                  Top Benchmark Losers (1D · Delayed)
                </p>
                <div className="mt-2.5 space-y-1.5">
                  {overview.topLosers.map((l) => (
                    <div key={l.symbol} className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenChart?.(l.symbol)}
                        className="text-[#EDF4FF] hover:text-[#35BFFF] cursor-pointer"
                      >
                        {l.name} <span className="text-[#6C809B]">({l.exchange})</span>
                      </button>
                      <span className="inline-flex items-center gap-0.5 font-num text-[#FF5968]">
                        <ArrowDownRight className="h-3 w-3" />{(l.changePct ?? 0).toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Cross-Asset Strip: FX, Commodities, Bonds, Crypto */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {renderCrossGroup('Global Forex', overview.fx)}
              {renderCrossGroup('Commodities', overview.commodities)}
              {renderCrossGroup('Sovereign Yields', overview.bonds)}
              {renderCrossGroup('Digital Assets', overview.crypto)}
            </div>

            {/* Regional Benchmarks Table */}
            <div className="overflow-x-auto rounded-xl border border-[#26364C]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#26364C] bg-[#0B1220] text-[#91A2B9]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Benchmark</th>
                    <th className="px-3 py-2.5 font-medium">MIC / Exchange</th>
                    <th className="px-3 py-2.5 font-medium">Region</th>
                    <th className="px-3 py-2.5 text-right font-medium">Price</th>
                    <th className="px-3 py-2.5 text-right font-medium">1D %</th>
                    <th className="px-3 py-2.5 font-medium">Session (Local)</th>
                    <th className="px-4 py-2.5 text-right font-medium">Freshness</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26364C]/45">
                  {visibleIndices.map((idx) => {
                    const up = (idx.changePct ?? 0) > 0;
                    const down = (idx.changePct ?? 0) < 0;
                    return (
                      <tr key={idx.symbol} className="hover:bg-[#162338]/40">
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenChart?.(idx.symbol)}
                            className="font-medium text-[#EDF4FF] hover:text-[#35BFFF] cursor-pointer"
                          >
                            {idx.name}
                          </button>
                          <div className="font-num text-[10px] text-[#6C809B]">
                            {idx.symbol} · {idx.currency}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-num text-[#CBD7E6] whitespace-nowrap">
                          {idx.mic} · {idx.exchange}
                        </td>
                        <td className="px-3 py-2.5 text-[#91A2B9] whitespace-nowrap">
                          {idx.country} · {idx.continent}
                        </td>
                        <td className="px-3 py-2.5 text-right font-num text-[#EDF4FF] whitespace-nowrap">
                          {idx.price !== null ? formatNumber(idx.price, 2) : 'Unavailable'}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-num whitespace-nowrap ${
                            up ? 'text-[#20C997]' : down ? 'text-[#FF5968]' : 'text-[#91A2B9]'
                          }`}
                        >
                          {idx.changePct !== null ? `${up ? '+' : ''}${idx.changePct.toFixed(2)}%` : '—'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className={`font-medium ${sessionColor(idx.session.status)}`}>
                            {idx.session.status}
                          </span>{' '}
                          <span className="font-num text-[11px] text-[#6C809B]">
                            {idx.session.localTime}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-num text-[11px] text-[#91A2B9] whitespace-nowrap">
                          {idx.freshness}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </Panel>

      {/* ISO MIC Exchange Registry */}
      <Panel className="overflow-hidden">
        <div className="border-b border-[#26364C] bg-[#0B1220] px-5 py-3">
          <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
            Global Exchange Registry &amp; Verification Status ({visibleExchanges.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#26364C]/70 text-[#91A2B9]">
              <tr>
                <th className="px-5 py-2.5 font-medium">ISO MIC</th>
                <th className="px-3 py-2.5 font-medium">Exchange</th>
                <th className="px-3 py-2.5 font-medium">Country / Continent</th>
                <th className="px-3 py-2.5 font-medium">Hours (Local)</th>
                <th className="px-3 py-2.5 font-medium">Session</th>
                <th className="px-3 py-2.5 font-medium">Coverage</th>
                <th className="px-5 py-2.5 font-medium">Verification Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/40">
              {visibleExchanges.map((ex) => (
                <tr key={ex.mic} className={ex.supportLevel === 'not_supported' ? 'opacity-70' : ''}>
                  <td className="px-5 py-2.5 font-num font-semibold text-[#35BFFF]">{ex.mic}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-[#EDF4FF]">{ex.code}</div>
                    <div className="text-[11px] text-[#91A2B9]">{ex.name}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[#CBD7E6] whitespace-nowrap">
                    {ex.country} ({ex.currency}) · {ex.continent}
                  </td>
                  <td className="px-3 py-2.5 font-num text-[#91A2B9] whitespace-nowrap">
                    {ex.openTime}–{ex.closeTime}
                  </td>
                  <td className={`px-3 py-2.5 font-medium whitespace-nowrap ${sessionColor(ex.session.status)}`}>
                    {ex.session.status}
                  </td>
                  <td
                    className={`px-3 py-2.5 font-medium whitespace-nowrap ${
                      ex.supportLevel === 'not_supported' ? 'text-[#FF5968]' : 'text-[#20C997]'
                    }`}
                  >
                    {ex.supportLevel === 'not_supported' ? 'Not Supported' : 'Delayed'}
                  </td>
                  <td className="px-5 py-2.5 text-[#91A2B9] max-w-xs">{ex.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

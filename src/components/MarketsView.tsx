import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, RefreshCw, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatNumber } from '../shared/financeMath.ts';
import type { Citation, MarketSnapshotResponse } from '../shared/types.ts';
import { GlobalOverviewPanel } from './GlobalOverviewPanel.tsx';
import { InstrumentExplorerPanel } from './InstrumentExplorerPanel.tsx';
import { MarkdownText } from './MarkdownText.tsx';
import {
  CitationsStrip,
  EmptyState,
  ErrorBanner,
  formatTimestamp,
  Panel,
  SectionHeader,
} from './UiPrimitives.tsx';

export function MarketsView({
  onOpenChart,
  defaultFocus = 'markets',
}: {
  onOpenChart?: (symbol: string) => void;
  defaultFocus?: 'markets' | 'explorer';
}) {
  const [region, setRegion] = useState<'all' | 'india' | 'global'>('all');
  const [snapshot, setSnapshot] = useState<MarketSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Company Research state
  const [symbol, setSymbol] = useState('');
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchResult, setResearchResult] = useState<{
    symbol: string;
    overview: string;
    citations: Citation[];
    retrievedAt: string;
  } | null>(null);

  const loadSnapshot = async (targetRegion: 'all' | 'india' | 'global') => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/markets/snapshot?region=${targetRegion}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load snapshot.');
      setSnapshot(json.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load snapshot.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot(region);
  }, [region]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await authFetch('/api/markets/snapshot/refresh', {
        method: 'POST',
        body: JSON.stringify({ region }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Snapshot refresh failed.');
      setSnapshot(json.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Snapshot refresh failed.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symbol.trim()) return;
    setResearchLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/markets/research', {
        method: 'POST',
        body: JSON.stringify({ symbol: symbol.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Research lookup failed.');
      setResearchResult(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research lookup failed.');
    } finally {
      setResearchLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Global & Indian Market Intelligence"
        subtitle="On-demand search-grounded market quotes and company research memos with source URL citations. Values unavailable from search are explicitly shown as Unavailable."
        action={
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Syncing Quotes...' : 'Refresh Quotes'}</span>
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      {defaultFocus === 'explorer' ? (
        <InstrumentExplorerPanel onOpenChart={onOpenChart} />
      ) : (
        <GlobalOverviewPanel onOpenChart={onOpenChart} />
      )}

      {/* Region Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-lg border border-[#26364C] bg-[#101A2A] p-1">
          {(['all', 'india', 'global'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegion(r)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                region === r
                  ? 'bg-[#162338] text-[#EDF4FF]'
                  : 'text-[#91A2B9] hover:text-[#EDF4FF]'
              }`}
            >
              {r === 'all' ? 'All Markets' : r === 'india' ? 'India (NSE/BSE)' : 'Global & Commodities'}
            </button>
          ))}
        </div>
        {snapshot ? (
          <p className="text-xs text-[#91A2B9]">
            {snapshot.provider} · Updated {formatTimestamp(snapshot.retrievedAt)} · Status: {snapshot.dataStatus.replace('_', ' ')}
          </p>
        ) : null}
      </div>

      {/* Market Indices Table */}
      <Panel className="p-6">
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-[#162338]" />
            ))}
          </div>
        ) : !snapshot || !snapshot.indices?.length ? (
          <EmptyState
            title="No cached snapshot for this market filter"
            description="Click Refresh Quotes to retrieve verified closing or latest quoted levels via web search grounding."
            actionLabel={refreshing ? 'Syncing...' : 'Refresh Quotes'}
            onAction={handleRefresh}
          />
        ) : (
          <>
            {snapshot.note ? (
              <p className="mb-4 text-xs text-[#91A2B9]">{snapshot.note}</p>
            ) : null}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#26364C] text-xs text-[#91A2B9]">
                    <th className="py-2.5 pr-4 font-medium">Instrument</th>
                    <th className="py-2.5 pr-4 font-medium">Region</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Latest Quote</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Abs Change</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Change %</th>
                    <th className="py-2.5 pr-4 font-medium">As Of</th>
                    <th className="py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26364C]/50">
                  {snapshot.indices.map((idx) => {
                    const pos = (idx.change ?? 0) > 0;
                    const neg = (idx.change ?? 0) < 0;
                    return (
                      <tr key={idx.symbol} className="hover:bg-[#162338]/60">
                        <td className="py-3 pr-4">
                          <p className="font-medium text-[#EDF4FF]">{idx.name}</p>
                          {onOpenChart ? (
                            <button
                              type="button"
                              onClick={() => onOpenChart(idx.symbol)}
                              className="font-num text-xs text-[#35BFFF] hover:underline cursor-pointer"
                            >
                              {idx.symbol}
                            </button>
                          ) : (
                            <p className="font-num text-xs text-[#91A2B9]">{idx.symbol}</p>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#91A2B9]">
                          {idx.region} · {idx.currency}
                        </td>
                        <td className="py-3 pr-4 text-right font-num text-[#EDF4FF]">
                          {idx.price !== null ? formatNumber(idx.price, 2) : 'Unavailable'}
                        </td>
                        <td
                          className={`py-3 pr-4 text-right font-num ${
                            pos ? 'text-[#20C997]' : neg ? 'text-[#FF5968]' : 'text-[#91A2B9]'
                          }`}
                        >
                          {idx.change !== null
                            ? `${pos ? '+' : ''}${formatNumber(idx.change, 2)}`
                            : '—'}
                        </td>
                        <td className="py-3 pr-4 text-right font-num">
                          {idx.changePct !== null ? (
                            <span
                              className={`inline-flex items-center justify-end gap-0.5 ${
                                pos ? 'text-[#20C997]' : neg ? 'text-[#FF5968]' : 'text-[#91A2B9]'
                              }`}
                            >
                              {pos ? (
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : neg ? (
                                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : null}
                              {pos ? '+' : ''}
                              {idx.changePct.toFixed(2)}%
                            </span>
                          ) : (
                            <span className="text-[#91A2B9]">—</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-num text-xs text-[#91A2B9]">{idx.asOf}</td>
                        <td className="py-3 text-right text-xs text-[#91A2B9]">{idx.status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <CitationsStrip citations={snapshot.citations} />
          </>
        )}
      </Panel>

      {defaultFocus !== 'explorer' ? (
        <InstrumentExplorerPanel onOpenChart={onOpenChart} />
      ) : null}

      {/* Company Research Explorer */}
      <Panel className="p-6">
        <h2 className="font-display text-lg font-semibold text-[#EDF4FF]">
          Stock &amp; Company Research Explorer
        </h2>
        <p className="mt-1 text-sm text-[#91A2B9]">
          Generate a source-grounded overview covering business model, latest reported financials, competitive position, and risks.
        </p>

        <form onSubmit={handleResearch} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91A2B9]"
              aria-hidden="true"
            />
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="Enter company or ticker (e.g. TCS, HDFC Bank, Reliance, Apple, Nvidia)..."
              className="w-full rounded-lg border border-[#26364C] bg-[#0B1220] py-2.5 pl-9 pr-3 text-sm text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
            />
          </div>
          <button
            type="submit"
            disabled={researchLoading || !symbol.trim()}
            className="rounded-lg bg-[#35BFFF] px-5 py-2.5 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {researchLoading ? 'Researching...' : 'Run Research Memo'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#91A2B9]">
          <span>Quick lookup:</span>
          {['TCS', 'HDFCBANK', 'RELIANCE', 'INFY', 'NVDA'].map((ticker) => (
            <button
              key={ticker}
              type="button"
              onClick={() => setSymbol(ticker)}
              className="font-num text-[#35BFFF] hover:underline cursor-pointer"
            >
              {ticker}
            </button>
          ))}
        </div>

        {researchResult ? (
          <div className="mt-6 rounded-xl border border-[#26364C] bg-[#0B1220] p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#26364C]/70 pb-3">
              <h3 className="font-display text-base font-semibold text-[#EDF4FF]">
                Research Memo: {researchResult.symbol.toUpperCase()}
              </h3>
              <span className="text-xs text-[#91A2B9]">
                Retrieved {formatTimestamp(researchResult.retrievedAt)} · Educational research only
              </span>
            </div>
            <div className="mt-4">
              <MarkdownText content={researchResult.overview} />
            </div>
            <CitationsStrip citations={researchResult.citations} />
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

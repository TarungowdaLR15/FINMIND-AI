import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  ExternalLink,
  Globe,
  RefreshCw,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatNumber } from '../shared/financeMath.ts';
import { ErrorBanner, formatTimestamp, Panel } from './UiPrimitives.tsx';

interface ProfileResponse {
  listing: {
    id: number;
    listingUid: string;
    symbol: string;
    yahooSymbol: string;
    name: string;
    issuerName: string;
    exchangeCode: string;
    exchangeMic: string;
    exchangeName: string;
    region: string;
    timezone: string;
    directoryStatus: string;
    directorySource: string;
    exchangeQuoteStatus: string;
    country: string;
    countryCode: string;
    sector: string;
    industry: string;
    assetType: string;
    currency: string;
    isPrimary: boolean;
    status: string;
    quoteAvailable: boolean;
    hasHistory: boolean;
    hasFundamentals: boolean;
    lastPrice: number | null;
    lastChangePct: number | null;
    lastVolume: number | null;
    marketCap: number | null;
    week52High: number | null;
    week52Low: number | null;
    priceProvider: string;
    priceStatus: string;
    priceUpdatedAt: string | null;
    sourceKey: string;
    lastSeenAt: string | null;
    isin: string;
    figi: string;
    wkn: string;
    cik: string;
    lei: string;
    shareClass: string;
    listedDate: string;
    delistedDate: string;
    website: string;
    aliases: string[];
  };
  availability: {
    identity: { status: string; source: string; asOf: string | null };
    quote: { status: string; source: string; asOf: string | null; reason?: string };
    history: { status: string; source: string };
    fundamentals: { status: string; source: string; asOf: string | null };
    news: { status: string; source: string };
  };
  fundamentals: {
    pe: number | null;
    pb: number | null;
    roe: number | null;
    roce: number | null;
    debtToEquity: number | null;
    dividendYield: number | null;
    revenue: number | null;
    netProfit: number | null;
    eps: number | null;
    source: string;
    asOf: string;
  } | null;
  crossListings: Array<{
    listingUid: string;
    exchangeCode: string;
    exchangeMic: string;
    symbol: string;
    yahooSymbol: string;
    currency: string;
    isPrimary: boolean;
    quoteAvailable: boolean;
    lastPrice: number | null;
  }>;
  peers: Array<{
    listingUid: string;
    symbol: string;
    name: string;
    exchangeCode: string;
    countryCode: string;
    sector: string;
    quoteAvailable: boolean;
    lastPrice: number | null;
    lastChangePct: number | null;
    currency: string;
  }>;
  news: Array<{
    id: number;
    headline: string;
    publisher: string;
    sourceUrl: string;
    publishedAt: string;
    sentiment: string;
    category: string;
  }>;
}

export function CompanyProfileView({
  listingUid,
  onClose,
  onOpenChart,
  onSelectListing,
}: {
  listingUid: string;
  onClose: () => void;
  onOpenChart?: (symbol: string) => void;
  onSelectListing?: (uid: string) => void;
}) {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (withLiveQuote = true) => {
      if (!withLiveQuote) setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const res = await authFetch(
          `/api/universe/profile/${encodeURIComponent(listingUid)}?quote=${withLiveQuote ? 'true' : 'false'}`
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load company profile.');
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load company profile.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [listingUid]
  );

  useEffect(() => {
    setLoading(true);
    load(true);
  }, [load]);

  const l = data?.listing;
  const pos = (l?.lastChangePct ?? 0) > 0;
  const neg = (l?.lastChangePct ?? 0) < 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070E]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Company profile for ${listingUid}`}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#26364C] bg-[#0B1220] shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-4 border-b border-[#26364C] bg-[#080D18] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-num text-[#91A2B9]">
              <span className="text-[#35BFFF] font-semibold">{l?.exchangeMic || '—'}</span>
              <span>·</span>
              <span>{l?.exchangeCode || listingUid.split(':')[0]}</span>
              <span>·</span>
              <span className="uppercase">{l?.assetType?.replace(/_/g, ' ') || 'equity'}</span>
              {l?.shareClass ? (
                <>
                  <span>·</span>
                  <span>{l.shareClass}</span>
                </>
              ) : null}
              <span>·</span>
              <span
                className={
                  l?.status === 'active'
                    ? 'text-[#20C997] font-medium'
                    : 'text-[#FFB84D] font-medium'
                }
              >
                {(l?.status || 'active').toUpperCase()}
              </span>
            </div>
            <h2 className="mt-1 truncate font-display text-xl font-bold text-[#EDF4FF]">
              {l ? l.name : listingUid}
            </h2>
            {l ? (
              <p className="mt-0.5 text-xs text-[#91A2B9]">
                {l.symbol} · {l.country || 'Global'} · {l.sector || 'Sector not disclosed'}
                {l.industry && l.industry !== l.sector ? ` / ${l.industry}` : ''}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {l?.yahooSymbol && l.exchangeQuoteStatus !== 'not_supported' && onOpenChart ? (
              <button
                type="button"
                onClick={() => {
                  onOpenChart(l.yahooSymbol);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#35BFFF] px-3 py-1.5 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                <span>Open Chart</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => load(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#162338] px-3 py-1.5 text-xs font-medium text-[#EDF4FF] hover:bg-[#1E2F49] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close company profile"
              className="rounded-lg border border-[#26364C] p-1.5 text-[#91A2B9] hover:bg-[#162338] hover:text-[#EDF4FF] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

          {loading && !data ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-[#162338]" />
              ))}
            </div>
          ) : data && l ? (
            <>
              {/* Quote & Key Market Metrics */}
              <Panel className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-[#91A2B9]">
                      Market Price ({l.currency || '—'})
                    </p>
                    {l.quoteAvailable && l.lastPrice !== null ? (
                      <div className="mt-1 flex items-baseline gap-3">
                        <span className="font-num font-display text-2xl font-bold text-[#EDF4FF]">
                          {formatNumber(l.lastPrice, 2)}
                        </span>
                        {l.lastChangePct !== null ? (
                          <span
                            className={`inline-flex items-center gap-0.5 font-num text-sm font-semibold ${
                              pos ? 'text-[#20C997]' : neg ? 'text-[#FF5968]' : 'text-[#91A2B9]'
                            }`}
                          >
                            {pos ? (
                              <ArrowUpRight className="h-4 w-4" />
                            ) : neg ? (
                              <ArrowDownRight className="h-4 w-4" />
                            ) : null}
                            {pos ? '+' : ''}
                            {l.lastChangePct.toFixed(2)}%
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-1 font-display text-base font-semibold text-[#FFB84D]">
                        Quote Unavailable
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-[#6C809B]">
                      Status: <span className="uppercase">{data.availability.quote.status}</span> ·{' '}
                      Source: {data.availability.quote.source}
                      {data.availability.quote.asOf
                        ? ` · ${formatTimestamp(data.availability.quote.asOf)}`
                        : ''}
                    </p>
                    {data.availability.quote.reason ? (
                      <p className="mt-1 text-[11px] text-[#FFB84D]">
                        {data.availability.quote.reason}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-4 text-right font-num">
                    <div>
                      <p className="text-[10px] text-[#91A2B9]">52W High</p>
                      <p className="text-xs font-semibold text-[#EDF4FF]">
                        {l.week52High !== null ? formatNumber(l.week52High, 2) : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#91A2B9]">52W Low</p>
                      <p className="text-xs font-semibold text-[#EDF4FF]">
                        {l.week52Low !== null ? formatNumber(l.week52Low, 2) : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#91A2B9]">Last Volume</p>
                      <p className="text-xs font-semibold text-[#EDF4FF]">
                        {l.lastVolume !== null ? formatNumber(l.lastVolume, 0) : '—'}
                      </p>
                    </div>
                  </div>
                </div>
              </Panel>

              {/* Security Identifiers & Registry Provenance */}
              <Panel className="p-4">
                <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
                  Security Master Identifiers &amp; Provenance
                </h3>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  {[
                    { label: 'Listing UID', val: l.listingUid },
                    { label: 'ISIN', val: l.isin || 'Not in source' },
                    { label: 'OpenFIGI', val: l.figi || 'Not mapped' },
                    { label: 'GLEIF LEI', val: l.lei || 'Not mapped' },
                    { label: 'SEC CIK', val: l.cik || 'N/A' },
                    { label: 'WKN', val: l.wkn || 'N/A' },
                    { label: 'Listing Type', val: l.isPrimary ? 'Primary Listing' : 'Secondary / Cross' },
                    { label: 'Listed Date', val: l.listedDate || 'Not disclosed' },
                    { label: 'Yahoo Feed Ticker', val: l.yahooSymbol || 'Unsupported' },
                    { label: 'Master Source', val: l.sourceKey },
                    { label: 'Directory Status', val: l.directoryStatus.replace(/_/g, ' ') },
                    { label: 'Last Verified', val: l.lastSeenAt ? formatTimestamp(l.lastSeenAt) : '—' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg border border-[#26364C]/60 bg-[#080D18] p-2.5">
                      <p className="text-[10px] text-[#91A2B9]">{item.label}</p>
                      <p className="mt-0.5 truncate font-num text-[11px] font-medium text-[#EDF4FF]" title={item.val}>
                        {item.val}
                      </p>
                    </div>
                  ))}
                </div>
              </Panel>

              {/* Fundamentals (honest availability disclosure) */}
              <Panel className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
                    Fundamental Ratios &amp; Statements
                  </h3>
                  <span className="text-[11px] text-[#91A2B9]">
                    Availability: <strong className="text-[#FFB84D] uppercase">{data.availability.fundamentals.status}</strong>
                  </span>
                </div>
                {data.fundamentals ? (
                  <div className="mt-3 grid grid-cols-3 gap-3 text-xs sm:grid-cols-6 font-num">
                    {[
                      { label: 'P/E', val: data.fundamentals.pe },
                      { label: 'P/B', val: data.fundamentals.pb },
                      { label: 'ROE %', val: data.fundamentals.roe },
                      { label: 'D/E', val: data.fundamentals.debtToEquity },
                      { label: 'Div Yield %', val: data.fundamentals.dividendYield },
                      { label: 'EPS', val: data.fundamentals.eps },
                    ].map((r) => (
                      <div key={r.label} className="rounded-lg border border-[#26364C]/60 bg-[#080D18] p-2.5">
                        <p className="text-[10px] text-[#91A2B9]">{r.label}</p>
                        <p className="mt-0.5 text-xs font-semibold text-[#EDF4FF]">
                          {r.val !== null ? formatNumber(r.val, 2) : '—'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#91A2B9]">
                    Fundamental statements are <strong className="text-[#EDF4FF]">unavailable</strong> (not negative performance) — {data.availability.fundamentals.source}.
                  </p>
                )}
              </Panel>

              {/* Cross-Listings & Dual-Listed Venues */}
              {data.crossListings.length > 0 ? (
                <Panel className="p-4">
                  <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#EDF4FF]">
                    <Globe className="h-4 w-4 text-[#35BFFF]" />
                    <span>Global Cross-Listings ({data.crossListings.length})</span>
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {data.crossListings.map((c) => (
                      <button
                        key={c.listingUid}
                        type="button"
                        onClick={() => onSelectListing?.(c.listingUid)}
                        className="flex items-center justify-between rounded-lg border border-[#26364C]/70 bg-[#080D18] px-3 py-2 text-left text-xs hover:border-[#35BFFF]/60 cursor-pointer"
                      >
                        <div>
                          <p className="font-num font-semibold text-[#EDF4FF]">{c.symbol}</p>
                          <p className="text-[10px] text-[#91A2B9]">
                            {c.exchangeCode} ({c.exchangeMic}) · {c.currency}
                          </p>
                        </div>
                        <span className="font-num text-[11px] text-[#35BFFF]">
                          {c.lastPrice !== null ? formatNumber(c.lastPrice, 2) : 'Inspect'}
                        </span>
                      </button>
                    ))}
                  </div>
                </Panel>
              ) : null}

              {/* Peers */}
              {data.peers.length > 0 ? (
                <Panel className="overflow-hidden">
                  <div className="border-b border-[#26364C]/70 px-4 py-2.5">
                    <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
                      Exchange &amp; Sector Peers ({l.exchangeCode} · {l.sector})
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#080D18] text-[#91A2B9]">
                        <tr>
                          <th className="px-4 py-2 font-medium">Company</th>
                          <th className="px-3 py-2 font-medium">Symbol</th>
                          <th className="px-3 py-2 text-right font-medium">Price</th>
                          <th className="px-4 py-2 text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#26364C]/40">
                        {data.peers.map((p) => (
                          <tr key={p.listingUid} className="hover:bg-[#162338]/40">
                            <td className="px-4 py-2 text-[#EDF4FF]">{p.name}</td>
                            <td className="px-3 py-2 font-num text-[#91A2B9]">{p.symbol}</td>
                            <td className="px-3 py-2 text-right font-num text-[#CBD7E6]">
                              {p.lastPrice !== null ? formatNumber(p.lastPrice, 2) : '—'}
                            </td>
                            <td className="px-4 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => onSelectListing?.(p.listingUid)}
                                className="text-[11px] font-medium text-[#35BFFF] hover:underline cursor-pointer"
                              >
                                Profile
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              ) : null}

              {/* Related News */}
              <Panel className="p-4">
                <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
                  Related News Archive
                </h3>
                {data.news.length === 0 ? (
                  <p className="mt-2 text-xs text-[#91A2B9]">
                    No archived headlines matched this listing yet. Sync the News Engine to broaden coverage.
                  </p>
                ) : (
                  <ul className="mt-2.5 divide-y divide-[#26364C]/40">
                    {data.news.map((n) => (
                      <li key={n.id} className="py-2">
                        <a
                          href={n.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-start gap-1.5 text-xs font-medium text-[#EDF4FF] hover:text-[#35BFFF]"
                        >
                          <span>{n.headline}</span>
                          <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-[#91A2B9]" />
                        </a>
                        <p className="mt-0.5 text-[10px] text-[#91A2B9]">
                          {n.publisher} · {n.publishedAt} · {n.sentiment}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

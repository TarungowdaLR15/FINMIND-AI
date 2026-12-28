import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatNumber } from '../shared/financeMath.ts';
import type { InstrumentItem } from '../shared/types.ts';
import { CompanyProfileView } from './CompanyProfileView.tsx';
import { EmptyState, ErrorBanner, formatTimestamp, Panel } from './UiPrimitives.tsx';

type Mode = 'universe' | 'catalog';

interface UniverseItem {
  id: number;
  listingUid: string;
  symbol: string;
  yahooSymbol: string;
  name: string;
  exchangeCode: string;
  exchangeMic: string;
  exchangeName: string;
  region: string;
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
  lastPrice: number | null;
  lastChangePct: number | null;
  priceStatus: string;
  priceUpdatedAt: string | null;
  isin: string;
  figi: string;
  shareClass: string;
}

interface UniverseFacets {
  exchanges: Array<{ code: string; mic: string; name: string; count: number; quoteStatus: string }>;
  countries: Array<{ code: string; name: string; count: number }>;
  sectors: string[];
  regions: string[];
  assetTypes: Array<{ value: string; count: number }>;
}

type CategoryTab =
  | 'all'
  | 'equity'
  | 'index'
  | 'etf'
  | 'bonds'
  | 'commodity'
  | 'fx'
  | 'crypto'
  | 'unavailable';

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string }> = [
  { id: 'all', label: 'All Instruments' },
  { id: 'equity', label: 'Equities' },
  { id: 'index', label: 'Indices' },
  { id: 'etf', label: 'ETFs' },
  { id: 'bonds', label: 'Bonds / Treasuries' },
  { id: 'commodity', label: 'Commodities' },
  { id: 'fx', label: 'Forex' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'unavailable', label: 'Unavailable Feeds' },
];

function categoryLabel(cat: InstrumentItem['category']) {
  switch (cat) {
    case 'equity': return 'Equity';
    case 'index': return 'Index';
    case 'etf': return 'ETF';
    case 'mutual_fund': return 'Mutual Fund';
    case 'bond': return 'Bond';
    case 'treasury': return 'Treasury';
    case 'commodity': return 'Commodity';
    case 'fx': return 'Forex';
    case 'crypto': return 'Crypto';
    case 'derivatives': return 'Derivatives';
    default: return cat;
  }
}

export function InstrumentExplorerPanel({
  onOpenChart,
}: {
  onOpenChart?: (symbol: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('universe');
  const [profileUid, setProfileUid] = useState<string | null>(null);

  // ── Global Stock Universe (107k+) State ──────────────────────────────────
  const [uQuery, setUQuery] = useState('');
  const [uRegion, setURegion] = useState('all');
  const [uExchange, setUExchange] = useState('all');
  const [uCountry, setUCountry] = useState('all');
  const [uSector, setUSector] = useState('all');
  const [uAssetType, setUAssetType] = useState('all');
  const [uHasPrice, setUHasPrice] = useState('all');
  const [uHasIsin, setUHasIsin] = useState('all');
  const [uSort, setUSort] = useState('default');
  const [uPage, setUPage] = useState(1);
  const [uTotal, setUTotal] = useState(0);
  const [uTotalPages, setUTotalPages] = useState(1);
  const [uItems, setUItems] = useState<UniverseItem[]>([]);
  const [uFacets, setUFacets] = useState<UniverseFacets | null>(null);
  const [uLoading, setULoading] = useState(true);
  const [uError, setUError] = useState<string | null>(null);

  const loadUniverse = useCallback(async () => {
    setULoading(true);
    setUError(null);
    try {
      const qs = new URLSearchParams();
      if (uQuery.trim()) qs.set('q', uQuery.trim());
      if (uRegion !== 'all') qs.set('region', uRegion);
      if (uExchange !== 'all') qs.set('exchange', uExchange);
      if (uCountry !== 'all') qs.set('country', uCountry);
      if (uSector !== 'all') qs.set('sector', uSector);
      if (uAssetType !== 'all') qs.set('assetType', uAssetType);
      if (uHasPrice !== 'all') qs.set('hasPrice', uHasPrice);
      if (uHasIsin !== 'all') qs.set('hasIsin', uHasIsin);
      if (uSort !== 'default') qs.set('sort', uSort);
      qs.set('page', String(uPage));
      qs.set('pageSize', '30');

      const res = await authFetch(`/api/universe/search?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not search Global Stock Universe.');
      setUItems(json.items || []);
      setUTotal(Number(json.total || 0));
      setUTotalPages(Number(json.totalPages || 1));
      if (json.facets) setUFacets(json.facets);
    } catch (err) {
      setUError(err instanceof Error ? err.message : 'Unable to search stock universe.');
    } finally {
      setULoading(false);
    }
  }, [uQuery, uRegion, uExchange, uCountry, uSector, uAssetType, uHasPrice, uHasIsin, uSort, uPage]);

  useEffect(() => {
    if (mode !== 'universe') return;
    const t = setTimeout(() => loadUniverse(), 200);
    return () => clearTimeout(t);
  }, [mode, loadUniverse]);

  // ── Existing Curated Multi-Asset Catalog State ───────────────────────────
  const [instruments, setInstruments] = useState<InstrumentItem[]>([]);
  const [tab, setTab] = useState<CategoryTab>('all');
  const [region, setRegion] = useState('all');
  const [exchangeFilter, setExchangeFilter] = useState('all');
  const [sectorFilter, setSectorFilter] = useState('all');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (region !== 'all') qs.set('region', region);
      if (query.trim()) qs.set('q', query.trim());
      const res = await authFetch(`/api/instruments?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load instrument universe.');
      setInstruments(json.instruments || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load instruments.');
    } finally {
      setLoading(false);
    }
  }, [region, query]);

  useEffect(() => {
    if (mode !== 'catalog') return;
    const t = setTimeout(() => loadCatalog(), 150);
    return () => clearTimeout(t);
  }, [mode, loadCatalog]);

  const handleSyncQuotes = async () => {
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/instruments/sync', {
        method: 'POST',
        body: JSON.stringify({ refreshQuotes: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Quote sync failed.');
      setNotice(
        json.skipped
          ? 'An instrument sync is already running.'
          : `Catalog synced (${json.processed ?? 0} instruments tracked, key quotes refreshed).`
      );
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Instrument sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const exchangesList = useMemo(() => Array.from(new Set(instruments.map((i) => i.exchange))).sort(), [instruments]);
  const sectorsList = useMemo(() => Array.from(new Set(instruments.map((i) => i.sector))).sort(), [instruments]);
  const currenciesList = useMemo(() => Array.from(new Set(instruments.map((i) => i.currency))).sort(), [instruments]);
  const regionsList = useMemo(() => Array.from(new Set(instruments.map((i) => i.region))).sort(), [instruments]);

  const filtered = useMemo(() => {
    return instruments.filter((item) => {
      if (tab === 'unavailable') return !item.isSupported;
      if (tab === 'bonds') {
        if (item.category !== 'bond' && item.category !== 'treasury') return false;
      } else if (tab !== 'all') {
        if (item.category !== tab || !item.isSupported) return false;
      }
      if (exchangeFilter !== 'all' && item.exchange !== exchangeFilter) return false;
      if (sectorFilter !== 'all' && item.sector !== sectorFilter) return false;
      if (currencyFilter !== 'all' && item.currency !== currencyFilter) return false;
      return true;
    });
  }, [instruments, tab, exchangeFilter, sectorFilter, currencyFilter]);

  const resetUniverseFilters = () => {
    setUQuery('');
    setURegion('all');
    setUExchange('all');
    setUCountry('all');
    setUSector('all');
    setUAssetType('all');
    setUHasPrice('all');
    setUHasIsin('all');
    setUSort('default');
    setUPage(1);
  };

  return (
    <Panel className="overflow-hidden">
      <div className="border-b border-[#26364C] bg-[#0B1220] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#EDF4FF]">
              {mode === 'universe' ? 'Complete Global Stock Universe' : 'Multi-Asset Instrument Universe'}
            </h2>
            <p className="mt-0.5 text-xs text-[#91A2B9]">
              {mode === 'universe'
                ? `${uTotal.toLocaleString()} matching listing(s) across ${uFacets?.exchanges.length ?? 87} exchanges & ${uFacets?.countries.length ?? 98} countries. Discovery is decoupled from quote feeds — unquoted stocks remain fully searchable.`
                : `Curated PostgreSQL multi-asset feed (equities, indices, ETFs, FX, commodities, bonds, crypto).`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#26364C] bg-[#080D18] p-0.5">
              <button
                type="button"
                onClick={() => setMode('universe')}
                className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  mode === 'universe' ? 'bg-[#162338] text-[#35BFFF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                }`}
              >
                Global Stocks (107k+)
              </button>
              <button
                type="button"
                onClick={() => setMode('catalog')}
                className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  mode === 'catalog' ? 'bg-[#162338] text-[#35BFFF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                }`}
              >
                Multi-Asset Feed
              </button>
            </div>
            {mode === 'catalog' ? (
              <button
                type="button"
                onClick={handleSyncQuotes}
                disabled={syncing}
                className="inline-flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#162338] px-3 py-1.5 text-xs font-medium text-[#EDF4FF] hover:bg-[#1E2F49] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Syncing...' : 'Sync Key Quotes'}</span>
              </button>
            ) : null}
          </div>
        </div>

        {mode === 'universe' ? (
          <>
            {uError ? <ErrorBanner message={uError} onDismiss={() => setUError(null)} /> : null}
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91A2B9]" />
                <input
                  value={uQuery}
                  onChange={(e) => { setUQuery(e.target.value); setUPage(1); }}
                  placeholder="Search company, symbol, ISIN, FIGI, CIK, exchange..."
                  className="w-full rounded-lg border border-[#26364C] bg-[#101A2A] py-1.5 pl-9 pr-3 text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none focus:border-[#35BFFF]"
                />
              </div>
              <select
                value={uRegion}
                onChange={(e) => { setURegion(e.target.value); setUPage(1); }}
                aria-label="Filter by region"
                className="md:col-span-2 rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="all">All Regions</option>
                {(uFacets?.regions || []).map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select
                value={uExchange}
                onChange={(e) => { setUExchange(e.target.value); setUPage(1); }}
                aria-label="Filter by exchange"
                className="md:col-span-3 rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="all">All Exchanges ({uFacets?.exchanges.length ?? 0})</option>
                {(uFacets?.exchanges || []).map((ex) => (
                  <option key={ex.code} value={ex.code}>
                    {ex.code} ({ex.mic}) — {ex.count.toLocaleString()}
                  </option>
                ))}
              </select>
              <select
                value={uCountry}
                onChange={(e) => { setUCountry(e.target.value); setUPage(1); }}
                aria-label="Filter by country"
                className="md:col-span-3 rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="all">All Countries ({uFacets?.countries.length ?? 0})</option>
                {(uFacets?.countries || []).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.count.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={uAssetType}
                onChange={(e) => { setUAssetType(e.target.value); setUPage(1); }}
                aria-label="Filter by asset type"
                className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="all">All Asset Types</option>
                {(uFacets?.assetTypes || []).map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.value.replace(/_/g, ' ')} ({a.count.toLocaleString()})
                  </option>
                ))}
              </select>
              <select
                value={uSector}
                onChange={(e) => { setUSector(e.target.value); setUPage(1); }}
                aria-label="Filter by sector"
                className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] max-w-[200px]"
              >
                <option value="all">All Sectors</option>
                {(uFacets?.sectors || []).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select
                value={uHasPrice}
                onChange={(e) => { setUHasPrice(e.target.value); setUPage(1); }}
                aria-label="Filter by quote availability"
                className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="all">Quote: All</option>
                <option value="yes">With Cached Quote</option>
                <option value="no">Unquoted / On-Demand</option>
              </select>
              <select
                value={uHasIsin}
                onChange={(e) => { setUHasIsin(e.target.value); setUPage(1); }}
                aria-label="Filter by ISIN availability"
                className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="all">ISIN: All</option>
                <option value="yes">With ISIN</option>
                <option value="no">Missing ISIN</option>
              </select>
              <select
                value={uSort}
                onChange={(e) => { setUSort(e.target.value); setUPage(1); }}
                aria-label="Sort results"
                className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="default">Sort: Primary &amp; Symbol</option>
                <option value="name_asc">Name A–Z</option>
                <option value="name_desc">Name Z–A</option>
                <option value="symbol_asc">Symbol A–Z</option>
                <option value="exchange_asc">Exchange A–Z</option>
                <option value="price_desc">Price High–Low</option>
              </select>
              <button
                type="button"
                onClick={resetUniverseFilters}
                className="text-xs text-[#35BFFF] hover:underline px-2 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </>
        ) : (
          <>
            {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
            {notice ? (
              <p className="rounded-lg border border-[#20C997]/35 bg-[#20C997]/10 px-3.5 py-2 text-xs text-[#A3EBD6]">
                {notice}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                    tab === t.id ? 'bg-[#162338] text-[#35BFFF]' : 'text-[#91A2B9] hover:bg-[#101A2A] hover:text-[#EDF4FF]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91A2B9]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search symbol, company, exchange, or sector..."
                  className="w-full rounded-lg border border-[#26364C] bg-[#101A2A] py-1.5 pl-9 pr-3 text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none focus:border-[#35BFFF]"
                />
              </div>
              <select value={region} onChange={(e) => setRegion(e.target.value)} className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF]">
                <option value="all">All Countries</option>
                {regionsList.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select value={exchangeFilter} onChange={(e) => setExchangeFilter(e.target.value)} className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF]">
                <option value="all">All Exchanges</option>
                {exchangesList.map((ex) => <option key={ex} value={ex}>{ex}</option>)}
              </select>
              <select value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)} className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF]">
                <option value="all">All Sectors</option>
                {sectorsList.map((sec) => <option key={sec} value={sec}>{sec}</option>)}
              </select>
              <select value={currencyFilter} onChange={(e) => setCurrencyFilter(e.target.value)} className="rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF]">
                <option value="all">All Currencies</option>
                {currenciesList.map((cur) => <option key={cur} value={cur}>{cur}</option>)}
              </select>
            </div>
          </>
        )}
      </div>

      {mode === 'universe' ? (
        uLoading ? (
          <div className="p-6 space-y-2.5">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-[#162338]" />
            ))}
          </div>
        ) : uItems.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No matching stocks in master universe"
              description="Try adjusting your search query, ISIN, exchange, country, or asset-type filters."
              actionLabel="Reset Filters"
              onAction={resetUniverseFilters}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#26364C]/80 bg-[#0B1220]/60 text-[#91A2B9]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Company / Symbol</th>
                    <th className="px-3 py-3 font-medium">Exchange (MIC)</th>
                    <th className="px-3 py-3 font-medium">Country / Sector</th>
                    <th className="px-3 py-3 font-medium">ISIN / FIGI</th>
                    <th className="px-3 py-3 font-medium">Type</th>
                    <th className="px-3 py-3 text-right font-medium">Price</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26364C]/45">
                  {uItems.map((item) => {
                    const canChart = Boolean(item.yahooSymbol && item.exchangeQuoteStatus !== 'not_supported' && onOpenChart);
                    return (
                      <tr key={item.listingUid} className="hover:bg-[#162338]/40">
                        <td className="px-5 py-2.5 max-w-[260px]">
                          <div className="truncate font-medium text-[#EDF4FF]" title={item.name}>
                            {item.name}
                          </div>
                          <div className="font-num text-[11px] text-[#91A2B9]">
                            {item.symbol} · {item.currency}
                            {item.shareClass ? ` · ${item.shareClass}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="text-[#CBD7E6]">{item.exchangeCode}</div>
                          <div className="font-num text-[10px] text-[#35BFFF]">{item.exchangeMic}</div>
                        </td>
                        <td className="px-3 py-2.5 max-w-[190px]">
                          <div className="truncate text-[#CBD7E6]">{item.country || '—'}</div>
                          <div className="truncate text-[10px] text-[#6C809B]">{item.sector || 'Not disclosed'}</div>
                        </td>
                        <td className="px-3 py-2.5 font-num whitespace-nowrap">
                          <div className="text-[11px] text-[#CBD7E6]">{item.isin || '—'}</div>
                          <div className="text-[10px] text-[#6C809B]">{item.figi || 'No FIGI'}</div>
                        </td>
                        <td className="px-3 py-2.5 capitalize text-[#CBD7E6] whitespace-nowrap">
                          {item.assetType.replace(/_/g, ' ')}
                        </td>
                        <td className="px-3 py-2.5 text-right font-num whitespace-nowrap">
                          {item.quoteAvailable && item.lastPrice !== null ? (
                            <span className="text-[#EDF4FF]">{formatNumber(item.lastPrice, 2)}</span>
                          ) : item.exchangeQuoteStatus === 'not_supported' ? (
                            <span className="text-[10px] text-[#FF5968]">Feed Unavail.</span>
                          ) : (
                            <span className="text-[10px] text-[#91A2B9]">On-Demand</span>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setProfileUid(item.listingUid)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#26364C] bg-[#162338] px-2 py-1 text-[11px] font-medium text-[#EDF4FF] hover:bg-[#1E2F49] cursor-pointer"
                            >
                              <Eye className="h-3 w-3 text-[#35BFFF]" />
                              <span>Profile</span>
                            </button>
                            {canChart ? (
                              <button
                                type="button"
                                onClick={() => onOpenChart?.(item.yahooSymbol)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#26364C] bg-[#0B1220] px-2 py-1 text-[11px] font-medium text-[#35BFFF] hover:bg-[#1E2F49] cursor-pointer"
                              >
                                <BarChart2 className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Pagination Bar */}
            <div className="flex items-center justify-between border-t border-[#26364C] bg-[#080D18] px-5 py-3 text-xs text-[#91A2B9]">
              <span className="font-num">
                Page {uPage.toLocaleString()} of {uTotalPages.toLocaleString()} · {uTotal.toLocaleString()} total listing(s)
              </span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={uPage <= 1}
                  onClick={() => setUPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded border border-[#26364C] bg-[#101A2A] px-2.5 py-1 text-[#EDF4FF] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={uPage >= uTotalPages}
                  onClick={() => setUPage((p) => Math.min(uTotalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded border border-[#26364C] bg-[#101A2A] px-2.5 py-1 text-[#EDF4FF] disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )
      ) : loading ? (
        <div className="p-6 space-y-2.5">
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-9 animate-pulse rounded bg-[#162338]" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8">
          <EmptyState
            title="No matching instruments found"
            description="Try clearing your search query or switching category tabs."
            actionLabel="Show All Instruments"
            onAction={() => { setTab('all'); setRegion('all'); setQuery(''); }}
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#26364C]/80 bg-[#0B1220]/60 text-[#91A2B9]">
              <tr>
                <th className="px-5 py-3 font-medium">Instrument</th>
                <th className="px-3 py-3 font-medium">Exchange</th>
                <th className="px-3 py-3 font-medium">Category</th>
                <th className="px-3 py-3 font-medium">Provider</th>
                <th className="px-3 py-3 text-right font-medium">Last Price</th>
                <th className="px-3 py-3 text-right font-medium">1D %</th>
                <th className="px-3 py-3 font-medium">Freshness</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/45">
              {filtered.map((item) => {
                const pos = (item.lastChangePct ?? 0) > 0;
                const neg = (item.lastChangePct ?? 0) < 0;
                return (
                  <tr key={item.symbol} className={`hover:bg-[#162338]/40 ${!item.isSupported ? 'opacity-70' : ''}`}>
                    <td className="px-5 py-3">
                      <div className="font-medium text-[#EDF4FF]">{item.name}</div>
                      <div className="font-num text-[11px] text-[#91A2B9]">{item.symbol} · {item.currency}</div>
                    </td>
                    <td className="px-3 py-3 text-[#CBD7E6] whitespace-nowrap">{item.exchange}</td>
                    <td className="px-3 py-3 text-[#CBD7E6] whitespace-nowrap">{categoryLabel(item.category)}</td>
                    <td className="px-3 py-3 text-[#91A2B9] max-w-[180px] truncate">{item.provider}</td>
                    <td className="px-3 py-3 text-right font-num text-[#EDF4FF] whitespace-nowrap">
                      {item.lastPrice !== null ? formatNumber(item.lastPrice, 2) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-num whitespace-nowrap">
                      {item.lastChangePct !== null ? (
                        <span className={`inline-flex items-center justify-end gap-0.5 ${pos ? 'text-[#20C997]' : neg ? 'text-[#FF5968]' : 'text-[#91A2B9]'}`}>
                          {pos ? <ArrowUpRight className="h-3 w-3" /> : neg ? <ArrowDownRight className="h-3 w-3" /> : null}
                          {pos ? '+' : ''}{item.lastChangePct.toFixed(2)}%
                        </span>
                      ) : <span className="text-[#6C809B]">—</span>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className={`text-[11px] font-medium ${!item.isSupported ? 'text-[#FF5968]' : 'text-[#20C997]'}`}>{item.marketStatus}</div>
                      <div className="font-num text-[10px] text-[#6C809B]">{item.lastUpdatedAt ? formatTimestamp(item.lastUpdatedAt) : item.freshnessStatus}</div>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {item.isSupported && onOpenChart ? (
                        <button type="button" onClick={() => onOpenChart(item.symbol)} className="inline-flex items-center gap-1 rounded-md border border-[#26364C] bg-[#162338] px-2.5 py-1 text-[11px] font-medium text-[#35BFFF] hover:bg-[#1E2F49] cursor-pointer">
                          <BarChart2 className="h-3 w-3" />
                          <span>Chart</span>
                        </button>
                      ) : <span className="text-[11px] text-[#6C809B]">Unavailable</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {profileUid ? (
        <CompanyProfileView
          listingUid={profileUid}
          onClose={() => setProfileUid(null)}
          onOpenChart={onOpenChart}
          onSelectListing={(uid) => setProfileUid(uid)}
        />
      ) : null}
    </Panel>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Database, RefreshCw, ShieldCheck, Terminal } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { ErrorBanner, formatTimestamp, Panel } from './UiPrimitives.tsx';

interface CoverageReport {
  totals: {
    uniqueIssuers: number;
    uniqueSecurities: number;
    totalListings: number;
    activeListings: number;
    delistedListings: number;
    suspendedListings: number;
    withPrice: number;
    withHistory: number;
    withFundamentals: number;
    withIsin: number;
    withFigi: number;
    withLei: number;
    withCik: number;
    totalExchanges: number;
    verifiedExchanges: number;
    partialExchanges: number;
    missingExchanges: number;
    quotedExchanges: number;
    newsArticlesTotal: number;
  };
  exchanges: Array<{
    mic: string;
    code: string;
    name: string;
    country: string;
    region: string;
    currency: string;
    directory_status: string;
    directory_source: string;
    quote_status: string;
    discovered_count: number;
    quoted_count: number;
    last_verified_at: string | null;
  }>;
  countries: Array<{
    country: string;
    country_code: string;
    listings: number;
    exchanges: number;
    quoted: number;
  }>;
  assetTypes: Array<{ asset_type: string; count: number }>;
  sources: Array<{
    key: string;
    name: string;
    license: string;
    license_status: string;
    source_url: string;
    source_type: string;
    status: string;
    record_count: number;
    notes: string;
    last_sync_at: string | null;
  }>;
  issuesSummary: Array<{ issue_type: string; count: number }>;
  issuesSample: Array<{
    id: number;
    issue_type: string;
    exchange_code: string;
    symbol: string;
    details: string;
    detected_at: string;
  }>;
  lastSyncRuns: Array<{
    id: number;
    status: string;
    recordsProcessed: number;
    errorMessage: string;
    startedAt: string;
    finishedAt: string | null;
  }>;
  syncRunning: boolean;
  cliCommand: string;
}

export function UniverseCoverageView() {
  const [report, setReport] = useState<CoverageReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAllCountries, setShowAllCountries] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/universe/coverage');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load coverage report.');
      setReport(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Stock Universe coverage.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/universe/sync', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not trigger universe sync.');
      setNotice(json.message || 'Global Stock Universe sync started in background (~90s). Refresh to view updated counts.');
      setTimeout(() => load(), 6000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync trigger failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleReconcile = async () => {
    setError(null);
    try {
      const res = await authFetch('/api/universe/reconcile', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Reconciliation failed.');
      setNotice(`Reconciliation finished: ${json.issuesLogged} issue/info record(s) logged.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconciliation failed.');
    }
  };

  const t = report?.totals;
  const countriesToShow = showAllCountries
    ? report?.countries || []
    : (report?.countries || []).slice(0, 20);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
            Global Stock Universe Coverage Dashboard
          </h2>
          <p className="mt-0.5 text-xs text-[#91A2B9]">
            Exact PostgreSQL counts decoupled from quote-provider availability. No fabricated 100% completeness claims.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReconcile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#162338] px-3 py-1.5 text-xs font-medium text-[#EDF4FF] hover:bg-[#1E2F49] cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#20C997]" />
            <span>Reconcile</span>
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing || report?.syncRunning}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#35BFFF] px-3.5 py-1.5 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing || report?.syncRunning ? 'animate-spin' : ''}`} />
            <span>{report?.syncRunning ? 'Sync Running...' : 'Sync Universe'}</span>
          </button>
        </div>
      </div>

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {notice ? (
        <p className="rounded-lg border border-[#20C997]/35 bg-[#20C997]/10 px-4 py-2.5 text-xs text-[#A3EBD6]">
          {notice}
        </p>
      ) : null}

      {/* KPI Grid */}
      {loading && !t ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-[#162338]" />
          ))}
        </div>
      ) : t ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'Total Exchange Listings', value: t.totalListings.toLocaleString(), sub: `${t.activeListings.toLocaleString()} active · ${t.delistedListings} delisted` },
            { label: 'Unique Securities', value: t.uniqueSecurities.toLocaleString(), sub: `${t.withIsin.toLocaleString()} ISIN · ${t.withFigi.toLocaleString()} FIGI` },
            { label: 'Unique Issuers', value: t.uniqueIssuers.toLocaleString(), sub: `${t.withLei.toLocaleString()} LEI · ${t.withCik.toLocaleString()} SEC CIK` },
            { label: 'Exchanges Discovered', value: String(t.totalExchanges), sub: `${t.verifiedExchanges} verified · ${t.partialExchanges} partial` },
            { label: 'With Verified Quote', value: t.withPrice.toLocaleString(), sub: `${t.quotedExchanges} quote-capable exchanges` },
            { label: 'With Historical OHLCV', value: t.withHistory.toLocaleString(), sub: 'Populated on-demand via Profile/Charts' },
            { label: 'With Fundamentals', value: t.withFundamentals.toLocaleString(), sub: 'Optional API key required for global ratios' },
            { label: 'Countries Covered', value: String(report?.countries.length || 0), sub: `${t.newsArticlesTotal.toLocaleString()} archived news articles` },
          ].map((kpi) => (
            <Panel key={kpi.label} className="p-4">
              <p className="text-[11px] font-medium text-[#91A2B9]">{kpi.label}</p>
              <p className="mt-1 font-num font-display text-xl font-bold text-[#EDF4FF]">
                {kpi.value}
              </p>
              <p className="mt-0.5 text-[10px] text-[#6C809B]">{kpi.sub}</p>
            </Panel>
          ))}
        </div>
      ) : null}

      {/* Windows CLI command banner */}
      <Panel className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[#CBD7E6]">
          <Terminal className="h-4 w-4 text-[#35BFFF]" />
          <span>Windows / Local CLI Incremental Sync (no Docker required):</span>
          <code className="rounded bg-[#080D18] px-2 py-0.5 font-num text-[#35BFFF]">
            npm run sync:universe
          </code>
        </div>
        {report?.lastSyncRuns?.[0] ? (
          <span className="font-num text-[11px] text-[#91A2B9]">
            Last sync: {formatTimestamp(report.lastSyncRuns[0].startedAt)} ({report.lastSyncRuns[0].status})
          </span>
        ) : null}
      </Panel>

      {/* Asset Class & Reconciliation Summary Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel className="overflow-hidden">
          <div className="border-b border-[#26364C] bg-[#0B1220] px-4 py-2.5 flex items-center gap-2">
            <Database className="h-3.5 w-3.5 text-[#35BFFF]" />
            <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
              Asset Type Breakdown
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#26364C]/70 text-[#91A2B9]">
                <tr>
                  <th className="px-4 py-2 font-medium">Asset Type</th>
                  <th className="px-4 py-2 text-right font-medium">Listings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26364C]/40">
                {(report?.assetTypes || []).map((a) => (
                  <tr key={a.asset_type}>
                    <td className="px-4 py-2 capitalize text-[#EDF4FF]">
                      {a.asset_type.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-2 text-right font-num text-[#CBD7E6]">
                      {a.count.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <div className="border-b border-[#26364C] bg-[#0B1220] px-4 py-2.5">
            <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
              Reconciliation Audit Findings
            </h3>
          </div>
          <div className="p-4 space-y-2 text-xs max-h-64 overflow-y-auto">
            {(report?.issuesSummary || []).map((s) => (
              <div key={s.issue_type} className="flex items-center justify-between border-b border-[#26364C]/40 pb-1.5">
                <span className="capitalize text-[#CBD7E6]">{s.issue_type.replace(/_/g, ' ')}</span>
                <span className="font-num font-semibold text-[#FFB84D]">{s.count} record(s)</span>
              </div>
            ))}
            {(report?.issuesSample || []).slice(0, 8).map((i) => (
              <p key={i.id} className="text-[11px] text-[#91A2B9]">
                <span className="font-num text-[#35BFFF]">[{i.exchange_code}]</span> {i.details}
              </p>
            ))}
          </div>
        </Panel>
      </div>

      {/* Dataset Sources & Licensing Matrix */}
      <Panel className="overflow-hidden">
        <div className="border-b border-[#26364C] bg-[#0B1220] px-4 py-2.5">
          <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
            Reference Data Sources, Coverage &amp; Licensing Honesty
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#26364C]/70 text-[#91A2B9]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Source</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Records</th>
                <th className="px-3 py-2.5 font-medium">License Status</th>
                <th className="px-4 py-2.5 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/40">
              {(report?.sources || []).map((s) => (
                <tr key={s.key}>
                  <td className="px-4 py-2.5 font-medium text-[#EDF4FF] whitespace-nowrap">
                    <a
                      href={s.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-[#35BFFF] hover:underline"
                    >
                      {s.name}
                    </a>
                  </td>
                  <td
                    className={`px-3 py-2.5 capitalize whitespace-nowrap ${
                      s.status === 'active'
                        ? 'text-[#20C997]'
                        : s.status === 'blocked'
                          ? 'text-[#FF5968]'
                          : 'text-[#91A2B9]'
                    }`}
                  >
                    {s.status.replace(/_/g, ' ')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-num text-[#CBD7E6]">
                    {s.record_count.toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-[#FFB84D] whitespace-nowrap">
                    {s.license_status.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-[#91A2B9] max-w-md">{s.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Exchange-by-Exchange Table */}
      <Panel className="overflow-hidden">
        <div className="border-b border-[#26364C] bg-[#0B1220] px-4 py-2.5">
          <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
            Exchange-by-Exchange Universe Coverage ({report?.exchanges.length || 0} Venues)
          </h3>
        </div>
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[#26364C]/80 bg-[#080D18] text-[#91A2B9]">
              <tr>
                <th className="px-4 py-2 font-medium">MIC</th>
                <th className="px-3 py-2 font-medium">Exchange</th>
                <th className="px-3 py-2 font-medium">Region / Country</th>
                <th className="px-3 py-2 text-right font-medium">Discovered</th>
                <th className="px-3 py-2 text-right font-medium">Quoted</th>
                <th className="px-3 py-2 font-medium">Directory</th>
                <th className="px-4 py-2 font-medium">Quote Feed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/40">
              {(report?.exchanges || []).map((ex) => (
                <tr key={ex.mic}>
                  <td className="px-4 py-2 font-num font-semibold text-[#35BFFF]">{ex.mic}</td>
                  <td className="px-3 py-2 text-[#EDF4FF] whitespace-nowrap">{ex.code}</td>
                  <td className="px-3 py-2 text-[#CBD7E6] whitespace-nowrap">
                    {ex.region} · {ex.country}
                  </td>
                  <td className="px-3 py-2 text-right font-num text-[#EDF4FF]">
                    {ex.discovered_count.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-right font-num text-[#91A2B9]">
                    {ex.quoted_count.toLocaleString()}
                  </td>
                  <td
                    className={`px-3 py-2 capitalize whitespace-nowrap ${
                      ex.directory_status === 'verified' ? 'text-[#20C997]' : 'text-[#FFB84D]'
                    }`}
                  >
                    {ex.directory_status.replace(/_/g, ' ')}
                  </td>
                  <td
                    className={`px-4 py-2 capitalize whitespace-nowrap ${
                      ex.quote_status === 'delayed' ? 'text-[#20C997]' : 'text-[#FF5968]'
                    }`}
                  >
                    {ex.quote_status.replace(/_/g, ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Country-by-Country Breakdown */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#26364C] bg-[#0B1220] px-4 py-2.5">
          <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
            Country-by-Country Coverage ({report?.countries.length || 0} Countries)
          </h3>
          {(report?.countries.length || 0) > 20 ? (
            <button
              type="button"
              onClick={() => setShowAllCountries((v) => !v)}
              className="text-xs font-medium text-[#35BFFF] hover:underline cursor-pointer"
            >
              {showAllCountries ? 'Show Top 20' : `Show All ${report?.countries.length}`}
            </button>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#26364C]/70 text-[#91A2B9]">
              <tr>
                <th className="px-4 py-2 font-medium">Country</th>
                <th className="px-3 py-2 font-medium">ISO</th>
                <th className="px-3 py-2 text-right font-medium">Exchanges</th>
                <th className="px-3 py-2 text-right font-medium">Listings</th>
                <th className="px-4 py-2 text-right font-medium">Quoted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/40">
              {countriesToShow.map((c) => (
                <tr key={c.country_code}>
                  <td className="px-4 py-2 text-[#EDF4FF]">{c.country}</td>
                  <td className="px-3 py-2 font-num text-[#91A2B9]">{c.country_code}</td>
                  <td className="px-3 py-2 text-right font-num text-[#CBD7E6]">{c.exchanges}</td>
                  <td className="px-3 py-2 text-right font-num text-[#EDF4FF]">
                    {c.listings.toLocaleString()}
                  </td>
                  <td className="px-4 py-2 text-right font-num text-[#91A2B9]">
                    {c.quoted.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ExchangeSessionStatus, GlobalExchangeDef } from '../shared/globalExchanges.ts';
import type { SyncRunItem } from '../shared/types.ts';
import { UniverseCoverageView } from './UniverseCoverageView.tsx';
import { ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

interface FreshnessEntry {
  label: string;
  lastUpdatedAt: string | null;
}

interface ProviderMatrixRow {
  name: string;
  status: string;
  freshness: string;
  assetCoverage: string;
  exchangeCoverage: string;
  historicalDepth: string;
  intraday: string;
  rateLimit: string;
  subscription: string;
  capabilities: string;
}

interface HealthReport {
  autoNewsRefreshMinutes: number;
  activeJobs: string[];
  freshness: {
    marketData: FreshnessEntry;
    news: FreshnessEntry;
    economicCalendar: FreshnessEntry;
  };
  staleAlerts: string[];
  providers: ProviderMatrixRow[];
  recentRuns: SyncRunItem[];
}

interface ExchangeRow extends GlobalExchangeDef {
  session: ExchangeSessionStatus;
}

function freshnessColor(label: string) {
  const v = label.toUpperCase();
  if (v === 'LIVE') return 'text-[#20C997]';
  if (v === 'DELAYED' || v === 'HISTORICAL') return 'text-[#35BFFF]';
  if (v === 'STALE') return 'text-[#FFB84D]';
  return 'text-[#FF5968]';
}

export function DataHealthCentreView() {
  const [viewTab, setViewTab] = useState<'health' | 'universe'>('universe');
  const [report, setReport] = useState<HealthReport | null>(null);
  const [exchanges, setExchanges] = useState<ExchangeRow[]>([]);
  const [summary, setSummary] = useState<{ total: number; connected: number; notSupported: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingAuto, setSavingAuto] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, eRes] = await Promise.all([
        authFetch('/api/sync/health'),
        authFetch('/api/exchanges'),
      ]);
      const [hJson, eJson] = await Promise.all([hRes.json(), eRes.json()]);
      if (!hRes.ok) throw new Error(hJson.error || 'Could not load data health.');
      setReport(hJson);
      setExchanges(eJson.exchanges || []);
      setSummary(eJson.summary || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Data Health Centre.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateAutoNews = async (mins: number) => {
    setSavingAuto(true);
    setError(null);
    try {
      const res = await authFetch('/api/sync/config', {
        method: 'POST',
        body: JSON.stringify({ autoNewsRefreshMinutes: mins }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update schedule.');
      setReport((prev) =>
        prev ? { ...prev, autoNewsRefreshMinutes: Number(json.autoNewsRefreshMinutes ?? mins) } : prev
      );
      setNotice(
        mins === 0
          ? 'Scheduled background news ingestion paused.'
          : `Scheduled background news ingestion set to every ${mins} minutes.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save auto-refresh setting.');
    } finally {
      setSavingAuto(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Data Health & Global Coverage Centre"
        subtitle="Transparent status of provider connections, freshness classifications (DELAYED / HISTORICAL / STALE / UNAVAILABLE), stale-source alerts, sync runs, and verified 7-continent exchange coverage."
        action={
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh Health'}</span>
          </button>
        }
      />

      <div className="inline-flex rounded-lg border border-[#26364C] bg-[#0B1220] p-1">
        <button
          type="button"
          onClick={() => setViewTab('universe')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
            viewTab === 'universe' ? 'bg-[#162338] text-[#35BFFF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
          }`}
        >
          Global Stock Universe Coverage (107k+)
        </button>
        <button
          type="button"
          onClick={() => setViewTab('health')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
            viewTab === 'health' ? 'bg-[#162338] text-[#35BFFF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
          }`}
        >
          Provider Health &amp; Sync Logs
        </button>
      </div>

      {viewTab === 'universe' ? (
        <UniverseCoverageView />
      ) : (
      <>
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {notice ? (
        <p className="rounded-lg border border-[#20C997]/35 bg-[#20C997]/10 px-4 py-2.5 text-xs text-[#A3EBD6]">
          {notice}
        </p>
      ) : null}

      {report?.staleAlerts && report.staleAlerts.length > 0 ? (
        <div className="rounded-xl border border-[#FFB84D]/35 bg-[#FFB84D]/10 p-4 space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFB84D]">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Stale or Attention-Needed Datasets</span>
          </p>
          <ul className="pl-5 list-disc text-xs text-[#F2D59A] space-y-0.5">
            {report.staleAlerts.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Freshness Summary Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {[
          {
            title: 'Market Data Feed',
            entry: report?.freshness?.marketData,
            note: 'Yahoo Finance delayed public API',
          },
          {
            title: 'Financial News',
            entry: report?.freshness?.news,
            note: 'Google News RSS (SHA-256 dedup)',
          },
          {
            title: 'Economic Calendar',
            entry: report?.freshness?.economicCalendar,
            note: 'Persisted PostgreSQL events',
          },
        ].map((card) => (
          <Panel key={card.title} className="p-4">
            <p className="text-[11px] font-medium text-[#91A2B9]">{card.title}</p>
            <p className={`mt-1 font-display text-lg font-bold ${freshnessColor(card.entry?.label || 'UNAVAILABLE')}`}>
              {card.entry?.label || 'UNAVAILABLE'}
            </p>
            <p className="mt-1 font-num text-[11px] text-[#6C809B]">
              {card.entry?.lastUpdatedAt ? formatTimestamp(card.entry.lastUpdatedAt) : 'Not synced yet'}
            </p>
            <p className="mt-0.5 text-[11px] text-[#91A2B9]">{card.note}</p>
          </Panel>
        ))}

        <Panel className="p-4">
          <p className="text-[11px] font-medium text-[#91A2B9]">Global Exchanges</p>
          <p className="mt-1 font-num font-display text-lg font-bold text-[#EDF4FF]">
            {summary ? `${summary.connected} / ${summary.total}` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[#91A2B9]">
            {summary ? `${summary.notSupported} honestly flagged unavailable` : 'Loading registry...'}
          </p>
          <label className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[#91A2B9]">
            <span>Auto News:</span>
            <select
              value={report?.autoNewsRefreshMinutes ?? 0}
              disabled={savingAuto}
              onChange={(e) => updateAutoNews(Number(e.target.value))}
              className="rounded border border-[#26364C] bg-[#0B1220] px-1.5 py-0.5 text-[11px] text-[#EDF4FF] outline-none cursor-pointer"
            >
              <option value={0}>Off</option>
              <option value={15}>15m</option>
              <option value={30}>30m</option>
              <option value={60}>60m</option>
            </select>
          </label>
        </Panel>
      </div>

      {/* Full Provider Capability Matrix */}
      <Panel className="overflow-hidden">
        <div className="border-b border-[#26364C] bg-[#0B1220] px-5 py-3 flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#35BFFF]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-[#EDF4FF]">
            Provider Capability Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#26364C]/80 text-[#91A2B9]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Provider</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Freshness</th>
                <th className="px-3 py-2.5 font-medium">Asset / Exchange Coverage</th>
                <th className="px-3 py-2.5 font-medium">History / Intraday</th>
                <th className="px-3 py-2.5 font-medium">Rate Limit</th>
                <th className="px-4 py-2.5 font-medium">Subscription</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/40">
              {(report?.providers || []).map((p) => (
                <tr key={p.name}>
                  <td className="px-4 py-3 font-medium text-[#EDF4FF] whitespace-nowrap">{p.name}</td>
                  <td
                    className={`px-3 py-3 whitespace-nowrap ${
                      p.status.includes('Unavailable') || p.status.includes('Not Connected')
                        ? 'text-[#FF5968]'
                        : p.status.includes('Optional')
                          ? 'text-[#91A2B9]'
                          : 'text-[#20C997]'
                    }`}
                  >
                    {p.status}
                  </td>
                  <td className={`px-3 py-3 font-num font-semibold whitespace-nowrap ${freshnessColor(p.freshness)}`}>
                    {p.freshness}
                  </td>
                  <td className="px-3 py-3 text-[#CBD7E6] max-w-xs">
                    <div>{p.assetCoverage}</div>
                    <div className="text-[10px] text-[#6C809B]">{p.exchangeCoverage}</div>
                  </td>
                  <td className="px-3 py-3 text-[#91A2B9] max-w-[180px]">
                    <div>{p.historicalDepth}</div>
                    <div className="text-[10px] text-[#6C809B]">Intraday: {p.intraday}</div>
                  </td>
                  <td className="px-3 py-3 text-[#91A2B9] max-w-[160px]">{p.rateLimit}</td>
                  <td className="px-4 py-3 text-[#91A2B9] max-w-[160px]">{p.subscription}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Global Coverage Matrix */}
      <Panel className="overflow-hidden">
        <div className="border-b border-[#26364C] bg-[#0B1220] px-5 py-3">
          <h2 className="font-display text-sm font-semibold text-[#EDF4FF]">
            Verified Global Exchange Coverage Matrix (ISO 10383 MIC)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#26364C]/80 text-[#91A2B9]">
              <tr>
                <th className="px-4 py-2.5 font-medium">MIC</th>
                <th className="px-3 py-2.5 font-medium">Exchange</th>
                <th className="px-3 py-2.5 font-medium">Continent / Country</th>
                <th className="px-3 py-2.5 font-medium">Benchmark</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Provider</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/40">
              {exchanges.map((ex) => (
                <tr key={ex.mic}>
                  <td className="px-4 py-2 font-num font-semibold text-[#35BFFF]">{ex.mic}</td>
                  <td className="px-3 py-2 text-[#EDF4FF] whitespace-nowrap">{ex.code}</td>
                  <td className="px-3 py-2 text-[#CBD7E6] whitespace-nowrap">
                    {ex.continent} · {ex.country}
                  </td>
                  <td className="px-3 py-2 font-num text-[#91A2B9]">{ex.benchmarkSymbol}</td>
                  <td
                    className={`px-3 py-2 font-medium whitespace-nowrap ${
                      ex.supportLevel === 'not_supported' ? 'text-[#FF5968]' : 'text-[#20C997]'
                    }`}
                  >
                    {ex.supportLevel === 'not_supported' ? 'Not Yet Supported' : 'Delayed Connected'}
                  </td>
                  <td className="px-4 py-2 text-[#91A2B9]">{ex.provider}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Recent Sync Audit Log */}
      <Panel className="overflow-hidden">
        <div className="border-b border-[#26364C] bg-[#0B1220] px-5 py-3">
          <h2 className="font-display text-sm font-semibold text-[#EDF4FF]">
            Recent Synchronization Audit Runs
          </h2>
        </div>
        {!report?.recentRuns?.length ? (
          <p className="p-5 text-xs text-[#91A2B9]">No sync jobs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#26364C]/80 text-[#91A2B9]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Job</th>
                  <th className="px-3 py-2.5 font-medium">Provider</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 text-right font-medium">Processed</th>
                  <th className="px-3 py-2.5 text-right font-medium">Inserted</th>
                  <th className="px-3 py-2.5 text-right font-medium">Skipped/Upd</th>
                  <th className="px-3 py-2.5 font-medium">Error</th>
                  <th className="px-4 py-2.5 font-medium">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26364C]/40">
                {report.recentRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="px-4 py-2 font-medium text-[#EDF4FF]">{run.jobName}</td>
                    <td className="px-3 py-2 text-[#91A2B9] max-w-[180px] truncate">{run.provider}</td>
                    <td
                      className={`px-3 py-2 capitalize font-medium ${
                        run.status === 'ok'
                          ? 'text-[#20C997]'
                          : run.status === 'error'
                            ? 'text-[#FF5968]'
                            : 'text-[#FFB84D]'
                      }`}
                    >
                      {run.status}
                    </td>
                    <td className="px-3 py-2 text-right font-num text-[#CBD7E6]">
                      {run.recordsProcessed}
                    </td>
                    <td className="px-3 py-2 text-right font-num text-[#CBD7E6]">
                      {run.recordsInserted}
                    </td>
                    <td className="px-3 py-2 text-right font-num text-[#91A2B9]">
                      {run.duplicatesSkipped}
                    </td>
                    <td className="px-3 py-2 text-[#FF5968] max-w-xs truncate">
                      {run.errorMessage || '—'}
                    </td>
                    <td className="px-4 py-2 font-num text-[#91A2B9] whitespace-nowrap">
                      {formatTimestamp(run.startedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      </>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Clock,
  ExternalLink,
  FileText,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { BriefingItem, NewsArticleItem } from '../shared/types.ts';
import {
  CitationsStrip,
  EmptyState,
  ErrorBanner,
  formatTimestamp,
  Panel,
  SectionHeader,
} from './UiPrimitives.tsx';

const CATEGORIES = [
  'All',
  'Indian Markets',
  'Global Markets',
  'Company Announcements',
  'Corporate Earnings',
  'IPO News',
  'M&A',
  'RBI Announcements',
  'SEBI Announcements',
  'Federal Reserve',
  'Central Banks',
  'Inflation',
  'Interest Rates',
  'GDP',
  'Employment',
  'Commodities',
  'Forex',
  'Mutual Funds',
  'Technology & AI',
  'Cryptocurrency',
];

const SECTORS = [
  'All Sectors',
  'Banking',
  'IT',
  'Energy',
  'Pharma',
  'Auto',
  'FMCG',
  'Metals',
  'Telecom',
  'Real Estate',
  'Semiconductors',
  'Macro',
];

function sentimentMeta(sentiment?: string): { label: string; colorClass: string } {
  const s = (sentiment || 'neutral').toLowerCase();
  if (s === 'positive') return { label: 'Constructive Tone', colorClass: 'text-[#20C997]' };
  if (s === 'negative') return { label: 'Cautious Tone', colorClass: 'text-[#FF5968]' };
  if (s === 'mixed') return { label: 'Mixed Signals', colorClass: 'text-[#FFB84D]' };
  return { label: 'Neutral', colorClass: 'text-[#91A2B9]' };
}

function isRecentArticle(article: NewsArticleItem): boolean {
  const now = Date.now();
  const parsedPub = Date.parse(article.publishedAt);
  const ref = Number.isFinite(parsedPub) ? parsedPub : Date.parse(article.retrievedAt);
  if (!Number.isFinite(ref)) return false;
  return now - ref <= 48 * 60 * 60 * 1000;
}

export function NewsBriefingsView({
  onOpenChart,
}: {
  onOpenChart?: (symbol: string) => void;
}) {
  const [region, setRegion] = useState<'all' | 'india' | 'global'>('all');
  const [category, setCategory] = useState('All');
  const [sector, setSector] = useState('All Sectors');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [recentOnly, setRecentOnly] = useState(false);
  const [articles, setArticles] = useState<NewsArticleItem[]>([]);
  const [briefings, setBriefings] = useState<BriefingItem[]>([]);
  const [autoRefreshMins, setAutoRefreshMins] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [savingAuto, setSavingAuto] = useState(false);
  const [generatingBriefing, setGeneratingBriefing] = useState(false);
  const [sessionType, setSessionType] = useState<'pre_open' | 'intraday' | 'post_close'>('pre_open');
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        region,
        category,
        saved: String(savedOnly),
      });
      if (sector !== 'All Sectors') qs.set('sector', sector);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());

      const [nRes, bRes] = await Promise.all([
        authFetch(`/api/news?${qs.toString()}`),
        authFetch('/api/briefings'),
      ]);
      const [nJson, bJson] = await Promise.all([nRes.json(), bRes.json()]);
      if (!nRes.ok) throw new Error(nJson.error || 'Could not load news.');
      setArticles(nJson.articles || []);
      setAutoRefreshMins(Number(nJson.autoNewsRefreshMinutes ?? 0));
      setLastSyncedAt(nJson.lastRetrievedAt ?? null);
      setBriefings(bJson.briefings || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load news desk.');
    } finally {
      setLoading(false);
    }
  }, [region, category, sector, savedOnly, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAll();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    setSyncNotice(null);
    try {
      const res = await authFetch('/api/news/sync', {
        method: 'POST',
        body: JSON.stringify({ region, category }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'News sync failed.');
      if (json.skipped) {
        setSyncNotice('A news sync is already running. Please wait a moment.');
      } else {
        setSyncNotice(
          `Synced ${json.inserted ?? 0} new articles, updated ${json.updated ?? 0}, skipped ${json.duplicates ?? 0} duplicates.`
        );
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'News sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleAutoRefreshChange = async (mins: number) => {
    setSavingAuto(true);
    setError(null);
    try {
      const res = await authFetch('/api/sync/config', {
        method: 'POST',
        body: JSON.stringify({ autoNewsRefreshMinutes: mins }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update auto-refresh interval.');
      setAutoRefreshMins(Number(json.autoNewsRefreshMinutes ?? mins));
      setSyncNotice(
        mins === 0
          ? 'Scheduled background news refresh disabled.'
          : `Scheduled background news refresh set to every ${mins} minutes.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update auto-refresh.');
    } finally {
      setSavingAuto(false);
    }
  };

  const handleGenerateBriefing = async () => {
    setGeneratingBriefing(true);
    setError(null);
    try {
      const res = await authFetch('/api/briefings/generate', {
        method: 'POST',
        body: JSON.stringify({ sessionType }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not generate briefing.');
      setBriefings((prev) => [json.briefing, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate briefing.');
    } finally {
      setGeneratingBriefing(false);
    }
  };

  const toggleSave = async (article: NewsArticleItem) => {
    try {
      if (article.isSaved) {
        await authFetch(`/api/news/${article.id}/save`, { method: 'DELETE' });
      } else {
        await authFetch(`/api/news/${article.id}/save`, {
          method: 'POST',
          body: JSON.stringify({ isRead: true }),
        });
      }
      setArticles((prev) =>
        prev.map((a) => (a.id === article.id ? { ...a, isSaved: !a.isSaved } : a))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved state.');
    }
  };

  const visibleArticles = useMemo(() => {
    if (!recentOnly) return articles;
    return articles.filter(isRecentArticle);
  }, [articles, recentOnly]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Financial News Intelligence Centre"
        subtitle="Deduplicated publisher articles with verified URLs, explicit separation between factual reporting and AI interpretation, and configurable background sync."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#91A2B9]">
              <Clock className="h-3.5 w-3.5 text-[#35BFFF]" aria-hidden="true" />
              <span>Auto:</span>
              <select
                value={autoRefreshMins}
                disabled={savingAuto}
                onChange={(e) => handleAutoRefreshChange(Number(e.target.value))}
                aria-label="Scheduled news auto-refresh interval"
                className="bg-transparent text-xs font-medium text-[#EDF4FF] outline-none cursor-pointer"
              >
                <option value={0} className="bg-[#0B1220]">Off</option>
                <option value={15} className="bg-[#0B1220]">15 min</option>
                <option value={30} className="bg-[#0B1220]">30 min</option>
                <option value={60} className="bg-[#0B1220]">60 min</option>
              </select>
            </label>
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncing ? 'Refreshing...' : 'Refresh News'}</span>
            </button>
          </div>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {syncNotice ? (
        <p className="rounded-lg border border-[#20C997]/35 bg-[#20C997]/10 px-4 py-2.5 text-xs text-[#A3EBD6]">
          {syncNotice}
        </p>
      ) : null}

      {/* Briefing Generator */}
      <Panel className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#EDF4FF]">
              Market Session Briefing
            </h2>
            <p className="mt-0.5 text-xs text-[#91A2B9]">
              Generated strictly from retrieved search evidence with source URL citations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={sessionType}
              onChange={(e) => setSessionType(e.target.value as typeof sessionType)}
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              <option value="pre_open">Pre-Market Opening</option>
              <option value="intraday">During Market Hours</option>
              <option value="post_close">After Market Closing</option>
            </select>
            <button
              type="button"
              onClick={handleGenerateBriefing}
              disabled={generatingBriefing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#162338] px-3.5 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#1E2F49] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{generatingBriefing ? 'Preparing...' : 'Generate Briefing'}</span>
            </button>
          </div>
        </div>

        {briefings.length > 0 ? (
          <div className="mt-5 rounded-xl border border-[#26364C] bg-[#0B1220] p-5">
            <p className="text-xs text-[#35BFFF]">
              {briefings[0].sessionType.replace('_', ' ').toUpperCase()} · {briefings[0].provider} ·
              Generated {formatTimestamp(briefings[0].generatedAt)}
            </p>
            <h3 className="mt-1.5 font-display text-base font-semibold text-[#EDF4FF]">
              {briefings[0].title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#CBD7E6]">{briefings[0].summary}</p>
            {briefings[0].keyPoints?.length > 0 ? (
              <ul className="mt-3 space-y-1.5 pl-5 text-sm text-[#91A2B9] list-disc">
                {briefings[0].keyPoints.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            ) : null}
            <CitationsStrip citations={briefings[0].citations} />
          </div>
        ) : (
          <p className="mt-4 text-xs text-[#91A2B9]">
            No briefings generated yet. Select a session type above to prepare your first
            evidence-backed summary.
          </p>
        )}
      </Panel>

      {/* Filter Bar */}
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#26364C] bg-[#0B1220] p-1">
              {(['all', 'india', 'global'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegion(r)}
                  className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                    region === r
                      ? 'bg-[#162338] text-[#EDF4FF]'
                      : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                  }`}
                >
                  {r === 'all' ? 'All Regions' : r === 'india' ? 'India' : 'Global'}
                </button>
              ))}
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by news category"
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              aria-label="Filter by sector"
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              {SECTORS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRecentOnly((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                recentOnly
                  ? 'border-[#35BFFF] bg-[#35BFFF]/15 text-[#EDF4FF]'
                  : 'border-[#26364C] bg-[#0B1220] text-[#91A2B9] hover:text-[#EDF4FF]'
              }`}
            >
              Recent (48h)
            </button>
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                savedOnly
                  ? 'border-[#35BFFF] bg-[#35BFFF]/15 text-[#EDF4FF]'
                  : 'border-[#26364C] bg-[#0B1220] text-[#91A2B9] hover:text-[#EDF4FF]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Saved</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91A2B9]"
              aria-hidden="true"
            />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search headlines, publishers, symbols, or facts..."
              className="w-full rounded-lg border border-[#26364C] bg-[#0B1220] py-1.5 pl-9 pr-3 text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none focus:border-[#35BFFF]"
            />
          </div>
          <p className="font-num text-[11px] text-[#91A2B9]">
            {visibleArticles.length} articles · Last successful sync:{' '}
            {lastSyncedAt ? formatTimestamp(lastSyncedAt) : 'Not synced yet'}
          </p>
        </div>
      </Panel>

      {/* Article Feed */}
      <Panel className="divide-y divide-[#26364C]/70">
        {loading ? (
          <div className="p-6 space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded bg-[#162338]" />
            ))}
          </div>
        ) : visibleArticles.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title={
                savedOnly
                  ? 'No saved articles yet'
                  : recentOnly
                    ? 'No articles within the last 48 hours'
                    : 'News feed is empty for this filter'
              }
              description={
                savedOnly
                  ? 'Bookmark articles from the news desk to keep them here.'
                  : 'Refresh verified financial news to ingest deduplicated Indian and global stories.'
              }
              actionLabel={
                savedOnly
                  ? 'Show All Articles'
                  : recentOnly
                    ? 'Clear 48h Filter'
                    : syncing
                      ? 'Refreshing...'
                      : 'Refresh News'
              }
              onAction={
                savedOnly
                  ? () => setSavedOnly(false)
                  : recentOnly
                    ? () => setRecentOnly(false)
                    : handleSync
              }
            />
          </div>
        ) : (
          visibleArticles.map((article) => {
            const sent = sentimentMeta(article.sentiment);
            const hasAi =
              Boolean(article.sentimentNote) ||
              Boolean(article.marketRelevance) ||
              Boolean(article.affectedSectors?.length);

            return (
              <article key={article.id} className="p-5 hover:bg-[#162338]/30 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <p className="text-[11px] text-[#91A2B9]">
                        <span className="font-semibold text-[#CBD7E6]">{article.publisher}</span>
                        {' · '}
                        {article.category}
                        {' · '}
                        {article.region === 'india' ? 'India' : 'Global'}
                        {' · Published '}
                        <span className="font-num">{article.publishedAt}</span>
                      </p>
                      <a
                        href={article.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-start gap-1.5 font-display text-base font-semibold text-[#EDF4FF] hover:text-[#35BFFF] transition-colors"
                      >
                        <span>{article.headline}</span>
                        <ExternalLink
                          className="mt-1 h-3.5 w-3.5 shrink-0 text-[#91A2B9]"
                          aria-hidden="true"
                        />
                      </a>
                    </div>

                    {/* Explicit Separation: Factual Reporting vs AI Interpretation */}
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                      <div className="rounded-lg border border-[#26364C]/80 bg-[#0B1220] p-3.5 lg:col-span-7">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#91A2B9]">
                          Factual Reporting (Source Summary)
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#CBD7E6]">
                          {article.summary}
                        </p>
                        {article.importantFacts && article.importantFacts.length > 0 ? (
                          <ul className="mt-2 space-y-1 pl-4 text-xs text-[#91A2B9] list-disc">
                            {article.importantFacts.map((fact, idx) => (
                              <li key={idx}>{fact}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      <div className="rounded-lg border border-[#35BFFF]/20 bg-[#101A2A]/70 p-3.5 lg:col-span-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#35BFFF]">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>AI Interpretation (Not Fact)</span>
                          </span>
                          <span className={`text-[11px] font-semibold ${sent.colorClass}`}>
                            {sent.label}
                          </span>
                        </div>
                        {hasAi ? (
                          <div className="mt-1.5 space-y-1.5 text-xs text-[#CBD7E6]">
                            {article.marketRelevance ? (
                              <p>{article.marketRelevance}</p>
                            ) : null}
                            {article.sentimentNote ? (
                              <p className="text-[#91A2B9] italic">{article.sentimentNote}</p>
                            ) : null}
                            {article.affectedSectors && article.affectedSectors.length > 0 ? (
                              <p className="pt-1 text-[11px] text-[#91A2B9]">
                                Sectors: {article.affectedSectors.join(', ')}
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <p className="mt-1.5 text-xs text-[#6C809B]">
                            Sync news again to enrich this article with AI context.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#91A2B9]">
                      <div className="flex flex-wrap items-center gap-2">
                        {article.relatedSymbols?.length ? (
                          <>
                            <span>Instruments:</span>
                            {article.relatedSymbols.map((sym) =>
                              onOpenChart ? (
                                <button
                                  key={sym}
                                  type="button"
                                  onClick={() => onOpenChart(sym)}
                                  className="font-num font-medium text-[#35BFFF] hover:underline cursor-pointer"
                                >
                                  {sym}
                                </button>
                              ) : (
                                <span key={sym} className="font-num text-[#CBD7E6]">
                                  {sym}
                                </span>
                              )
                            )}
                          </>
                        ) : (
                          <span>No mapped tickers</span>
                        )}
                      </div>
                      <span className="font-num">
                        Retrieved {formatTimestamp(article.retrievedAt)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSave(article)}
                    aria-label={article.isSaved ? 'Remove bookmark' : 'Save article'}
                    className={`rounded-lg border p-2 transition-colors cursor-pointer shrink-0 ${
                      article.isSaved
                        ? 'border-[#35BFFF] bg-[#35BFFF]/15 text-[#35BFFF]'
                        : 'border-[#26364C] text-[#91A2B9] hover:text-[#EDF4FF]'
                    }`}
                  >
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </Panel>
    </div>
  );
}

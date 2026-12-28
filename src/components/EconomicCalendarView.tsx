import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { Citation, EconomicEventItem } from '../shared/types.ts';
import {
  CitationsStrip,
  EmptyState,
  ErrorBanner,
  formatTimestamp,
  Panel,
  SectionHeader,
} from './UiPrimitives.tsx';

type ViewMode = 'upcoming' | 'daily' | 'weekly' | 'monthly';

const COUNTRIES = [
  'All',
  'India',
  'United States',
  'United Kingdom',
  'European Union',
  'Japan',
  'China',
  'Australia',
  'Canada',
];

const CATEGORIES = [
  { id: 'All', label: 'All Categories' },
  { id: 'monetary_policy', label: 'Monetary Policy' },
  { id: 'inflation', label: 'Inflation / CPI' },
  { id: 'gdp', label: 'GDP' },
  { id: 'labor', label: 'Employment / Labor' },
  { id: 'pmi', label: 'PMI' },
  { id: 'fiscal', label: 'Fiscal / Budget' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'ipo', label: 'IPO' },
  { id: 'dividend', label: 'Dividends' },
  { id: 'holiday', label: 'Market Holidays' },
];

function impactColor(impact: string) {
  const v = impact.toLowerCase();
  if (v === 'high') return 'text-[#FF5968]';
  if (v === 'medium') return 'text-[#FFB84D]';
  return 'text-[#91A2B9]';
}

function statusColor(status: string) {
  const s = status.toLowerCase();
  if (s === 'released') return 'text-[#20C997]';
  if (s === 'revised') return 'text-[#35BFFF]';
  if (s === 'unavailable') return 'text-[#6C809B]';
  return 'text-[#FFB84D]';
}

function formatCategoryLabel(cat: string) {
  return cat
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function EconomicCalendarView({
  onOpenChart,
}: {
  onOpenChart?: (symbol: string) => void;
}) {
  const [events, setEvents] = useState<EconomicEventItem[]>([]);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('upcoming');
  const [country, setCountry] = useState('All');
  const [category, setCategory] = useState('All');
  const [impact, setImpact] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDate(new Date()));
  const [monthCursor, setMonthCursor] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ country, impact, category });
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const res = await authFetch(`/api/markets/calendar?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load economic calendar.');
      setEvents(json.events || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Economic calendar fetch failed.');
    } finally {
      setLoading(false);
    }
  }, [country, impact, category, searchQuery]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadEvents();
    }, 160);
    return () => clearTimeout(t);
  }, [loadEvents]);

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    setSyncNotice(null);
    try {
      const res = await authFetch('/api/markets/calendar/sync', {
        method: 'POST',
        body: JSON.stringify({ country: country === 'All' ? 'all' : country }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Calendar sync failed.');
      if (Array.isArray(json.citations)) setCitations(json.citations);
      if (json.skipped) {
        setSyncNotice('Calendar sync is already in progress.');
      } else {
        setSyncNotice(
          `Synced ${json.processed ?? 0} verified events (${json.inserted ?? 0} new, ${json.updated ?? 0} updated).`
        );
      }
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calendar sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const lastUpdated = useMemo(() => {
    if (!events.length) return null;
    return events.reduce(
      (latest, ev) => (ev.updatedAt > latest ? ev.updatedAt : latest),
      events[0].updatedAt
    );
  }, [events]);

  // Filtered view slice for Daily/Weekly modes
  const viewEvents = useMemo(() => {
    if (viewMode === 'daily') {
      return events.filter((e) => e.eventDate === selectedDate);
    }
    if (viewMode === 'weekly') {
      const base = new Date(`${selectedDate}T00:00:00`);
      const start = new Date(base);
      start.setDate(base.getDate() - base.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      const startStr = toIsoDate(start);
      const endStr = toIsoDate(end);
      return events.filter((e) => e.eventDate >= startStr && e.eventDate <= endStr);
    }
    return events;
  }, [events, viewMode, selectedDate]);

  // Monthly Calendar Grid cells
  const calendarCells = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const eventsByDate = new Map<string, EconomicEventItem[]>();
    for (const ev of events) {
      const arr = eventsByDate.get(ev.eventDate) || [];
      arr.push(ev);
      eventsByDate.set(ev.eventDate, arr);
    }
    const cells: Array<{ date: string | null; day: number | null; items: EconomicEventItem[] }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ date: null, day: null, items: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ date: iso, day: d, items: eventsByDate.get(iso) || [] });
    }
    return cells;
  }, [monthCursor, events]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Economic & Market Calendar"
        subtitle="Persisted macroeconomic releases, central bank decisions, and corporate events with explicit pending, released, revised, and unavailable states."
        action={
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing Events...' : 'Sync Calendar'}</span>
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {syncNotice ? (
        <p className="rounded-lg border border-[#20C997]/35 bg-[#20C997]/10 px-4 py-2.5 text-xs text-[#A3EBD6]">
          {syncNotice}
        </p>
      ) : null}

      {/* Controls & Filters */}
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[#26364C] bg-[#0B1220] p-1">
            {([
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'daily', label: 'Daily' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly Grid' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  viewMode === m.id
                    ? 'bg-[#162338] text-[#EDF4FF]'
                    : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(viewMode === 'daily' || viewMode === 'weekly') && (
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Reference date"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-2.5 py-1.5 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            )}
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              aria-label="Filter by country"
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Countries' : c}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by event category"
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={impact}
              onChange={(e) => setImpact(e.target.value)}
              aria-label="Filter by impact"
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              <option value="All">All Impact</option>
              <option value="High">High Impact</option>
              <option value="Medium">Medium Impact</option>
              <option value="Low">Low Impact</option>
            </select>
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
              placeholder="Search event title, central bank, country, or context..."
              className="w-full rounded-lg border border-[#26364C] bg-[#0B1220] py-1.5 pl-9 pr-3 text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none focus:border-[#35BFFF]"
            />
          </div>
          {lastUpdated ? (
            <span className="inline-flex items-center gap-1.5 font-num text-[11px] text-[#91A2B9]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Last synced {formatTimestamp(lastUpdated)}
            </span>
          ) : null}
        </div>
      </Panel>

      {/* Main Content */}
      {loading ? (
        <Panel className="p-6 space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-[#162338]" />
          ))}
        </Panel>
      ) : viewMode === 'monthly' ? (
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#26364C] bg-[#0B1220] px-5 py-3">
            <button
              type="button"
              onClick={() =>
                setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
              }
              aria-label="Previous month"
              className="rounded-lg border border-[#26364C] p-1.5 text-[#CBD7E6] hover:text-[#35BFFF] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="font-display text-sm font-semibold text-[#EDF4FF]">
              {monthCursor.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <button
              type="button"
              onClick={() =>
                setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
              }
              aria-label="Next month"
              className="rounded-lg border border-[#26364C] p-1.5 text-[#CBD7E6] hover:text-[#35BFFF] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 border-b border-[#26364C]/70 bg-[#0B1220]/70 text-center text-[11px] font-medium text-[#91A2B9]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <div key={day} className="py-2">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#26364C]/40">
            {calendarCells.map((cell, idx) => (
              <div
                key={cell.date || `pad-${idx}`}
                className={`min-h-[96px] p-2 ${cell.date ? 'bg-[#101A2A]/40' : 'bg-[#080D18]/40'}`}
              >
                {cell.day !== null ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (cell.date) {
                          setSelectedDate(cell.date);
                          setViewMode('daily');
                        }
                      }}
                      className="font-num text-[11px] font-semibold text-[#CBD7E6] hover:text-[#35BFFF] cursor-pointer"
                    >
                      {cell.day}
                    </button>
                    <div className="mt-1 space-y-1">
                      {cell.items.slice(0, 3).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            if (cell.date) {
                              setSelectedDate(cell.date);
                              setExpandedId(ev.id);
                              setViewMode('daily');
                            }
                          }}
                          className="block w-full truncate rounded bg-[#162338] px-1.5 py-0.5 text-left text-[10px] hover:bg-[#1E2F49] cursor-pointer"
                        >
                          <span className={`font-semibold ${impactColor(ev.impact)}`}>• </span>
                          <span className="text-[#EDF4FF]">{ev.title}</span>
                        </button>
                      ))}
                      {cell.items.length > 3 ? (
                        <p className="text-[10px] text-[#91A2B9]">
                          +{cell.items.length - 3} more
                        </p>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>
            ))}
          </div>
        </Panel>
      ) : viewEvents.length === 0 ? (
        <Panel className="p-8">
          <EmptyState
            title="No economic events stored for this filter"
            description={
              events.length === 0
                ? 'No synthetic calendar dates are created. Click Sync Calendar to retrieve verified upcoming and recent macro releases.'
                : 'No events match your current date range or filter criteria.'
            }
            actionLabel={events.length === 0 ? (syncing ? 'Syncing...' : 'Sync Calendar') : 'Show All Upcoming'}
            onAction={
              events.length === 0
                ? handleSync
                : () => {
                    setViewMode('upcoming');
                    setCountry('All');
                    setCategory('All');
                    setImpact('All');
                    setSearchQuery('');
                  }
            }
          />
        </Panel>
      ) : (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#26364C] bg-[#0B1220] text-[#91A2B9]">
                <tr>
                  <th className="px-4 py-3 font-medium">Date / Time</th>
                  <th className="px-3 py-3 font-medium">Country</th>
                  <th className="px-3 py-3 font-medium">Event</th>
                  <th className="px-3 py-3 font-medium">Impact</th>
                  <th className="px-3 py-3 text-right font-medium">Previous</th>
                  <th className="px-3 py-3 text-right font-medium">Forecast</th>
                  <th className="px-3 py-3 text-right font-medium">Actual</th>
                  <th className="px-3 py-3 text-right font-medium">Revised</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26364C]/50">
                {viewEvents.map((ev) => {
                  const open = expandedId === ev.id;
                  return (
                    <Fragment key={ev.id}>
                      <tr
                        onClick={() => setExpandedId(open ? null : ev.id)}
                        className="hover:bg-[#162338]/50 cursor-pointer"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-num font-medium text-[#EDF4FF]">{ev.eventDate}</div>
                          <div className="font-num text-[11px] text-[#91A2B9]">
                            {ev.eventTime || 'TBD'} {ev.timezone ? `(${ev.timezone})` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="text-[#EDF4FF]">{ev.country}</div>
                          <div className="font-num text-[11px] text-[#91A2B9]">{ev.currency}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-[#EDF4FF]">{ev.title}</div>
                          <div className="text-[11px] text-[#91A2B9]">
                            {formatCategoryLabel(ev.category)}
                          </div>
                        </td>
                        <td className={`px-3 py-3 font-semibold whitespace-nowrap ${impactColor(ev.impact)}`}>
                          {ev.impact}
                        </td>
                        <td className="px-3 py-3 text-right font-num text-[#CBD7E6] whitespace-nowrap">
                          {ev.previousValue || '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-num text-[#CBD7E6] whitespace-nowrap">
                          {ev.forecastValue || '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-num font-semibold text-[#EDF4FF] whitespace-nowrap">
                          {ev.actualValue || '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-num text-[#35BFFF] whitespace-nowrap">
                          {ev.revisedValue || '—'}
                        </td>
                        <td className={`px-3 py-3 capitalize font-medium whitespace-nowrap ${statusColor(ev.status)}`}>
                          {ev.status}
                        </td>
                        <td className="px-4 py-3 text-right text-[#91A2B9]">
                          {open ? (
                            <ChevronUp className="inline h-4 w-4 text-[#35BFFF]" />
                          ) : (
                            <ChevronDown className="inline h-4 w-4" />
                          )}
                        </td>
                      </tr>

                      {open ? (
                        <tr className="bg-[#0B1220]/90">
                          <td colSpan={10} className="px-5 py-4">
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                              <div className="lg:col-span-7 space-y-2">
                                <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#35BFFF]">
                                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  <span>Event Intelligence (AI Context)</span>
                                </p>
                                <p className="text-xs leading-relaxed text-[#CBD7E6]">
                                  {ev.aiExplanation || ev.notes || 'No additional intelligence summary stored for this event.'}
                                </p>
                                {ev.notes && ev.aiExplanation ? (
                                  <p className="text-[11px] text-[#91A2B9]">
                                    Release context: {ev.notes}
                                  </p>
                                ) : null}
                              </div>
                              <div className="lg:col-span-5 space-y-2 text-xs">
                                {ev.affectedSectors?.length ? (
                                  <p className="text-[#91A2B9]">
                                    <span className="text-[#CBD7E6] font-medium">Affected sectors:</span>{' '}
                                    {ev.affectedSectors.join(', ')}
                                  </p>
                                ) : null}
                                {ev.relatedSymbols?.length ? (
                                  <div className="flex flex-wrap items-center gap-2 text-[#91A2B9]">
                                    <span className="text-[#CBD7E6] font-medium">Related charts:</span>
                                    {ev.relatedSymbols.map((sym) =>
                                      onOpenChart ? (
                                        <button
                                          key={sym}
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onOpenChart(sym);
                                          }}
                                          className="font-num text-[#35BFFF] hover:underline cursor-pointer"
                                        >
                                          {sym}
                                        </button>
                                      ) : (
                                        <span key={sym} className="font-num text-[#CBD7E6]">
                                          {sym}
                                        </span>
                                      )
                                    )}
                                  </div>
                                ) : null}
                                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#91A2B9]">
                                  {ev.sourceUrl ? (
                                    <a
                                      href={ev.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 text-[#35BFFF] hover:underline"
                                    >
                                      <span>{ev.sourceName || 'Verified source'}</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  ) : (
                                    <span>Source: {ev.sourceName || 'Official release schedule'}</span>
                                  )}
                                  <span className="font-num">
                                    Updated {formatTimestamp(ev.updatedAt)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {citations.length > 0 ? (
            <div className="px-5 pb-4">
              <CitationsStrip citations={citations} />
            </div>
          ) : null}
        </Panel>
      )}
    </div>
  );
}

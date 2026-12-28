import { useEffect, useState } from 'react';
import { Bell, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { AlertRuleItem, NotificationItem } from '../shared/types.ts';
import { EmptyState, ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

export function AlertsView() {
  const [alerts, setAlerts] = useState<AlertRuleItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [symbol, setSymbol] = useState('');
  const [conditionType, setConditionType] = useState('price_above');
  const [thresholdValue, setThresholdValue] = useState('');
  const [notes, setNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [aRes, nRes] = await Promise.all([
        authFetch('/api/alerts'),
        authFetch('/api/notifications'),
      ]);
      const [aJson, nJson] = await Promise.all([aRes.json(), nRes.json()]);
      if (!aRes.ok) throw new Error(aJson.error || 'Could not load alerts.');
      setAlerts(aJson.alerts || []);
      setNotifications(nJson.notifications || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alerts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/alerts', {
        method: 'POST',
        body: JSON.stringify({
          symbol: symbol.trim().toUpperCase(),
          conditionType,
          thresholdValue: thresholdValue.trim(),
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create alert.');
      setSymbol('');
      setThresholdValue('');
      setNotes('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create alert.');
    }
  };

  const toggleRule = async (rule: AlertRuleItem) => {
    await authFetch(`/api/alerts/${rule.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !rule.isActive }),
    });
    await loadAll();
  };

  const deleteRule = async (id: number) => {
    await authFetch(`/api/alerts/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Alert Rules & Notifications"
        subtitle="Configure persistent monitoring rules. Notifications are only recorded from genuine matching events—never fabricated triggers."
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <Panel className="p-6">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <input
            required
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="Symbol (NIFTY50, TCS)"
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
          />
          <select
            value={conditionType}
            onChange={(e) => setConditionType(e.target.value)}
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-3"
          >
            <option value="price_above">Price Above</option>
            <option value="price_below">Price Below</option>
            <option value="news_event">Company / Regulatory News</option>
            <option value="portfolio_concentration">Concentration HHI Threshold</option>
            <option value="goal_milestone">Goal Milestone</option>
          </select>
          <input
            required
            value={thresholdValue}
            onChange={(e) => setThresholdValue(e.target.value)}
            placeholder="Threshold value"
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Note (optional)"
            className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-3"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer sm:col-span-2"
          >
            Save Rule
          </button>
        </form>
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Panel className="p-6 lg:col-span-7">
          <h2 className="font-display text-base font-semibold text-[#EDF4FF]">Saved alert rules</h2>
          {loading ? (
            <div className="mt-4 h-28 animate-pulse rounded bg-[#162338]" />
          ) : alerts.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No alert rules configured"
                description="Create price, concentration, or regulatory alert rules above."
              />
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#26364C]/60">
              {alerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="font-num text-sm font-medium text-[#EDF4FF]">
                      {a.symbol} · {a.conditionType.replace(/_/g, ' ')} · {a.thresholdValue}
                    </p>
                    <p className="mt-0.5 text-xs text-[#91A2B9]">
                      {a.isActive ? 'Enabled' : 'Paused'}
                      {a.notes ? ` · ${a.notes}` : ''} · {formatTimestamp(a.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleRule(a)}
                      className="rounded-lg border border-[#26364C] px-3 py-1 text-xs text-[#CBD7E6] hover:bg-[#162338] cursor-pointer"
                    >
                      {a.isActive ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRule(a.id)}
                      aria-label="Delete rule"
                      className="p-1.5 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#EDF4FF]">Notifications</h2>
            {notifications.length > 0 ? (
              <button
                type="button"
                onClick={async () => {
                  await authFetch('/api/notifications/read-all', { method: 'POST' });
                  await loadAll();
                }}
                className="text-xs text-[#35BFFF] hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            ) : null}
          </div>
          {notifications.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center py-8 text-center">
              <Bell className="h-5 w-5 text-[#91A2B9]" aria-hidden="true" />
              <p className="mt-2 text-xs text-[#91A2B9]">
                No triggered notifications yet. Alerts trigger only on verified matching events.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#26364C]/60">
              {notifications.map((n) => (
                <div key={n.id} className="py-3">
                  <p className="text-sm font-medium text-[#EDF4FF]">{n.title}</p>
                  <p className="mt-1 text-xs text-[#91A2B9]">{n.body}</p>
                  <p className="mt-1 text-[11px] text-[#91A2B9]">{formatTimestamp(n.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

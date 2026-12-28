import { useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import type { AppMode, ExperienceLevel, SyncRunItem, UserProfile } from '../shared/types.ts';
import { ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

interface DataSourceStatus {
  name: string;
  status: string;
  freshness: string | null;
  mode: string;
}

interface SyncProviderItem {
  name: string;
  status: string;
  capabilities: string;
}

export function SettingsView({
  user,
  onUpdateProfile,
  onSignOut,
}: {
  user: UserProfile;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onSignOut: () => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [appMode, setAppMode] = useState<AppMode>(user.appMode);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(user.experienceLevel);
  const [preferredCurrency, setPreferredCurrency] = useState(user.preferredCurrency);
  const [primaryMarket, setPrimaryMarket] = useState(user.primaryMarket);
  const [aiMemoryConsent, setAiMemoryConsent] = useState(user.aiMemoryConsent);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<DataSourceStatus[]>([]);
  const [providers, setProviders] = useState<SyncProviderItem[]>([]);
  const [recentRuns, setRecentRuns] = useState<SyncRunItem[]>([]);
  const [autoNewsMins, setAutoNewsMins] = useState<number>(0);

  const loadHealth = () => {
    authFetch('/api/data-health')
      .then((r) => r.json())
      .then((j) => setSources(j.sources || []))
      .catch(() => setSources([]));
    authFetch('/api/sync/health')
      .then((r) => r.json())
      .then((j) => {
        setProviders(j.providers || []);
        setRecentRuns(j.recentRuns || []);
        setAutoNewsMins(Number(j.autoNewsRefreshMinutes ?? 0));
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadHealth();
  }, []);

  const updateAutoNews = async (mins: number) => {
    try {
      const res = await authFetch('/api/sync/config', {
        method: 'POST',
        body: JSON.stringify({ autoNewsRefreshMinutes: mins }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update schedule.');
      setAutoNewsMins(Number(json.autoNewsRefreshMinutes ?? mins));
      setSavedMsg(
        mins === 0
          ? 'Automatic news sync paused.'
          : `Automatic news sync scheduled every ${mins} minutes.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update schedule.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await onUpdateProfile({
        displayName: displayName.trim() || user.displayName,
        appMode,
        experienceLevel,
        preferredCurrency,
        primaryMarket,
        aiMemoryConsent,
      });
      setSavedMsg('Preferences saved to your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings & Data Source Status"
        subtitle="Manage account preferences, privacy consent, and inspect the honest status of configured data integrations."
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {savedMsg ? (
        <p className="rounded-lg border border-[#20C997]/35 bg-[#20C997]/10 px-4 py-2.5 text-xs text-[#A3EBD6]">
          {savedMsg}
        </p>
      ) : null}

      <Panel className="p-6">
        <h2 className="font-display text-base font-semibold text-[#EDF4FF]">Profile &amp; Preferences</h2>
        <p className="mt-0.5 text-xs text-[#91A2B9]">Signed in as {user.email}</p>

        <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs text-[#CBD7E6]">Display name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#CBD7E6]">Workspace mode</span>
            <select
              value={appMode}
              onChange={(e) => setAppMode(e.target.value as AppMode)}
              className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              <option value="learn">Learn Mode</option>
              <option value="pro">Pro Mode</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-[#CBD7E6]">Experience level</span>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-[#CBD7E6]">Preferred currency</span>
            <select
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-[#CBD7E6]">Primary market</span>
            <select
              value={primaryMarket}
              onChange={(e) => setPrimaryMarket(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              <option value="IN">India (NSE/BSE)</option>
              <option value="US">United States</option>
              <option value="GLOBAL">Global</option>
            </select>
          </label>

          <label className="flex items-start gap-3 rounded-lg border border-[#26364C] bg-[#0B1220] p-3.5 sm:col-span-2 cursor-pointer">
            <input
              type="checkbox"
              checked={aiMemoryConsent}
              onChange={(e) => setAiMemoryConsent(e.target.checked)}
              className="mt-1 accent-[#35BFFF]"
            />
            <span>
              <span className="block text-sm font-medium text-[#EDF4FF]">
                Allow workspace context in AI answers
              </span>
              <span className="block text-xs text-[#91A2B9]">
                When enabled, the assistant can reference your experience level, recorded portfolio allocations, or selected document privately inside your own session.
              </span>
            </span>
          </label>

          <div className="flex items-center justify-between gap-4 sm:col-span-2 pt-2">
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg border border-[#26364C] px-4 py-2 text-xs font-medium text-[#FF5968] hover:bg-[#FF5968]/10 cursor-pointer"
            >
              Sign out
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#35BFFF] px-5 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </Panel>

      <Panel className="p-6">
        <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
          Data Source Coverage &amp; Freshness
        </h2>
        <p className="mt-0.5 text-xs text-[#91A2B9]">
          Honest disclosure of how each intelligence dataset is sourced in this environment.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#26364C] text-[#91A2B9]">
                <th className="py-2 pr-4 font-medium">Dataset</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Last Refreshed</th>
                <th className="py-2 font-medium">Sourcing Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/50">
              {sources.map((s) => (
                <tr key={s.name}>
                  <td className="py-3 pr-4 font-medium text-[#EDF4FF]">{s.name}</td>
                  <td
                    className={`py-3 pr-4 ${
                      s.status.includes('Unavailable') ? 'text-[#FF5968]' : 'text-[#20C997]'
                    }`}
                  >
                    {s.status}
                  </td>
                  <td className="py-3 pr-4 font-num text-[#91A2B9]">
                    {s.freshness ? formatTimestamp(s.freshness) : 'Not synced yet'}
                  </td>
                  <td className="py-3 text-[#91A2B9]">{s.mode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
              Central Sync Engine &amp; Provider Health
            </h2>
            <p className="mt-0.5 text-xs text-[#91A2B9]">
              Adapter status, mutex-locked background refresh interval, and recent PostgreSQL sync audit logs.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#91A2B9]">
            <span>Scheduled News Sync:</span>
            <select
              value={autoNewsMins}
              onChange={(e) => updateAutoNews(Number(e.target.value))}
              className="bg-transparent font-medium text-[#EDF4FF] outline-none cursor-pointer"
            >
              <option value={0} className="bg-[#0B1220]">Off</option>
              <option value={15} className="bg-[#0B1220]">Every 15 min</option>
              <option value={30} className="bg-[#0B1220]">Every 30 min</option>
              <option value={60} className="bg-[#0B1220]">Every 60 min</option>
            </select>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#26364C] text-[#91A2B9]">
                <th className="py-2 pr-4 font-medium">Provider / Adapter</th>
                <th className="py-2 pr-4 font-medium">Availability</th>
                <th className="py-2 font-medium">Capabilities &amp; Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364C]/50">
              {providers.map((p) => (
                <tr key={p.name}>
                  <td className="py-2.5 pr-4 font-medium text-[#EDF4FF]">{p.name}</td>
                  <td
                    className={`py-2.5 pr-4 whitespace-nowrap ${
                      p.status.includes('Unavailable')
                        ? 'text-[#FF5968]'
                        : p.status.includes('Optional')
                          ? 'text-[#91A2B9]'
                          : 'text-[#20C997]'
                    }`}
                  >
                    {p.status}
                  </td>
                  <td className="py-2.5 text-[#91A2B9]">{p.capabilities}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {recentRuns.length > 0 ? (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#91A2B9] mb-2">
              Recent Synchronization Runs
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#26364C] text-[#91A2B9]">
                    <th className="py-2 pr-4 font-medium">Job</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 text-right font-medium">Processed</th>
                    <th className="py-2 pr-4 text-right font-medium">Inserted</th>
                    <th className="py-2 pr-4 text-right font-medium">Skipped/Upd</th>
                    <th className="py-2 font-medium">Started</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26364C]/40">
                  {recentRuns.map((run) => (
                    <tr key={run.id}>
                      <td className="py-2 pr-4 font-medium text-[#EDF4FF]">{run.jobName}</td>
                      <td
                        className={`py-2 pr-4 capitalize ${
                          run.status === 'ok'
                            ? 'text-[#20C997]'
                            : run.status === 'error'
                              ? 'text-[#FF5968]'
                              : 'text-[#FFB84D]'
                        }`}
                      >
                        {run.status}
                      </td>
                      <td className="py-2 pr-4 text-right font-num text-[#CBD7E6]">
                        {run.recordsProcessed}
                      </td>
                      <td className="py-2 pr-4 text-right font-num text-[#CBD7E6]">
                        {run.recordsInserted}
                      </td>
                      <td className="py-2 pr-4 text-right font-num text-[#91A2B9]">
                        {run.duplicatesSkipped}
                      </td>
                      <td className="py-2 font-num text-[#91A2B9]">
                        {formatTimestamp(run.startedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#6C809B]">
            No sync runs recorded yet. Trigger a quote, news, or calendar sync to inspect audit history here.
          </p>
        )}
      </Panel>
    </div>
  );
}

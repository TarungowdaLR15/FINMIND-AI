import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { WatchlistGroup } from '../shared/types.ts';
import { EmptyState, ErrorBanner, formatShortDate, Panel, SectionHeader } from './UiPrimitives.tsx';

export function WatchlistsView({
  onOpenChart,
}: {
  onOpenChart?: (symbol: string) => void;
}) {
  const [lists, setLists] = useState<WatchlistGroup[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newListName, setNewListName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [exchange, setExchange] = useState('NSE');
  const [sector, setSector] = useState('IT');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/watchlists');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load watchlists.');
      const next: WatchlistGroup[] = json.watchlists || [];
      setLists(next);
      if (next.length > 0 && (!selectedId || !next.some((w) => w.id === selectedId))) {
        setSelectedId(next[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load watchlists.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    setError(null);
    try {
      const res = await authFetch('/api/watchlists', {
        method: 'POST',
        body: JSON.stringify({ name: newListName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create watchlist.');
      setNewListName('');
      setSelectedId(json.watchlist.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create watchlist.');
    }
  };

  const handleDeleteList = async (id: number) => {
    try {
      await authFetch(`/api/watchlists/${id}`, { method: 'DELETE' });
      if (selectedId === id) setSelectedId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete watchlist.');
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !symbol.trim() || !name.trim()) return;
    setError(null);
    try {
      const res = await authFetch(`/api/watchlists/${selectedId}/items`, {
        method: 'POST',
        body: JSON.stringify({
          symbol: symbol.trim().toUpperCase(),
          name: name.trim(),
          exchange,
          sector,
          currency: exchange === 'NSE' || exchange === 'BSE' ? 'INR' : 'USD',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not add symbol.');
      setSymbol('');
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add symbol.');
    }
  };

  const handleRemoveItem = async (watchlistId: number, itemId: number) => {
    try {
      await authFetch(`/api/watchlists/${watchlistId}/items/${itemId}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove symbol.');
    }
  };

  const active = lists.find((w) => w.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Watchlists"
        subtitle="Track Indian and global equities, ETFs, and indices persistently in PostgreSQL."
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar of watchlists */}
        <Panel className="p-5 lg:col-span-4 space-y-4">
          <form onSubmit={handleCreateList} className="flex gap-2">
            <input
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="New watchlist name..."
              className="flex-1 rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#35BFFF] px-3 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create</span>
            </button>
          </form>

          {loading ? (
            <div className="h-24 animate-pulse rounded bg-[#162338]" />
          ) : lists.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#91A2B9]">
              Create your first watchlist above to start tracking instruments.
            </p>
          ) : (
            <div className="space-y-1.5">
              {lists.map((wl) => (
                <div
                  key={wl.id}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 transition-colors ${
                    wl.id === selectedId
                      ? 'bg-[#162338] text-[#EDF4FF]'
                      : 'text-[#91A2B9] hover:bg-[#162338]/50 hover:text-[#EDF4FF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(wl.id)}
                    className="flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-medium">{wl.name}</p>
                    <p className="text-xs text-[#91A2B9]">{wl.items.length} tracked</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteList(wl.id)}
                    aria-label={`Delete ${wl.name}`}
                    className="p-1.5 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Active Watchlist */}
        <Panel className="p-6 lg:col-span-8">
          {!active ? (
            <EmptyState
              title="No watchlist selected"
              description="Create a watchlist on the left to add NSE, BSE, NASDAQ, or NYSE instruments."
            />
          ) : (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#EDF4FF]">{active.name}</h2>
                <p className="text-xs text-[#91A2B9]">
                  Created {formatShortDate(active.createdAt)} · {active.items.length} instruments
                </p>
              </div>

              <form onSubmit={handleAddItem} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <input
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="Symbol (e.g. TCS)"
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF] sm:col-span-2"
                />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Instrument name"
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF] sm:col-span-4"
                />
                <select
                  value={exchange}
                  onChange={(e) => setExchange(e.target.value)}
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
                >
                  <option value="NSE">NSE</option>
                  <option value="BSE">BSE</option>
                  <option value="NASDAQ">NASDAQ</option>
                  <option value="NYSE">NYSE</option>
                </select>
                <input
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="Sector"
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF] sm:col-span-2"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#35BFFF] px-3 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer sm:col-span-2"
                >
                  Add
                </button>
              </form>

              {active.items.length === 0 ? (
                <EmptyState
                  title="Watchlist is empty"
                  description="Add symbols above to persist your research universe. Refreshing the page preserves all items."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#26364C] text-xs text-[#91A2B9]">
                        <th className="py-2 pr-4 font-medium">Symbol</th>
                        <th className="py-2 pr-4 font-medium">Instrument</th>
                        <th className="py-2 pr-4 font-medium">Exchange</th>
                        <th className="py-2 pr-4 font-medium">Sector</th>
                        <th className="py-2 pr-4 font-medium">Added</th>
                        <th className="py-2 text-right font-medium">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#26364C]/50">
                      {active.items.map((item) => (
                        <tr key={item.id} className="hover:bg-[#162338]/50">
                          <td className="py-3 pr-4 font-num font-medium text-[#35BFFF]">
                            {onOpenChart ? (
                              <button
                                type="button"
                                onClick={() => onOpenChart(item.symbol)}
                                className="hover:underline cursor-pointer"
                              >
                                {item.symbol}
                              </button>
                            ) : (
                              item.symbol
                            )}
                          </td>
                          <td className="py-3 pr-4 text-[#EDF4FF]">{item.name}</td>
                          <td className="py-3 pr-4 text-xs text-[#91A2B9]">
                            {item.exchange} · {item.currency}
                          </td>
                          <td className="py-3 pr-4 text-xs text-[#91A2B9]">{item.sector}</td>
                          <td className="py-3 pr-4 text-xs text-[#91A2B9]">
                            {formatShortDate(item.addedAt)}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(active.id, item.id)}
                              aria-label={`Remove ${item.symbol}`}
                              className="p-1.5 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

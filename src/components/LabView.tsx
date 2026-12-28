import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency } from '../shared/financeMath.ts';
import type { JournalEntryItem, VirtualAccountSummary } from '../shared/types.ts';
import { EmptyState, ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

export function LabView({
  initialTab = 'paper',
  currency = 'INR',
}: {
  initialTab?: 'paper' | 'journal';
  currency?: string;
}) {
  const [tab, setTab] = useState<'paper' | 'journal'>(initialTab);
  const [accounts, setAccounts] = useState<VirtualAccountSummary[]>([]);
  const [selectedAccId, setSelectedAccId] = useState<number | null>(null);
  const [journal, setJournal] = useState<JournalEntryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Virtual account form
  const [accName, setAccName] = useState('');
  const [accCapital, setAccCapital] = useState('1000000');

  // Simulated order form
  const [symbol, setSymbol] = useState('');
  const [assetName, setAssetName] = useState('');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [qty, setQty] = useState('');
  const [fillPrice, setFillPrice] = useState('');
  const [fees, setFees] = useState('0');

  // Journal form
  const [jTitle, setJTitle] = useState('');
  const [jSymbol, setJSymbol] = useState('');
  const [jThesis, setJThesis] = useState('');
  const [jRisks, setJRisks] = useState('');
  const [jLessons, setJLessons] = useState('');
  const [jSentiment, setJSentiment] = useState<'bullish' | 'neutral' | 'bearish'>('neutral');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, jRes] = await Promise.all([
        authFetch('/api/lab/accounts'),
        authFetch('/api/journal'),
      ]);
      const [aJson, jJson] = await Promise.all([aRes.json(), jRes.json()]);
      if (!aRes.ok) throw new Error(aJson.error || 'Could not load lab data.');
      const nextA: VirtualAccountSummary[] = aJson.accounts || [];
      setAccounts(nextA);
      if (nextA.length > 0 && (!selectedAccId || !nextA.some((a) => a.id === selectedAccId))) {
        setSelectedAccId(nextA[0].id);
      }
      setJournal(jJson.entries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load lab workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    setError(null);
    try {
      const res = await authFetch('/api/lab/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: accName.trim(),
          startingCapital: Number(accCapital),
          currency: currency === 'USD' ? 'USD' : 'INR',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create virtual account.');
      setAccName('');
      setSelectedAccId(json.account.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create virtual account.');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccId) return;
    setError(null);
    try {
      const res = await authFetch(`/api/lab/accounts/${selectedAccId}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          symbol: symbol.trim().toUpperCase(),
          assetName: assetName.trim(),
          side,
          quantity: Number(qty),
          fillPrice: Number(fillPrice),
          fees: Number(fees || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Simulated order rejected.');
      setSymbol('');
      setAssetName('');
      setQty('');
      setFillPrice('');
      setFees('0');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulated order rejected.');
    }
  };

  const handleAddJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/journal', {
        method: 'POST',
        body: JSON.stringify({
          symbol: jSymbol.trim().toUpperCase(),
          title: jTitle.trim(),
          thesis: jThesis.trim(),
          risks: jRisks.trim(),
          lessons: jLessons.trim(),
          sentiment: jSentiment,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save journal note.');
      setJTitle('');
      setJSymbol('');
      setJThesis('');
      setJRisks('');
      setJLessons('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save journal note.');
    }
  };

  const activeAcc = accounts.find((a) => a.id === selectedAccId) ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="FINMIND Lab — Practice & Journal"
        subtitle="All virtual accounts, balances, orders, and holdings below are strictly SIMULATED and completely isolated from your real wealth ledger."
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <div className="inline-flex items-center gap-1 rounded-lg border border-[#26364C] bg-[#101A2A] p-1">
        <button
          type="button"
          onClick={() => setTab('paper')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
            tab === 'paper' ? 'bg-[#162338] text-[#EDF4FF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
          }`}
        >
          Paper Trading (Simulated)
        </button>
        <button
          type="button"
          onClick={() => setTab('journal')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
            tab === 'journal' ? 'bg-[#162338] text-[#EDF4FF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
          }`}
        >
          Investment Journal
        </button>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-[#26364C] bg-[#101A2A]" />
      ) : tab === 'paper' ? (
        <div className="space-y-6">
          <Panel className="p-5">
            <p className="mb-3 text-xs font-medium text-[#FFB84D]">
              Simulated Practice Environment · No real money or brokerage orders
            </p>
            <form onSubmit={handleCreateAccount} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                required
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="Virtual account name (e.g. Momentum Practice)"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-6"
              />
              <input
                required
                type="number"
                value={accCapital}
                onChange={(e) => setAccCapital(e.target.value)}
                placeholder="Starting virtual capital"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-4"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create</span>
              </button>
            </form>

            {accounts.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {accounts.map((a) => (
                  <div
                    key={a.id}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                      a.id === selectedAccId
                        ? 'border-[#FFB84D] bg-[#FFB84D]/10 text-[#EDF4FF]'
                        : 'border-[#26364C] bg-[#0B1220] text-[#91A2B9]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedAccId(a.id)}
                      className="font-medium cursor-pointer"
                    >
                      {a.name} · Simulated
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/lab/accounts/${a.id}`, { method: 'DELETE' });
                        if (selectedAccId === a.id) setSelectedAccId(null);
                        await loadAll();
                      }}
                      aria-label={`Delete ${a.name}`}
                      className="hover:text-[#FF5968] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </Panel>

          {!activeAcc ? (
            <EmptyState
              title="No virtual accounts yet"
              description="Create a simulated paper trading account above to practice entries, position sizing, and fees risk-free."
            />
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Panel className="p-4">
                  <p className="text-xs text-[#91A2B9]">Simulated Starting Capital</p>
                  <p className="mt-1 font-num text-lg font-semibold text-[#EDF4FF]">
                    {formatCurrency(activeAcc.startingCapital, activeAcc.currency)}
                  </p>
                </Panel>
                <Panel className="p-4">
                  <p className="text-xs text-[#91A2B9]">Simulated Cash Available</p>
                  <p className="mt-1 font-num text-lg font-semibold text-[#35BFFF]">
                    {formatCurrency(activeAcc.cashBalance, activeAcc.currency)}
                  </p>
                </Panel>
                <Panel className="p-4">
                  <p className="text-xs text-[#91A2B9]">Simulated Cost Basis</p>
                  <p className="mt-1 font-num text-lg font-semibold text-[#EDF4FF]">
                    {formatCurrency(activeAcc.totalCostBasis, activeAcc.currency)}
                  </p>
                </Panel>
                <Panel className="p-4">
                  <p className="text-xs text-[#91A2B9]">Simulated Realized P&amp;L</p>
                  <p
                    className={`mt-1 font-num text-lg font-semibold ${
                      activeAcc.totalRealizedPnl > 0
                        ? 'text-[#20C997]'
                        : activeAcc.totalRealizedPnl < 0
                          ? 'text-[#FF5968]'
                          : 'text-[#EDF4FF]'
                    }`}
                  >
                    {formatCurrency(activeAcc.totalRealizedPnl, activeAcc.currency)}
                  </p>
                </Panel>
              </div>

              <Panel className="p-6">
                <h3 className="font-display text-base font-semibold text-[#EDF4FF]">
                  Place simulated order
                </h3>
                <p className="mt-0.5 text-xs text-[#91A2B9]">
                  Enter your observed execution price and brokerage/STT fee assumption. Virtual balance is validated atomically server-side.
                </p>
                <form onSubmit={handlePlaceOrder} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-6">
                  <input
                    required
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    placeholder="Symbol"
                    className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                  />
                  <input
                    required
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    placeholder="Asset name"
                    className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                  />
                  <select
                    value={side}
                    onChange={(e) => setSide(e.target.value as 'buy' | 'sell')}
                    className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                  >
                    <option value="buy">Simulated Buy</option>
                    <option value="sell">Simulated Sell</option>
                  </select>
                  <input
                    required
                    type="number"
                    step="any"
                    min="0.0001"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    placeholder="Quantity"
                    className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                  />
                  <input
                    required
                    type="number"
                    step="any"
                    min="0.01"
                    value={fillPrice}
                    onChange={(e) => setFillPrice(e.target.value)}
                    placeholder="Fill price"
                    className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#FFB84D] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#FFC973] cursor-pointer"
                  >
                    Submit Simulated
                  </button>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={fees}
                    onChange={(e) => setFees(e.target.value)}
                    placeholder="Simulated fees (0)"
                    className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
                  />
                </form>
              </Panel>

              {activeAcc.orders.length > 0 ? (
                <Panel className="p-6">
                  <h3 className="font-display text-base font-semibold text-[#EDF4FF]">
                    Simulated Order History
                  </h3>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#26364C] text-[#91A2B9]">
                          <th className="py-2 pr-4 font-medium">Time</th>
                          <th className="py-2 pr-4 font-medium">Side</th>
                          <th className="py-2 pr-4 font-medium">Symbol</th>
                          <th className="py-2 pr-4 text-right font-medium">Qty</th>
                          <th className="py-2 pr-4 text-right font-medium">Fill Price</th>
                          <th className="py-2 pr-4 text-right font-medium">Fees</th>
                          <th className="py-2 text-right font-medium">Origin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#26364C]/50">
                        {activeAcc.orders.map((o) => (
                          <tr key={o.id}>
                            <td className="py-2.5 pr-4 font-num text-[#91A2B9]">
                              {formatTimestamp(o.executedAt)}
                            </td>
                            <td
                              className={`py-2.5 pr-4 font-semibold uppercase ${
                                o.side === 'buy' ? 'text-[#20C997]' : 'text-[#FF5968]'
                              }`}
                            >
                              {o.side}
                            </td>
                            <td className="py-2.5 pr-4 font-num text-[#EDF4FF]">{o.symbol}</td>
                            <td className="py-2.5 pr-4 text-right font-num text-[#EDF4FF]">{o.quantity}</td>
                            <td className="py-2.5 pr-4 text-right font-num text-[#EDF4FF]">
                              {formatCurrency(o.fillPrice, activeAcc.currency)}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-num text-[#91A2B9]">
                              {formatCurrency(o.fees, activeAcc.currency)}
                            </td>
                            <td className="py-2.5 text-right text-[#FFB84D]">Simulated</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <Panel className="p-6">
            <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
              New investment thesis note
            </h2>
            <form onSubmit={handleAddJournal} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  required
                  value={jTitle}
                  onChange={(e) => setJTitle(e.target.value)}
                  placeholder="Entry title"
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
                />
                <input
                  value={jSymbol}
                  onChange={(e) => setJSymbol(e.target.value)}
                  placeholder="Symbol (optional)"
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                />
                <select
                  value={jSentiment}
                  onChange={(e) => setJSentiment(e.target.value as typeof jSentiment)}
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                >
                  <option value="bullish">Bullish</option>
                  <option value="neutral">Neutral</option>
                  <option value="bearish">Bearish</option>
                </select>
              </div>
              <textarea
                required
                rows={3}
                value={jThesis}
                onChange={(e) => setJThesis(e.target.value)}
                placeholder="Core investment thesis & supporting evidence..."
                className="w-full rounded-lg border border-[#26364C] bg-[#0B1220] p-3 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <textarea
                  rows={2}
                  value={jRisks}
                  onChange={(e) => setJRisks(e.target.value)}
                  placeholder="Key risks & disconfirming evidence..."
                  className="w-full rounded-lg border border-[#26364C] bg-[#0B1220] p-3 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                />
                <textarea
                  rows={2}
                  value={jLessons}
                  onChange={(e) => setJLessons(e.target.value)}
                  placeholder="Post-review lessons learned..."
                  className="w-full rounded-lg border border-[#26364C] bg-[#0B1220] p-3 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-lg bg-[#35BFFF] px-5 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer"
                >
                  Save Journal Entry
                </button>
              </div>
            </form>
          </Panel>

          {journal.length === 0 ? (
            <EmptyState
              title="Your investment journal is empty"
              description="Document why you buy, hold, or pass on an asset so you can audit your decision quality objectively over time."
            />
          ) : (
            <div className="space-y-4">
              {journal.map((j) => (
                <Panel key={j.id} className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#91A2B9]">
                        {j.symbol ? `${j.symbol} · ` : ''}
                        <span className="capitalize">{j.sentiment}</span> · {formatTimestamp(j.createdAt)}
                      </p>
                      <h3 className="mt-1 font-display text-base font-semibold text-[#EDF4FF]">
                        {j.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/journal/${j.id}`, { method: 'DELETE' });
                        await loadAll();
                      }}
                      aria-label="Delete entry"
                      className="p-1 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[#CBD7E6]">{j.thesis}</p>
                  {j.risks ? (
                    <p className="mt-2 text-xs text-[#91A2B9]">
                      <span className="font-semibold text-[#FFB84D]">Risks:</span> {j.risks}
                    </p>
                  ) : null}
                  {j.lessons ? (
                    <p className="mt-1 text-xs text-[#91A2B9]">
                      <span className="font-semibold text-[#20C997]">Lessons:</span> {j.lessons}
                    </p>
                  ) : null}
                </Panel>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

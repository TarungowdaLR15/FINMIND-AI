import { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency } from '../shared/financeMath.ts';
import type {
  AssetClass,
  BudgetEntryItem,
  GoalItem,
  PortfolioSummary,
} from '../shared/types.ts';
import { EmptyState, ErrorBanner, formatShortDate, Panel, SectionHeader } from './UiPrimitives.tsx';

const COLORS = ['#35BFFF', '#648BFF', '#20C997', '#FFB84D', '#FF5968', '#91A2B9'];

export function WealthView({
  currency = 'INR',
  initialTab = 'portfolios',
}: {
  currency?: string;
  initialTab?: 'portfolios' | 'goals' | 'budget';
}) {
  const [tab, setTab] = useState<'portfolios' | 'goals' | 'budget'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [portfolios, setPortfolios] = useState<PortfolioSummary[]>([]);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState<number | null>(null);
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [budgetEntries, setBudgetEntries] = useState<BudgetEntryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Portfolio creation
  const [newPortfolioName, setNewPortfolioName] = useState('');
  const [newPortfolioDesc, setNewPortfolioDesc] = useState('');

  // Transaction creation
  const [txSymbol, setTxSymbol] = useState('');
  const [txName, setTxName] = useState('');
  const [txClass, setTxClass] = useState<AssetClass>('equity');
  const [txSector, setTxSector] = useState('IT');
  const [txType, setTxType] = useState<'buy' | 'sell'>('buy');
  const [txQty, setTxQty] = useState('');
  const [txPrice, setTxPrice] = useState('');
  const [txFees, setTxFees] = useState('0');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Goal creation
  const [goalTitle, setGoalTitle] = useState('');
  const [goalCategory, setGoalCategory] = useState('wealth');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalMonthly, setGoalMonthly] = useState('0');
  const [goalDate, setGoalDate] = useState('2035-01-01');

  // Budget creation
  const [bTitle, setBTitle] = useState('');
  const [bType, setBType] = useState<'income' | 'expense' | 'liability'>('expense');
  const [bCategory, setBCategory] = useState('Living');
  const [bAmount, setBAmount] = useState('');
  const [bDate, setBDate] = useState(() => new Date().toISOString().slice(0, 10));

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, gRes, bRes] = await Promise.all([
        authFetch('/api/portfolios'),
        authFetch('/api/goals'),
        authFetch('/api/budget'),
      ]);
      const [pJson, gJson, bJson] = await Promise.all([pRes.json(), gRes.json(), bRes.json()]);
      if (!pRes.ok) throw new Error(pJson.error || 'Could not load wealth records.');
      const nextP: PortfolioSummary[] = pJson.portfolios || [];
      setPortfolios(nextP);
      if (nextP.length > 0 && (!selectedPortfolioId || !nextP.some((p) => p.id === selectedPortfolioId))) {
        setSelectedPortfolioId(nextP[0].id);
      }
      setGoals(gJson.goals || []);
      setBudgetEntries(bJson.entries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wealth records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreatePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPortfolioName.trim()) return;
    setError(null);
    try {
      const res = await authFetch('/api/portfolios', {
        method: 'POST',
        body: JSON.stringify({
          name: newPortfolioName.trim(),
          description: newPortfolioDesc.trim(),
          currency,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create portfolio.');
      setNewPortfolioName('');
      setNewPortfolioDesc('');
      setSelectedPortfolioId(json.portfolio.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create portfolio.');
    }
  };

  const handleDeletePortfolio = async (id: number) => {
    try {
      await authFetch(`/api/portfolios/${id}`, { method: 'DELETE' });
      if (selectedPortfolioId === id) setSelectedPortfolioId(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete portfolio.');
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPortfolioId) return;
    setError(null);
    try {
      const res = await authFetch(`/api/portfolios/${selectedPortfolioId}/transactions`, {
        method: 'POST',
        body: JSON.stringify({
          symbol: txSymbol.trim().toUpperCase(),
          assetName: txName.trim(),
          assetClass: txClass,
          sector: txSector.trim() || 'General',
          txType,
          quantity: Number(txQty),
          price: Number(txPrice),
          fees: Number(txFees || 0),
          executedAt: txDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not record transaction.');
      setTxSymbol('');
      setTxName('');
      setTxQty('');
      setTxPrice('');
      setTxFees('0');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record transaction.');
    }
  };

  const handleDeleteTx = async (portfolioId: number, txId: number) => {
    try {
      await authFetch(`/api/portfolios/${portfolioId}/transactions/${txId}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete transaction.');
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          title: goalTitle.trim(),
          category: goalCategory,
          targetAmount: Number(goalTarget),
          currentAmount: Number(goalCurrent || 0),
          monthlyContribution: Number(goalMonthly || 0),
          expectedReturnPct: 10,
          targetDate: goalDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not add goal.');
      setGoalTitle('');
      setGoalTarget('');
      setGoalCurrent('0');
      setGoalMonthly('0');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add goal.');
    }
  };

  const handleDeleteGoal = async (id: number) => {
    await authFetch(`/api/goals/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/budget', {
        method: 'POST',
        body: JSON.stringify({
          title: bTitle.trim(),
          entryType: bType,
          category: bCategory.trim() || 'General',
          amount: Number(bAmount),
          entryDate: bDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not add entry.');
      setBTitle('');
      setBAmount('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add entry.');
    }
  };

  const handleDeleteBudget = async (id: number) => {
    await authFetch(`/api/budget/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const active = portfolios.find((p) => p.id === selectedPortfolioId) ?? null;

  const totalIncome = budgetEntries
    .filter((b) => b.entryType === 'income')
    .reduce((s, b) => s + Number(b.amount), 0);
  const totalExpenses = budgetEntries
    .filter((b) => b.entryType === 'expense')
    .reduce((s, b) => s + Number(b.amount), 0);
  const totalLiabilities = budgetEntries
    .filter((b) => b.entryType === 'liability')
    .reduce((s, b) => s + Number(b.amount), 0);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Personal Wealth & Portfolio Ledger"
        subtitle="Real user-entered investment records stored separately from simulated paper trading. Weighted-average cost basis, realized P&L, and HHI concentration are computed deterministically."
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <div className="inline-flex items-center gap-1 rounded-lg border border-[#26364C] bg-[#101A2A] p-1">
        {(
          [
            ['portfolios', 'Portfolios & Holdings'],
            ['goals', 'Financial Goals'],
            ['budget', 'Cash Flow & Liabilities'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === id ? 'bg-[#162338] text-[#EDF4FF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-[#26364C] bg-[#101A2A]" />
      ) : tab === 'portfolios' ? (
        <div className="space-y-6">
          {/* Create Portfolio Bar */}
          <Panel className="p-5">
            <form onSubmit={handleCreatePortfolio} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                value={newPortfolioName}
                onChange={(e) => setNewPortfolioName(e.target.value)}
                placeholder="Portfolio name (e.g. Core Long-Term India)"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF] sm:col-span-5"
              />
              <input
                value={newPortfolioDesc}
                onChange={(e) => setNewPortfolioDesc(e.target.value)}
                placeholder="Description or mandate (optional)"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF] sm:col-span-5"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer sm:col-span-2 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create</span>
              </button>
            </form>

            {portfolios.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {portfolios.map((p) => (
                  <div
                    key={p.id}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                      p.id === selectedPortfolioId
                        ? 'border-[#35BFFF] bg-[#35BFFF]/15 text-[#EDF4FF]'
                        : 'border-[#26364C] bg-[#0B1220] text-[#91A2B9]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPortfolioId(p.id)}
                      className="font-medium cursor-pointer"
                    >
                      {p.name} ({p.currency})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePortfolio(p.id)}
                      aria-label={`Delete ${p.name}`}
                      className="hover:text-[#FF5968] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </Panel>

          {!active ? (
            <EmptyState
              title="No real portfolios created yet"
              description="Create your first portfolio above to log buy/sell transactions. We never pre-populate fake holdings."
            />
          ) : (
            <>
              {/* Metrics + Allocation */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <Panel className="p-6 lg:col-span-7 space-y-5">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 border-b border-[#26364C]/70 pb-5">
                    <div>
                      <p className="text-xs text-[#91A2B9]">Total Cost Basis</p>
                      <p className="mt-1 font-num text-lg font-semibold text-[#EDF4FF]">
                        {formatCurrency(active.totalInvested, active.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#91A2B9]">Realized P&amp;L</p>
                      <p
                        className={`mt-1 font-num text-lg font-semibold ${
                          active.totalRealizedPnl > 0
                            ? 'text-[#20C997]'
                            : active.totalRealizedPnl < 0
                              ? 'text-[#FF5968]'
                              : 'text-[#EDF4FF]'
                        }`}
                      >
                        {formatCurrency(active.totalRealizedPnl, active.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#91A2B9]">Fees Recorded</p>
                      <p className="mt-1 font-num text-lg font-semibold text-[#EDF4FF]">
                        {formatCurrency(active.totalFees, active.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#91A2B9]">Concentration (HHI)</p>
                      <p className="mt-1 font-num text-lg font-semibold text-[#35BFFF]">
                        {active.holdingsCount > 0 ? active.concentrationHhi : '—'}
                      </p>
                      <p className="text-[11px] text-[#91A2B9]">
                        {active.holdingsCount === 0
                          ? 'No positions'
                          : active.concentrationHhi <= 1500
                            ? 'Diversified'
                            : active.concentrationHhi <= 2500
                              ? 'Moderate'
                              : 'Concentrated'}
                      </p>
                    </div>
                  </div>

                  {/* Record Transaction Form */}
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
                      Record real transaction
                    </h3>
                    <form onSubmit={handleAddTx} className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <input
                        required
                        value={txSymbol}
                        onChange={(e) => setTxSymbol(e.target.value)}
                        placeholder="Symbol (TCS)"
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
                      />
                      <input
                        required
                        value={txName}
                        onChange={(e) => setTxName(e.target.value)}
                        placeholder="Asset name"
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
                      />
                      <select
                        value={txClass}
                        onChange={(e) => setTxClass(e.target.value as AssetClass)}
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                      >
                        <option value="equity">Equity</option>
                        <option value="mutual_fund">Mutual Fund</option>
                        <option value="etf">ETF</option>
                        <option value="bond">Bond</option>
                        <option value="gold">Gold</option>
                        <option value="cash">Cash</option>
                      </select>
                      <input
                        value={txSector}
                        onChange={(e) => setTxSector(e.target.value)}
                        placeholder="Sector (Banking)"
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
                      />
                      <select
                        value={txType}
                        onChange={(e) => setTxType(e.target.value as 'buy' | 'sell')}
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                      >
                        <option value="buy">Buy</option>
                        <option value="sell">Sell</option>
                      </select>
                      <input
                        required
                        type="number"
                        step="any"
                        min="0.0001"
                        value={txQty}
                        onChange={(e) => setTxQty(e.target.value)}
                        placeholder="Quantity"
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
                      />
                      <input
                        required
                        type="number"
                        step="any"
                        min="0"
                        value={txPrice}
                        onChange={(e) => setTxPrice(e.target.value)}
                        placeholder="Price per unit"
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={txFees}
                        onChange={(e) => setTxFees(e.target.value)}
                        placeholder="Fees"
                        className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
                      />
                      <input
                        required
                        type="date"
                        value={txDate}
                        onChange={(e) => setTxDate(e.target.value)}
                        className="col-span-2 rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                      />
                      <button
                        type="submit"
                        className="col-span-2 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer"
                      >
                        Add Transaction
                      </button>
                    </form>
                  </div>
                </Panel>

                {/* Sector Allocation Donut */}
                <Panel className="p-6 lg:col-span-5">
                  <h3 className="font-display text-sm font-semibold text-[#EDF4FF]">
                    Sector Allocation (by Cost Basis)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#91A2B9]">
                    HHI = Σ(weight %)² · Formula ranges from 0 (diversified) to 10,000 (single holding).
                  </p>
                  {active.sectorAllocation.length === 0 ? (
                    <div className="flex h-52 items-center justify-center text-xs text-[#91A2B9]">
                      Add a buy transaction to view allocation.
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-col items-center gap-4">
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={active.sectorAllocation}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={48}
                              outerRadius={72}
                              paddingAngle={2}
                            >
                              {active.sectorAllocation.map((_, i) => (
                                <Cell key={i} fill={COLORS[i % COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#101A2A',
                                border: '1px solid #26364C',
                                borderRadius: '8px',
                                color: '#EDF4FF',
                                fontSize: '12px',
                              }}
                              formatter={(val: unknown) => formatCurrency(Number(val), active.currency)}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="w-full space-y-1.5">
                        {active.sectorAllocation.map((s, i) => (
                          <div key={s.name} className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-2 text-[#CBD7E6]">
                              <span
                                className="h-2.5 w-2.5 rounded-sm"
                                style={{ backgroundColor: COLORS[i % COLORS.length] }}
                              />
                              {s.name}
                            </span>
                            <span className="font-num text-[#EDF4FF]">{s.pct.toFixed(1)}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Panel>
              </div>

              {/* Holdings Table */}
              <Panel className="p-6">
                <h3 className="font-display text-base font-semibold text-[#EDF4FF]">Holdings</h3>
                {active.holdings.length === 0 ? (
                  <p className="mt-3 text-sm text-[#91A2B9]">
                    No active holdings in this portfolio yet.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#26364C] text-xs text-[#91A2B9]">
                          <th className="py-2 pr-4 font-medium">Instrument</th>
                          <th className="py-2 pr-4 font-medium">Class / Sector</th>
                          <th className="py-2 pr-4 text-right font-medium">Quantity</th>
                          <th className="py-2 pr-4 text-right font-medium">Avg Cost</th>
                          <th className="py-2 pr-4 text-right font-medium">Invested Cost</th>
                          <th className="py-2 pr-4 text-right font-medium">Weight</th>
                          <th className="py-2 text-right font-medium">Realized P&amp;L</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#26364C]/50">
                        {active.holdings.map((h) => (
                          <tr key={h.symbol}>
                            <td className="py-3 pr-4">
                              <p className="font-num font-medium text-[#35BFFF]">{h.symbol}</p>
                              <p className="text-xs text-[#91A2B9]">{h.assetName}</p>
                            </td>
                            <td className="py-3 pr-4 text-xs text-[#91A2B9]">
                              {h.assetClass.replace('_', ' ')} · {h.sector}
                            </td>
                            <td className="py-3 pr-4 text-right font-num text-[#EDF4FF]">
                              {h.quantity}
                            </td>
                            <td className="py-3 pr-4 text-right font-num text-[#EDF4FF]">
                              {formatCurrency(h.averageCost, h.currency)}
                            </td>
                            <td className="py-3 pr-4 text-right font-num text-[#EDF4FF]">
                              {formatCurrency(h.investedCost, h.currency)}
                            </td>
                            <td className="py-3 pr-4 text-right font-num text-[#CBD7E6]">
                              {h.allocationPct.toFixed(1)}%
                            </td>
                            <td
                              className={`py-3 text-right font-num ${
                                h.realizedPnl > 0
                                  ? 'text-[#20C997]'
                                  : h.realizedPnl < 0
                                    ? 'text-[#FF5968]'
                                    : 'text-[#91A2B9]'
                              }`}
                            >
                              {formatCurrency(h.realizedPnl, h.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>

              {/* Transaction History */}
              {active.transactions.length > 0 ? (
                <Panel className="p-6">
                  <h3 className="font-display text-base font-semibold text-[#EDF4FF]">
                    Transaction Ledger
                  </h3>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#26364C] text-[#91A2B9]">
                          <th className="py-2 pr-4 font-medium">Date</th>
                          <th className="py-2 pr-4 font-medium">Side</th>
                          <th className="py-2 pr-4 font-medium">Symbol</th>
                          <th className="py-2 pr-4 text-right font-medium">Qty</th>
                          <th className="py-2 pr-4 text-right font-medium">Price</th>
                          <th className="py-2 pr-4 text-right font-medium">Fees</th>
                          <th className="py-2 text-right font-medium">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#26364C]/50">
                        {active.transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-2.5 pr-4 font-num text-[#91A2B9]">
                              {formatShortDate(tx.executedAt)}
                            </td>
                            <td
                              className={`py-2.5 pr-4 font-semibold uppercase ${
                                tx.txType === 'buy' ? 'text-[#20C997]' : 'text-[#FF5968]'
                              }`}
                            >
                              {tx.txType}
                            </td>
                            <td className="py-2.5 pr-4 font-num text-[#EDF4FF]">{tx.symbol}</td>
                            <td className="py-2.5 pr-4 text-right font-num text-[#EDF4FF]">
                              {tx.quantity}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-num text-[#EDF4FF]">
                              {formatCurrency(tx.price, tx.currency)}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-num text-[#91A2B9]">
                              {formatCurrency(tx.fees, tx.currency)}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteTx(active.id, tx.id)}
                                aria-label="Remove transaction"
                                className="p-1 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              ) : null}
            </>
          )}
        </div>
      ) : tab === 'goals' ? (
        <div className="space-y-6">
          <Panel className="p-6">
            <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
              Add financial goal
            </h2>
            <form onSubmit={handleAddGoal} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-6">
              <input
                required
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Goal title (e.g. Emergency Fund)"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
              />
              <select
                value={goalCategory}
                onChange={(e) => setGoalCategory(e.target.value)}
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="emergency">Emergency Fund</option>
                <option value="retirement">Retirement</option>
                <option value="home">Home</option>
                <option value="education">Education</option>
                <option value="wealth">Wealth</option>
                <option value="debt">Debt Payoff</option>
              </select>
              <input
                required
                type="number"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder="Target amount"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
              <input
                type="number"
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(e.target.value)}
                placeholder="Current saved"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
              <input
                type="date"
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
              <input
                type="number"
                value={goalMonthly}
                onChange={(e) => setGoalMonthly(e.target.value)}
                placeholder="Monthly contribution"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer sm:col-span-2"
              >
                Save Goal
              </button>
            </form>
          </Panel>

          {goals.length === 0 ? (
            <EmptyState
              title="No financial goals set yet"
              description="Define emergency fund, retirement, home, or education targets to track progress persistently."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {goals.map((g) => {
                const target = Number(g.targetAmount);
                const cur = Number(g.currentAmount);
                const pct = target > 0 ? Math.min(100, Math.round((cur / target) * 100)) : 0;
                return (
                  <Panel key={g.id} className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#91A2B9]">
                          {g.category} · Target {g.targetDate}
                        </p>
                        <h3 className="mt-1 font-display text-base font-semibold text-[#EDF4FF]">
                          {g.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(g.id)}
                        aria-label={`Delete ${g.title}`}
                        className="p-1 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="mt-4 flex items-baseline justify-between font-num text-sm">
                      <span className="text-[#EDF4FF]">{formatCurrency(cur, currency)}</span>
                      <span className="text-[#91A2B9]">of {formatCurrency(target, currency)}</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#162338]">
                      <div
                        className="h-full rounded-full bg-[#35BFFF]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-[#91A2B9]">
                      {pct}% funded · Monthly contribution {formatCurrency(g.monthlyContribution, currency)}
                    </p>
                  </Panel>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Panel className="p-5">
              <p className="text-xs text-[#91A2B9]">Recorded Income</p>
              <p className="mt-1 font-num text-2xl font-semibold text-[#20C997]">
                {formatCurrency(totalIncome, currency)}
              </p>
            </Panel>
            <Panel className="p-5">
              <p className="text-xs text-[#91A2B9]">Recorded Expenses</p>
              <p className="mt-1 font-num text-2xl font-semibold text-[#FF5968]">
                {formatCurrency(totalExpenses, currency)}
              </p>
            </Panel>
            <Panel className="p-5">
              <p className="text-xs text-[#91A2B9]">Recorded Liabilities</p>
              <p className="mt-1 font-num text-2xl font-semibold text-[#FFB84D]">
                {formatCurrency(totalLiabilities, currency)}
              </p>
            </Panel>
          </div>

          <Panel className="p-6">
            <form onSubmit={handleAddBudget} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <input
                required
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="Description (e.g. Monthly Salary)"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
              />
              <select
                value={bType}
                onChange={(e) => setBType(e.target.value as typeof bType)}
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                <option value="income">Income</option>
                <option value="expense">Expense</option>
                <option value="liability">Liability</option>
              </select>
              <input
                value={bCategory}
                onChange={(e) => setBCategory(e.target.value)}
                placeholder="Category"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
              <input
                required
                type="number"
                value={bAmount}
                onChange={(e) => setBAmount(e.target.value)}
                placeholder="Amount"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer"
              >
                Add Entry
              </button>
              <input
                type="date"
                value={bDate}
                onChange={(e) => setBDate(e.target.value)}
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
              />
            </form>

            {budgetEntries.length > 0 ? (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#26364C] text-[#91A2B9]">
                      <th className="py-2 pr-4 font-medium">Date</th>
                      <th className="py-2 pr-4 font-medium">Title</th>
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium">Category</th>
                      <th className="py-2 pr-4 text-right font-medium">Amount</th>
                      <th className="py-2 text-right font-medium">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#26364C]/50">
                    {budgetEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 pr-4 font-num text-[#91A2B9]">{entry.entryDate}</td>
                        <td className="py-2.5 pr-4 text-[#EDF4FF]">{entry.title}</td>
                        <td className="py-2.5 pr-4 capitalize text-[#91A2B9]">{entry.entryType}</td>
                        <td className="py-2.5 pr-4 text-[#91A2B9]">{entry.category}</td>
                        <td
                          className={`py-2.5 pr-4 text-right font-num ${
                            entry.entryType === 'income'
                              ? 'text-[#20C997]'
                              : entry.entryType === 'expense'
                                ? 'text-[#FF5968]'
                                : 'text-[#FFB84D]'
                          }`}
                        >
                          {formatCurrency(entry.amount, currency)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteBudget(entry.id)}
                            aria-label="Delete entry"
                            className="p-1 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Panel>
        </div>
      )}
    </div>
  );
}

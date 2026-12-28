import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Play } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency } from '../shared/financeMath.ts';
import type { BacktestResult, BacktestStrategyId } from '../shared/indicators.ts';
import { EmptyState, ErrorBanner, Panel, SectionHeader } from './UiPrimitives.tsx';

interface BacktestApiResponse extends BacktestResult {
  symbol: string;
  name: string;
  currency: string;
  provider: string;
  barsCount: number;
  startDate: string;
  endDate: string;
}

const PRESETS = ['^NSEI', '^BSESN', 'RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', '^GSPC', 'AAPL', 'NVDA'];

export function BacktestingView() {
  const [symbol, setSymbol] = useState('^NSEI');
  const [range, setRange] = useState<'6mo' | '1y' | '2y' | '5y'>('2y');
  const [strategy, setStrategy] = useState<BacktestStrategyId>('sma_crossover');
  const [initialCapital, setInitialCapital] = useState(100000);
  const [feeBps, setFeeBps] = useState(10);
  const [fastSma, setFastSma] = useState(20);
  const [slowSma, setSlowSma] = useState(50);
  const [rsiLow, setRsiLow] = useState(30);
  const [rsiHigh, setRsiHigh] = useState(70);

  const [result, setResult] = useState<BacktestApiResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runTest = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!symbol.trim()) return;
    setRunning(true);
    setError(null);
    try {
      const res = await authFetch('/api/lab/backtest', {
        method: 'POST',
        body: JSON.stringify({
          symbol: symbol.trim().toUpperCase(),
          range,
          strategy,
          initialCapital: Number(initialCapital) || 100000,
          feeBps: Number(feeBps) || 0,
          fastSma: Number(fastSma) || 20,
          slowSma: Number(slowSma) || 50,
          rsiLow: Number(rsiLow) || 30,
          rsiHigh: Number(rsiHigh) || 70,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Backtest failed.');
      setResult(json as BacktestApiResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute backtest.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Strategy Backtesting (Simulated)"
        subtitle="Test deterministic rules against real historical OHLCV candles with zero look-ahead bias (signal on prior close, fill on next open) and explicit transaction costs."
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <Panel className="p-5">
        <form onSubmit={runTest} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="text-[11px] font-medium text-[#91A2B9]">Symbol</label>
              <input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="^NSEI or RELIANCE.NS"
                className="mt-1 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-[#91A2B9]">Historical Window</label>
              <select
                value={range}
                onChange={(e) => setRange(e.target.value as typeof range)}
                className="mt-1 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none"
              >
                <option value="6mo">6 Months</option>
                <option value="1y">1 Year</option>
                <option value="2y">2 Years</option>
                <option value="5y">5 Years</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-[#91A2B9]">Strategy</label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as BacktestStrategyId)}
                className="mt-1 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-xs text-[#EDF4FF] outline-none"
              >
                <option value="sma_crossover">SMA Crossover</option>
                <option value="rsi_reversion">RSI Mean Reversion</option>
                <option value="buy_and_hold">Buy &amp; Hold Benchmark</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-[#91A2B9]">Initial Capital</label>
              <input
                type="number"
                min={1000}
                value={initialCapital}
                onChange={(e) => setInitialCapital(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-[#91A2B9]">Fee (bps / side)</label>
              <input
                type="number"
                min={0}
                max={200}
                value={feeBps}
                onChange={(e) => setFeeBps(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-xs text-[#EDF4FF] outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#26364C]/60 pt-3">
            <div className="flex flex-wrap items-center gap-3">
              {strategy === 'sma_crossover' ? (
                <>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#91A2B9]">
                    Fast SMA
                    <input
                      type="number"
                      min={2}
                      max={100}
                      value={fastSma}
                      onChange={(e) => setFastSma(Number(e.target.value))}
                      className="w-16 rounded border border-[#26364C] bg-[#0B1220] px-2 py-1 font-num text-[#EDF4FF]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#91A2B9]">
                    Slow SMA
                    <input
                      type="number"
                      min={5}
                      max={250}
                      value={slowSma}
                      onChange={(e) => setSlowSma(Number(e.target.value))}
                      className="w-16 rounded border border-[#26364C] bg-[#0B1220] px-2 py-1 font-num text-[#EDF4FF]"
                    />
                  </label>
                </>
              ) : strategy === 'rsi_reversion' ? (
                <>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#91A2B9]">
                    Buy RSI &lt;
                    <input
                      type="number"
                      min={5}
                      max={50}
                      value={rsiLow}
                      onChange={(e) => setRsiLow(Number(e.target.value))}
                      className="w-16 rounded border border-[#26364C] bg-[#0B1220] px-2 py-1 font-num text-[#EDF4FF]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#91A2B9]">
                    Exit RSI &gt;
                    <input
                      type="number"
                      min={50}
                      max={95}
                      value={rsiHigh}
                      onChange={(e) => setRsiHigh(Number(e.target.value))}
                      className="w-16 rounded border border-[#26364C] bg-[#0B1220] px-2 py-1 font-num text-[#EDF4FF]"
                    />
                  </label>
                </>
              ) : null}

              <div className="flex flex-wrap gap-1">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSymbol(p)}
                    className={`rounded px-2 py-0.5 font-num text-[11px] cursor-pointer ${
                      symbol.toUpperCase() === p
                        ? 'bg-[#162338] text-[#35BFFF]'
                        : 'text-[#6C809B] hover:text-[#EDF4FF]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{running ? 'Running Simulation...' : 'Run Backtest'}</span>
            </button>
          </div>
        </form>
      </Panel>

      {!result ? (
        <Panel className="p-8">
          <EmptyState
            title="Run a historical backtest on real candles"
            description="Select any NSE or US symbol, configure SMA crossover or RSI mean-reversion parameters, and simulate equity curve vs buy-and-hold benchmark."
            actionLabel={running ? 'Running...' : 'Run Default Backtest (^NSEI)'}
            onAction={() => runTest()}
          />
        </Panel>
      ) : (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Panel className="p-4">
              <p className="text-[11px] text-[#91A2B9]">Strategy Return</p>
              <p
                className={`mt-1 font-num text-xl font-semibold ${
                  result.totalReturnPct >= 0 ? 'text-[#20C997]' : 'text-[#FF5968]'
                }`}
              >
                {result.totalReturnPct >= 0 ? '+' : ''}
                {result.totalReturnPct}%
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="text-[11px] text-[#91A2B9]">Benchmark Return</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#CBD7E6]">
                {result.benchmarkReturnPct >= 0 ? '+' : ''}
                {result.benchmarkReturnPct}%
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="text-[11px] text-[#91A2B9]">CAGR</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#EDF4FF]">
                {result.cagrPct !== null ? `${result.cagrPct}%` : '—'}
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="text-[11px] text-[#91A2B9]">Max Drawdown</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#FF5968]">
                {result.maxDrawdownPct}%
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="text-[11px] text-[#91A2B9]">Volatility (Ann.)</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#FFB84D]">
                {result.annualizedVolatilityPct}%
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="text-[11px] text-[#91A2B9]">Trades / Fees</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#EDF4FF]">
                {result.tradesCount}
              </p>
              <p className="text-[10px] font-num text-[#91A2B9]">
                {formatCurrency(result.feesPaid, result.currency)}
              </p>
            </Panel>
          </div>

          {/* Equity Curve */}
          <Panel className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#EDF4FF]">
                  Equity Curve · {result.name} ({result.symbol})
                </h2>
                <p className="text-xs text-[#91A2B9]">
                  {result.startDate} to {result.endDate} · {result.barsCount} trading bars · Simulated
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="text-[#35BFFF]">● Strategy ({formatCurrency(result.finalEquity, result.currency)})</span>
                <span className="text-[#91A2B9]">● Buy &amp; Hold ({formatCurrency(result.benchmarkFinalEquity, result.currency)})</span>
              </div>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.equityCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2D42" />
                  <XAxis dataKey="date" tick={{ fill: '#91A2B9', fontSize: 10 }} minTickGap={40} />
                  <YAxis tick={{ fill: '#91A2B9', fontSize: 10 }} domain={['auto', 'auto']} />
                  <Tooltip
                    formatter={(v: unknown, name: unknown) => [
                      formatCurrency(Number(v), result.currency),
                      name === 'strategy' ? 'Strategy' : 'Buy & Hold',
                    ]}
                    contentStyle={{ backgroundColor: '#101A2A', borderColor: '#26364C', borderRadius: 8, fontSize: 12 }}
                  />
                  <Line type="monotone" dataKey="strategy" stroke="#35BFFF" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="benchmark" stroke="#91A2B9" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* Drawdown Curve */}
          <Panel className="p-5">
            <h2 className="mb-3 font-display text-sm font-semibold text-[#EDF4FF]">
              Peak-to-Trough Drawdown (%)
            </h2>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={result.equityCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2D42" />
                  <XAxis dataKey="date" tick={{ fill: '#91A2B9', fontSize: 10 }} minTickGap={40} />
                  <YAxis tick={{ fill: '#91A2B9', fontSize: 10 }} unit="%" />
                  <Tooltip
                    formatter={(v: unknown) => [`${Number(v).toFixed(2)}%`, 'Drawdown']}
                    contentStyle={{ backgroundColor: '#101A2A', borderColor: '#26364C', borderRadius: 8, fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="drawdownPct" stroke="#FF5968" fill="rgba(255, 89, 104, 0.2)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-3 text-[11px] text-[#91A2B9]">{result.assumptions}</p>
          </Panel>

          {/* Trade Log */}
          {result.trades.length > 0 ? (
            <Panel className="overflow-hidden">
              <div className="border-b border-[#26364C] bg-[#0B1220] px-5 py-3 text-xs font-medium text-[#EDF4FF]">
                Executed Simulated Trades (Last {result.trades.length})
              </div>
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#26364C]/70 text-[#91A2B9]">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Date</th>
                      <th className="px-3 py-2.5 font-medium">Side</th>
                      <th className="px-3 py-2.5 text-right font-medium">Fill (Open)</th>
                      <th className="px-3 py-2.5 text-right font-medium">Units</th>
                      <th className="px-3 py-2.5 text-right font-medium">Fee</th>
                      <th className="px-5 py-2.5 text-right font-medium">Equity After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#26364C]/40 font-num">
                    {result.trades.map((t, i) => (
                      <tr key={`${t.date}-${t.side}-${i}`}>
                        <td className="px-5 py-2 text-[#CBD7E6]">{t.date}</td>
                        <td className={`px-3 py-2 uppercase font-semibold ${t.side === 'buy' ? 'text-[#20C997]' : 'text-[#FF5968]'}`}>
                          {t.side}
                        </td>
                        <td className="px-3 py-2 text-right text-[#EDF4FF]">{t.price.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right text-[#CBD7E6]">{t.shares.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right text-[#91A2B9]">{t.fee.toFixed(2)}</td>
                        <td className="px-5 py-2 text-right text-[#EDF4FF]">
                          {formatCurrency(t.equityAfter, result.currency)}
                        </td>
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
  );
}

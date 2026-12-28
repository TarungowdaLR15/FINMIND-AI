import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateCagr,
  calculateCompoundInterest,
  calculateLoanEmi,
  calculateSip,
  formatCurrency,
} from '../shared/financeMath.ts';
import { Panel, SectionHeader } from './UiPrimitives.tsx';

type CalcTab = 'sip' | 'compound' | 'cagr' | 'emi';

export function CalculatorsView({ currency = 'INR' }: { currency?: string }) {
  const [tab, setTab] = useState<CalcTab>('sip');

  // SIP inputs
  const [sipMonthly, setSipMonthly] = useState(15000);
  const [sipReturn, setSipReturn] = useState(12);
  const [sipYears, setSipYears] = useState(15);
  const [sipInflation, setSipInflation] = useState(6);

  // Compound inputs
  const [principal, setPrincipal] = useState(250000);
  const [compRate, setCompRate] = useState(11);
  const [compYears, setCompYears] = useState(12);
  const [compInflation, setCompInflation] = useState(5.5);

  // CAGR inputs
  const [cagrStart, setCagrStart] = useState(100000);
  const [cagrEnd, setCagrEnd] = useState(310585);
  const [cagrYears, setCagrYears] = useState(10);

  // Loan EMI inputs
  const [loanPrincipal, setLoanPrincipal] = useState(3500000);
  const [loanRate, setLoanRate] = useState(8.75);
  const [loanYears, setLoanYears] = useState(20);

  const sipRes = useMemo(
    () =>
      calculateSip({
        monthlyAmount: sipMonthly,
        annualReturnPct: sipReturn,
        years: sipYears,
        inflationPct: sipInflation,
      }),
    [sipMonthly, sipReturn, sipYears, sipInflation]
  );

  const compRes = useMemo(
    () =>
      calculateCompoundInterest({
        principal,
        annualRatePct: compRate,
        years: compYears,
        inflationPct: compInflation,
      }),
    [principal, compRate, compYears, compInflation]
  );

  const cagrVal = useMemo(
    () => calculateCagr(cagrStart, cagrEnd, cagrYears),
    [cagrStart, cagrEnd, cagrYears]
  );

  const emiRes = useMemo(
    () => calculateLoanEmi(loanPrincipal, loanRate, loanYears),
    [loanPrincipal, loanRate, loanYears]
  );

  const activeSchedule = tab === 'sip' ? sipRes.schedule : compRes.schedule;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Financial Playground & Calculators"
        subtitle="Validated deterministic formulas computed client-side with inflation adjustment. Illustrative math only—returns are never guaranteed."
      />

      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#26364C] bg-[#101A2A] p-1">
        {(
          [
            ['sip', 'SIP & Inflation'],
            ['compound', 'Compound Interest'],
            ['cagr', 'CAGR'],
            ['emi', 'Loan EMI'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === id ? 'bg-[#162338] text-[#EDF4FF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {(tab === 'sip' || tab === 'compound') && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Panel className="space-y-5 p-6 lg:col-span-4">
            {tab === 'sip' ? (
              <>
                <SliderInput
                  label="Monthly SIP Amount"
                  value={sipMonthly}
                  min={500}
                  max={200000}
                  step={500}
                  display={formatCurrency(sipMonthly, currency)}
                  onChange={setSipMonthly}
                />
                <SliderInput
                  label="Expected Annual Return"
                  value={sipReturn}
                  min={1}
                  max={24}
                  step={0.5}
                  display={`${sipReturn}%`}
                  onChange={setSipReturn}
                />
                <SliderInput
                  label="Horizon (Years)"
                  value={sipYears}
                  min={1}
                  max={40}
                  step={1}
                  display={`${sipYears} yrs`}
                  onChange={setSipYears}
                />
                <SliderInput
                  label="Inflation Assumption"
                  value={sipInflation}
                  min={0}
                  max={12}
                  step={0.5}
                  display={`${sipInflation}%`}
                  onChange={setSipInflation}
                />
                <p className="border-t border-[#26364C] pt-3 font-num text-[11px] text-[#91A2B9]">
                  FV = PMT × [((1+i)ⁿ − 1) / i] × (1+i), monthly compounding
                </p>
              </>
            ) : (
              <>
                <SliderInput
                  label="Initial Principal"
                  value={principal}
                  min={10000}
                  max={5000000}
                  step={10000}
                  display={formatCurrency(principal, currency)}
                  onChange={setPrincipal}
                />
                <SliderInput
                  label="Annual Interest Rate"
                  value={compRate}
                  min={1}
                  max={24}
                  step={0.5}
                  display={`${compRate}%`}
                  onChange={setCompRate}
                />
                <SliderInput
                  label="Horizon (Years)"
                  value={compYears}
                  min={1}
                  max={40}
                  step={1}
                  display={`${compYears} yrs`}
                  onChange={setCompYears}
                />
                <SliderInput
                  label="Inflation Assumption"
                  value={compInflation}
                  min={0}
                  max={12}
                  step={0.5}
                  display={`${compInflation}%`}
                  onChange={setCompInflation}
                />
                <p className="border-t border-[#26364C] pt-3 font-num text-[11px] text-[#91A2B9]">
                  FV = P × (1 + r/12)^(12 × t)
                </p>
              </>
            )}
          </Panel>

          <Panel className="p-6 lg:col-span-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 border-b border-[#26364C]/70 pb-5">
              <div>
                <p className="text-xs text-[#91A2B9]">Total Invested</p>
                <p className="mt-1 font-num text-xl font-semibold text-[#EDF4FF]">
                  {formatCurrency(tab === 'sip' ? sipRes.invested : principal, currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#91A2B9]">Nominal Future Value</p>
                <p className="mt-1 font-num text-xl font-semibold text-[#35BFFF]">
                  {formatCurrency(tab === 'sip' ? sipRes.finalValue : compRes.finalValue, currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#91A2B9]">Inflation-Adjusted Real Value</p>
                <p className="mt-1 font-num text-xl font-semibold text-[#20C997]">
                  {formatCurrency(tab === 'sip' ? sipRes.realValue : compRes.realValue, currency)}
                </p>
              </div>
            </div>

            <div className="mt-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activeSchedule}>
                  <defs>
                    <linearGradient id="finNominal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#35BFFF" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#35BFFF" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="finReal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#20C997" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#20C997" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#26364C" opacity={0.45} />
                  <XAxis dataKey="year" stroke="#91A2B9" fontSize={12} tickFormatter={(v) => `Y${v}`} />
                  <YAxis
                    stroke="#91A2B9"
                    fontSize={12}
                    tickFormatter={(v) => `${(v / 100000).toFixed(0)}L`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101A2A',
                      border: '1px solid #26364C',
                      borderRadius: '8px',
                      color: '#EDF4FF',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown, name: unknown) => [
                      formatCurrency(Number(val), currency),
                      String(name),
                    ]}
                    labelFormatter={(label) => `Year ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name="Nominal Value"
                    stroke="#35BFFF"
                    strokeWidth={2}
                    fill="url(#finNominal)"
                  />
                  <Area
                    type="monotone"
                    dataKey="realValue"
                    name="Real Value (Inflation Adjusted)"
                    stroke="#20C997"
                    strokeWidth={2}
                    fill="url(#finReal)"
                  />
                  <Area
                    type="monotone"
                    dataKey="invested"
                    name="Invested Capital"
                    stroke="#648BFF"
                    strokeWidth={1.5}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'cagr' && (
        <Panel className="max-w-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs text-[#91A2B9]">Beginning Value</span>
              <input
                type="number"
                value={cagrStart}
                onChange={(e) => setCagrStart(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#91A2B9]">Ending Value</span>
              <input
                type="number"
                value={cagrEnd}
                onChange={(e) => setCagrEnd(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#91A2B9]">Years</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={cagrYears}
                onChange={(e) => setCagrYears(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            </label>
          </div>
          <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-5">
            <p className="text-xs text-[#91A2B9]">Compound Annual Growth Rate (CAGR)</p>
            <p className="mt-2 font-num text-3xl font-semibold text-[#35BFFF]">
              {cagrVal !== null ? `${cagrVal}%` : '—'}
            </p>
            <p className="mt-2 font-num text-xs text-[#91A2B9]">
              Formula: (Ending ÷ Beginning)^(1 ÷ Years) − 1
            </p>
          </div>
        </Panel>
      )}

      {tab === 'emi' && (
        <Panel className="max-w-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs text-[#91A2B9]">Loan Principal</span>
              <input
                type="number"
                value={loanPrincipal}
                onChange={(e) => setLoanPrincipal(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#91A2B9]">Annual Rate (%)</span>
              <input
                type="number"
                step={0.1}
                value={loanRate}
                onChange={(e) => setLoanRate(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#91A2B9]">Tenure (Years)</span>
              <input
                type="number"
                min={1}
                max={40}
                value={loanYears}
                onChange={(e) => setLoanYears(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 font-num text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
              <p className="text-xs text-[#91A2B9]">Monthly EMI</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#35BFFF]">
                {formatCurrency(emiRes.monthlyEmi, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
              <p className="text-xs text-[#91A2B9]">Total Interest</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#FFB84D]">
                {formatCurrency(emiRes.totalInterest, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-[#26364C] bg-[#0B1220] p-4">
              <p className="text-xs text-[#91A2B9]">Total Payment</p>
              <p className="mt-1 font-num text-xl font-semibold text-[#EDF4FF]">
                {formatCurrency(emiRes.totalPayment, currency)}
              </p>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}

function SliderInput({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#CBD7E6]">{label}</span>
        <span className="font-num font-semibold text-[#EDF4FF]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[#35BFFF] cursor-pointer"
      />
    </div>
  );
}

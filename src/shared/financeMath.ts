import type { AssetClass, HoldingSummary, PortfolioTransactionItem } from './types.ts';

function roundTo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export interface GrowthPoint {
  year: number;
  invested: number;
  value: number;
  realValue: number;
  gains: number;
}

/**
 * Compound interest calculation with monthly compounding and inflation adjustment.
 * Formula: FV = P * (1 + r/n)^(n*t)
 */
export function calculateCompoundInterest(params: {
  principal: number;
  annualRatePct: number;
  years: number;
  inflationPct?: number;
  compoundsPerYear?: number;
}): {
  finalValue: number;
  totalGains: number;
  realValue: number;
  schedule: GrowthPoint[];
} {
  const P = Math.max(0, params.principal);
  const r = Math.max(0, params.annualRatePct) / 100;
  const inf = Math.max(0, params.inflationPct ?? 0) / 100;
  const n = params.compoundsPerYear ?? 12;
  const years = Math.max(1, Math.min(60, Math.floor(params.years)));

  const schedule: GrowthPoint[] = [];
  for (let y = 0; y <= years; y++) {
    const val = P * Math.pow(1 + r / n, n * y);
    const realVal = val / Math.pow(1 + inf, y);
    schedule.push({
      year: y,
      invested: roundTo(P, 2),
      value: roundTo(val, 2),
      realValue: roundTo(realVal, 2),
      gains: roundTo(val - P, 2),
    });
  }

  const last = schedule[schedule.length - 1];
  return {
    finalValue: last.value,
    totalGains: last.gains,
    realValue: last.realValue,
    schedule,
  };
}

/**
 * Systematic Investment Plan (SIP) future value (annuity due, monthly contribution at start of month).
 * Formula: FV = PMT * [((1 + i)^m - 1) / i] * (1 + i)
 */
export function calculateSip(params: {
  monthlyAmount: number;
  annualReturnPct: number;
  years: number;
  inflationPct?: number;
}): {
  invested: number;
  finalValue: number;
  estimatedGains: number;
  realValue: number;
  schedule: GrowthPoint[];
} {
  const pmt = Math.max(0, params.monthlyAmount);
  const r = Math.max(0, params.annualReturnPct) / 100;
  const i = r / 12;
  const inf = Math.max(0, params.inflationPct ?? 0) / 100;
  const years = Math.max(1, Math.min(60, Math.floor(params.years)));

  const schedule: GrowthPoint[] = [];
  for (let y = 0; y <= years; y++) {
    const m = y * 12;
    const invested = pmt * m;
    const fv = m === 0 ? 0 : i === 0 ? invested : pmt * ((Math.pow(1 + i, m) - 1) / i) * (1 + i);
    const realVal = fv / Math.pow(1 + inf, y);
    schedule.push({
      year: y,
      invested: roundTo(invested, 2),
      value: roundTo(fv, 2),
      realValue: roundTo(realVal, 2),
      gains: roundTo(fv - invested, 2),
    });
  }

  const last = schedule[schedule.length - 1];
  return {
    invested: last.invested,
    finalValue: last.value,
    estimatedGains: last.gains,
    realValue: last.realValue,
    schedule,
  };
}

/**
 * CAGR = (Ending / Beginning)^(1/years) - 1
 */
export function calculateCagr(beginningValue: number, endingValue: number, years: number): number | null {
  if (beginningValue <= 0 || endingValue < 0 || years <= 0) return null;
  return roundTo((Math.pow(endingValue / beginningValue, 1 / years) - 1) * 100, 2);
}

/**
 * Weighted-average cost basis portfolio ledger calculation.
 * Processes transactions chronologically.
 * Strictly deterministic; never invents market prices or unrealized P&L.
 */
export function computePortfolioHoldings(transactions: PortfolioTransactionItem[]): {
  holdings: HoldingSummary[];
  totalInvested: number;
  totalRealizedPnl: number;
  totalFees: number;
  sectorAllocation: Array<{ name: string; value: number; pct: number }>;
  assetAllocation: Array<{ name: string; value: number; pct: number }>;
  concentrationHhi: number;
} {
  const sorted = [...transactions].sort(
    (a, b) => new Date(a.executedAt).getTime() - new Date(b.executedAt).getTime() || a.id - b.id
  );

  interface Bucket {
    symbol: string;
    assetName: string;
    assetClass: AssetClass;
    sector: string;
    currency: string;
    quantity: number;
    costBasis: number;
    realizedPnl: number;
    totalFees: number;
  }

  const map = new Map<string, Bucket>();
  let totalFees = 0;

  for (const tx of sorted) {
    const qty = Number(tx.quantity);
    const price = Number(tx.price);
    const fees = Number(tx.fees || 0);
    if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price < 0) continue;

    totalFees += fees;
    const key = tx.symbol.toUpperCase();
    const bucket = map.get(key) ?? {
      symbol: key,
      assetName: tx.assetName,
      assetClass: tx.assetClass,
      sector: tx.sector || 'General',
      currency: tx.currency || 'INR',
      quantity: 0,
      costBasis: 0,
      realizedPnl: 0,
      totalFees: 0,
    };
    bucket.totalFees += fees;

    if (tx.txType === 'buy') {
      bucket.quantity += qty;
      bucket.costBasis += qty * price + fees;
    } else if (tx.txType === 'sell') {
      const avgCost = bucket.quantity > 0 ? bucket.costBasis / bucket.quantity : 0;
      const sellQty = Math.min(qty, bucket.quantity);
      const proceeds = sellQty * price - fees;
      const costRemoved = sellQty * avgCost;
      bucket.realizedPnl += proceeds - costRemoved;
      bucket.quantity = Math.max(0, bucket.quantity - sellQty);
      bucket.costBasis = Math.max(0, bucket.costBasis - costRemoved);
    }

    map.set(key, bucket);
  }

  const allBuckets = Array.from(map.values());
  const totalInvested = allBuckets.reduce((sum, b) => sum + (b.quantity > 1e-8 ? b.costBasis : 0), 0);
  const totalRealizedPnl = allBuckets.reduce((sum, b) => sum + b.realizedPnl, 0);

  const holdings: HoldingSummary[] = allBuckets
    .filter((b) => b.quantity > 1e-8)
    .map((b) => ({
      symbol: b.symbol,
      assetName: b.assetName,
      assetClass: b.assetClass,
      sector: b.sector,
      currency: b.currency,
      quantity: roundTo(b.quantity, 6),
      averageCost: b.quantity > 0 ? roundTo(b.costBasis / b.quantity, 4) : 0,
      investedCost: roundTo(b.costBasis, 2),
      realizedPnl: roundTo(b.realizedPnl, 2),
      totalFees: roundTo(b.totalFees, 2),
      allocationPct: totalInvested > 0 ? roundTo((b.costBasis / totalInvested) * 100, 2) : 0,
    }))
    .sort((a, b) => b.investedCost - a.investedCost);

  const sectorMap = new Map<string, number>();
  const assetMap = new Map<string, number>();
  for (const h of holdings) {
    sectorMap.set(h.sector, (sectorMap.get(h.sector) ?? 0) + h.investedCost);
    assetMap.set(h.assetClass, (assetMap.get(h.assetClass) ?? 0) + h.investedCost);
  }

  const sectorAllocation = Array.from(sectorMap.entries())
    .map(([name, value]) => ({
      name,
      value: roundTo(value, 2),
      pct: totalInvested > 0 ? roundTo((value / totalInvested) * 100, 2) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const assetAllocation = Array.from(assetMap.entries())
    .map(([name, value]) => ({
      name,
      value: roundTo(value, 2),
      pct: totalInvested > 0 ? roundTo((value / totalInvested) * 100, 2) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  // Herfindahl-Hirschman Index (0 to 10,000) measuring portfolio concentration
  const concentrationHhi = roundTo(
    holdings.reduce((sum, h) => sum + Math.pow(h.allocationPct, 2), 0),
    0
  );

  return {
    holdings,
    totalInvested: roundTo(totalInvested, 2),
    totalRealizedPnl: roundTo(totalRealizedPnl, 2),
    totalFees: roundTo(totalFees, 2),
    sectorAllocation,
    assetAllocation,
    concentrationHhi,
  };
}

/**
 * Format INR / USD amounts consistently with tabular clarity
 */
export function formatCurrency(value: number | string | null | undefined, currency = 'INR'): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: Math.abs(num) >= 1000 ? 0 : 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

export function formatNumber(value: number | string | null | undefined, maxDecimals = 2): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: maxDecimals }).format(num);
}

/**
 * EMI / Loan repayment schedule calculator
 */
export function calculateLoanEmi(principal: number, annualRatePct: number, years: number) {
  const P = Math.max(0, principal);
  const r = Math.max(0, annualRatePct) / 100 / 12;
  const n = Math.max(1, Math.floor(years * 12));
  const emi = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const totalPayment = emi * n;
  const totalInterest = totalPayment - P;
  return {
    monthlyEmi: roundTo(emi, 2),
    totalPayment: roundTo(totalPayment, 2),
    totalInterest: roundTo(totalInterest, 2),
  };
}

export interface OhlcBar {
  time: number; // Unix seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorPoint {
  time: number;
  value: number;
}

export interface MacdPoint {
  time: number;
  macd: number;
  signal: number;
  histogram: number;
}

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

export function computeSMA(bars: OhlcBar[], period: number): IndicatorPoint[] {
  if (period <= 0 || bars.length < period) return [];
  const out: IndicatorPoint[] = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) {
      out.push({ time: bars[i].time, value: round(sum / period, 4) });
    }
  }
  return out;
}

export function computeEMA(bars: OhlcBar[], period: number): IndicatorPoint[] {
  if (period <= 0 || bars.length < period) return [];
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += bars[i].close;
  let ema = sum / period;
  const out: IndicatorPoint[] = [{ time: bars[period - 1].time, value: round(ema, 4) }];
  for (let i = period; i < bars.length; i++) {
    ema = bars[i].close * k + ema * (1 - k);
    out.push({ time: bars[i].time, value: round(ema, 4) });
  }
  return out;
}

/**
 * Wilder's Relative Strength Index (RSI)
 */
export function computeRSI(bars: OhlcBar[], period = 14): IndicatorPoint[] {
  if (bars.length <= period) return [];
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const out: IndicatorPoint[] = [];
  const pushVal = (time: number) => {
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    out.push({ time, value: round(rsi, 2) });
  };
  pushVal(bars[period].time);

  for (let i = period + 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    pushVal(bars[i].time);
  }
  return out;
}

export function computeMACD(
  bars: OhlcBar[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): MacdPoint[] {
  const fast = computeEMA(bars, fastPeriod);
  const slow = computeEMA(bars, slowPeriod);
  if (fast.length === 0 || slow.length === 0) return [];

  const fastMap = new Map(fast.map((p) => [p.time, p.value]));
  const macdLine: IndicatorPoint[] = [];
  for (const s of slow) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macdLine.push({ time: s.time, value: f - s.value });
    }
  }
  if (macdLine.length < signalPeriod) return [];

  const k = 2 / (signalPeriod + 1);
  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) sum += macdLine[i].value;
  let signal = sum / signalPeriod;

  const out: MacdPoint[] = [
    {
      time: macdLine[signalPeriod - 1].time,
      macd: round(macdLine[signalPeriod - 1].value, 4),
      signal: round(signal, 4),
      histogram: round(macdLine[signalPeriod - 1].value - signal, 4),
    },
  ];

  for (let i = signalPeriod; i < macdLine.length; i++) {
    signal = macdLine[i].value * k + signal * (1 - k);
    out.push({
      time: macdLine[i].time,
      macd: round(macdLine[i].value, 4),
      signal: round(signal, 4),
      histogram: round(macdLine[i].value - signal, 4),
    });
  }
  return out;
}

export function computeBollingerBands(
  bars: OhlcBar[],
  period = 20,
  stdDevMult = 2
): BollingerPoint[] {
  if (bars.length < period) return [];
  const out: BollingerPoint[] = [];
  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += bars[j].close;
    const mean = sum / period;
    let sqSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = bars[j].close - mean;
      sqSum += diff * diff;
    }
    const sd = Math.sqrt(sqSum / period);
    out.push({
      time: bars[i].time,
      middle: round(mean, 4),
      upper: round(mean + stdDevMult * sd, 4),
      lower: round(mean - stdDevMult * sd, 4),
    });
  }
  return out;
}

export function computeATR(bars: OhlcBar[], period = 14): IndicatorPoint[] {
  if (bars.length <= period) return [];
  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const cur = bars[i];
    const prevClose = bars[i - 1].close;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prevClose),
      Math.abs(cur.low - prevClose)
    );
    trs.push(tr);
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const out: IndicatorPoint[] = [{ time: bars[period].time, value: round(atr, 4) }];
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    out.push({ time: bars[i + 1].time, value: round(atr, 4) });
  }
  return out;
}

export type BacktestStrategyId = 'sma_crossover' | 'rsi_reversion' | 'buy_and_hold';

export interface BacktestTrade {
  date: string;
  side: 'buy' | 'sell';
  price: number;
  shares: number;
  fee: number;
  equityAfter: number;
}

export interface BacktestResult {
  strategy: BacktestStrategyId;
  initialCapital: number;
  finalEquity: number;
  benchmarkFinalEquity: number;
  totalReturnPct: number;
  benchmarkReturnPct: number;
  cagrPct: number | null;
  maxDrawdownPct: number;
  annualizedVolatilityPct: number;
  tradesCount: number;
  feesPaid: number;
  assumptions: string;
  equityCurve: Array<{
    date: string;
    strategy: number;
    benchmark: number;
    drawdownPct: number;
  }>;
  trades: BacktestTrade[];
}

/**
 * Deterministic, look-ahead-bias-free historical strategy backtester.
 * Signals computed using bar[i - 1] close execute on bar[i] open.
 */
export function runBacktestStrategy(params: {
  bars: OhlcBar[];
  strategy: BacktestStrategyId;
  initialCapital: number;
  feeBps: number;
  fastSma?: number;
  slowSma?: number;
  rsiLow?: number;
  rsiHigh?: number;
}): BacktestResult {
  const { bars, strategy, initialCapital, feeBps } = params;
  const feeRate = Math.max(0, feeBps) / 10000;
  const fastPeriod = params.fastSma ?? 20;
  const slowPeriod = params.slowSma ?? 50;
  const rsiLow = params.rsiLow ?? 30;
  const rsiHigh = params.rsiHigh ?? 70;

  const smaFastMap = new Map(computeSMA(bars, fastPeriod).map((p) => [p.time, p.value]));
  const smaSlowMap = new Map(computeSMA(bars, slowPeriod).map((p) => [p.time, p.value]));
  const rsiMap = new Map(computeRSI(bars, 14).map((p) => [p.time, p.value]));

  let cash = initialCapital;
  let shares = 0;
  let feesPaid = 0;
  let peakEquity = initialCapital;
  let maxDrawdown = 0;

  const firstBar = bars[0];
  const benchShares = (initialCapital * (1 - feeRate)) / firstBar.open;

  const trades: BacktestTrade[] = [];
  const equityCurve: BacktestResult['equityCurve'] = [];
  const dailyReturns: number[] = [];
  let prevEquity = initialCapital;

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const dateStr = new Date(bar.time * 1000).toISOString().slice(0, 10);

    // Signal evaluated strictly on PRIOR bar (no look-ahead bias)
    if (i > 0) {
      const prev = bars[i - 1];
      let wantLong = shares > 0;

      if (strategy === 'buy_and_hold') {
        wantLong = true;
      } else if (strategy === 'sma_crossover') {
        const f = smaFastMap.get(prev.time);
        const s = smaSlowMap.get(prev.time);
        if (f !== undefined && s !== undefined) {
          wantLong = f > s;
        }
      } else if (strategy === 'rsi_reversion') {
        const r = rsiMap.get(prev.time);
        if (r !== undefined) {
          if (r < rsiLow) wantLong = true;
          else if (r > rsiHigh) wantLong = false;
        }
      }

      if (wantLong && shares === 0 && cash > 0) {
        const fee = cash * feeRate;
        const deploy = cash - fee;
        shares = deploy / bar.open;
        cash = 0;
        feesPaid += fee;
        trades.push({
          date: dateStr,
          side: 'buy',
          price: round(bar.open, 2),
          shares: round(shares, 4),
          fee: round(fee, 2),
          equityAfter: round(shares * bar.open, 2),
        });
      } else if (!wantLong && shares > 0) {
        const gross = shares * bar.open;
        const fee = gross * feeRate;
        cash = gross - fee;
        feesPaid += fee;
        trades.push({
          date: dateStr,
          side: 'sell',
          price: round(bar.open, 2),
          shares: round(shares, 4),
          fee: round(fee, 2),
          equityAfter: round(cash, 2),
        });
        shares = 0;
      }
    }

    const stratEquity = cash + shares * bar.close;
    const benchEquity = benchShares * bar.close;
    if (stratEquity > peakEquity) peakEquity = stratEquity;
    const dd = peakEquity > 0 ? ((stratEquity - peakEquity) / peakEquity) * 100 : 0;
    if (dd < maxDrawdown) maxDrawdown = dd;

    if (i > 0 && prevEquity > 0) {
      dailyReturns.push((stratEquity - prevEquity) / prevEquity);
    }
    prevEquity = stratEquity;

    equityCurve.push({
      date: dateStr,
      strategy: round(stratEquity, 2),
      benchmark: round(benchEquity, 2),
      drawdownPct: round(dd, 2),
    });
  }

  const finalEquity = equityCurve[equityCurve.length - 1]?.strategy ?? initialCapital;
  const benchFinal = equityCurve[equityCurve.length - 1]?.benchmark ?? initialCapital;
  const years =
    bars.length > 1 ? Math.max((bars[bars.length - 1].time - bars[0].time) / (365.25 * 86400), 0.01) : 1;

  const meanRet =
    dailyReturns.length > 0 ? dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length : 0;
  const variance =
    dailyReturns.length > 1
      ? dailyReturns.reduce((sum, r) => sum + Math.pow(r - meanRet, 2), 0) / (dailyReturns.length - 1)
      : 0;
  const annualizedVolatilityPct = round(Math.sqrt(variance * 252) * 100, 2);

  return {
    strategy,
    initialCapital: round(initialCapital, 2),
    finalEquity: round(finalEquity, 2),
    benchmarkFinalEquity: round(benchFinal, 2),
    totalReturnPct: round(((finalEquity - initialCapital) / initialCapital) * 100, 2),
    benchmarkReturnPct: round(((benchFinal - initialCapital) / initialCapital) * 100, 2),
    cagrPct: years >= 0.1 ? round((Math.pow(finalEquity / initialCapital, 1 / years) - 1) * 100, 2) : null,
    maxDrawdownPct: round(maxDrawdown, 2),
    annualizedVolatilityPct,
    tradesCount: trades.length,
    feesPaid: round(feesPaid, 2),
    assumptions: `Signals use previous bar close and execute at next bar open to prevent look-ahead bias. Transaction cost: ${feeBps} bps per side. Historical simulation does not predict future returns.`,
    equityCurve,
    trades: trades.slice(-50),
  };
}

function round(v: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round((v + Number.EPSILON) * f) / f;
}

// ── Phase 2: Extended Indicators & Chart Transforms ───────────────────────────

export function computeHeikinAshi(bars: OhlcBar[]): OhlcBar[] {
  if (bars.length === 0) return [];
  const out: OhlcBar[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const haOpen =
      i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    const haHigh = Math.max(b.high, haOpen, haClose);
    const haLow = Math.min(b.low, haOpen, haClose);
    out.push({
      time: b.time,
      open: round(haOpen, 4),
      high: round(haHigh, 4),
      low: round(haLow, 4),
      close: round(haClose, 4),
      volume: b.volume,
    });
  }
  return out;
}

export function computeWMA(bars: OhlcBar[], period = 20): IndicatorPoint[] {
  if (period <= 0 || bars.length < period) return [];
  const denom = (period * (period + 1)) / 2;
  const out: IndicatorPoint[] = [];
  for (let i = period - 1; i < bars.length; i++) {
    let weighted = 0;
    for (let j = 0; j < period; j++) {
      weighted += bars[i - period + 1 + j].close * (j + 1);
    }
    out.push({ time: bars[i].time, value: round(weighted / denom, 4) });
  }
  return out;
}

export function computeVWAP(bars: OhlcBar[]): IndicatorPoint[] {
  if (bars.length === 0) return [];
  let cumPV = 0;
  let cumV = 0;
  const out: IndicatorPoint[] = [];
  for (const b of bars) {
    const typical = (b.high + b.low + b.close) / 3;
    cumPV += typical * b.volume;
    cumV += b.volume;
    if (cumV > 0) {
      out.push({ time: b.time, value: round(cumPV / cumV, 4) });
    }
  }
  return out;
}

export interface IchimokuPoint {
  time: number;
  tenkan: number | null;
  kijun: number | null;
  senkouA: number | null;
  senkouB: number | null;
}

function highLowMid(bars: OhlcBar[], endIdx: number, len: number): number | null {
  if (endIdx < len - 1) return null;
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = endIdx - len + 1; i <= endIdx; i++) {
    if (bars[i].high > hi) hi = bars[i].high;
    if (bars[i].low < lo) lo = bars[i].low;
  }
  return round((hi + lo) / 2, 4);
}

export function computeIchimoku(
  bars: OhlcBar[],
  convPeriod = 9,
  basePeriod = 26,
  spanBPeriod = 52
): IchimokuPoint[] {
  const out: IchimokuPoint[] = [];
  for (let i = 0; i < bars.length; i++) {
    const tenkan = highLowMid(bars, i, convPeriod);
    const kijun = highLowMid(bars, i, basePeriod);
    const senkouA = tenkan !== null && kijun !== null ? round((tenkan + kijun) / 2, 4) : null;
    const senkouB = highLowMid(bars, i, spanBPeriod);
    out.push({ time: bars[i].time, tenkan, kijun, senkouA, senkouB });
  }
  return out;
}

export function computeParabolicSAR(
  bars: OhlcBar[],
  step = 0.02,
  maxAf = 0.2
): IndicatorPoint[] {
  if (bars.length < 3) return [];
  let isLong = bars[1].close >= bars[0].close;
  let af = step;
  let ep = isLong ? Math.max(bars[0].high, bars[1].high) : Math.min(bars[0].low, bars[1].low);
  let sar = isLong ? Math.min(bars[0].low, bars[1].low) : Math.max(bars[0].high, bars[1].high);
  const out: IndicatorPoint[] = [];

  for (let i = 2; i < bars.length; i++) {
    sar = sar + af * (ep - sar);
    if (isLong) {
      sar = Math.min(sar, bars[i - 1].low, bars[i - 2].low);
      if (bars[i].low < sar) {
        isLong = false;
        sar = ep;
        ep = bars[i].low;
        af = step;
      } else if (bars[i].high > ep) {
        ep = bars[i].high;
        af = Math.min(maxAf, af + step);
      }
    } else {
      sar = Math.max(sar, bars[i - 1].high, bars[i - 2].high);
      if (bars[i].high > sar) {
        isLong = true;
        sar = ep;
        ep = bars[i].high;
        af = step;
      } else if (bars[i].low < ep) {
        ep = bars[i].low;
        af = Math.min(maxAf, af + step);
      }
    }
    out.push({ time: bars[i].time, value: round(sar, 4) });
  }
  return out;
}

export interface StochasticPoint {
  time: number;
  k: number;
  d: number;
}

export function computeStochastic(
  bars: OhlcBar[],
  kPeriod = 14,
  dPeriod = 3
): StochasticPoint[] {
  if (bars.length < kPeriod + dPeriod) return [];
  const kVals: Array<{ time: number; k: number }> = [];
  for (let i = kPeriod - 1; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (bars[j].high > hi) hi = bars[j].high;
      if (bars[j].low < lo) lo = bars[j].low;
    }
    const k = hi === lo ? 50 : ((bars[i].close - lo) / (hi - lo)) * 100;
    kVals.push({ time: bars[i].time, k });
  }
  const out: StochasticPoint[] = [];
  for (let i = dPeriod - 1; i < kVals.length; i++) {
    let sum = 0;
    for (let j = i - dPeriod + 1; j <= i; j++) sum += kVals[j].k;
    out.push({
      time: kVals[i].time,
      k: round(kVals[i].k, 2),
      d: round(sum / dPeriod, 2),
    });
  }
  return out;
}

export function computeCCI(bars: OhlcBar[], period = 20): IndicatorPoint[] {
  if (bars.length < period) return [];
  const tps = bars.map((b) => (b.high + b.low + b.close) / 3);
  const out: IndicatorPoint[] = [];
  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += tps[j];
    const sma = sum / period;
    let devSum = 0;
    for (let j = i - period + 1; j <= i; j++) devSum += Math.abs(tps[j] - sma);
    const meanDev = devSum / period;
    const cci = meanDev === 0 ? 0 : (tps[i] - sma) / (0.015 * meanDev);
    out.push({ time: bars[i].time, value: round(cci, 2) });
  }
  return out;
}

export function computeROC(bars: OhlcBar[], period = 12): IndicatorPoint[] {
  if (bars.length <= period) return [];
  const out: IndicatorPoint[] = [];
  for (let i = period; i < bars.length; i++) {
    const prev = bars[i - period].close;
    const roc = prev !== 0 ? ((bars[i].close - prev) / prev) * 100 : 0;
    out.push({ time: bars[i].time, value: round(roc, 2) });
  }
  return out;
}

export interface ChannelPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

export function computeKeltnerChannels(
  bars: OhlcBar[],
  emaPeriod = 20,
  atrPeriod = 10,
  mult = 2
): ChannelPoint[] {
  const ema = computeEMA(bars, emaPeriod);
  const atr = computeATR(bars, atrPeriod);
  const atrMap = new Map(atr.map((p) => [p.time, p.value]));
  const out: ChannelPoint[] = [];
  for (const e of ema) {
    const a = atrMap.get(e.time);
    if (a !== undefined) {
      out.push({
        time: e.time,
        middle: round(e.value, 4),
        upper: round(e.value + mult * a, 4),
        lower: round(e.value - mult * a, 4),
      });
    }
  }
  return out;
}

export function computeDonchianChannels(
  bars: OhlcBar[],
  period = 20
): ChannelPoint[] {
  if (bars.length < period) return [];
  const out: ChannelPoint[] = [];
  for (let i = period - 1; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (bars[j].high > hi) hi = bars[j].high;
      if (bars[j].low < lo) lo = bars[j].low;
    }
    out.push({
      time: bars[i].time,
      upper: round(hi, 4),
      lower: round(lo, 4),
      middle: round((hi + lo) / 2, 4),
    });
  }
  return out;
}

export function computeOBV(bars: OhlcBar[]): IndicatorPoint[] {
  if (bars.length === 0) return [];
  let obv = 0;
  const out: IndicatorPoint[] = [{ time: bars[0].time, value: 0 }];
  for (let i = 1; i < bars.length; i++) {
    if (bars[i].close > bars[i - 1].close) obv += bars[i].volume;
    else if (bars[i].close < bars[i - 1].close) obv -= bars[i].volume;
    out.push({ time: bars[i].time, value: obv });
  }
  return out;
}

export function computeAccumDist(bars: OhlcBar[]): IndicatorPoint[] {
  if (bars.length === 0) return [];
  let ad = 0;
  const out: IndicatorPoint[] = [];
  for (const b of bars) {
    const range = b.high - b.low;
    const mfm = range === 0 ? 0 : (b.close - b.low - (b.high - b.close)) / range;
    ad += mfm * b.volume;
    out.push({ time: b.time, value: round(ad, 2) });
  }
  return out;
}

export function computeMFI(bars: OhlcBar[], period = 14): IndicatorPoint[] {
  if (bars.length <= period) return [];
  const tps = bars.map((b) => (b.high + b.low + b.close) / 3);
  const posMF: number[] = [0];
  const negMF: number[] = [0];
  for (let i = 1; i < bars.length; i++) {
    const rawMF = tps[i] * bars[i].volume;
    if (tps[i] > tps[i - 1]) {
      posMF.push(rawMF);
      negMF.push(0);
    } else if (tps[i] < tps[i - 1]) {
      posMF.push(0);
      negMF.push(rawMF);
    } else {
      posMF.push(0);
      negMF.push(0);
    }
  }
  const out: IndicatorPoint[] = [];
  for (let i = period; i < bars.length; i++) {
    let pSum = 0;
    let nSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      pSum += posMF[j];
      nSum += negMF[j];
    }
    const mfi = nSum === 0 ? 100 : 100 - 100 / (1 + pSum / nSum);
    out.push({ time: bars[i].time, value: round(mfi, 2) });
  }
  return out;
}

export interface VolumeProfileBin {
  priceLow: number;
  priceHigh: number;
  midPrice: number;
  volume: number;
  pctOfMax: number;
}

export function computeVolumeProfile(bars: OhlcBar[], bins = 18): VolumeProfileBin[] {
  if (bars.length === 0) return [];
  let minP = Infinity;
  let maxP = -Infinity;
  for (const b of bars) {
    if (b.low < minP) minP = b.low;
    if (b.high > maxP) maxP = b.high;
  }
  if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) return [];
  const step = (maxP - minP) / bins;
  const vols = new Array<number>(bins).fill(0);
  for (const b of bars) {
    if (b.volume <= 0) continue;
    const typical = (b.high + b.low + b.close) / 3;
    const idx = Math.min(bins - 1, Math.max(0, Math.floor((typical - minP) / step)));
    vols[idx] += b.volume;
  }
  const maxVol = Math.max(...vols, 1);
  return vols.map((v, i) => ({
    priceLow: round(minP + i * step, 2),
    priceHigh: round(minP + (i + 1) * step, 2),
    midPrice: round(minP + (i + 0.5) * step, 2),
    volume: v,
    pctOfMax: round((v / maxVol) * 100, 1),
  }));
}

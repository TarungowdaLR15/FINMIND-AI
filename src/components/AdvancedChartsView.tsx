import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  BookmarkPlus,
  Camera,
  Check,
  Maximize2,
  Minimize2,
  Pencil,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Redo2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatNumber } from '../shared/financeMath.ts';
import {
  computeATR,
  computeAccumDist,
  computeBollingerBands,
  computeCCI,
  computeDonchianChannels,
  computeEMA,
  computeHeikinAshi,
  computeIchimoku,
  computeKeltnerChannels,
  computeMACD,
  computeMFI,
  computeOBV,
  computeParabolicSAR,
  computeROC,
  computeRSI,
  computeSMA,
  computeStochastic,
  computeVWAP,
  computeVolumeProfile,
  computeWMA,
  type OhlcBar,
} from '../shared/indicators.ts';
import type { ChartDrawingItem, ChartLayoutItem, WatchlistGroup } from '../shared/types.ts';
import { EmptyState, ErrorBanner, formatTimestamp, Panel } from './UiPrimitives.tsx';

type ChartKind =
  | 'candlestick'
  | 'hollow'
  | 'bar'
  | 'heikin_ashi'
  | 'line'
  | 'area'
  | 'baseline'
  | 'histogram';

type DrawingTool =
  | 'none'
  | 'trendline'
  | 'hline'
  | 'vline'
  | 'ray'
  | 'fib_retracement'
  | 'fib_extension'
  | 'rectangle'
  | 'channel'
  | 'text'
  | 'price_range'
  | 'date_range'
  | 'support_resistance';

type SubPanelId = 'rsi' | 'macd' | 'stoch' | 'cci' | 'roc' | 'obv' | 'ad' | 'mfi';

interface DrawingPoint {
  time: number;
  price: number;
}

interface DrawingPayload {
  points: DrawingPoint[];
  label?: string;
  color?: string;
}

interface TimeframeOption {
  id: string;
  label: string;
  interval: string;
  range: string;
  intraday: boolean;
}

const TIMEFRAMES: TimeframeOption[] = [
  { id: '1m', label: '1m', interval: '1m', range: '1d', intraday: true },
  { id: '5m', label: '5m', interval: '5m', range: '5d', intraday: true },
  { id: '15m', label: '15m', interval: '15m', range: '1mo', intraday: true },
  { id: '30m', label: '30m', interval: '30m', range: '1mo', intraday: true },
  { id: '1h', label: '1H', interval: '60m', range: '3mo', intraday: true },
  { id: '6mo', label: '6M', interval: '1d', range: '6mo', intraday: false },
  { id: '1y', label: '1Y', interval: '1d', range: '1y', intraday: false },
  { id: '2y', label: '2Y', interval: '1wk', range: '2y', intraday: false },
  { id: '5y', label: '5Y', interval: '1mo', range: '5y', intraday: false },
  { id: 'max', label: 'MAX', interval: '1mo', range: 'max', intraday: false },
];

const CHART_TYPES: Array<{ id: ChartKind; label: string }> = [
  { id: 'candlestick', label: 'Candles' },
  { id: 'hollow', label: 'Hollow' },
  { id: 'bar', label: 'OHLC' },
  { id: 'heikin_ashi', label: 'Heikin-Ashi' },
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
  { id: 'baseline', label: 'Baseline' },
  { id: 'histogram', label: 'Histogram' },
];

const DRAWING_TOOLS: Array<{ id: DrawingTool; label: string; clicks: number }> = [
  { id: 'none', label: 'Cursor', clicks: 0 },
  { id: 'trendline', label: 'Trendline', clicks: 2 },
  { id: 'hline', label: 'H-Line', clicks: 1 },
  { id: 'vline', label: 'V-Line', clicks: 1 },
  { id: 'ray', label: 'Ray', clicks: 2 },
  { id: 'support_resistance', label: 'S/R Level', clicks: 1 },
  { id: 'fib_retracement', label: 'Fib Retrace', clicks: 2 },
  { id: 'fib_extension', label: 'Fib Extend', clicks: 2 },
  { id: 'rectangle', label: 'Box', clicks: 2 },
  { id: 'channel', label: 'Channel', clicks: 2 },
  { id: 'price_range', label: 'Price Δ', clicks: 2 },
  { id: 'date_range', label: 'Date Δ', clicks: 2 },
  { id: 'text', label: 'Text', clicks: 1 },
];

const QUICK_SYMBOLS = [
  { symbol: '^NSEI', label: 'NIFTY 50' },
  { symbol: '^NSEBANK', label: 'BANK NIFTY' },
  { symbol: '^CNXIT', label: 'NIFTY IT' },
  { symbol: '^BSESN', label: 'SENSEX' },
  { symbol: 'RELIANCE.NS', label: 'RELIANCE' },
  { symbol: 'TCS.NS', label: 'TCS' },
  { symbol: '^GSPC', label: 'S&P 500' },
  { symbol: 'GC=F', label: 'GOLD' },
  { symbol: 'INR=X', label: 'USD/INR' },
  { symbol: 'BTC-USD', label: 'BTC' },
];

const SUB_PANELS: Array<{ id: SubPanelId; label: string; group: string }> = [
  { id: 'rsi', label: 'RSI (14)', group: 'Momentum' },
  { id: 'macd', label: 'MACD (12,26,9)', group: 'Momentum' },
  { id: 'stoch', label: 'Stochastic (14,3)', group: 'Momentum' },
  { id: 'cci', label: 'CCI (20)', group: 'Momentum' },
  { id: 'roc', label: 'ROC (12)', group: 'Momentum' },
  { id: 'obv', label: 'OBV', group: 'Volume' },
  { id: 'ad', label: 'Accum / Dist', group: 'Volume' },
  { id: 'mfi', label: 'MFI (14)', group: 'Volume' },
];

interface OhlcPayload {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  timezone: string;
  instrumentType: string;
  regularMarketPrice: number | null;
  previousClose: number | null;
  change: number | null;
  changePct: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  regularMarketTime: string | null;
  interval: string;
  range: string;
  provider: string;
  dataStatus: 'delayed' | 'historical' | 'unavailable';
  bars: OhlcBar[];
}

interface SearchHit {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  currency: string;
}

export function AdvancedChartsView({
  initialSymbol = '^NSEI',
  onSymbolChange,
}: {
  initialSymbol?: string;
  onSymbolChange?: (symbol: string) => void;
}) {
  const [symbol, setSymbol] = useState(initialSymbol || '^NSEI');
  const [tfId, setTfId] = useState('6mo');
  const [chartType, setChartType] = useState<ChartKind>('candlestick');
  const [data, setData] = useState<OhlcPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Overlays & Indicators
  const [showIndicatorsPanel, setShowIndicatorsPanel] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showVolProfile, setShowVolProfile] = useState(false);
  const [showSmaFast, setShowSmaFast] = useState(true);
  const [smaFastPeriod, setSmaFastPeriod] = useState(20);
  const [showSmaSlow, setShowSmaSlow] = useState(true);
  const [smaSlowPeriod, setSmaSlowPeriod] = useState(50);
  const [showEma, setShowEma] = useState(false);
  const [emaPeriod, setEmaPeriod] = useState(12);
  const [showWma, setShowWma] = useState(false);
  const [wmaPeriod, setWmaPeriod] = useState(20);
  const [showVwap, setShowVwap] = useState(false);
  const [showIchimoku, setShowIchimoku] = useState(false);
  const [showPsar, setShowPsar] = useState(false);
  const [showBb, setShowBb] = useState(false);
  const [showKeltner, setShowKeltner] = useState(false);
  const [showDonchian, setShowDonchian] = useState(false);
  const [activeSubPanels, setActiveSubPanels] = useState<SubPanelId[]>(['rsi']);

  // Compare
  const [compareInput, setCompareInput] = useState('');
  const [compareData, setCompareData] = useState<OhlcPayload | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);

  // Watchlist & Saved Layouts
  const [watchlists, setWatchlists] = useState<WatchlistGroup[]>([]);
  const [watchlistAddedMsg, setWatchlistAddedMsg] = useState<string | null>(null);
  const [layouts, setLayouts] = useState<ChartLayoutItem[]>([]);
  const [layoutName, setLayoutName] = useState('');
  const [showLayoutsMenu, setShowLayoutsMenu] = useState(false);

  // Drawing Tools State (persisted per symbol)
  const [showDrawBar, setShowDrawBar] = useState(false);
  const [activeTool, setActiveTool] = useState<DrawingTool>('none');
  const [pendingPoints, setPendingPoints] = useState<DrawingPoint[]>([]);
  const [drawings, setDrawings] = useState<ChartDrawingItem[]>([]);
  const [redoStack, setRedoStack] = useState<ChartDrawingItem[]>([]);
  const [drawTick, setDrawTick] = useState(0); // bumps on pan/zoom to re-project SVG coordinates

  // Crosshair hover OHLCV
  const [hoveredBar, setHoveredBar] = useState<OhlcBar | null>(null);

  // Fullscreen & Refs
  const [isFullscreen, setIsFullscreen] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const mainContainerRef = useRef<HTMLDivElement>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const primarySeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const subRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activeTf = useMemo(
    () => TIMEFRAMES.find((t) => t.id === tfId) ?? TIMEFRAMES[5],
    [tfId]
  );

  useEffect(() => {
    if (initialSymbol && initialSymbol !== symbol) {
      setSymbol(initialSymbol);
    }
  }, [initialSymbol]);

  const loadOhlc = useCallback(async (sym: string, tf: TimeframeOption) => {
    setLoading(true);
    setError(null);
    setHoveredBar(null);
    try {
      const qs = new URLSearchParams({
        symbol: sym,
        range: tf.range,
        interval: tf.interval,
      });
      const res = await authFetch(`/api/markets/ohlc?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load OHLCV data.');
      setData(json as OhlcPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch market chart data.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDrawings = useCallback(async (sym: string) => {
    try {
      const res = await authFetch(`/api/charts/drawings?symbol=${encodeURIComponent(sym)}`);
      const json = await res.json();
      if (res.ok) {
        setDrawings(json.drawings || []);
        setRedoStack([]);
      }
    } catch {
      setDrawings([]);
    }
  }, []);

  const loadLayouts = useCallback(async () => {
    try {
      const res = await authFetch('/api/charts/layouts');
      const json = await res.json();
      if (res.ok) setLayouts(json.layouts || []);
    } catch {
      setLayouts([]);
    }
  }, []);

  useEffect(() => {
    loadOhlc(symbol, activeTf);
    loadDrawings(symbol);
    onSymbolChange?.(symbol);
  }, [symbol, activeTf, loadOhlc, loadDrawings]);

  useEffect(() => {
    authFetch('/api/watchlists')
      .then((r) => r.json())
      .then((j) => setWatchlists(j.watchlists || []))
      .catch(() => setWatchlists([]));
    loadLayouts();
  }, [loadLayouts]);

  useEffect(() => {
    if (!compareData?.symbol) return;
    const qs = new URLSearchParams({
      symbol: compareData.symbol,
      range: activeTf.range,
      interval: activeTf.interval,
    });
    authFetch(`/api/markets/ohlc?${qs.toString()}`)
      .then((r) => r.json())
      .then((j: OhlcPayload) => {
        if (j?.bars?.length) setCompareData(j);
      })
      .catch(() => {});
  }, [activeTf]);

  useEffect(() => {
    if (!searchOpen) return;
    const timer = setTimeout(() => {
      authFetch(`/api/markets/search?q=${encodeURIComponent(searchQuery)}`)
        .then((r) => r.json())
        .then((j) => setSearchHits(j.results || []))
        .catch(() => setSearchHits([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  const rawBars = data?.bars ?? [];
  const plotBars = useMemo(
    () => (chartType === 'heikin_ashi' ? computeHeikinAshi(rawBars) : rawBars),
    [rawBars, chartType]
  );

  const indicators = useMemo(() => {
    if (rawBars.length === 0) {
      return {
        smaFast: [], smaSlow: [], ema: [], wma: [], vwap: [], ichimoku: [], psar: [],
        bb: [], keltner: [], donchian: [],
        rsi: [], macd: [], stoch: [], cci: [], roc: [], obv: [], ad: [], mfi: [],
        volProfile: [], atr: null as number | null,
      };
    }
    const atrArr = computeATR(rawBars, 14);
    return {
      smaFast: computeSMA(rawBars, smaFastPeriod),
      smaSlow: computeSMA(rawBars, smaSlowPeriod),
      ema: computeEMA(rawBars, emaPeriod),
      wma: computeWMA(rawBars, wmaPeriod),
      vwap: computeVWAP(rawBars),
      ichimoku: computeIchimoku(rawBars),
      psar: computeParabolicSAR(rawBars),
      bb: computeBollingerBands(rawBars, 20, 2),
      keltner: computeKeltnerChannels(rawBars, 20, 10, 2),
      donchian: computeDonchianChannels(rawBars, 20),
      rsi: computeRSI(rawBars, 14),
      macd: computeMACD(rawBars, 12, 26, 9),
      stoch: computeStochastic(rawBars, 14, 3),
      cci: computeCCI(rawBars, 20),
      roc: computeROC(rawBars, 12),
      obv: computeOBV(rawBars),
      ad: computeAccumDist(rawBars),
      mfi: computeMFI(rawBars, 14),
      volProfile: computeVolumeProfile(rawBars, 16),
      atr: atrArr.length > 0 ? atrArr[atrArr.length - 1].value : null,
    };
  }, [rawBars, smaFastPeriod, smaSlowPeriod, emaPeriod, wmaPeriod]);

  // Render TradingView Lightweight Charts v5
  useEffect(() => {
    if (!mainContainerRef.current || plotBars.length === 0) return;

    const commonLayout = {
      background: { type: ColorType.Solid, color: '#0B1220' },
      textColor: '#91A2B9',
      fontFamily: "'IBM Plex Mono', monospace",
      fontSize: 11,
    };
    const commonGrid = {
      vertLines: { color: '#1B283C' },
      horzLines: { color: '#1B283C' },
    };

    const mainHeight = activeSubPanels.length > 0 ? 370 : 480;
    const mainChart = createChart(mainContainerRef.current, {
      width: mainContainerRef.current.clientWidth,
      height: mainHeight,
      layout: commonLayout,
      grid: commonGrid,
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#35BFFF', labelBackgroundColor: '#162338' },
        horzLine: { color: '#35BFFF', labelBackgroundColor: '#162338' },
      },
      rightPriceScale: {
        borderColor: '#26364C',
        scaleMargins: { top: 0.08, bottom: showVolume ? 0.24 : 0.08 },
      },
      leftPriceScale: {
        visible: Boolean(compareData?.bars?.length),
        borderColor: '#26364C',
      },
      timeScale: {
        borderColor: '#26364C',
        timeVisible: activeTf.intraday,
        secondsVisible: false,
      },
    });
    chartApiRef.current = mainChart;

    let primarySeries: ISeriesApi<SeriesType>;
    if (chartType === 'candlestick' || chartType === 'heikin_ashi') {
      const s = mainChart.addSeries(CandlestickSeries, {
        upColor: '#20C997',
        downColor: '#FF5968',
        borderUpColor: '#20C997',
        borderDownColor: '#FF5968',
        wickUpColor: '#20C997',
        wickDownColor: '#FF5968',
      });
      s.setData(plotBars.map((b) => ({ time: b.time as UTCTimestamp, open: b.open, high: b.high, low: b.low, close: b.close })));
      primarySeries = s;
    } else if (chartType === 'hollow') {
      const s = mainChart.addSeries(CandlestickSeries, {
        upColor: 'transparent',
        downColor: '#FF5968',
        borderUpColor: '#20C997',
        borderDownColor: '#FF5968',
        wickUpColor: '#20C997',
        wickDownColor: '#FF5968',
      });
      s.setData(plotBars.map((b) => ({ time: b.time as UTCTimestamp, open: b.open, high: b.high, low: b.low, close: b.close })));
      primarySeries = s;
    } else if (chartType === 'bar') {
      const s = mainChart.addSeries(BarSeries, { upColor: '#20C997', downColor: '#FF5968' });
      s.setData(plotBars.map((b) => ({ time: b.time as UTCTimestamp, open: b.open, high: b.high, low: b.low, close: b.close })));
      primarySeries = s;
    } else if (chartType === 'line') {
      const s = mainChart.addSeries(LineSeries, { color: '#35BFFF', lineWidth: 2 });
      s.setData(plotBars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      primarySeries = s;
    } else if (chartType === 'area') {
      const s = mainChart.addSeries(AreaSeries, {
        lineColor: '#35BFFF',
        topColor: 'rgba(53, 191, 255, 0.28)',
        bottomColor: 'rgba(53, 191, 255, 0.02)',
        lineWidth: 2,
      });
      s.setData(plotBars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      primarySeries = s;
    } else if (chartType === 'baseline') {
      const basePrice = plotBars[0]?.close ?? 0;
      const s = mainChart.addSeries(BaselineSeries, {
        baseValue: { type: 'price', price: basePrice },
        topLineColor: '#20C997',
        topFillColor1: 'rgba(32, 201, 151, 0.28)',
        topFillColor2: 'rgba(32, 201, 151, 0.02)',
        bottomLineColor: '#FF5968',
        bottomFillColor1: 'rgba(255, 89, 104, 0.02)',
        bottomFillColor2: 'rgba(255, 89, 104, 0.28)',
      });
      s.setData(plotBars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      primarySeries = s;
    } else {
      const s = mainChart.addSeries(HistogramSeries, { color: '#35BFFF' });
      s.setData(
        plotBars.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.close,
          color: b.close >= b.open ? 'rgba(32, 201, 151, 0.7)' : 'rgba(255, 89, 104, 0.7)',
        }))
      );
      primarySeries = s;
    }
    primarySeriesRef.current = primarySeries;

    if (showVolume) {
      const vol = mainChart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
      });
      mainChart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
      vol.setData(
        rawBars.map((b) => ({
          time: b.time as UTCTimestamp,
          value: b.volume,
          color: b.close >= b.open ? 'rgba(32, 201, 151, 0.35)' : 'rgba(255, 89, 104, 0.35)',
        }))
      );
    }

    const addLine = (pts: Array<{ time: number; value: number }>, color: string, style = LineStyle.Solid, width: 1 | 2 = 1) => {
      if (pts.length === 0) return;
      const s = mainChart.addSeries(LineSeries, {
        color,
        lineWidth: width,
        lineStyle: style,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(pts.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    };

    if (showSmaFast) addLine(indicators.smaFast, '#35BFFF');
    if (showSmaSlow) addLine(indicators.smaSlow, '#FFB84D');
    if (showEma) addLine(indicators.ema, '#648BFF');
    if (showWma) addLine(indicators.wma, '#38BDF8', LineStyle.Dotted);
    if (showVwap) addLine(indicators.vwap, '#F472B6', LineStyle.Solid, 2);
    if (showPsar) {
      const psarPts = indicators.psar;
      if (psarPts.length > 0) {
        const s = mainChart.addSeries(LineSeries, {
          color: '#FACC15',
          lineWidth: 1,
          lineStyle: LineStyle.SparseDotted,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(psarPts.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      }
    }
    if (showIchimoku) {
      addLine(
        indicators.ichimoku.filter((p) => p.tenkan !== null).map((p) => ({ time: p.time, value: p.tenkan as number })),
        '#35BFFF'
      );
      addLine(
        indicators.ichimoku.filter((p) => p.kijun !== null).map((p) => ({ time: p.time, value: p.kijun as number })),
        '#FF5968'
      );
      addLine(
        indicators.ichimoku.filter((p) => p.senkouA !== null).map((p) => ({ time: p.time, value: p.senkouA as number })),
        'rgba(32,201,151,0.6)',
        LineStyle.Dashed
      );
      addLine(
        indicators.ichimoku.filter((p) => p.senkouB !== null).map((p) => ({ time: p.time, value: p.senkouB as number })),
        'rgba(255,89,104,0.55)',
        LineStyle.Dashed
      );
    }
    if (showBb) {
      addLine(indicators.bb.map((p) => ({ time: p.time, value: p.upper })), 'rgba(145,162,185,0.75)', LineStyle.Dashed);
      addLine(indicators.bb.map((p) => ({ time: p.time, value: p.lower })), 'rgba(145,162,185,0.75)', LineStyle.Dashed);
    }
    if (showKeltner) {
      addLine(indicators.keltner.map((p) => ({ time: p.time, value: p.upper })), '#A78BFA', LineStyle.Dashed);
      addLine(indicators.keltner.map((p) => ({ time: p.time, value: p.lower })), '#A78BFA', LineStyle.Dashed);
    }
    if (showDonchian) {
      addLine(indicators.donchian.map((p) => ({ time: p.time, value: p.upper })), '#2DD4BF', LineStyle.Dotted);
      addLine(indicators.donchian.map((p) => ({ time: p.time, value: p.lower })), '#2DD4BF', LineStyle.Dotted);
    }

    if (compareData?.bars && compareData.bars.length > 1) {
      const baseClose = compareData.bars[0].close || 1;
      const cmp = mainChart.addSeries(LineSeries, {
        color: '#C084FC',
        lineWidth: 2,
        priceScaleId: 'left',
        priceFormat: { type: 'custom', formatter: (p: number) => `${p >= 0 ? '+' : ''}${p.toFixed(1)}%` },
      });
      cmp.setData(compareData.bars.map((b) => ({ time: b.time as UTCTimestamp, value: ((b.close - baseClose) / baseClose) * 100 })));
    }

    mainChart.timeScale().fitContent();

    const barByTime = new Map(rawBars.map((b) => [b.time, b]));
    mainChart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'number') {
        setHoveredBar(null);
        return;
      }
      setHoveredBar(barByTime.get(param.time) ?? null);
    });

    const syncedCharts: IChartApi[] = [mainChart];

    // Render active sub-panels dynamically
    activeSubPanels.forEach((panelId, idx) => {
      const el = subRefs.current[panelId];
      if (!el) return;
      const isLast = idx === activeSubPanels.length - 1;
      const sub = createChart(el, {
        width: el.clientWidth,
        height: 125,
        layout: commonLayout,
        grid: commonGrid,
        crosshair: { mode: CrosshairMode.Normal },
        rightPriceScale: { borderColor: '#26364C', scaleMargins: { top: 0.1, bottom: 0.1 } },
        timeScale: { borderColor: '#26364C', timeVisible: activeTf.intraday, visible: isLast },
      });

      if (panelId === 'rsi' && indicators.rsi.length > 0) {
        const s = sub.addSeries(LineSeries, { color: '#35BFFF', lineWidth: 2 });
        s.setData(indicators.rsi.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
        s.createPriceLine({ price: 70, color: '#FF5968', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '70' });
        s.createPriceLine({ price: 30, color: '#20C997', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '30' });
      } else if (panelId === 'macd' && indicators.macd.length > 0) {
        const h = sub.addSeries(HistogramSeries, { priceScaleId: 'right' });
        h.setData(indicators.macd.map((p) => ({ time: p.time as UTCTimestamp, value: p.histogram, color: p.histogram >= 0 ? 'rgba(32,201,151,0.55)' : 'rgba(255,89,104,0.55)' })));
        sub.addSeries(LineSeries, { color: '#35BFFF', lineWidth: 1, priceLineVisible: false }).setData(indicators.macd.map((p) => ({ time: p.time as UTCTimestamp, value: p.macd })));
        sub.addSeries(LineSeries, { color: '#FFB84D', lineWidth: 1, priceLineVisible: false }).setData(indicators.macd.map((p) => ({ time: p.time as UTCTimestamp, value: p.signal })));
      } else if (panelId === 'stoch' && indicators.stoch.length > 0) {
        const k = sub.addSeries(LineSeries, { color: '#35BFFF', lineWidth: 2 });
        k.setData(indicators.stoch.map((p) => ({ time: p.time as UTCTimestamp, value: p.k })));
        sub.addSeries(LineSeries, { color: '#FFB84D', lineWidth: 1, priceLineVisible: false }).setData(indicators.stoch.map((p) => ({ time: p.time as UTCTimestamp, value: p.d })));
        k.createPriceLine({ price: 80, color: '#FF5968', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '80' });
        k.createPriceLine({ price: 20, color: '#20C997', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '20' });
      } else if (panelId === 'cci' && indicators.cci.length > 0) {
        const s = sub.addSeries(LineSeries, { color: '#A78BFA', lineWidth: 2 });
        s.setData(indicators.cci.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
        s.createPriceLine({ price: 100, color: '#FF5968', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '+100' });
        s.createPriceLine({ price: -100, color: '#20C997', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '-100' });
      } else if (panelId === 'roc' && indicators.roc.length > 0) {
        const h = sub.addSeries(HistogramSeries, {});
        h.setData(indicators.roc.map((p) => ({ time: p.time as UTCTimestamp, value: p.value, color: p.value >= 0 ? 'rgba(32,201,151,0.6)' : 'rgba(255,89,104,0.6)' })));
      } else if (panelId === 'obv' && indicators.obv.length > 0) {
        sub.addSeries(LineSeries, { color: '#20C997', lineWidth: 2, priceFormat: { type: 'volume' } }).setData(indicators.obv.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      } else if (panelId === 'ad' && indicators.ad.length > 0) {
        sub.addSeries(LineSeries, { color: '#648BFF', lineWidth: 2, priceFormat: { type: 'volume' } }).setData(indicators.ad.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      } else if (panelId === 'mfi' && indicators.mfi.length > 0) {
        const s = sub.addSeries(LineSeries, { color: '#F472B6', lineWidth: 2 });
        s.setData(indicators.mfi.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
        s.createPriceLine({ price: 80, color: '#FF5968', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '80' });
        s.createPriceLine({ price: 20, color: '#20C997', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '20' });
      }

      sub.timeScale().fitContent();
      syncedCharts.push(sub);
    });

    let syncing = false;
    syncedCharts.forEach((src) => {
      src.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (src === mainChart) setDrawTick((t) => t + 1);
        if (syncing || !range) return;
        syncing = true;
        syncedCharts.forEach((dst) => {
          if (dst !== src) dst.timeScale().setVisibleLogicalRange(range);
        });
        syncing = false;
      });
    });

    const handleResize = () => {
      if (mainContainerRef.current) {
        mainChart.applyOptions({ width: mainContainerRef.current.clientWidth });
        setDrawTick((t) => t + 1);
      }
      activeSubPanels.forEach((panelId, i) => {
        const el = subRefs.current[panelId];
        const ch = syncedCharts[i + 1];
        if (el && ch) ch.applyOptions({ width: el.clientWidth });
      });
    };

    window.addEventListener('resize', handleResize);
    setTimeout(() => setDrawTick((t) => t + 1), 80);

    return () => {
      window.removeEventListener('resize', handleResize);
      chartApiRef.current = null;
      primarySeriesRef.current = null;
      syncedCharts.forEach((c) => c.remove());
    };
  }, [
    plotBars, rawBars, chartType, showVolume, showSmaFast, showSmaSlow, showEma, showWma,
    showVwap, showIchimoku, showPsar, showBb, showKeltner, showDonchian,
    activeSubPanels, indicators, compareData, activeTf.intraday,
  ]);

  // Interactive SVG Drawing Click Handler
  const handleOverlayClick = async (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === 'none' || !chartApiRef.current || !primarySeriesRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const timeVal = chartApiRef.current.timeScale().coordinateToTime(x);
    const priceVal = primarySeriesRef.current.coordinateToPrice(y);
    if (typeof timeVal !== 'number' || priceVal === null || !Number.isFinite(priceVal)) return;

    const pt: DrawingPoint = { time: timeVal, price: Number(priceVal.toFixed(4)) };
    const toolDef = DRAWING_TOOLS.find((t) => t.id === activeTool);
    if (!toolDef) return;

    const nextPts = [...pendingPoints, pt];
    if (nextPts.length < toolDef.clicks) {
      setPendingPoints(nextPts);
      return;
    }

    let label: string | undefined;
    if (activeTool === 'text') {
      label = 'Key Level Note';
    } else if (activeTool === 'support_resistance') {
      label = `S/R ${formatNumber(pt.price, 2)}`;
    }

    const payload: DrawingPayload = {
      points: nextPts,
      label,
      color:
        activeTool === 'support_resistance'
          ? '#FFB84D'
          : activeTool === 'fib_retracement' || activeTool === 'fib_extension'
            ? '#A78BFA'
            : '#35BFFF',
    };

    try {
      const res = await authFetch('/api/charts/drawings', {
        method: 'POST',
        body: JSON.stringify({
          symbol,
          drawingType: activeTool,
          payload,
        }),
      });
      const json = await res.json();
      if (res.ok && json.drawing) {
        setDrawings((prev) => [...prev, json.drawing]);
        setRedoStack([]);
      }
    } catch {
      setError('Could not save drawing to your account.');
    } finally {
      setPendingPoints([]);
      setActiveTool('none');
    }
  };

  const handleUndoDrawing = async () => {
    const last = drawings[drawings.length - 1];
    if (!last) return;
    await authFetch(`/api/charts/drawings/${last.id}`, { method: 'DELETE' });
    setDrawings((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, last]);
  };

  const handleRedoDrawing = async () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    const res = await authFetch('/api/charts/drawings', {
      method: 'POST',
      body: JSON.stringify({ symbol, drawingType: next.drawingType, payload: next.payload }),
    });
    const json = await res.json();
    if (res.ok && json.drawing) {
      setDrawings((prev) => [...prev, json.drawing]);
      setRedoStack((prev) => prev.slice(0, -1));
    }
  };

  const handleClearDrawings = async () => {
    await authFetch(`/api/charts/drawings?symbol=${encodeURIComponent(symbol)}`, { method: 'DELETE' });
    setDrawings([]);
    setRedoStack([]);
    setPendingPoints([]);
  };

  const handleSaveLayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!layoutName.trim()) return;
    const res = await authFetch('/api/charts/layouts', {
      method: 'POST',
      body: JSON.stringify({
        name: layoutName.trim(),
        symbol,
        chartType,
        timeframe: tfId,
        compareSymbol: compareData?.symbol || '',
        indicators: {
          showVolume, showVolProfile, showSmaFast, smaFastPeriod, showSmaSlow, smaSlowPeriod,
          showEma, emaPeriod, showWma, wmaPeriod, showVwap, showIchimoku, showPsar,
          showBb, showKeltner, showDonchian, activeSubPanels,
        },
      }),
    });
    const json = await res.json();
    if (res.ok && json.layout) {
      setLayouts((prev) => [json.layout, ...prev]);
      setLayoutName('');
    }
  };

  const applyLayout = (layout: ChartLayoutItem) => {
    setSymbol(layout.symbol);
    setChartType((layout.chartType as ChartKind) || 'candlestick');
    setTfId(layout.timeframe || '6mo');
    const ind = layout.indicators as Record<string, unknown>;
    if (typeof ind.showVolume === 'boolean') setShowVolume(ind.showVolume);
    if (typeof ind.showVolProfile === 'boolean') setShowVolProfile(ind.showVolProfile);
    if (typeof ind.showSmaFast === 'boolean') setShowSmaFast(ind.showSmaFast);
    if (typeof ind.showSmaSlow === 'boolean') setShowSmaSlow(ind.showSmaSlow);
    if (typeof ind.showEma === 'boolean') setShowEma(ind.showEma);
    if (typeof ind.showWma === 'boolean') setShowWma(ind.showWma);
    if (typeof ind.showVwap === 'boolean') setShowVwap(ind.showVwap);
    if (typeof ind.showIchimoku === 'boolean') setShowIchimoku(ind.showIchimoku);
    if (typeof ind.showPsar === 'boolean') setShowPsar(ind.showPsar);
    if (typeof ind.showBb === 'boolean') setShowBb(ind.showBb);
    if (typeof ind.showKeltner === 'boolean') setShowKeltner(ind.showKeltner);
    if (typeof ind.showDonchian === 'boolean') setShowDonchian(ind.showDonchian);
    if (Array.isArray(ind.activeSubPanels)) setActiveSubPanels(ind.activeSubPanels as SubPanelId[]);
    setShowLayoutsMenu(false);
  };

  const handleScreenshot = () => {
    if (!chartApiRef.current) return;
    try {
      const canvas = chartApiRef.current.takeScreenshot();
      const link = document.createElement('a');
      link.download = `finmind-${symbol.replace(/[^a-z0-9]/gi, '_')}-${tfId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      setError('Screenshot export failed in this browser.');
    }
  };

  const handleAddCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    const sym = compareInput.trim().toUpperCase();
    if (!sym) return;
    setCompareLoading(true);
    try {
      const res = await authFetch(`/api/markets/ohlc?symbol=${encodeURIComponent(sym)}&range=${activeTf.range}&interval=${activeTf.interval}`);
      const json = (await res.json()) as OhlcPayload;
      if (!res.ok || !json.bars?.length) {
        setError(`No verified comparison data found for ${sym}.`);
        return;
      }
      setCompareData(json);
      setCompareInput('');
    } catch {
      setError('Could not load comparison symbol.');
    } finally {
      setCompareLoading(false);
    }
  };

  const handleAddToWatchlist = async () => {
    if (!data) return;
    let targetId = watchlists[0]?.id;
    if (!targetId) {
      const cRes = await authFetch('/api/watchlists', {
        method: 'POST',
        body: JSON.stringify({ name: 'Core Watchlist' }),
      });
      const cJson = await cRes.json();
      if (!cRes.ok) return;
      targetId = cJson.watchlist.id;
      setWatchlists([cJson.watchlist]);
    }
    const res = await authFetch(`/api/watchlists/${targetId}/items`, {
      method: 'POST',
      body: JSON.stringify({
        symbol: data.symbol,
        name: data.name,
        exchange: data.exchange.slice(0, 16),
        sector: data.instrumentType.slice(0, 48),
        currency: data.currency,
      }),
    });
    if (res.ok) {
      setWatchlistAddedMsg(`Saved`);
      setTimeout(() => setWatchlistAddedMsg(null), 2500);
    }
  };

  const toggleFullscreen = async () => {
    if (!workspaceRef.current) return;
    if (!document.fullscreenElement) {
      await workspaceRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleSubPanel = (id: SubPanelId) => {
    setActiveSubPanels((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-3)
    );
  };

  const projectPoint = (pt: DrawingPoint): { x: number; y: number } | null => {
    if (!chartApiRef.current || !primarySeriesRef.current) return null;
    const x = chartApiRef.current.timeScale().timeToCoordinate(pt.time as UTCTimestamp);
    const y = primarySeriesRef.current.priceToCoordinate(pt.price);
    if (x === null || y === null) return null;
    return { x, y };
  };

  void drawTick;
  const activeBar = hoveredBar ?? (rawBars.length > 0 ? rawBars[rawBars.length - 1] : null);
  const positive = (data?.change ?? 0) >= 0;

  return (
    <div ref={workspaceRef} className={`space-y-4 ${isFullscreen ? 'bg-[#080D18] p-5 overflow-y-auto' : ''}`}>
      {/* Header & Actions */}
      <div className="flex flex-col gap-3 border-b border-[#26364C]/80 pb-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#EDF4FF]">
              {data?.name || symbol}
            </h1>
            <span className="font-num text-sm text-[#35BFFF]">{data?.symbol || symbol}</span>
            <span className="text-xs text-[#91A2B9]">
              {data?.exchange || 'Market'} · {data?.currency || '—'} ·{' '}
              {data?.dataStatus === 'delayed' ? 'Delayed Intraday' : data?.dataStatus === 'historical' ? 'Historical OHLCV' : 'Unavailable'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-num">
            <span className="text-2xl font-semibold text-[#EDF4FF]">
              {data?.regularMarketPrice !== null && data?.regularMarketPrice !== undefined
                ? formatNumber(data.regularMarketPrice, 2)
                : 'Unavailable'}
            </span>
            {data?.change !== null && data?.change !== undefined && data?.changePct !== null && data?.changePct !== undefined ? (
              <span className={`text-sm font-medium ${positive ? 'text-[#20C997]' : 'text-[#FF5968]'}`}>
                {positive ? '+' : ''}
                {data.change.toFixed(2)} ({positive ? '+' : ''}
                {data.changePct.toFixed(2)}%)
              </span>
            ) : null}
            {indicators.atr !== null ? (
              <span className="text-xs text-[#91A2B9]">ATR(14) {indicators.atr.toFixed(2)}</span>
            ) : null}
            {data?.fiftyTwoWeekHigh !== null && data?.fiftyTwoWeekHigh !== undefined ? (
              <span className="text-xs text-[#91A2B9]">
                52W {data.fiftyTwoWeekLow !== null ? formatNumber(data.fiftyTwoWeekLow, 1) : '—'} – {formatNumber(data.fiftyTwoWeekHigh, 1)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Symbol Search */}
          <div className="relative">
            <div className="flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#101A2A] px-3 py-1.5">
              <Search className="h-3.5 w-3.5 text-[#91A2B9]" />
              <input
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search NSE / BSE / US / FX / Crypto..."
                className="w-48 bg-transparent text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none"
              />
              {searchOpen ? (
                <button type="button" onClick={() => setSearchOpen(false)} className="text-[#91A2B9] cursor-pointer">
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </div>
            {searchOpen && searchHits.length > 0 ? (
              <div className="absolute right-0 z-40 mt-1.5 max-h-72 w-80 overflow-y-auto rounded-lg border border-[#26364C] bg-[#101A2A] p-1 shadow-xl">
                {searchHits.map((hit) => (
                  <button
                    key={hit.symbol}
                    type="button"
                    onClick={() => {
                      setSymbol(hit.symbol);
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-[#162338] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-num text-xs font-semibold text-[#EDF4FF]">{hit.symbol}</p>
                      <p className="truncate text-[11px] text-[#91A2B9]">{hit.name}</p>
                    </div>
                    <span className="text-[11px] text-[#6C809B] shrink-0 ml-2">{hit.exchange}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Saved Layouts Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLayoutsMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] hover:bg-[#162338] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-[#35BFFF]" />
              <span>Layouts ({layouts.length})</span>
            </button>
            {showLayoutsMenu ? (
              <div className="absolute right-0 z-40 mt-1.5 w-72 rounded-lg border border-[#26364C] bg-[#101A2A] p-3 shadow-xl space-y-3">
                <form onSubmit={handleSaveLayout} className="flex gap-1.5">
                  <input
                    value={layoutName}
                    onChange={(e) => setLayoutName(e.target.value)}
                    placeholder="Save layout name..."
                    className="flex-1 rounded border border-[#26364C] bg-[#0B1220] px-2 py-1 text-xs text-[#EDF4FF] outline-none"
                  />
                  <button type="submit" className="rounded bg-[#35BFFF] px-2.5 py-1 text-xs font-semibold text-[#080D18] cursor-pointer">
                    Save
                  </button>
                </form>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {layouts.length === 0 ? (
                    <p className="text-[11px] text-[#91A2B9]">No saved layouts yet.</p>
                  ) : (
                    layouts.map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-[#162338]">
                        <button type="button" onClick={() => applyLayout(l)} className="min-w-0 flex-1 text-left cursor-pointer">
                          <p className="truncate text-xs font-medium text-[#EDF4FF]">{l.name}</p>
                          <p className="text-[10px] font-num text-[#91A2B9]">{l.symbol} · {l.timeframe} · {l.chartType}</p>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await authFetch(`/api/charts/layouts/${l.id}`, { method: 'DELETE' });
                            setLayouts((prev) => prev.filter((x) => x.id !== l.id));
                          }}
                          className="text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <button type="button" onClick={handleAddToWatchlist} disabled={!data} className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#EDF4FF] hover:bg-[#162338] cursor-pointer">
            {watchlistAddedMsg ? <Check className="h-3.5 w-3.5 text-[#20C997]" /> : <BookmarkPlus className="h-3.5 w-3.5 text-[#35BFFF]" />}
            <span>{watchlistAddedMsg || 'Watch'}</span>
          </button>

          <button type="button" onClick={handleScreenshot} disabled={rawBars.length === 0} aria-label="Export screenshot" className="rounded-lg border border-[#26364C] bg-[#101A2A] p-1.5 text-[#EDF4FF] hover:bg-[#162338] disabled:opacity-50 cursor-pointer">
            <Camera className="h-3.5 w-3.5" />
          </button>

          <button type="button" onClick={() => loadOhlc(symbol, activeTf)} disabled={loading} aria-label="Refresh chart" className="rounded-lg border border-[#26364C] bg-[#101A2A] p-1.5 text-[#EDF4FF] hover:bg-[#162338] cursor-pointer">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button type="button" onClick={toggleFullscreen} aria-label="Toggle fullscreen" className="rounded-lg border border-[#26364C] bg-[#101A2A] p-1.5 text-[#EDF4FF] hover:bg-[#162338] cursor-pointer">
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Quick Multi-Asset Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_SYMBOLS.map((item) => (
          <button
            key={item.symbol}
            type="button"
            onClick={() => setSymbol(item.symbol)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
              symbol.toUpperCase() === item.symbol.toUpperCase()
                ? 'bg-[#35BFFF] text-[#080D18]'
                : 'border border-[#26364C]/80 bg-[#101A2A] text-[#91A2B9] hover:text-[#EDF4FF]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <Panel className="overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26364C]/80 bg-[#101A2A] px-3 py-2">
          <div className="flex flex-wrap items-center gap-0.5">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTfId(tf.id)}
                className={`rounded px-2 py-1 font-num text-xs cursor-pointer ${
                  tf.id === tfId ? 'bg-[#162338] font-semibold text-[#35BFFF]' : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={chartType}
              onChange={(e) => setChartType(e.target.value as ChartKind)}
              aria-label="Chart type"
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-2.5 py-1 text-xs text-[#EDF4FF] outline-none"
            >
              {CHART_TYPES.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowIndicatorsPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                showIndicatorsPanel
                  ? 'border-[#35BFFF]/60 bg-[#35BFFF]/15 text-[#35BFFF]'
                  : 'border-[#26364C] bg-[#0B1220] text-[#CBD7E6]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Indicators</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDrawBar((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                showDrawBar || activeTool !== 'none'
                  ? 'border-[#FFB84D]/60 bg-[#FFB84D]/15 text-[#FFB84D]'
                  : 'border-[#26364C] bg-[#0B1220] text-[#CBD7E6]'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Draw ({drawings.length})</span>
            </button>

            <form onSubmit={handleAddCompare} className="flex items-center gap-1">
              <input
                value={compareInput}
                onChange={(e) => setCompareInput(e.target.value)}
                placeholder="Compare..."
                className="w-24 rounded-lg border border-[#26364C] bg-[#0B1220] px-2 py-1 text-xs text-[#EDF4FF] placeholder-[#6C809B] outline-none"
              />
              <button type="submit" disabled={compareLoading} className="rounded-lg border border-[#26364C] bg-[#162338] px-2 py-1 text-xs text-[#EDF4FF] cursor-pointer">
                +
              </button>
              {compareData ? (
                <button type="button" onClick={() => setCompareData(null)} className="text-[11px] text-[#C084FC] hover:underline cursor-pointer">
                  × {compareData.symbol}
                </button>
              ) : null}
            </form>
          </div>
        </div>

        {/* Drawing Toolbar */}
        {showDrawBar ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26364C]/70 bg-[#0D1626] px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-1">
              {DRAWING_TOOLS.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool.id);
                    setPendingPoints([]);
                  }}
                  className={`rounded px-2 py-1 text-[11px] cursor-pointer ${
                    activeTool === tool.id
                      ? 'bg-[#FFB84D] text-[#080D18] font-semibold'
                      : 'border border-[#26364C]/70 bg-[#0B1220] text-[#CBD7E6] hover:text-[#EDF4FF]'
                  }`}
                >
                  {tool.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={handleUndoDrawing} disabled={drawings.length === 0} aria-label="Undo drawing" className="rounded border border-[#26364C] p-1 text-[#CBD7E6] disabled:opacity-40 cursor-pointer">
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={handleRedoDrawing} disabled={redoStack.length === 0} aria-label="Redo drawing" className="rounded border border-[#26364C] p-1 text-[#CBD7E6] disabled:opacity-40 cursor-pointer">
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={handleClearDrawings} disabled={drawings.length === 0} className="rounded border border-[#FF5968]/40 px-2 py-1 text-[11px] text-[#FF5968] disabled:opacity-40 cursor-pointer">
                Clear
              </button>
            </div>
          </div>
        ) : null}

        {/* Full Indicators Drawer */}
        {showIndicatorsPanel ? (
          <div className="grid grid-cols-1 gap-4 border-b border-[#26364C]/80 bg-[#0D1626] p-4 text-xs md:grid-cols-3">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C809B]">Trend Overlays</p>
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-1.5 text-[#35BFFF] cursor-pointer">
                  <input type="checkbox" checked={showSmaFast} onChange={(e) => setShowSmaFast(e.target.checked)} />
                  <span>SMA {smaFastPeriod}</span>
                  <input type="number" min={2} max={200} value={smaFastPeriod} onChange={(e) => setSmaFastPeriod(Math.max(2, Number(e.target.value) || 20))} className="w-11 rounded border border-[#26364C] bg-[#0B1220] px-1 font-num text-[#EDF4FF]" />
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#FFB84D] cursor-pointer">
                  <input type="checkbox" checked={showSmaSlow} onChange={(e) => setShowSmaSlow(e.target.checked)} />
                  <span>SMA {smaSlowPeriod}</span>
                  <input type="number" min={5} max={250} value={smaSlowPeriod} onChange={(e) => setSmaSlowPeriod(Math.max(5, Number(e.target.value) || 50))} className="w-11 rounded border border-[#26364C] bg-[#0B1220] px-1 font-num text-[#EDF4FF]" />
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#648BFF] cursor-pointer">
                  <input type="checkbox" checked={showEma} onChange={(e) => setShowEma(e.target.checked)} />
                  <span>EMA</span>
                  <input type="number" min={2} max={200} value={emaPeriod} onChange={(e) => setEmaPeriod(Math.max(2, Number(e.target.value) || 12))} className="w-11 rounded border border-[#26364C] bg-[#0B1220] px-1 font-num text-[#EDF4FF]" />
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#38BDF8] cursor-pointer">
                  <input type="checkbox" checked={showWma} onChange={(e) => setShowWma(e.target.checked)} />
                  <span>WMA</span>
                  <input type="number" min={2} max={200} value={wmaPeriod} onChange={(e) => setWmaPeriod(Math.max(2, Number(e.target.value) || 20))} className="w-11 rounded border border-[#26364C] bg-[#0B1220] px-1 font-num text-[#EDF4FF]" />
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#F472B6] cursor-pointer">
                  <input type="checkbox" checked={showVwap} onChange={(e) => setShowVwap(e.target.checked)} />
                  <span>VWAP</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#CBD7E6] cursor-pointer">
                  <input type="checkbox" checked={showIchimoku} onChange={(e) => setShowIchimoku(e.target.checked)} />
                  <span>Ichimoku</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#FACC15] cursor-pointer">
                  <input type="checkbox" checked={showPsar} onChange={(e) => setShowPsar(e.target.checked)} />
                  <span>Parabolic SAR</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C809B]">Volatility &amp; Volume Overlay</p>
              <div className="flex flex-wrap gap-3 text-[#CBD7E6]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={showBb} onChange={(e) => setShowBb(e.target.checked)} />
                  <span>Bollinger (20,2)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#A78BFA] cursor-pointer">
                  <input type="checkbox" checked={showKeltner} onChange={(e) => setShowKeltner(e.target.checked)} />
                  <span>Keltner (20,2)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#2DD4BF] cursor-pointer">
                  <input type="checkbox" checked={showDonchian} onChange={(e) => setShowDonchian(e.target.checked)} />
                  <span>Donchian (20)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={showVolume} onChange={(e) => setShowVolume(e.target.checked)} />
                  <span>Volume Bars</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[#35BFFF] cursor-pointer">
                  <input type="checkbox" checked={showVolProfile} onChange={(e) => setShowVolProfile(e.target.checked)} />
                  <span>Volume Profile</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C809B]">Oscillator &amp; Volume Panels (max 3)</p>
              <div className="flex flex-wrap gap-1.5">
                {SUB_PANELS.map((sp) => {
                  const on = activeSubPanels.includes(sp.id);
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => toggleSubPanel(sp.id)}
                      className={`rounded px-2 py-1 text-[11px] cursor-pointer ${
                        on
                          ? 'bg-[#35BFFF] text-[#080D18] font-semibold'
                          : 'border border-[#26364C] bg-[#0B1220] text-[#91A2B9] hover:text-[#EDF4FF]'
                      }`}
                    >
                      {sp.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        {/* Live OHLCV Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26364C]/50 bg-[#0B1220] px-4 py-1.5 font-num text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {activeBar ? (
              <>
                <span className="text-[#91A2B9]">
                  {activeTf.intraday
                    ? new Date(activeBar.time * 1000).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                    : new Date(activeBar.time * 1000).toISOString().slice(0, 10)}
                </span>
                <span><span className="text-[#6C809B]">O </span><span className="text-[#EDF4FF]">{formatNumber(activeBar.open, 2)}</span></span>
                <span><span className="text-[#6C809B]">H </span><span className="text-[#20C997]">{formatNumber(activeBar.high, 2)}</span></span>
                <span><span className="text-[#6C809B]">L </span><span className="text-[#FF5968]">{formatNumber(activeBar.low, 2)}</span></span>
                <span><span className="text-[#6C809B]">C </span><span className="text-[#EDF4FF]">{formatNumber(activeBar.close, 2)}</span></span>
                <span><span className="text-[#6C809B]">Vol </span><span className="text-[#CBD7E6]">{activeBar.volume.toLocaleString('en-IN')}</span></span>
              </>
            ) : null}
          </div>
          {activeTool !== 'none' ? (
            <span className="text-[#FFB84D] text-[11px]">
              Drawing: {DRAWING_TOOLS.find((t) => t.id === activeTool)?.label} (click {DRAWING_TOOLS.find((t) => t.id === activeTool)?.clicks! - pendingPoints.length} point(s) on chart)
            </span>
          ) : null}
        </div>

        {/* Main Canvas + Drawing SVG Layer + Optional Volume Profile */}
        {loading ? (
          <div className="flex h-[420px] items-center justify-center bg-[#0B1220] text-sm text-[#91A2B9]">
            Loading verified OHLCV bars for {symbol}...
          </div>
        ) : rawBars.length === 0 ? (
          <div className="bg-[#0B1220] p-8">
            <EmptyState
              title={`No verified candle data available for ${symbol}`}
              description="The upstream provider returned no OHLCV candles for this symbol and timeframe. Switch symbol or timeframe (e.g. 6M or 1Y)."
              actionLabel="Load NIFTY 50"
              onAction={() => { setSymbol('^NSEI'); setTfId('6mo'); }}
            />
          </div>
        ) : (
          <div className="bg-[#0B1220]">
            <div className="relative">
              <div ref={mainContainerRef} className="w-full" />

              {/* Interactive SVG Drawing Overlay */}
              <svg
                onClick={handleOverlayClick}
                className={`absolute inset-0 h-full w-full ${
                  activeTool !== 'none' ? 'cursor-crosshair pointer-events-auto z-20' : 'pointer-events-none z-10'
                }`}
              >
                {drawings.map((d) => {
                  const p = d.payload as unknown as DrawingPayload;
                  const pts = (p?.points || []).map(projectPoint).filter(Boolean) as Array<{ x: number; y: number }>;
                  if (pts.length === 0) return null;
                  const color = p.color || '#35BFFF';
                  const a = pts[0];
                  const b = pts[1] ?? a;

                  if (d.drawingType === 'hline' || d.drawingType === 'support_resistance') {
                    return (
                      <g key={d.id}>
                        <line x1={0} x2="100%" y1={a.y} y2={a.y} stroke={color} strokeWidth={1.5} strokeDasharray={d.drawingType === 'support_resistance' ? '6 4' : undefined} />
                        {p.label ? <text x={10} y={a.y - 4} fill={color} fontSize={10} fontFamily="IBM Plex Mono">{p.label}</text> : null}
                      </g>
                    );
                  }
                  if (d.drawingType === 'vline') {
                    return <line key={d.id} x1={a.x} x2={a.x} y1={0} y2="100%" stroke={color} strokeWidth={1.5} strokeDasharray="4 4" />;
                  }
                  if (d.drawingType === 'trendline' || d.drawingType === 'ray') {
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const x2 = d.drawingType === 'ray' ? a.x + dx * 4 : b.x;
                    const y2 = d.drawingType === 'ray' ? a.y + dy * 4 : b.y;
                    return (
                      <g key={d.id}>
                        <line x1={a.x} y1={a.y} x2={x2} y2={y2} stroke={color} strokeWidth={2} />
                        <circle cx={a.x} cy={a.y} r={3} fill={color} />
                        <circle cx={b.x} cy={b.y} r={3} fill={color} />
                      </g>
                    );
                  }
                  if (d.drawingType === 'rectangle') {
                    return (
                      <rect
                        key={d.id}
                        x={Math.min(a.x, b.x)}
                        y={Math.min(a.y, b.y)}
                        width={Math.abs(b.x - a.x)}
                        height={Math.abs(b.y - a.y)}
                        fill="rgba(53,191,255,0.12)"
                        stroke={color}
                        strokeWidth={1.5}
                      />
                    );
                  }
                  if (d.drawingType === 'channel') {
                    return (
                      <g key={d.id}>
                        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={1.5} />
                        <line x1={a.x} y1={a.y + 30} x2={b.x} y2={b.y + 30} stroke={color} strokeWidth={1.5} strokeDasharray="4 3" />
                      </g>
                    );
                  }
                  if (d.drawingType === 'fib_retracement' || d.drawingType === 'fib_extension') {
                    const levels = d.drawingType === 'fib_retracement' ? [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] : [0, 0.618, 1, 1.272, 1.618];
                    return (
                      <g key={d.id}>
                        {levels.map((lv) => {
                          const y = a.y + (b.y - a.y) * lv;
                          return (
                            <g key={lv}>
                              <line x1={Math.min(a.x, b.x)} x2={Math.max(a.x, b.x) + 80} y1={y} y2={y} stroke={color} strokeWidth={1} strokeOpacity={0.75} strokeDasharray="3 3" />
                              <text x={Math.min(a.x, b.x) + 4} y={y - 2} fill={color} fontSize={9} fontFamily="IBM Plex Mono">{(lv * 100).toFixed(1)}%</text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  }
                  if (d.drawingType === 'price_range' || d.drawingType === 'date_range') {
                    const rawA = p.points[0];
                    const rawB = p.points[1] ?? rawA;
                    const priceDiff = rawB.price - rawA.price;
                    const pct = rawA.price ? (priceDiff / rawA.price) * 100 : 0;
                    const days = Math.round(Math.abs(rawB.time - rawA.time) / 86400);
                    const text = d.drawingType === 'price_range'
                      ? `${priceDiff >= 0 ? '+' : ''}${priceDiff.toFixed(2)} (${pct.toFixed(1)}%)`
                      : `${days} days`;
                    return (
                      <g key={d.id}>
                        <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.max(2, Math.abs(b.x - a.x))} height={Math.max(2, Math.abs(b.y - a.y))} fill="rgba(255,184,77,0.12)" stroke="#FFB84D" strokeDasharray="3 3" />
                        <text x={(a.x + b.x) / 2} y={Math.min(a.y, b.y) - 4} fill="#FFB84D" fontSize={10} fontFamily="IBM Plex Mono" textAnchor="middle">{text}</text>
                      </g>
                    );
                  }
                  if (d.drawingType === 'text') {
                    return (
                      <text key={d.id} x={a.x} y={a.y} fill="#EDF4FF" fontSize={11} fontWeight="bold" fontFamily="Plus Jakarta Sans">
                        {p.label || 'Note'}
                      </text>
                    );
                  }
                  return null;
                })}
              </svg>

              {/* Optional Volume Profile Horizontal Distribution Overlay */}
              {showVolProfile && indicators.volProfile.length > 0 ? (
                <div className="pointer-events-none absolute right-14 top-6 bottom-16 flex w-28 flex-col-reverse justify-between opacity-75">
                  {indicators.volProfile.map((bin) => (
                    <div key={bin.midPrice} className="flex items-center justify-end gap-1">
                      <div
                        className="h-2.5 rounded-l bg-[#35BFFF]/35 border-r border-[#35BFFF]/70"
                        style={{ width: `${Math.max(4, bin.pctOfMax)}%` }}
                      />
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Active Sub-Chart Panels */}
            {activeSubPanels.map((panelId) => {
              const def = SUB_PANELS.find((s) => s.id === panelId);
              return (
                <div key={panelId} className="border-t border-[#26364C]/80">
                  <div className="flex items-center justify-between px-4 py-1 text-[11px] font-num text-[#91A2B9]">
                    <span>{def?.label}</span>
                    <button type="button" onClick={() => toggleSubPanel(panelId)} className="text-[#6C809B] hover:text-[#EDF4FF] cursor-pointer">
                      Hide
                    </button>
                  </div>
                  <div
                    ref={(el) => {
                      subRefs.current[panelId] = el;
                    }}
                    className="w-full"
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Provenance Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#26364C]/70 bg-[#101A2A] px-4 py-2 text-[11px] text-[#91A2B9]">
          <span>
            {data?.provider || 'Yahoo Finance Chart Feed (Delayed)'} · {rawBars.length} bars · Drawings saved per account
          </span>
          <span>
            {data?.regularMarketTime ? `As of ${formatTimestamp(data.regularMarketTime)}` : 'No timestamp'} · Scroll to zoom, drag to pan
          </span>
        </div>
      </Panel>
    </div>
  );
}

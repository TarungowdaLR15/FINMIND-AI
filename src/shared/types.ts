export type AppMode = 'learn' | 'pro';
export type ExplanationLevel = 'simple' | 'detailed' | 'professional';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type AssetClass =
  | 'equity'
  | 'mutual_fund'
  | 'etf'
  | 'bond'
  | 'gold'
  | 'cash'
  | 'digital_asset';

export type NavSection =
  | 'command'
  | 'briefing'
  | 'overview'
  | 'markets'
  | 'explorer'
  | 'charts'
  | 'heatmap'
  | 'screener'
  | 'watchlists'
  | 'news'
  | 'calendar'
  | 'wealth'
  | 'allocation'
  | 'performance'
  | 'transactions'
  | 'mutualfunds'
  | 'risk'
  | 'goals'
  | 'intelligence'
  | 'research'
  | 'documents'
  | 'insights'
  | 'alerts'
  | 'lab'
  | 'backtest'
  | 'journal'
  | 'academy'
  | 'tutor'
  | 'calculators'
  | 'settings'
  | 'preferences'
  | 'datahealth';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  appMode: AppMode;
  experienceLevel: ExperienceLevel;
  preferredCurrency: string;
  primaryMarket: string;
  onboardingCompleted: boolean;
  aiMemoryConsent: boolean;
  followedSectors: string[];
  createdAt: string;
}

export interface Citation {
  title: string;
  url: string;
}

export interface MarketIndexQuote {
  symbol: string;
  name: string;
  region: string;
  currency: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  status: string;
  asOf: string;
  sourceUrl?: string;
}

export interface MarketSnapshotResponse {
  region: string;
  provider: string;
  dataStatus: 'search_grounded' | 'delayed' | 'historical' | 'unavailable';
  retrievedAt: string;
  note: string;
  indices: MarketIndexQuote[];
  citations: Citation[];
}

export interface NewsArticleItem {
  id: number;
  headline: string;
  summary: string;
  publisher: string;
  sourceUrl: string;
  category: string;
  region: string;
  relatedSymbols: string[];
  sentiment?: 'positive' | 'negative' | 'neutral' | 'mixed';
  sentimentNote?: string;
  importantFacts?: string[];
  affectedSectors?: string[];
  marketRelevance?: string;
  publishedAt: string;
  retrievedAt: string;
  updatedAt?: string;
  isSaved?: boolean;
  isRead?: boolean;
}

export interface BriefingItem {
  id: number;
  sessionType: 'pre_open' | 'intraday' | 'post_close';
  title: string;
  summary: string;
  keyPoints: string[];
  citations: Citation[];
  provider: string;
  generatedAt: string;
}

export interface HoldingSummary {
  symbol: string;
  assetName: string;
  assetClass: AssetClass;
  sector: string;
  currency: string;
  quantity: number;
  averageCost: number;
  investedCost: number;
  realizedPnl: number;
  totalFees: number;
  allocationPct: number;
}

export interface PortfolioTransactionItem {
  id: number;
  portfolioId: number;
  symbol: string;
  assetName: string;
  assetClass: AssetClass;
  sector: string;
  txType: 'buy' | 'sell';
  quantity: string;
  price: string;
  fees: string;
  currency: string;
  executedAt: string;
  notes: string;
}

export interface PortfolioSummary {
  id: number;
  name: string;
  description: string;
  currency: string;
  createdAt: string;
  totalInvested: number;
  totalRealizedPnl: number;
  totalFees: number;
  holdingsCount: number;
  holdings: HoldingSummary[];
  transactions: PortfolioTransactionItem[];
  sectorAllocation: Array<{ name: string; value: number; pct: number }>;
  assetAllocation: Array<{ name: string; value: number; pct: number }>;
  concentrationHhi: number;
}

export interface GoalItem {
  id: number;
  title: string;
  category: string;
  targetAmount: string;
  currentAmount: string;
  monthlyContribution: string;
  expectedReturnPct: string;
  targetDate: string;
}

export interface BudgetEntryItem {
  id: number;
  title: string;
  entryType: 'income' | 'expense' | 'liability';
  category: string;
  amount: string;
  entryDate: string;
  notes: string;
}

export interface WatchlistItem {
  id: number;
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  currency: string;
  sortOrder: number;
  addedAt: string;
}

export interface WatchlistGroup {
  id: number;
  name: string;
  createdAt: string;
  items: WatchlistItem[];
}

export interface LearningProgressItem {
  lessonSlug: string;
  completed: boolean;
  quizScore: number | null;
  quizTotal: number | null;
  completedAt: string | null;
}

export interface AiConversationItem {
  id: number;
  title: string;
  persona: 'analyst' | 'tutor' | 'research' | 'portfolio' | 'document';
  explanationLevel: ExplanationLevel;
  updatedAt: string;
}

export interface AiMessageItem {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  createdAt: string;
}

export interface UploadedDocItem {
  id: number;
  title: string;
  docType: string;
  fileName: string;
  summary: string;
  keyMetrics: Array<{ label: string; value: string; citation: string }>;
  createdAt: string;
}

export interface AlertRuleItem {
  id: number;
  symbol: string;
  conditionType: string;
  thresholdValue: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  notificationType: string;
  isRead: boolean;
  createdAt: string;
}

export interface VirtualAccountSummary {
  id: number;
  name: string;
  startingCapital: number;
  cashBalance: number;
  currency: string;
  createdAt: string;
  holdings: Array<{
    symbol: string;
    assetName: string;
    quantity: number;
    averageCost: number;
    costBasis: number;
    realizedPnl: number;
  }>;
  orders: Array<{
    id: number;
    symbol: string;
    assetName: string;
    side: 'buy' | 'sell';
    quantity: string;
    fillPrice: string;
    fees: string;
    priceSource: string;
    notes: string;
    executedAt: string;
  }>;
  totalCostBasis: number;
  totalRealizedPnl: number;
}

export interface JournalEntryItem {
  id: number;
  symbol: string;
  title: string;
  thesis: string;
  risks: string;
  lessons: string;
  sentiment: 'bullish' | 'neutral' | 'bearish';
  createdAt: string;
  updatedAt: string;
}

// ── Phase 2 Interfaces ────────────────────────────────────────────────────────
export interface InstrumentItem {
  id?: number;
  symbol: string;
  name: string;
  exchange: string;
  category:
    | 'equity'
    | 'index'
    | 'etf'
    | 'mutual_fund'
    | 'bond'
    | 'treasury'
    | 'commodity'
    | 'fx'
    | 'crypto'
    | 'derivatives';
  sector: string;
  region: string;
  currency: string;
  provider: string;
  isSupported: boolean;
  marketStatus: string;
  freshnessStatus: string;
  lastPrice: number | null;
  lastChangePct: number | null;
  weight: number;
  lastUpdatedAt: string | null;
}

export interface EconomicEventItem {
  id: number;
  title: string;
  country: string;
  currency: string;
  category: string;
  eventDate: string;
  eventTime: string;
  timezone: string;
  impact: 'High' | 'Medium' | 'Low';
  previousValue: string;
  forecastValue: string;
  actualValue: string;
  revisedValue: string;
  status: 'pending' | 'released' | 'revised' | 'unavailable';
  sourceName: string;
  sourceUrl: string;
  notes: string;
  aiExplanation: string;
  affectedSectors: string[];
  relatedSymbols: string[];
  retrievedAt: string;
  updatedAt: string;
}

export interface ChartDrawingItem {
  id: number;
  symbol: string;
  drawingType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface ChartLayoutItem {
  id: number;
  name: string;
  symbol: string;
  chartType: string;
  timeframe: string;
  indicators: Record<string, unknown>;
  compareSymbol: string;
  updatedAt: string;
}

export interface SyncRunItem {
  id: number;
  jobName: string;
  provider: string;
  status: 'ok' | 'partial' | 'error';
  recordsProcessed: number;
  recordsInserted: number;
  duplicatesSkipped: number;
  errorMessage: string;
  startedAt: string;
  finishedAt: string | null;
}

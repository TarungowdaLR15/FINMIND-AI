import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { NavSection } from '../shared/types.ts';

interface CommandItem {
  id: NavSection;
  label: string;
  section: string;
  keywords: string;
}

const ITEMS: CommandItem[] = [
  { id: 'command', label: 'Financial Command Center', section: 'Overview', keywords: 'home dashboard terminal' },
  { id: 'briefing', label: 'Daily Market Briefing', section: 'Overview', keywords: 'pre open intraday post close' },
  { id: 'overview', label: 'My Financial Overview', section: 'Overview', keywords: 'net worth cash flow savings' },
  { id: 'markets', label: 'Global Markets', section: 'Market Intelligence', keywords: 'nifty sensex sp500 nasdaq' },
  { id: 'explorer', label: 'Stock Explorer', section: 'Market Intelligence', keywords: 'company lookup research ticker' },
  { id: 'charts', label: 'Advanced Charts', section: 'Market Intelligence', keywords: 'candlestick tradingview rsi macd sma ema bollinger' },
  { id: 'heatmap', label: 'Market Heatmap', section: 'Market Intelligence', keywords: 'sectors gainers losers performance' },
  { id: 'screener', label: 'Stock Screener', section: 'Market Intelligence', keywords: 'filter rsi sma50 atr technical' },
  { id: 'watchlists', label: 'Watchlists', section: 'Market Intelligence', keywords: 'track symbols nse bse' },
  { id: 'news', label: 'Financial News', section: 'Market Intelligence', keywords: 'breaking rbi sebi earnings' },
  { id: 'calendar', label: 'Economic Calendar', section: 'Market Intelligence', keywords: 'fed rbi cpi gdp pmi macro' },
  { id: 'wealth', label: 'Portfolio Overview', section: 'My Wealth', keywords: 'holdings ledger portfolio' },
  { id: 'allocation', label: 'Asset Allocation', section: 'My Wealth', keywords: 'pie donut sector stock currency' },
  { id: 'performance', label: 'Portfolio Performance', section: 'My Wealth', keywords: 'pnl unrealized mark to market' },
  { id: 'transactions', label: 'Transactions', section: 'My Wealth', keywords: 'buy sell ledger history' },
  { id: 'mutualfunds', label: 'Mutual Funds & SIP', section: 'My Wealth', keywords: 'etf sip exposure' },
  { id: 'risk', label: 'Risk Analytics', section: 'My Wealth', keywords: 'hhi concentration exposure' },
  { id: 'goals', label: 'Financial Goals', section: 'My Wealth', keywords: 'retirement home education target' },
  { id: 'intelligence', label: 'FINMIND AI Assistant', section: 'AI Intelligence', keywords: 'chat analyst research' },
  { id: 'research', label: 'Company Research', section: 'AI Intelligence', keywords: 'fundamental memo analysis' },
  { id: 'documents', label: 'Financial Documents', section: 'AI Intelligence', keywords: 'annual report pdf statement' },
  { id: 'insights', label: 'AI Market Insights', section: 'AI Intelligence', keywords: 'thesis grounded commentary' },
  { id: 'alerts', label: 'Alerts', section: 'AI Intelligence', keywords: 'rules notifications reminders' },
  { id: 'lab', label: 'Paper Trading (Simulated)', section: 'FINMIND Lab', keywords: 'virtual orders practice' },
  { id: 'backtest', label: 'Strategy Backtesting', section: 'FINMIND Lab', keywords: 'equity curve drawdown sma rsi' },
  { id: 'journal', label: 'Investment Journal', section: 'FINMIND Lab', keywords: 'thesis notes lessons' },
  { id: 'academy', label: 'Financial Academy', section: 'Learn', keywords: 'lessons levels quiz beginner' },
  { id: 'tutor', label: 'AI Finance Tutor', section: 'Learn', keywords: 'learn explain concept' },
  { id: 'calculators', label: 'Interactive Calculators', section: 'Learn', keywords: 'sip compound interest cagr emi inflation' },
  { id: 'settings', label: 'Profile', section: 'Settings', keywords: 'account user' },
  { id: 'preferences', label: 'Preferences', section: 'Settings', keywords: 'mode currency privacy' },
  { id: 'datahealth', label: 'Data Source Health', section: 'Settings', keywords: 'feeds status yahoo gemini postgres' },
];

export function CommandPalette({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (target: NavSection) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = ITEMS.filter(
    (item) =>
      !q ||
      item.label.toLowerCase().includes(q) ||
      item.section.toLowerCase().includes(q) ||
      item.keywords.includes(q)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#04070E]/75 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick navigation"
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#26364C] bg-[#101A2A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#26364C] px-4 py-3">
          <Search className="h-4 w-4 text-[#91A2B9]" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to charts, heatmap, screener, allocation, backtest..."
            className="w-full bg-transparent text-sm text-[#EDF4FF] placeholder-[#91A2B9] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded p-1 text-[#91A2B9] hover:text-[#EDF4FF] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-[#91A2B9]">
              No matching workspaces.
            </p>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-[#162338] cursor-pointer"
              >
                <span className="font-medium text-[#EDF4FF]">{item.label}</span>
                <span className="text-xs text-[#91A2B9]">{item.section}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

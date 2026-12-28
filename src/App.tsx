import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Calculator,
  Calendar,
  CandlestickChart,
  Compass,
  FileSearch,
  FileText,
  Filter,
  FlaskConical,
  Globe,
  GraduationCap,
  Grid3x3,
  History,
  LayoutDashboard,
  LineChart,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Newspaper,
  NotebookPen,
  PieChart,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Target,
  TrendingUp,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { AcademyView } from './components/AcademyView.tsx';
import { AdvancedChartsView } from './components/AdvancedChartsView.tsx';
import { AlertsView } from './components/AlertsView.tsx';
import { BacktestingView } from './components/BacktestingView.tsx';
import { CalculatorsView } from './components/CalculatorsView.tsx';
import { CommandCenter } from './components/CommandCenter.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { DataHealthCentreView } from './components/DataHealthCentreView.tsx';
import { DocumentsView } from './components/DocumentsView.tsx';
import { EconomicCalendarView } from './components/EconomicCalendarView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { IntelligenceView } from './components/IntelligenceView.tsx';
import { LabView } from './components/LabView.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { MarketHeatmapView } from './components/MarketHeatmapView.tsx';
import { MarketsView } from './components/MarketsView.tsx';
import { NewsBriefingsView } from './components/NewsBriefingsView.tsx';
import { OnboardingModal } from './components/OnboardingModal.tsx';
import { PortfolioAnalyticsView } from './components/PortfolioAnalyticsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { StockScreenerView } from './components/StockScreenerView.tsx';
import { ErrorBanner } from './components/UiPrimitives.tsx';
import { WatchlistsView } from './components/WatchlistsView.tsx';
import { WealthView } from './components/WealthView.tsx';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { formatNumber } from './shared/financeMath.ts';
import type { NavSection, UserProfile } from './shared/types.ts';

interface NavGroup {
  label: string;
  items: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

interface TickerItem {
  symbol: string;
  name: string;
  price: number | null;
  changePct: number | null;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'command', label: 'Financial Command Center', icon: LayoutDashboard },
      { id: 'briefing', label: 'Daily Market Briefing', icon: Newspaper },
      { id: 'overview', label: 'My Financial Overview', icon: Wallet },
    ],
  },
  {
    label: 'MARKET INTELLIGENCE',
    items: [
      { id: 'markets', label: 'Global Markets', icon: Globe },
      { id: 'explorer', label: 'Stock Explorer', icon: Compass },
      { id: 'charts', label: 'Advanced Charts', icon: CandlestickChart },
      { id: 'heatmap', label: 'Market Heatmap', icon: Grid3x3 },
      { id: 'screener', label: 'Stock Screener', icon: Filter },
      { id: 'watchlists', label: 'Watchlists', icon: ListChecks },
      { id: 'news', label: 'Financial News', icon: FileText },
      { id: 'calendar', label: 'Economic Calendar', icon: Calendar },
    ],
  },
  {
    label: 'MY WEALTH',
    items: [
      { id: 'wealth', label: 'Portfolio Overview', icon: Briefcase },
      { id: 'allocation', label: 'Asset Allocation', icon: PieChart },
      { id: 'performance', label: 'Portfolio Performance', icon: TrendingUp },
      { id: 'transactions', label: 'Transactions', icon: Receipt },
      { id: 'mutualfunds', label: 'Mutual Funds & SIP', icon: BarChart3 },
      { id: 'risk', label: 'Risk Analytics', icon: ShieldAlert },
      { id: 'goals', label: 'Financial Goals', icon: Target },
    ],
  },
  {
    label: 'AI INTELLIGENCE',
    items: [
      { id: 'intelligence', label: 'FINMIND AI Assistant', icon: MessageSquare },
      { id: 'research', label: 'Company Research', icon: FileSearch },
      { id: 'documents', label: 'Financial Documents', icon: FileText },
      { id: 'insights', label: 'AI Market Insights', icon: Sparkles },
      { id: 'alerts', label: 'Alerts', icon: Bell },
    ],
  },
  {
    label: 'FINMIND LAB',
    items: [
      { id: 'lab', label: 'Paper Trading', icon: FlaskConical },
      { id: 'backtest', label: 'Strategy Backtesting', icon: LineChart },
      { id: 'journal', label: 'Investment Journal', icon: NotebookPen },
    ],
  },
  {
    label: 'LEARN',
    items: [
      { id: 'academy', label: 'Financial Academy', icon: BookOpen },
      { id: 'tutor', label: 'AI Finance Tutor', icon: GraduationCap },
      { id: 'calculators', label: 'Interactive Calculators', icon: Calculator },
    ],
  },
  {
    label: 'SETTINGS',
    items: [
      { id: 'settings', label: 'Profile', icon: User },
      { id: 'preferences', label: 'Preferences', icon: Sliders },
      { id: 'datahealth', label: 'Data Source Health', icon: Activity },
    ],
  },
];

const SECTION_LABELS: Record<NavSection, string> = {
  command: 'Overview / Financial Command Center',
  briefing: 'Overview / Daily Market Briefing',
  overview: 'Overview / My Financial Overview',
  markets: 'Market Intelligence / Global Markets',
  explorer: 'Market Intelligence / Stock Explorer',
  charts: 'Market Intelligence / Advanced Charts',
  heatmap: 'Market Intelligence / Market Heatmap',
  screener: 'Market Intelligence / Stock Screener',
  watchlists: 'Market Intelligence / Watchlists',
  news: 'Market Intelligence / Financial News',
  calendar: 'Market Intelligence / Economic Calendar',
  wealth: 'My Wealth / Portfolio Overview',
  allocation: 'My Wealth / Asset Allocation',
  performance: 'My Wealth / Portfolio Performance',
  transactions: 'My Wealth / Transactions',
  mutualfunds: 'My Wealth / Mutual Funds & SIP',
  risk: 'My Wealth / Risk Analytics',
  goals: 'My Wealth / Financial Goals',
  intelligence: 'AI Intelligence / FINMIND AI Assistant',
  research: 'AI Intelligence / Company Research',
  documents: 'AI Intelligence / Financial Documents',
  insights: 'AI Intelligence / AI Market Insights',
  alerts: 'AI Intelligence / Alerts',
  lab: 'FINMIND Lab / Paper Trading (Simulated)',
  backtest: 'FINMIND Lab / Strategy Backtesting (Simulated)',
  journal: 'FINMIND Lab / Investment Journal',
  academy: 'Learn / Financial Academy',
  tutor: 'Learn / AI Finance Tutor',
  calculators: 'Learn / Interactive Calculators',
  settings: 'Settings / Profile',
  preferences: 'Settings / Preferences',
  datahealth: 'Settings / Data Source Health',
};

export default function App() {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('command');
  const [selectedChartSymbol, setSelectedChartSymbol] = useState('^NSEI');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [docContextId, setDocContextId] = useState<number | null>(null);
  const [ticker, setTicker] = useState<TickerItem[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProfileError(null);
        setTicker([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!fbUser) return;
    let active = true;
    setProfileError(null);
    authFetch('/api/me')
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load your account.');
        return json.user as UserProfile;
      })
      .then((user) => {
        if (active) setProfile(user);
      })
      .catch((err) => {
        if (active) {
          setProfileError(err instanceof Error ? err.message : 'Unable to reach server.');
        }
      });
    return () => {
      active = false;
    };
  }, [fbUser]);

  // Fetch real delayed global index ticker strip
  useEffect(() => {
    if (!profile) return;
    let active = true;
    authFetch('/api/markets/heatmap?universe=indices&range=5d')
      .then((r) => r.json())
      .then((j) => {
        if (active && Array.isArray(j.rows)) {
          setTicker(
            j.rows.map((r: TickerItem) => ({
              symbol: r.symbol,
              name: r.name,
              price: r.price,
              changePct: r.changePct,
            }))
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setSection('command');
    setMobileMenuOpen(false);
  };

  const handleUpdateProfile = async (patch: Partial<UserProfile>) => {
    const res = await authFetch('/api/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Could not update preferences.');
    setProfile(json.user);
  };

  const handleNavigate = (target: NavSection) => {
    setSection(target);
    setMobileMenuOpen(false);
    if (target !== 'intelligence') setDocContextId(null);
  };

  const handleOpenChart = (symbol: string) => {
    setSelectedChartSymbol(symbol);
    setSection('charts');
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080D18] text-sm text-[#91A2B9]">
        Loading FINMIND AI 2.0...
      </div>
    );
  }

  if (!fbUser) {
    return (
      <LandingPage
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#080D18] px-6 text-center">
        <p className="font-display text-lg font-semibold text-[#EDF4FF]">FINMIND AI 2.0</p>
        {profileError ? (
          <div className="w-full max-w-md space-y-4">
            <ErrorBanner message={profileError} />
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-lg border border-[#26364C] px-4 py-2 text-xs text-[#EDF4FF] cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#91A2B9]">Connecting to your financial intelligence terminal...</p>
        )}
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1220]">
      <div className="flex items-center justify-between border-b border-[#26364C]/80 px-5 py-4">
        <button
          type="button"
          onClick={() => handleNavigate('command')}
          className="flex items-baseline gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <span className="font-display text-lg font-bold tracking-tight text-[#EDF4FF]">
            FINMIND AI
          </span>
          <span className="font-num text-[11px] font-semibold text-[#35BFFF]">2.0</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="rounded p-1 text-[#91A2B9] hover:text-[#EDF4FF] lg:hidden cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-[10px] font-semibold tracking-wider text-[#6C809B]">
              {group.label}
            </p>
            <div className="mt-1.5 space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#162338] text-[#EDF4FF]'
                        : 'text-[#91A2B9] hover:bg-[#101A2A] hover:text-[#EDF4FF]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#35BFFF]' : 'text-[#6C809B]'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[#26364C]/80 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#EDF4FF]">
              {profile.displayName || profile.email}
            </p>
            <p className="truncate text-[11px] text-[#91A2B9]">
              {profile.preferredCurrency} · {profile.appMode === 'learn' ? 'Learn' : 'Pro'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="rounded-lg p-2 text-[#91A2B9] hover:bg-[#162338] hover:text-[#FF5968] cursor-pointer shrink-0"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  void History;
  void Settings;

  return (
    <div className="flex min-h-screen bg-[#080D18] text-[#EDF4FF]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#26364C]/80 lg:block sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#04070E]/75"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 border-r border-[#26364C]">{sidebarContent}</aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-[#26364C]/80 bg-[#080D18]/95 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation"
                className="rounded-lg border border-[#26364C] p-1.5 text-[#CBD7E6] lg:hidden cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="truncate text-xs font-medium text-[#91A2B9]">
                {SECTION_LABELS[section]}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleNavigate('charts')}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#101A2A] px-2.5 py-1.5 text-xs text-[#CBD7E6] hover:text-[#35BFFF] cursor-pointer whitespace-nowrap"
              >
                <CandlestickChart className="h-3.5 w-3.5 text-[#35BFFF]" />
                <span>Charts</span>
              </button>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#101A2A] px-3 py-1.5 text-xs text-[#91A2B9] hover:text-[#EDF4FF] cursor-pointer whitespace-nowrap"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jump</span>
                <span className="font-num text-[10px] text-[#6C809B]">⌘K</span>
              </button>

              <div className="inline-flex items-center rounded-lg border border-[#26364C] bg-[#101A2A] p-0.5">
                <button
                  type="button"
                  onClick={() => handleUpdateProfile({ appMode: 'learn' })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    profile.appMode === 'learn'
                      ? 'bg-[#35BFFF] text-[#080D18]'
                      : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                  }`}
                >
                  Learn
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateProfile({ appMode: 'pro' })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    profile.appMode === 'pro'
                      ? 'bg-[#35BFFF] text-[#080D18]'
                      : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                  }`}
                >
                  Pro
                </button>
              </div>
            </div>
          </div>

          {/* Verified Global Index Ticker Strip */}
          {ticker.length > 0 ? (
            <div className="flex items-center gap-5 overflow-x-auto border-t border-[#26364C]/50 bg-[#0B1220] px-4 py-1.5 sm:px-6">
              {ticker.slice(0, 8).map((t) => {
                const up = (t.changePct ?? 0) >= 0;
                return (
                  <button
                    key={t.symbol}
                    type="button"
                    onClick={() => handleOpenChart(t.symbol)}
                    className="inline-flex shrink-0 items-center gap-2 font-num text-[11px] hover:opacity-80 cursor-pointer whitespace-nowrap"
                  >
                    <span className="font-semibold text-[#CBD7E6]">{t.name}</span>
                    <span className="text-[#EDF4FF]">
                      {t.price !== null ? formatNumber(t.price, 1) : '—'}
                    </span>
                    {t.changePct !== null ? (
                      <span className={up ? 'text-[#20C997]' : 'text-[#FF5968]'}>
                        {up ? '▲ +' : '▼ '}
                        {t.changePct.toFixed(2)}%
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <ErrorBoundary resetKey={section}>
          {section === 'command' && (
            <CommandCenter
              user={profile}
              onNavigate={handleNavigate}
              onOpenChart={handleOpenChart}
            />
          )}
          {(section === 'briefing' || section === 'news') && (
            <NewsBriefingsView onOpenChart={handleOpenChart} />
          )}
          {section === 'overview' && (
            <WealthView currency={profile.preferredCurrency} initialTab="budget" />
          )}

          {section === 'markets' && (
            <MarketsView onOpenChart={handleOpenChart} defaultFocus="markets" />
          )}
          {section === 'explorer' && (
            <MarketsView onOpenChart={handleOpenChart} defaultFocus="explorer" />
          )}
          {section === 'charts' && (
            <AdvancedChartsView
              initialSymbol={selectedChartSymbol}
              onSymbolChange={setSelectedChartSymbol}
            />
          )}
          {section === 'heatmap' && <MarketHeatmapView onOpenChart={handleOpenChart} />}
          {section === 'screener' && <StockScreenerView onOpenChart={handleOpenChart} />}
          {section === 'watchlists' && <WatchlistsView onOpenChart={handleOpenChart} />}
          {section === 'calendar' && <EconomicCalendarView onOpenChart={handleOpenChart} />}

          {(section === 'wealth' || section === 'transactions') && (
            <WealthView currency={profile.preferredCurrency} initialTab="portfolios" />
          )}
          {section === 'allocation' && (
            <PortfolioAnalyticsView
              mode="allocation"
              currency={profile.preferredCurrency}
              onNavigate={handleNavigate}
              onOpenChart={handleOpenChart}
            />
          )}
          {section === 'performance' && (
            <PortfolioAnalyticsView
              mode="performance"
              currency={profile.preferredCurrency}
              onNavigate={handleNavigate}
              onOpenChart={handleOpenChart}
            />
          )}
          {section === 'mutualfunds' && (
            <PortfolioAnalyticsView
              mode="mutualfunds"
              currency={profile.preferredCurrency}
              onNavigate={handleNavigate}
              onOpenChart={handleOpenChart}
            />
          )}
          {section === 'risk' && (
            <PortfolioAnalyticsView
              mode="risk"
              currency={profile.preferredCurrency}
              onNavigate={handleNavigate}
              onOpenChart={handleOpenChart}
            />
          )}
          {section === 'goals' && (
            <WealthView currency={profile.preferredCurrency} initialTab="goals" />
          )}

          {section === 'intelligence' && (
            <IntelligenceView initialDocumentId={docContextId} initialPersona="analyst" />
          )}
          {section === 'research' && (
            <IntelligenceView initialDocumentId={null} initialPersona="research" />
          )}
          {section === 'insights' && (
            <IntelligenceView initialDocumentId={null} initialPersona="analyst" />
          )}
          {section === 'tutor' && (
            <IntelligenceView initialDocumentId={null} initialPersona="tutor" />
          )}
          {section === 'documents' && (
            <DocumentsView
              onAskAboutDoc={(id) => {
                setDocContextId(id);
                setSection('intelligence');
              }}
            />
          )}
          {section === 'alerts' && <AlertsView />}

          {section === 'lab' && (
            <LabView initialTab="paper" currency={profile.preferredCurrency} />
          )}
          {section === 'backtest' && <BacktestingView />}
          {section === 'journal' && (
            <LabView initialTab="journal" currency={profile.preferredCurrency} />
          )}

          {section === 'academy' && <AcademyView onNavigate={handleNavigate} />}
          {section === 'calculators' && (
            <CalculatorsView currency={profile.preferredCurrency} />
          )}

          {(section === 'settings' || section === 'preferences') && (
            <SettingsView
              user={profile}
              onUpdateProfile={handleUpdateProfile}
              onSignOut={handleSignOut}
            />
          )}
          {section === 'datahealth' && <DataHealthCentreView />}
          </ErrorBoundary>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={handleNavigate}
      />

      {!profile.onboardingCompleted ? (
        <OnboardingModal user={profile} onComplete={handleUpdateProfile} />
      ) : null}
    </div>
  );
}

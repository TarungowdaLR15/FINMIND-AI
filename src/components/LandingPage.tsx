import { ArrowRight, ShieldCheck } from 'lucide-react';
import { ErrorBanner } from './UiPrimitives.tsx';

export function LandingPage({
  onSignIn,
  signingIn,
  authError,
  onClearError,
}: {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  onClearError: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#080D18] text-[#EDF4FF]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#26364C]/70 bg-[#080D18]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#EDF4FF] whitespace-nowrap shrink-0"
          >
            FINMIND AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#91A2B9]">
            <a href="#ecosystems" className="hover:text-[#EDF4FF] transition-colors whitespace-nowrap shrink-0">
              Ecosystem
            </a>
            <a href="#markets" className="hover:text-[#EDF4FF] transition-colors whitespace-nowrap shrink-0">
              Markets
            </a>
            <a href="#academy" className="hover:text-[#EDF4FF] transition-colors whitespace-nowrap shrink-0">
              Academy
            </a>
            <a href="#integrity" className="hover:text-[#EDF4FF] transition-colors whitespace-nowrap shrink-0">
              Data Integrity
            </a>
          </nav>

          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] transition-colors hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main id="top">
        {authError ? (
          <div className="mx-auto max-w-7xl px-6 pt-5">
            <ErrorBanner message={authError} onDismiss={onClearError} />
          </div>
        ) : null}

        {/* Hero Split */}
        <section className="mx-auto max-w-7xl px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium tracking-wide text-[#35BFFF]">
                India &amp; global financial intelligence
              </p>
              <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-[#EDF4FF] sm:text-5xl [text-wrap:balance] leading-[1.1]">
                Understand money. Master markets. Build intelligence.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#91A2B9]">
                One connected workspace uniting a 10-level financial academy, search-grounded Indian and global market intelligence, persistent portfolio accounting, cited AI document research, and isolated paper trading.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#35BFFF] px-5 py-3 text-sm font-semibold text-[#080D18] transition-colors hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <span>{signingIn ? 'Connecting Google Account...' : 'Continue with Google'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="#ecosystems"
                  className="rounded-lg border border-[#26364C] px-5 py-3 text-sm font-medium text-[#EDF4FF] transition-colors hover:bg-[#101A2A] whitespace-nowrap"
                >
                  Explore ecosystem
                </a>
              </div>

              <p className="mt-6 text-xs text-[#91A2B9]">
                Learn Mode for clarity · Pro Mode for institutional depth · PostgreSQL-backed records
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-[#26364C] bg-[#101A2A]">
                <img
                  src="/src/assets/images/hero_fintech_terminal_1798448511749.jpg"
                  alt="Modern Mumbai institutional financial research floor overlooking twilight skyline"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#080D18]/85 via-[#080D18]/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6">
                  <p className="font-display text-sm font-semibold text-[#EDF4FF]">
                    Built on verified records, never fabricated quotes.
                  </p>
                  <p className="mt-1 text-xs text-[#CBD7E6]">
                    Search-grounded briefings · Weighted-average cost ledger · Strictly separated simulation lab
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Honest Platform Scope Strip */}
          <div className="mt-16 grid grid-cols-2 gap-6 border-t border-[#26364C]/80 pt-8 md:grid-cols-4">
            <div>
              <p className="font-num text-2xl font-semibold text-[#EDF4FF]">5</p>
              <p className="mt-1 text-xs text-[#91A2B9]">Connected ecosystems in one workspace</p>
            </div>
            <div>
              <p className="font-num text-2xl font-semibold text-[#EDF4FF]">10</p>
              <p className="mt-1 text-xs text-[#91A2B9]">Progressive academy levels with quizzes</p>
            </div>
            <div>
              <p className="font-num text-2xl font-semibold text-[#EDF4FF]">3</p>
              <p className="mt-1 text-xs text-[#91A2B9]">AI explanation depths (Simple to Pro)</p>
            </div>
            <div>
              <p className="font-num text-2xl font-semibold text-[#EDF4FF]">0</p>
              <p className="mt-1 text-xs text-[#91A2B9]">Fabricated prices or fake holdings</p>
            </div>
          </div>
        </section>

        {/* Ecosystem Overview */}
        <section id="ecosystems" className="border-t border-[#26364C]/70 bg-[#0B1220] py-20">
          <div className="mx-auto max-w-7xl px-6">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#EDF4FF] [text-wrap:balance]">
              Five connected intelligence workspaces
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-[#91A2B9]">
              Every module shares a single authenticated PostgreSQL foundation, preserving real investment history separately from simulated practice.
            </p>

            <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  num: '01.',
                  title: 'FINMIND Learn',
                  desc: 'Ten progressive modules from budgeting and NSE/BSE market structure to DCF valuation, diversification math, and macro drawdowns.',
                },
                {
                  num: '02.',
                  title: 'FINMIND Markets',
                  desc: 'Search-grounded Indian and global index snapshots, deduplicated financial news ingestion, session briefings, and persistent watchlists.',
                },
                {
                  num: '03.',
                  title: 'FINMIND Wealth',
                  desc: 'Real personal portfolio accounting with weighted-average cost basis, realized P&L, HHI concentration, goal projections, and cash-flow budgeting.',
                },
                {
                  num: '04.',
                  title: 'FINMIND Intelligence',
                  desc: 'Multi-thread conversational analyst, finance tutor, grounded company research memos, and financial document extraction with verbatim citations.',
                },
                {
                  num: '05.',
                  title: 'FINMIND Lab',
                  desc: 'Explicitly labeled simulated paper trading with atomic virtual cash validation, paired with a structured investment thesis journal.',
                },
                {
                  num: '06.',
                  title: 'Financial Playground',
                  desc: 'Deterministic calculators for SIP, compound interest, inflation-adjusted value, CAGR, and loan EMI—computed cleanly with exact math.',
                },
              ].map((item) => (
                <div key={item.num} className="border-t border-[#26364C] pt-5">
                  <p className="font-num text-xs text-[#35BFFF]">{item.num}</p>
                  <h3 className="mt-2 font-display text-lg font-semibold text-[#EDF4FF]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#91A2B9]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Markets + Academy Visual Feature */}
        <section id="academy" className="mx-auto max-w-7xl px-6 py-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-[#26364C] bg-[#101A2A]">
                <img
                  src="/src/assets/images/academy_wealth_visual_1798448513474.jpg"
                  alt="Architectural obsidian glass and titanium ascending planes symbolizing disciplined compounding"
                  referrerPolicy="no-referrer"
                  className="aspect-video w-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-6" id="markets">
              <p className="text-xs font-medium text-[#35BFFF]">Dual-mode experience</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#EDF4FF] [text-wrap:balance]">
                A beginner never feels lost. An experienced investor never feels restricted.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#91A2B9]">
                Switch anytime between Learn Mode and Pro Mode. Both read from the exact same underlying calculations, ledger records, and cited market sources—adjusting only the clarity of explanation and workspace density.
              </p>
              <div id="integrity" className="mt-6 flex items-start gap-3 rounded-xl border border-[#26364C] bg-[#101A2A] p-4">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#20C997]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[#EDF4FF]">Honest data provenance</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#91A2B9]">
                    Every retrieved quote, news story, and research memo displays its source URL, retrieval timestamp, and freshness type. Unavailable feeds are reported honestly—never backfilled with random numbers.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#26364C]/70 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-xs text-[#91A2B9] sm:flex-row">
          <span>FINMIND AI — Educational and research intelligence platform. Not regulated investment advice.</span>
          <button
            type="button"
            onClick={onSignIn}
            className="text-[#35BFFF] hover:underline underline-offset-2 cursor-pointer"
          >
            Sign in to workspace
          </button>
        </div>
      </footer>
    </div>
  );
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AcademyLesson {
  slug: string;
  level: number;
  title: string;
  subtitle: string;
  durationMinutes: number;
  category: string;
  simpleExplanation: string;
  detailedExplanation: string;
  professionalExplanation: string;
  formula?: { label: string; expression: string; note: string };
  example: string;
  keyTerms: Array<{ term: string; definition: string }>;
  quiz: QuizQuestion[];
}

export const ACADEMY_LESSONS: AcademyLesson[] = [
  {
    slug: 'money-budgeting-savings',
    level: 1,
    title: 'Money Management, Budgeting & Savings',
    subtitle: 'Build cash-flow clarity, emergency reserves, and savings velocity.',
    durationMinutes: 8,
    category: 'Foundations',
    simpleExplanation:
      'Think of your income like water entering a tank. Budgeting decides how much goes to essential living costs, how much enjoys life today, and how much stays safely in the tank to grow your future.',
    detailedExplanation:
      'Effective personal finance starts with tracking net income after taxes, separating fixed obligations from discretionary spending, and automating savings first. A widely used baseline is 50% needs, 30% wants, and 20% savings/debt reduction—adjusted for cost of living and financial goals.',
    professionalExplanation:
      'Household liquidity management optimizes the personal free-cash-flow margin: FCF = After-Tax Income − Core Living Expenses − Debt Service. Maintaining 6–12 months of core expenses in liquid, low-volatility instruments (savings accounts, T-Bills, or liquid funds) prevents forced liquidation of growth assets during macro drawdowns.',
    formula: {
      label: 'Savings Rate',
      expression: 'Savings Rate (%) = ((Income − Total Expenses) ÷ Income) × 100',
      note: 'Measures how quickly your cash flow converts into investable capital.',
    },
    example:
      'If your monthly take-home pay is ₹60,000 and total spending is ₹42,000, you retain ₹18,000—a 30% savings rate. Targeting a 6-month emergency reserve requires ₹2,52,000 in liquid savings.',
    keyTerms: [
      { term: 'Emergency Fund', definition: 'Liquid cash reserved solely for unexpected shocks such as job loss or medical bills.' },
      { term: 'Savings Rate', definition: 'Percentage of after-tax income kept unspent and available for goals or investing.' },
      { term: 'Fixed vs Variable Expense', definition: 'Fixed costs (rent, EMI) stay constant; variable costs (dining, travel) fluctuate monthly.' },
    ],
    quiz: [
      {
        id: 'l1-q1',
        question: 'Where should a 6-month emergency fund primarily be held?',
        options: [
          'Volatile small-cap stocks for maximum return',
          'Liquid, low-volatility instruments like high-yield savings or liquid funds',
          'Illiquid long-term real estate',
          'Speculative leveraged derivatives',
        ],
        correctIndex: 1,
        explanation: 'Emergency reserves prioritize capital preservation and immediate liquidity over high returns.',
      },
      {
        id: 'l1-q2',
        question: 'If net monthly income is ₹80,000 and monthly expenses are ₹60,000, what is the savings rate?',
        options: ['20%', '25%', '33%', '75%'],
        correctIndex: 1,
        explanation: '(80,000 − 60,000) / 80,000 = 20,000 / 80,000 = 25%.',
      },
    ],
  },
  {
    slug: 'stock-market-fundamentals',
    level: 2,
    title: 'Stock Market Fundamentals',
    subtitle: 'Understand equity ownership, bid-ask pricing, and market capitalization.',
    durationMinutes: 10,
    category: 'Foundations',
    simpleExplanation:
      'A share of stock is a tiny piece of ownership in a real company. When a business earns more profits and grows over years, its shares usually become more valuable to buyers.',
    detailedExplanation:
      'Stocks trade on regulated exchanges where buyers submit bid prices and sellers submit ask prices. The last traded price reflects the equilibrium of current supply and demand, influenced by earnings expectations, interest rates, and sentiment. Market capitalization equals share price multiplied by total diluted shares outstanding.',
    professionalExplanation:
      'Public equity represents a residual claim on corporate cash flows after debt service and taxes. Equity valuation reflects discounted future free cash flows to equity (FCFE) plus terminal value. Microstructure factors—bid-ask spread, order-book depth, and impact cost—govern execution efficiency across market-cap tiers.',
    formula: {
      label: 'Market Capitalization',
      expression: 'Market Cap = Share Price × Total Shares Outstanding',
      note: 'Share price alone never tells you if a company is large or expensive.',
    },
    example:
      'A company trading at ₹500 with 10 crore shares has a market cap of ₹5,000 crore—five times larger than a company trading at ₹1,000 with 1 crore shares (₹1,000 crore).',
    keyTerms: [
      { term: 'Bid-Ask Spread', definition: 'Gap between the highest price a buyer will pay and the lowest price a seller accepts.' },
      { term: 'Liquidity', definition: 'How easily an asset can be bought or sold without moving its market price.' },
      { term: 'Residual Claim', definition: 'Shareholders receive profits and assets only after lenders and creditors are paid.' },
    ],
    quiz: [
      {
        id: 'l2-q1',
        question: 'Which company has the larger market capitalization?',
        options: [
          'Share price ₹2,000 with 1 crore shares',
          'Share price ₹300 with 10 crore shares',
          'Both are equal',
          'Cannot determine from this data',
        ],
        correctIndex: 1,
        explanation: '₹300 × 10 crore = ₹3,000 crore, larger than ₹2,000 × 1 crore = ₹2,000 crore.',
      },
    ],
  },
  {
    slug: 'nse-bse-nifty-sensex-ipos',
    level: 3,
    title: 'NSE, BSE, NIFTY, SENSEX & IPOs',
    subtitle: 'Navigate India’s equity market infrastructure, indices, and primary offerings.',
    durationMinutes: 11,
    category: 'Indian Markets',
    simpleExplanation:
      'NSE and BSE are India’s main stock marketplaces. NIFTY 50 and SENSEX act like report cards tracking the top large companies so you can see the market’s overall mood at a glance.',
    detailedExplanation:
      'The National Stock Exchange (NSE) and Bombay Stock Exchange (BSE) operate under SEBI regulation using T+1 settlement. NIFTY 50 tracks 50 major free-float market-cap weighted companies on NSE, while SENSEX tracks 30 blue-chip firms on BSE. Companies raise public capital for the first time via an Initial Public Offering (IPO) in the primary market before listing on the secondary market.',
    professionalExplanation:
      'Free-float market-cap weighting excludes promoter and locked-in stakes so index weights mirror investable institutional capacity. Primary market price discovery occurs through book-building with Qualified Institutional Buyers (QIBs), Non-Institutional Investors (NIIs), and retail tranches. Post-listing, T+1 rolling settlement and clearing corporations mitigate counterparty default risk.',
    example:
      'When reading a SEBI DRHP (Draft Red Herring Prospectus) before an IPO, distinguish fresh issue proceeds (funds entering the business for growth/debt reduction) from an Offer for Sale (existing shareholders exiting).',
    keyTerms: [
      { term: 'SEBI', definition: 'Securities and Exchange Board of India, the statutory regulator protecting investors and overseeing exchanges.' },
      { term: 'Free-Float Weight', definition: 'Index weighting using only shares readily available for public trading.' },
      { term: 'T+1 Settlement', definition: 'Shares and cash settle one business day after trade execution.' },
    ],
    quiz: [
      {
        id: 'l3-q1',
        question: 'In an IPO, what happens with proceeds from a Fresh Issue?',
        options: [
          'They go to the company’s balance sheet for business purposes',
          'They go solely to the stock exchange',
          'They are refunded automatically to retail bidders',
          'They pay promoter personal expenses',
        ],
        correctIndex: 0,
        explanation: 'Fresh issue capital raises new equity for the company, unlike an Offer for Sale (OFS) where existing holders sell shares.',
      },
    ],
  },
  {
    slug: 'stocks-bonds-etfs-mutual-funds',
    level: 4,
    title: 'Stocks, Bonds, ETFs & Mutual Funds',
    subtitle: 'Compare ownership vs lending instruments and pooled investment vehicles.',
    durationMinutes: 10,
    category: 'Instruments',
    simpleExplanation:
      'Buying a stock makes you a part-owner; buying a bond makes you a lender. Mutual funds and ETFs are baskets holding dozens of stocks or bonds so you do not have to pick them individually.',
    detailedExplanation:
      'Equities offer higher long-term growth potential with higher volatility. Bonds provide fixed or floating coupon income and principal repayment at maturity, sensitive to interest rate changes and credit risk. Mutual funds are priced once daily at NAV and support automated SIPs, while ETFs trade intraday on exchanges like shares—typically tracking passive indices at low expense ratios.',
    professionalExplanation:
      'Total return decomposition differs across asset classes: equities derive return from dividend yield, earnings growth, and multiple expansion/contraction; fixed income return is governed by yield-to-maturity, modified duration, convexity, and credit spread dynamics. Pooled vehicle selection requires evaluating tracking error, expense ratio drag, tax efficiency, and secondary-market liquidity.',
    example:
      'A passive NIFTY 50 index ETF charging 0.05% per year holds the same 50 companies as an index mutual fund charging 0.20%, while trading continuously during market hours with a demat account.',
    keyTerms: [
      { term: 'NAV', definition: 'Net Asset Value: total fund assets minus liabilities divided by total units outstanding.' },
      { term: 'Expense Ratio', definition: 'Annual percentage fee charged by a fund for management and administration.' },
      { term: 'Duration Risk', definition: 'Sensitivity of a bond’s price to changes in prevailing interest rates.' },
    ],
    quiz: [
      {
        id: 'l4-q1',
        question: 'When prevailing interest rates rise sharply, what typically happens to existing fixed-rate bond prices?',
        options: ['They rise proportionally', 'They fall', 'They stay unchanged forever', 'They convert into equity'],
        correctIndex: 1,
        explanation: 'Existing lower-coupon bonds become less attractive than newly issued higher-coupon bonds, so their market prices drop.',
      },
    ],
  },
  {
    slug: 'sip-nav-cagr-compounding',
    level: 5,
    title: 'SIP, NAV, CAGR & Compounding',
    subtitle: 'Master time value of money, rupee-cost averaging, and annualized returns.',
    durationMinutes: 12,
    category: 'Mathematics',
    simpleExplanation:
      'Compounding means your returns start earning returns of their own. Investing a fixed amount every month (SIP) helps build wealth steadily without trying to guess the best day to buy.',
    detailedExplanation:
      'A Systematic Investment Plan (SIP) automates periodic investing across market ups and downs, purchasing more units when prices dip and fewer when prices rise—known as rupee-cost averaging. CAGR (Compound Annual Growth Rate) summarizes multi-year growth as a smooth annual percentage, while XIRR is required for irregular cash-flow dates like SIP installments.',
    professionalExplanation:
      'Time-weighted returns (TWR) isolate manager performance from external cash flows, whereas money-weighted returns (XIRR / IRR) measure actual investor experience. Over multi-decade horizons, exponential compounding makes fee drag and inflation erosion decisive variables: real CAGR ≈ ((1 + nominal) / (1 + inflation)) − 1.',
    formula: {
      label: 'Compound Annual Growth Rate',
      expression: 'CAGR = (Ending Value ÷ Beginning Value)^(1 ÷ Years) − 1',
      note: 'Use XIRR instead of simple CAGR when cash flows occur periodically (like SIPs).',
    },
    example:
      'Doubling ₹1,00,000 to ₹2,00,000 over 6 years yields a CAGR of (2)^(1/6) − 1 ≈ 12.25% per year.',
    keyTerms: [
      { term: 'Rupee-Cost Averaging', definition: 'Buying fixed-rupee amounts periodically so average cost smooths across market cycles.' },
      { term: 'XIRR', definition: 'Extended Internal Rate of Return accounting for exact dates of multiple deposits and withdrawals.' },
      { term: 'Real Return', definition: 'Investment return remaining after subtracting inflation.' },
    ],
    quiz: [
      {
        id: 'l5-q1',
        question: 'Which metric best measures the annualized return of a monthly SIP?',
        options: ['Simple average return', 'XIRR', 'P/E Ratio', 'Current Ratio'],
        correctIndex: 1,
        explanation: 'XIRR accurately weights every monthly cash flow by the exact duration it stayed invested.',
      },
    ],
  },
  {
    slug: 'financial-statements',
    level: 6,
    title: 'Reading Financial Statements',
    subtitle: 'Connect the Income Statement, Balance Sheet, and Cash Flow Statement.',
    durationMinutes: 14,
    category: 'Analysis',
    simpleExplanation:
      'Every public company publishes three reports: how much money it earned this period (Profit & Loss), what it owns and owes today (Balance Sheet), and actual cash moving in and out (Cash Flow).',
    detailedExplanation:
      'Revenue minus operating expenses and taxes produces Net Profit—but accounting profit uses accruals, not always cash. The Balance Sheet enforces Assets = Liabilities + Equity. The Cash Flow Statement reconciles net profit back to real cash from Operating, Investing, and Financing activities. Consistently weak operating cash flow compared to net profit is an important warning sign.',
    professionalExplanation:
      'Working-capital discipline (DSO, DIO, DPO and cash conversion cycle) bridges accrual earnings and free cash flow (FCF = CFO − CapEx). Analysts scrutinize deferred revenue, capitalized R&D, off-balance-sheet leases, and promoter pledges in footnotes to evaluate earnings quality and balance-sheet solvency.',
    formula: {
      label: 'Free Cash Flow',
      expression: 'FCF = Cash Flow from Operations − Capital Expenditures',
      note: 'Cash available to repay debt, pay dividends, buy back shares, or reinvest.',
    },
    keyTerms: [
      { term: 'Operating Cash Flow', definition: 'Actual cash generated by core business operations during a period.' },
      { term: 'Balance Sheet Equation', definition: 'Total Assets always equal Total Liabilities plus Shareholders’ Equity.' },
      { term: 'CapEx', definition: 'Capital expenditure used to buy, build, or maintain long-term physical/digital assets.' },
    ],
    example:
      'A firm reporting ₹500 Cr profit but only ₹120 Cr operating cash flow due to surging unpaid receivables warrants closer scrutiny before assuming strong cash generation.',
    quiz: [
      {
        id: 'l6-q1',
        question: 'Which statement reveals whether reported profits actually turned into cash from core operations?',
        options: ['Balance Sheet alone', 'Cash Flow Statement', 'Dividend Notice', 'Shareholding Table'],
        correctIndex: 1,
        explanation: 'The Cash Flow Statement separates accrual accounting from true cash inflows and outflows.',
      },
    ],
  },
  {
    slug: 'fundamental-analysis',
    level: 7,
    title: 'Fundamental Analysis & Valuation',
    subtitle: 'Evaluate profitability, return ratios, leverage, and valuation multiples.',
    durationMinutes: 15,
    category: 'Analysis',
    simpleExplanation:
      'Fundamental analysis asks two questions: Is this a healthy, high-quality business? And is the current price fair compared to the profits and cash it produces?',
    detailedExplanation:
      'Key profitability ratios include ROE (return on shareholders’ equity) and ROCE (return on total capital employed, useful when companies carry debt). Debt-to-equity gauges financial leverage. Valuation multiples such as P/E (Price/Earnings), P/B (Price/Book, critical for banks), and EV/EBITDA must always be compared relative to growth, capital intensity, and industry peers—never in isolation.',
    professionalExplanation:
      'DuPont decomposition separates ROE into Net Profit Margin × Asset Turnover × Financial Leverage, revealing whether returns come from pricing power or risky debt. Cross-check P/E against forward earnings quality, ROIC vs WACC spread (economic value added), and sensitivity matrices in DCF valuation.',
    formula: {
      label: 'Return on Equity',
      expression: 'ROE (%) = (Net Income ÷ Average Shareholders’ Equity) × 100',
      note: 'Compare alongside Debt-to-Equity so leverage does not mask weak margins.',
    },
    example:
      'A bank is commonly evaluated on P/B and ROE rather than EV/EBITDA because deposits and loans are raw operating materials rather than traditional corporate debt.',
    keyTerms: [
      { term: 'P/E Ratio', definition: 'Price paid per ₹1 of annual earnings per share.' },
      { term: 'ROCE', definition: 'EBIT divided by Capital Employed (Equity + Debt), measuring efficiency across total capital.' },
      { term: 'Margin of Safety', definition: 'Buying at a meaningful discount to estimated intrinsic value to cushion uncertainty.' },
    ],
    quiz: [
      {
        id: 'l7-q1',
        question: 'Why should analysts pair ROE with Debt-to-Equity?',
        options: [
          'They measure the exact same thing',
          'High debt can artificially inflate ROE while raising solvency risk',
          'Debt always lowers ROE',
          'SEBI prohibits reading ROE alone',
        ],
        correctIndex: 1,
        explanation: 'Shrinking equity via heavy borrowing boosts ROE mechanically even if underlying operating profitability is flat.',
      },
    ],
  },
  {
    slug: 'technical-analysis',
    level: 8,
    title: 'Technical Analysis & Price Structure',
    subtitle: 'Understand trend structure, moving averages, RSI, and volatility.',
    durationMinutes: 12,
    category: 'Markets',
    simpleExplanation:
      'Technical analysis studies past price charts and trading volume to observe whether buyers or sellers are currently in control—without claiming to predict the future with certainty.',
    detailedExplanation:
      'Trend-following indicators like 50-day and 200-day moving averages smooth daily noise. Momentum oscillators like RSI (Relative Strength Index, 0–100) measure the speed of recent price moves. Volume confirms whether a breakout has broad participation. Technical tools work best as risk-management and timing frameworks alongside sound position sizing.',
    professionalExplanation:
      'Systematic trend and mean-reversion signals require strict out-of-sample testing, accounting for slippage, commissions, look-ahead bias, and regime shifts. Average True Range (ATR) normalizes stop-loss distances and volatility-adjusted position sizing across instruments.',
    formula: {
      label: 'Relative Strength Index',
      expression: 'RSI = 100 − [100 ÷ (1 + Average Gain ÷ Average Loss)]',
      note: 'Traditionally uses a 14-period window; readings >70 signal stretched upward momentum, not an automatic reversal.',
    },
    example:
      'During strong uptrends, an index can remain above RSI 70 for weeks—treating an overbought label as a guaranteed sell signal often exits winning trends early.',
    keyTerms: [
      { term: 'SMA / EMA', definition: 'Simple vs Exponential Moving Average; EMA weights recent prices more heavily.' },
      { term: 'ATR', definition: 'Average True Range measuring typical price volatility per period.' },
      { term: 'Look-Ahead Bias', definition: 'Backtesting error caused by inadvertently using future information unavailable at trade time.' },
    ],
    quiz: [
      {
        id: 'l8-q1',
        question: 'What is the primary flaw known as look-ahead bias in backtesting?',
        options: [
          'Using historical brokerage fees',
          'Using information that would not have been known at the moment of the trade',
          'Rebalancing annually',
          'Comparing against NIFTY 50',
        ],
        correctIndex: 1,
        explanation: 'Look-ahead bias makes simulated strategies appear artificially profitable and unachievable live.',
      },
    ],
  },
  {
    slug: 'portfolio-management-diversification',
    level: 9,
    title: 'Portfolio Management & Diversification',
    subtitle: 'Allocate capital across uncorrelated assets and rebalance with discipline.',
    durationMinutes: 14,
    category: 'Wealth',
    simpleExplanation:
      'Diversification means not putting all your eggs in one basket—mixing different asset types and sectors so one bad event does not wipe out your entire plan.',
    detailedExplanation:
      'True diversification blends assets with low or negative return correlation (for example, domestic equities, high-grade debt, gold, and global equities). Periodic rebalancing trims assets that grew far beyond their target weight and adds to underweighted assets, enforcing a disciplined buy-low, sell-high habit.',
    professionalExplanation:
      'Portfolio variance depends on individual volatilities and pairwise covariances: σp² = wᵀΣw. Herfindahl-Hirschman Index (HHI = Σwᵢ²) quantifies concentration risk explicitly; lowering HHI reduces idiosyncratic drawdown exposure without relying on opaque arbitrary scores.',
    formula: {
      label: 'Concentration (HHI)',
      expression: 'HHI = Σ (Holding Weight %)²',
      note: '10,000 = 100% in one holding. 1,000 or lower generally reflects broad diversification.',
    },
    example:
      'An equal-weight portfolio of 10 holdings (10% each) has HHI = 10 × 10² = 1,000. A portfolio with 70% in one stock and 30% in another has HHI = 4,900 + 900 = 5,800.',
    keyTerms: [
      { term: 'Correlation', definition: 'Statistical measure (−1 to +1) of how two assets move relative to one another.' },
      { term: 'Rebalancing', definition: 'Periodically restoring portfolio weights to target strategic asset allocation.' },
      { term: 'Idiosyncratic Risk', definition: 'Company- or sector-specific risk reducible through diversification.' },
    ],
    quiz: [
      {
        id: 'l9-q1',
        question: 'Which portfolio has the lowest concentration risk (lowest HHI)?',
        options: [
          '100% in one bank stock (HHI = 10,000)',
          '50% / 50% across two stocks (HHI = 5,000)',
          '10 equal 10% positions across sectors (HHI = 1,000)',
          '80% in one IT stock and 20% in another (HHI = 6,800)',
        ],
        correctIndex: 2,
        explanation: 'Lower HHI reflects less capital concentrated in any single position.',
      },
    ],
  },
  {
    slug: 'risk-management-macroeconomics',
    level: 10,
    title: 'Advanced Risk Management & Macroeconomics',
    subtitle: 'Connect central bank policy, inflation, FX, drawdowns, and position sizing.',
    durationMinutes: 16,
    category: 'Mastery',
    simpleExplanation:
      'Big forces like interest rates, inflation, and currency moves act like weather across every market. Managing risk means ensuring your financial plan can survive stormy seasons intact.',
    detailedExplanation:
      'Central banks (such as RBI and the Federal Reserve) steer inflation and growth through policy rates and liquidity operations. Rising inflation raises discount rates and pressures long-duration growth stocks. At the portfolio level, maximum drawdown measures the steepest peak-to-trough drop—remember that a 50% loss requires a 100% gain just to break even.',
    professionalExplanation:
      'Cross-asset macro regimes hinge on growth vs inflation surprises. Risk budgeting controls tail loss via volatility targeting, maximum drawdown limits, stress-testing historical shocks, and currency-hedging decisions for international allocations. Asymmetric drawdown recovery math: Required Gain = Drawdown ÷ (1 − Drawdown).',
    formula: {
      label: 'Drawdown Recovery Math',
      expression: 'Gain Needed to Recover = Loss % ÷ (1 − Loss %)',
      note: 'A 20% drop needs +25%; a 50% drop needs +100% to return to even.',
    },
    example:
      'If a portfolio falls from ₹10,00,000 to ₹6,00,000 (−40%), it needs a +66.7% gain (₹4,00,000 / ₹6,00,000) simply to recover its starting value.',
    keyTerms: [
      { term: 'Maximum Drawdown', definition: 'Largest observed percentage decline from a historical peak to a subsequent trough.' },
      { term: 'Repo Rate', definition: 'Benchmark interest rate at which the RBI lends short-term funds to commercial banks.' },
      { term: 'Scenario Stress Test', definition: 'Evaluating portfolio behavior under adverse macro shocks such as rate spikes or FX swings.' },
    ],
    quiz: [
      {
        id: 'l10-q1',
        question: 'If an investment declines by 50%, what gain is required to get back to breakeven?',
        options: ['50%', '75%', '100%', '25%'],
        correctIndex: 2,
        explanation: 'Loss / (1 − Loss) = 0.50 / 0.50 = 1.00 = 100% gain needed.',
      },
    ],
  },
];

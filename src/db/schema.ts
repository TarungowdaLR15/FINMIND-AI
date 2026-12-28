import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ── Users & Access ────────────────────────────────────────────────────────────
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  photoUrl: text('photo_url').default(''),
  appMode: text('app_mode').notNull().default('learn'), // 'learn' | 'pro'
  experienceLevel: text('experience_level').notNull().default('beginner'), // 'beginner' | 'intermediate' | 'advanced'
  preferredCurrency: text('preferred_currency').notNull().default('INR'),
  primaryMarket: text('primary_market').notNull().default('IN'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  aiMemoryConsent: boolean('ai_memory_consent').notNull().default(true),
  followedSectors: jsonb('followed_sectors').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ── Watchlists ────────────────────────────────────────────────────────────────
export const watchlists = pgTable(
  'watchlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_watchlists_user_id').on(table.userId)]
);

export const watchlistItems = pgTable(
  'watchlist_items',
  {
    id: serial('id').primaryKey(),
    watchlistId: integer('watchlist_id')
      .references(() => watchlists.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    name: text('name').notNull(),
    exchange: text('exchange').notNull().default('NSE'),
    sector: text('sector').notNull().default('Diversified'),
    currency: text('currency').notNull().default('INR'),
    sortOrder: integer('sort_order').notNull().default(0),
    addedAt: timestamp('added_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_watchlist_symbol').on(table.watchlistId, table.symbol),
    index('idx_watchlist_items_user').on(table.userId),
  ]
);

// ── Real Personal Wealth & Portfolios (strictly separate from Paper Trading) ──
export const portfolios = pgTable(
  'portfolios',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_portfolios_user_id').on(table.userId)]
);

export const portfolioTransactions = pgTable(
  'portfolio_transactions',
  {
    id: serial('id').primaryKey(),
    portfolioId: integer('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    assetName: text('asset_name').notNull(),
    assetClass: text('asset_class').notNull().default('equity'), // equity | mutual_fund | etf | bond | gold | cash | digital_asset
    sector: text('sector').notNull().default('General'),
    txType: text('tx_type').notNull(), // buy | sell
    quantity: numeric('quantity', { precision: 20, scale: 6 }).notNull(),
    price: numeric('price', { precision: 20, scale: 4 }).notNull(),
    fees: numeric('fees', { precision: 20, scale: 4 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    executedAt: timestamp('executed_at', { withTimezone: true }).notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_portfolio_tx_portfolio').on(table.portfolioId),
    index('idx_portfolio_tx_user').on(table.userId),
  ]
);

export const financialGoals = pgTable(
  'financial_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    category: text('category').notNull().default('wealth'), // emergency | retirement | education | home | wealth | debt
    targetAmount: numeric('target_amount', { precision: 20, scale: 2 }).notNull(),
    currentAmount: numeric('current_amount', { precision: 20, scale: 2 }).notNull().default('0'),
    monthlyContribution: numeric('monthly_contribution', { precision: 20, scale: 2 }).notNull().default('0'),
    expectedReturnPct: numeric('expected_return_pct', { precision: 6, scale: 2 }).notNull().default('10.00'),
    targetDate: text('target_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_goals_user_id').on(table.userId)]
);

export const budgetEntries = pgTable(
  'budget_entries',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    entryType: text('entry_type').notNull(), // income | expense | liability
    category: text('category').notNull().default('General'),
    amount: numeric('amount', { precision: 20, scale: 2 }).notNull(),
    entryDate: text('entry_date').notNull(), // YYYY-MM-DD
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_budget_user_id').on(table.userId)]
);

// ── Learning Ecosystem ────────────────────────────────────────────────────────
export const learningProgress = pgTable(
  'learning_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lessonSlug: text('lesson_slug').notNull(),
    completed: boolean('completed').notNull().default(false),
    quizScore: integer('quiz_score'),
    quizTotal: integer('quiz_total'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_learning_user_lesson').on(table.userId, table.lessonSlug),
    index('idx_learning_user_id').on(table.userId),
  ]
);

// ── Market Snapshots, Daily News & Briefings ──────────────────────────────────
export const marketSnapshots = pgTable('market_snapshots', {
  id: serial('id').primaryKey(),
  cacheKey: text('cache_key').notNull().unique(),
  region: text('region').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  provider: text('provider').notNull(),
  dataStatus: text('data_status').notNull().default('search_grounded'), // live | delayed | historical | search_grounded | unavailable
  retrievedAt: timestamp('retrieved_at', { withTimezone: true }).defaultNow().notNull(),
});

export const newsArticles = pgTable(
  'news_articles',
  {
    id: serial('id').primaryKey(),
    urlHash: text('url_hash').notNull().unique(),
    headline: text('headline').notNull(),
    summary: text('summary').notNull(),
    publisher: text('publisher').notNull(),
    sourceUrl: text('source_url').notNull(),
    category: text('category').notNull(),
    region: text('region').notNull().default('india'), // india | global
    relatedSymbols: jsonb('related_symbols').$type<string[]>().notNull().default([]),
    sentiment: text('sentiment').notNull().default('neutral'), // positive | negative | neutral | mixed
    sentimentNote: text('sentiment_note').notNull().default(''),
    importantFacts: jsonb('important_facts').$type<string[]>().notNull().default([]),
    affectedSectors: jsonb('affected_sectors').$type<string[]>().notNull().default([]),
    marketRelevance: text('market_relevance').notNull().default(''),
    publishedAt: text('published_at').notNull(),
    retrievedAt: timestamp('retrieved_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_news_category').on(table.category)]
);

export const savedArticles = pgTable(
  'saved_articles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    articleId: integer('article_id')
      .references(() => newsArticles.id, { onDelete: 'cascade' })
      .notNull(),
    isRead: boolean('is_read').notNull().default(false),
    savedAt: timestamp('saved_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_saved_user_article').on(table.userId, table.articleId)]
);

export const marketBriefings = pgTable('market_briefings', {
  id: serial('id').primaryKey(),
  sessionType: text('session_type').notNull(), // pre_open | intraday | post_close
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  keyPoints: jsonb('key_points').$type<string[]>().notNull().default([]),
  citations: jsonb('citations').$type<Array<{ title: string; url: string }>>().notNull().default([]),
  provider: text('provider').notNull(),
  generatedAt: timestamp('generated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ── AI Research Conversations & Documents ─────────────────────────────────────
export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    persona: text('persona').notNull().default('analyst'), // analyst | tutor | research | portfolio | document
    explanationLevel: text('explanation_level').notNull().default('detailed'), // simple | detailed | professional
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_ai_conv_user').on(table.userId)]
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => aiConversations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // user | assistant
    content: text('content').notNull(),
    citations: jsonb('citations').$type<Array<{ title: string; url: string }>>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_ai_msg_conv').on(table.conversationId)]
);

export const uploadedDocuments = pgTable(
  'uploaded_documents',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    docType: text('doc_type').notNull().default('annual_report'),
    fileName: text('file_name').notNull(),
    extractedText: text('extracted_text').notNull(),
    summary: text('summary').notNull().default(''),
    keyMetrics: jsonb('key_metrics').$type<Array<{ label: string; value: string; citation: string }>>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_docs_user_id').on(table.userId)]
);

// ── Alerts & Notifications ────────────────────────────────────────────────────
export const alertRules = pgTable(
  'alert_rules',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    conditionType: text('condition_type').notNull(), // price_above | price_below | news_event | portfolio_concentration | goal_milestone
    thresholdValue: text('threshold_value').notNull(),
    notes: text('notes').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_alerts_user_id').on(table.userId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    notificationType: text('notification_type').notNull().default('info'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user_id').on(table.userId)]
);

// ── Paper Trading Lab (SIMULATED — strictly isolated from real portfolios) ────
export const virtualAccounts = pgTable(
  'virtual_accounts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    startingCapital: numeric('starting_capital', { precision: 20, scale: 2 }).notNull(),
    cashBalance: numeric('cash_balance', { precision: 20, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_virtual_accounts_user').on(table.userId)]
);

export const simulatedOrders = pgTable(
  'simulated_orders',
  {
    id: serial('id').primaryKey(),
    accountId: integer('account_id')
      .references(() => virtualAccounts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    assetName: text('asset_name').notNull(),
    side: text('side').notNull(), // buy | sell
    quantity: numeric('quantity', { precision: 20, scale: 6 }).notNull(),
    fillPrice: numeric('fill_price', { precision: 20, scale: 4 }).notNull(),
    fees: numeric('fees', { precision: 20, scale: 4 }).notNull().default('0'),
    priceSource: text('price_source').notNull().default('user_entered_simulated'),
    notes: text('notes').notNull().default(''),
    executedAt: timestamp('executed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_sim_orders_account').on(table.accountId)]
);

export const investmentJournal = pgTable(
  'investment_journal',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull().default(''),
    title: text('title').notNull(),
    thesis: text('thesis').notNull(),
    risks: text('risks').notNull().default(''),
    lessons: text('lessons').notNull().default(''),
    sentiment: text('sentiment').notNull().default('neutral'), // bullish | neutral | bearish
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_journal_user_id').on(table.userId)]
);

// ── Audit Logs ────────────────────────────────────────────────────────────────
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_audit_user_id').on(table.userId)]
);

// ── Phase 2: Searchable Instrument Universe ───────────────────────────────────
export const instruments = pgTable(
  'instruments',
  {
    id: serial('id').primaryKey(),
    symbol: text('symbol').notNull().unique(),
    name: text('name').notNull(),
    exchange: text('exchange').notNull(),
    category: text('category').notNull(), // equity | index | etf | mutual_fund | bond | treasury | commodity | fx | crypto | derivatives
    sector: text('sector').notNull().default('General'),
    region: text('region').notNull().default('Global'),
    currency: text('currency').notNull().default('USD'),
    provider: text('provider').notNull().default('Yahoo Finance Chart Feed (Delayed)'),
    isSupported: boolean('is_supported').notNull().default(true),
    marketStatus: text('market_status').notNull().default('delayed'), // live | delayed | historical | unavailable
    freshnessStatus: text('freshness_status').notNull().default('catalog'), // fresh | stale | catalog | unavailable
    lastPrice: numeric('last_price', { precision: 20, scale: 4 }),
    lastChangePct: numeric('last_change_pct', { precision: 10, scale: 2 }),
    weight: integer('weight').notNull().default(5),
    lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_instruments_category').on(table.category),
    index('idx_instruments_region').on(table.region),
  ]
);

// ── Phase 2: Economic & Market Calendar ───────────────────────────────────────
export const economicEvents = pgTable(
  'economic_events',
  {
    id: serial('id').primaryKey(),
    eventHash: text('event_hash').notNull().unique(),
    title: text('title').notNull(),
    country: text('country').notNull(),
    currency: text('currency').notNull().default(''),
    category: text('category').notNull().default('Macro'), // monetary_policy | inflation | gdp | labor | pmi | earnings | ipo | dividend | split | holiday | fiscal | speeches
    eventDate: text('event_date').notNull(), // YYYY-MM-DD or approximate period
    eventTime: text('event_time').notNull().default('TBA'),
    timezone: text('timezone').notNull().default('IST / UTC'),
    impact: text('impact').notNull().default('Medium'), // High | Medium | Low
    previousValue: text('previous_value').notNull().default('—'),
    forecastValue: text('forecast_value').notNull().default('—'),
    actualValue: text('actual_value').notNull().default('—'),
    revisedValue: text('revised_value').notNull().default('—'),
    status: text('status').notNull().default('pending'), // pending | released | revised | unavailable
    sourceName: text('source_name').notNull().default('Verified Web Source'),
    sourceUrl: text('source_url').notNull().default(''),
    notes: text('notes').notNull().default(''),
    aiExplanation: text('ai_explanation').notNull().default(''),
    affectedSectors: jsonb('affected_sectors').$type<string[]>().notNull().default([]),
    relatedSymbols: jsonb('related_symbols').$type<string[]>().notNull().default([]),
    retrievedAt: timestamp('retrieved_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_econ_events_country').on(table.country),
    index('idx_econ_events_date').on(table.eventDate),
  ]
);

// ── Phase 2: Saved Chart Drawings & Layouts ───────────────────────────────────
export const chartDrawings = pgTable(
  'chart_drawings',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    drawingType: text('drawing_type').notNull(), // trendline | hline | vline | ray | fib_retracement | fib_extension | rectangle | channel | text | price_range | date_range | support_resistance
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_chart_drawings_user_sym').on(table.userId, table.symbol)]
);

export const chartLayouts = pgTable(
  'chart_layouts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    symbol: text('symbol').notNull(),
    chartType: text('chart_type').notNull().default('candlestick'),
    timeframe: text('timeframe').notNull().default('6mo'),
    indicators: jsonb('indicators').$type<Record<string, unknown>>().notNull().default({}),
    compareSymbol: text('compare_symbol').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_chart_layouts_user').on(table.userId)]
);

// ── Phase 2: Central Data Synchronization Runs & Provider Health ──────────────
export const syncRuns = pgTable(
  'sync_runs',
  {
    id: serial('id').primaryKey(),
    jobName: text('job_name').notNull(), // instruments | news | economic_calendar | market_snapshot
    provider: text('provider').notNull(),
    status: text('status').notNull().default('ok'), // ok | partial | error
    recordsProcessed: integer('records_processed').notNull().default(0),
    recordsInserted: integer('records_inserted').notNull().default(0),
    duplicatesSkipped: integer('duplicates_skipped').notNull().default(0),
    errorMessage: text('error_message').notNull().default(''),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [index('idx_sync_runs_job').on(table.jobName)]
);

// ── Global Stock Master Database (Decoupled from Quote-Provider Coverage) ────
export const datasetSources = pgTable('dataset_sources', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  license: text('license').notNull().default('Review Required'),
  licenseStatus: text('license_status').notNull().default('review_required'), // verified_open | mit_code_review_required | verified_restricted | commercial_not_enabled
  sourceUrl: text('source_url').notNull(),
  sourceType: text('source_type').notNull().default('reference'), // regulator | exchange | community_reference | identifier_mapping | quote_provider
  status: text('status').notNull().default('active'), // active | blocked | not_enabled | error
  recordCount: integer('record_count').notNull().default(0),
  notes: text('notes').notNull().default(''),
  lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const stockExchanges = pgTable(
  'stock_exchanges',
  {
    mic: text('mic').primaryKey(), // ISO 10383 MIC (or normalized venue key if MIC unmapped)
    code: text('code').notNull().unique(), // e.g., NSE, NYSE, NASDAQ, XETRA, ADX
    name: text('name').notNull(),
    country: text('country').notNull(),
    countryCode: text('country_code').notNull().default(''),
    region: text('region').notNull().default('Global'),
    currency: text('currency').notNull().default('USD'),
    timezone: text('timezone').notNull().default('UTC'),
    openTime: text('open_time').notNull().default(''),
    closeTime: text('close_time').notNull().default(''),
    yahooSuffix: text('yahoo_suffix').notNull().default(''),
    directoryStatus: text('directory_status').notNull().default('partial'), // verified | partial | missing_official_source
    directorySource: text('directory_source').notNull().default(''),
    quoteStatus: text('quote_status').notNull().default('not_supported'), // delayed | historical_only | not_supported
    discoveredCount: integer('discovered_count').notNull().default(0),
    quotedCount: integer('quoted_count').notNull().default(0),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_stock_exchanges_region').on(table.region),
    index('idx_stock_exchanges_country').on(table.countryCode),
  ]
);

export const issuers = pgTable(
  'issuers',
  {
    id: serial('id').primaryKey(),
    issuerKey: text('issuer_key').notNull().unique(), // LEI:... | CIK:... | ISIN_GRP:... | NORM:...
    canonicalName: text('canonical_name').notNull(),
    country: text('country').notNull().default(''),
    countryCode: text('country_code').notNull().default(''),
    sector: text('sector').notNull().default(''),
    industry: text('industry').notNull().default(''),
    website: text('website').notNull().default(''),
    cik: text('cik').notNull().default(''),
    lei: text('lei').notNull().default(''),
    aliases: jsonb('aliases').$type<string[]>().notNull().default([]),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_issuers_country').on(table.countryCode),
    index('idx_issuers_cik').on(table.cik),
    index('idx_issuers_name').on(table.canonicalName),
  ]
);

export const securities = pgTable(
  'securities',
  {
    id: serial('id').primaryKey(),
    securityUid: text('security_uid').notNull().unique(), // ISIN:... | FIGI:... | CIK:... | LIST:...
    issuerId: integer('issuer_id')
      .references(() => issuers.id, { onDelete: 'cascade' })
      .notNull(),
    isin: text('isin').notNull().default(''),
    figi: text('figi').notNull().default(''),
    wkn: text('wkn').notNull().default(''),
    cik: text('cik').notNull().default(''),
    lei: text('lei').notNull().default(''),
    shareClass: text('share_class').notNull().default(''),
    assetType: text('asset_type').notNull().default('ordinary_equity'), // ordinary_equity | adr | gdr | preferred | etf | reit | unit | warrant | other
    name: text('name').notNull(),
    status: text('status').notNull().default('active'), // active | suspended | delisted
    listedDate: text('listed_date').notNull().default(''),
    delistedDate: text('delisted_date').notNull().default(''),
    sourceKey: text('source_key').notNull().default('adanos_ftdb'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_securities_issuer').on(table.issuerId),
    index('idx_securities_isin').on(table.isin),
    index('idx_securities_figi').on(table.figi),
    index('idx_securities_asset_type').on(table.assetType),
    index('idx_securities_status').on(table.status),
  ]
);

export const exchangeListings = pgTable(
  'exchange_listings',
  {
    id: serial('id').primaryKey(),
    listingUid: text('listing_uid').notNull().unique(), // e.g. NSE:RELIANCE, NASDAQ:AAPL
    securityId: integer('security_id')
      .references(() => securities.id, { onDelete: 'cascade' })
      .notNull(),
    exchangeMic: text('exchange_mic')
      .references(() => stockExchanges.mic, { onDelete: 'restrict' })
      .notNull(),
    exchangeCode: text('exchange_code').notNull(),
    symbol: text('symbol').notNull(),
    yahooSymbol: text('yahoo_symbol').notNull().default(''),
    name: text('name').notNull(),
    country: text('country').notNull().default(''),
    countryCode: text('country_code').notNull().default(''),
    sector: text('sector').notNull().default(''),
    industry: text('industry').notNull().default(''),
    assetType: text('asset_type').notNull().default('ordinary_equity'),
    currency: text('currency').notNull().default(''),
    isPrimary: boolean('is_primary').notNull().default(false),
    quoteAvailable: boolean('quote_available').notNull().default(false),
    hasHistory: boolean('has_history').notNull().default(false),
    hasFundamentals: boolean('has_fundamentals').notNull().default(false),
    lastPrice: numeric('last_price', { precision: 20, scale: 4 }),
    lastChangePct: numeric('last_change_pct', { precision: 10, scale: 2 }),
    lastVolume: numeric('last_volume', { precision: 24, scale: 2 }),
    marketCap: numeric('market_cap', { precision: 24, scale: 2 }),
    week52High: numeric('week_52_high', { precision: 20, scale: 4 }),
    week52Low: numeric('week_52_low', { precision: 20, scale: 4 }),
    priceProvider: text('price_provider').notNull().default(''),
    priceStatus: text('price_status').notNull().default('unavailable'), // delayed | historical | unavailable
    priceUpdatedAt: timestamp('price_updated_at', { withTimezone: true }),
    status: text('status').notNull().default('active'), // active | suspended | delisted
    sourceKey: text('source_key').notNull().default('adanos_ftdb'),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_listings_security').on(table.securityId),
    index('idx_listings_mic').on(table.exchangeMic),
    index('idx_listings_exchange').on(table.exchangeCode),
    index('idx_listings_symbol').on(table.symbol),
    index('idx_listings_name').on(table.name),
    index('idx_listings_country').on(table.countryCode),
    index('idx_listings_sector').on(table.sector),
    index('idx_listings_asset_type').on(table.assetType),
    index('idx_listings_status').on(table.status),
    index('idx_listings_quote_avail').on(table.quoteAvailable),
  ]
);

export const companyFundamentals = pgTable('company_fundamentals', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id')
    .references(() => exchangeListings.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  pe: numeric('pe', { precision: 16, scale: 4 }),
  pb: numeric('pb', { precision: 16, scale: 4 }),
  roe: numeric('roe', { precision: 16, scale: 4 }),
  roce: numeric('roce', { precision: 16, scale: 4 }),
  debtToEquity: numeric('debt_to_equity', { precision: 16, scale: 4 }),
  dividendYield: numeric('dividend_yield', { precision: 12, scale: 4 }),
  revenue: numeric('revenue', { precision: 24, scale: 2 }),
  netProfit: numeric('net_profit', { precision: 24, scale: 2 }),
  eps: numeric('eps', { precision: 16, scale: 4 }),
  statements: jsonb('statements').$type<Record<string, unknown>>().notNull().default({}),
  availability: jsonb('availability').$type<Record<string, string>>().notNull().default({}),
  source: text('source').notNull().default('unavailable'),
  asOf: text('as_of').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const universeReconciliationIssues = pgTable(
  'universe_reconciliation_issues',
  {
    id: serial('id').primaryKey(),
    issueType: text('issue_type').notNull(), // duplicate_symbol | missing_isin | invalid_symbol | stale_listing | unmatched_exchange | provider_gap | dual_listing
    exchangeCode: text('exchange_code').notNull().default(''),
    symbol: text('symbol').notNull().default(''),
    listingUid: text('listing_uid').notNull().default(''),
    details: text('details').notNull(),
    resolved: boolean('resolved').notNull().default(false),
    detectedAt: timestamp('detected_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_recon_type').on(table.issueType),
    index('idx_recon_exchange').on(table.exchangeCode),
  ]
);


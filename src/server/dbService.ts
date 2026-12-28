import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aiConversations,
  aiMessages,
  alertRules,
  auditLogs,
  budgetEntries,
  financialGoals,
  investmentJournal,
  learningProgress,
  marketBriefings,
  marketSnapshots,
  newsArticles,
  notifications,
  portfolios,
  portfolioTransactions,
  savedArticles,
  simulatedOrders,
  uploadedDocuments,
  users,
  virtualAccounts,
  watchlistItems,
  watchlists,
} from '../db/schema.ts';
import { computePortfolioHoldings } from '../shared/financeMath.ts';
import type { PortfolioSummary, PortfolioTransactionItem } from '../shared/types.ts';

function dbError(label: string, error: unknown): never {
  console.error(`Database error [${label}]:`, error);
  throw new Error('A database error occurred. Please try again.', { cause: error });
}

export async function upsertUserFromToken(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string;
}) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (existing.length > 0) {
      const row = existing[0];
      const [updated] = await db
        .update(users)
        .set({
          email: params.email || row.email,
          photoUrl: params.photoUrl ?? row.photoUrl,
          displayName: row.displayName || params.displayName || params.email.split('@')[0] || 'Investor',
          updatedAt: new Date(),
        })
        .where(eq(users.uid, params.uid))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName || params.email.split('@')[0] || 'Investor',
        photoUrl: params.photoUrl ?? '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: params.email, updatedAt: new Date() },
      })
      .returning();
    return created;
  } catch (error) {
    dbError('upsertUserFromToken', error);
  }
}

export async function logAudit(userId: number | null, action: string, entity: string, details = '') {
  try {
    await db.insert(auditLogs).values({ userId, action, entity, details: details.slice(0, 400) });
  } catch (err) {
    console.error('Audit log skipped:', err);
  }
}

export async function getUserPortfoliosWithHoldings(userId: number): Promise<PortfolioSummary[]> {
  try {
    const pRows = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, userId))
      .orderBy(desc(portfolios.createdAt));

    const tRows = await db
      .select()
      .from(portfolioTransactions)
      .where(eq(portfolioTransactions.userId, userId))
      .orderBy(desc(portfolioTransactions.executedAt));

    return pRows.map((p) => {
      const txItems: PortfolioTransactionItem[] = tRows
        .filter((t) => t.portfolioId === p.id)
        .map((t) => ({
          id: t.id,
          portfolioId: t.portfolioId,
          symbol: t.symbol,
          assetName: t.assetName,
          assetClass: t.assetClass as PortfolioTransactionItem['assetClass'],
          sector: t.sector,
          txType: t.txType as 'buy' | 'sell',
          quantity: t.quantity,
          price: t.price,
          fees: t.fees,
          currency: t.currency,
          executedAt: t.executedAt.toISOString(),
          notes: t.notes,
        }));

      const calc = computePortfolioHoldings(txItems);
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        currency: p.currency,
        createdAt: p.createdAt.toISOString(),
        totalInvested: calc.totalInvested,
        totalRealizedPnl: calc.totalRealizedPnl,
        totalFees: calc.totalFees,
        holdingsCount: calc.holdings.length,
        holdings: calc.holdings,
        transactions: txItems,
        sectorAllocation: calc.sectorAllocation,
        assetAllocation: calc.assetAllocation,
        concentrationHhi: calc.concentrationHhi,
      };
    });
  } catch (error) {
    dbError('getUserPortfoliosWithHoldings', error);
  }
}

export async function getUserWatchlistsWithItems(userId: number) {
  try {
    const lists = await db
      .select()
      .from(watchlists)
      .where(eq(watchlists.userId, userId))
      .orderBy(desc(watchlists.createdAt));

    const items = await db
      .select()
      .from(watchlistItems)
      .where(eq(watchlistItems.userId, userId))
      .orderBy(watchlistItems.sortOrder, desc(watchlistItems.addedAt));

    return lists.map((wl) => ({
      id: wl.id,
      name: wl.name,
      createdAt: wl.createdAt.toISOString(),
      items: items
        .filter((item) => item.watchlistId === wl.id)
        .map((item) => ({
          id: item.id,
          symbol: item.symbol,
          name: item.name,
          exchange: item.exchange,
          sector: item.sector,
          currency: item.currency,
          sortOrder: item.sortOrder,
          addedAt: item.addedAt.toISOString(),
        })),
    }));
  } catch (error) {
    dbError('getUserWatchlistsWithItems', error);
  }
}

export async function getUserVirtualAccounts(userId: number) {
  try {
    const accounts = await db
      .select()
      .from(virtualAccounts)
      .where(eq(virtualAccounts.userId, userId))
      .orderBy(desc(virtualAccounts.createdAt));

    const orders = await db
      .select()
      .from(simulatedOrders)
      .where(eq(simulatedOrders.userId, userId))
      .orderBy(desc(simulatedOrders.executedAt));

    return accounts.map((acc) => {
      const accOrders = orders.filter((o) => o.accountId === acc.id);
      const calc = computePortfolioHoldings(
        accOrders.map((o) => ({
          id: o.id,
          portfolioId: acc.id,
          symbol: o.symbol,
          assetName: o.assetName,
          assetClass: 'equity' as const,
          sector: 'Simulated',
          txType: o.side as 'buy' | 'sell',
          quantity: o.quantity,
          price: o.fillPrice,
          fees: o.fees,
          currency: acc.currency,
          executedAt: o.executedAt.toISOString(),
          notes: o.notes,
        }))
      );

      return {
        id: acc.id,
        name: acc.name,
        startingCapital: Number(acc.startingCapital),
        cashBalance: Number(acc.cashBalance),
        currency: acc.currency,
        createdAt: acc.createdAt.toISOString(),
        holdings: calc.holdings.map((h) => ({
          symbol: h.symbol,
          assetName: h.assetName,
          quantity: h.quantity,
          averageCost: h.averageCost,
          costBasis: h.investedCost,
          realizedPnl: h.realizedPnl,
        })),
        orders: accOrders.map((o) => ({
          id: o.id,
          symbol: o.symbol,
          assetName: o.assetName,
          side: o.side as 'buy' | 'sell',
          quantity: o.quantity,
          fillPrice: o.fillPrice,
          fees: o.fees,
          priceSource: o.priceSource,
          notes: o.notes,
          executedAt: o.executedAt.toISOString(),
        })),
        totalCostBasis: calc.totalInvested,
        totalRealizedPnl: calc.totalRealizedPnl,
      };
    });
  } catch (error) {
    dbError('getUserVirtualAccounts', error);
  }
}

export async function getCommandCenterSummary(userId: number) {
  try {
    const [
      userPortfolios,
      goals,
      budget,
      progress,
      wlItems,
      unreadNotifs,
      journal,
      docs,
      latestNews,
      latestBriefing,
      cachedSnapshot,
      simAccounts,
      conversations,
    ] = await Promise.all([
      getUserPortfoliosWithHoldings(userId),
      db.select().from(financialGoals).where(eq(financialGoals.userId, userId)),
      db.select().from(budgetEntries).where(eq(budgetEntries.userId, userId)),
      db.select().from(learningProgress).where(eq(learningProgress.userId, userId)),
      db.select().from(watchlistItems).where(eq(watchlistItems.userId, userId)),
      db
        .select()
        .from(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
      db.select().from(investmentJournal).where(eq(investmentJournal.userId, userId)),
      db.select().from(uploadedDocuments).where(eq(uploadedDocuments.userId, userId)),
      db.select().from(newsArticles).orderBy(desc(newsArticles.retrievedAt)).limit(6),
      db.select().from(marketBriefings).orderBy(desc(marketBriefings.generatedAt)).limit(1),
      db.select().from(marketSnapshots).where(eq(marketSnapshots.cacheKey, 'all')).limit(1),
      db.select().from(virtualAccounts).where(eq(virtualAccounts.userId, userId)),
      db.select().from(aiConversations).where(eq(aiConversations.userId, userId)),
    ]);

    const totalInvested = userPortfolios.reduce((s, p) => s + p.totalInvested, 0);
    const totalRealizedPnl = userPortfolios.reduce((s, p) => s + p.totalRealizedPnl, 0);
    const totalIncome = budget
      .filter((b) => b.entryType === 'income')
      .reduce((s, b) => s + Number(b.amount), 0);
    const totalExpenses = budget
      .filter((b) => b.entryType === 'expense')
      .reduce((s, b) => s + Number(b.amount), 0);
    const totalLiabilities = budget
      .filter((b) => b.entryType === 'liability')
      .reduce((s, b) => s + Number(b.amount), 0);

    return {
      totalInvested,
      totalRealizedPnl,
      portfoliosCount: userPortfolios.length,
      holdingsCount: userPortfolios.reduce((s, p) => s + p.holdingsCount, 0),
      goalsCount: goals.length,
      totalIncome,
      totalExpenses,
      totalLiabilities,
      savingsRate: totalIncome > 0 ? Math.round(((totalIncome - totalExpenses) / totalIncome) * 1000) / 10 : null,
      lessonsCompleted: progress.filter((p) => p.completed).length,
      watchlistItemsCount: wlItems.length,
      unreadNotifications: unreadNotifs.length,
      journalCount: journal.length,
      documentsCount: docs.length,
      simAccountsCount: simAccounts.length,
      conversationsCount: conversations.length,
      latestNews: latestNews.map((n) => ({
        id: n.id,
        headline: n.headline,
        summary: n.summary,
        publisher: n.publisher,
        sourceUrl: n.sourceUrl,
        category: n.category,
        region: n.region,
        relatedSymbols: n.relatedSymbols,
        publishedAt: n.publishedAt,
        retrievedAt: n.retrievedAt.toISOString(),
      })),
      latestBriefing: latestBriefing[0]
        ? {
            id: latestBriefing[0].id,
            sessionType: latestBriefing[0].sessionType,
            title: latestBriefing[0].title,
            summary: latestBriefing[0].summary,
            keyPoints: latestBriefing[0].keyPoints,
            citations: latestBriefing[0].citations,
            provider: latestBriefing[0].provider,
            generatedAt: latestBriefing[0].generatedAt.toISOString(),
          }
        : null,
      marketSnapshot: cachedSnapshot[0]
        ? {
            region: cachedSnapshot[0].region,
            provider: cachedSnapshot[0].provider,
            dataStatus: cachedSnapshot[0].dataStatus,
            retrievedAt: cachedSnapshot[0].retrievedAt.toISOString(),
            ...cachedSnapshot[0].payload,
          }
        : null,
    };
  } catch (error) {
    dbError('getCommandCenterSummary', error);
  }
}

export {
  aiConversations,
  aiMessages,
  alertRules,
  budgetEntries,
  financialGoals,
  investmentJournal,
  learningProgress,
  marketBriefings,
  marketSnapshots,
  newsArticles,
  notifications,
  portfolios,
  portfolioTransactions,
  savedArticles,
  simulatedOrders,
  uploadedDocuments,
  users,
  virtualAccounts,
  watchlistItems,
  watchlists,
};

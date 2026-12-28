import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import type { Citation, ExplanationLevel, MarketIndexQuote } from '../shared/types.ts';
import { fetchYahooOhlc } from './marketData.ts';

export interface FormattedGeminiError {
  status: number;
  message: string;
  isQuota: boolean;
  isAuth: boolean;
  isOverloaded: boolean;
}

export function formatGeminiError(err: unknown): FormattedGeminiError {
  const anyErr = err as Record<string, unknown> | null;
  const cause = (anyErr?.cause as Record<string, unknown> | undefined) ?? undefined;
  const nestedErr =
    (cause?.error as Record<string, unknown> | undefined) ??
    (anyErr?.error as Record<string, unknown> | undefined);
  const rawMsg =
    typeof nestedErr?.message === 'string'
      ? nestedErr.message
      : typeof anyErr?.message === 'string'
        ? anyErr.message
        : typeof err === 'string'
          ? err
          : 'AI request failed.';
  const statusRaw = Number(
    cause?.statusCode ?? anyErr?.statusCode ?? anyErr?.status ?? 0
  );
  const lower = rawMsg.toLowerCase();

  const isQuota =
    statusRaw === 429 ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('too_many_requests') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit');

  const isOverloaded =
    statusRaw === 503 ||
    lower.includes('503') ||
    lower.includes('high demand') ||
    lower.includes('service_unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('timeout') ||
    lower.includes('timed out');

  const isAuth =
    statusRaw === 401 ||
    statusRaw === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403');

  if (isQuota) {
    return {
      status: 429,
      isQuota: true,
      isAuth: false,
      isOverloaded: false,
      message:
        'Gemini API quota or rate limit was reached. Check your plan/billing key in Settings > Secrets or try again shortly.',
    };
  }
  if (isOverloaded) {
    return {
      status: 503,
      isQuota: false,
      isAuth: false,
      isOverloaded: true,
      message:
        'AI models are experiencing a brief demand spike right now. Please try again in a moment.',
    };
  }
  if (isAuth) {
    return {
      status: 403,
      isQuota: false,
      isAuth: true,
      isOverloaded: false,
      message:
        'Gemini API rejected the server key (permission denied or invalid key). Please verify the key in Settings > Secrets.',
    };
  }
  return {
    status: statusRaw >= 400 && statusRaw < 600 ? statusRaw : 502,
    isQuota: false,
    isAuth: false,
    isOverloaded: false,
    message: rawMsg.replace(/\{[\s\S]*$/g, '').trim().slice(0, 240) || 'AI service request failed.',
  };
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('AI service is currently unavailable (missing server configuration).');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 15000,
      retryOptions: { attempts: 1 },
    } as Record<string, unknown>,
  });
}

const MODEL_FALLBACK_CHAIN = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-helium'] as const;

type CreateInteractionParams = Parameters<GoogleGenAI['interactions']['create']>[0];
type InteractionResult = Exclude<
  Awaited<ReturnType<GoogleGenAI['interactions']['create']>>,
  AsyncIterable<unknown>
>;

/**
 * Runs ai.interactions.create across the free-tier model chain so brief 503 high-demand spikes
 * or 429 per-model rate limits never crash or stall user requests.
 */
async function createInteractionResilient(
  ai: GoogleGenAI,
  params: Omit<CreateInteractionParams, 'model' | 'stream'>
): Promise<InteractionResult> {
  let lastErr: unknown;
  for (let i = 0; i < MODEL_FALLBACK_CHAIN.length; i++) {
    const model = MODEL_FALLBACK_CHAIN[i];
    try {
      return (await ai.interactions.create({
        ...params,
        model,
        stream: false,
      } as CreateInteractionParams)) as InteractionResult;
    } catch (err) {
      lastErr = err;
      const info = formatGeminiError(err);
      if (info.isAuth) throw err;
      if (i < MODEL_FALLBACK_CHAIN.length - 1 && (info.isOverloaded || info.isQuota)) {
        console.warn(`Model ${model} unavailable (${info.status}); falling back to ${MODEL_FALLBACK_CHAIN[i + 1]}`);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function extractUrlCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Citation[] {
  const seen = new Set<string>();
  const citations: Citation[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              citations.push({
                url: ann.url,
                title: ann.title || ann.url,
              });
            }
          }
        }
      }
    }
  }
  return citations.slice(0, 12);
}

function extractJsonBlock<T>(text: string): T | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const startObj = candidate.indexOf('{');
    const startArr = candidate.indexOf('[');
    const start =
      startObj === -1 ? startArr : startArr === -1 ? startObj : Math.min(startObj, startArr);
    if (start === -1) return null;
    const end = Math.max(candidate.lastIndexOf('}'), candidate.lastIndexOf(']'));
    if (end <= start) return null;
    try {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    } catch {
      return null;
    }
  }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();
}

interface RssNewsItem {
  headline: string;
  publisher: string;
  sourceUrl: string;
  publishedAt: string;
  region: 'india' | 'global';
}

async function fetchGoogleNewsRss(
  query: string,
  region: 'india' | 'global',
  limit = 8
): Promise<RssNewsItem[]> {
  const locale =
    region === 'india' ? 'hl=en-IN&gl=IN&ceid=IN:en' : 'hl=en-US&gl=US&ceid=US:en';
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${locale}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    const results: RssNewsItem[] = [];
    for (const block of itemMatches) {
      if (results.length >= limit) break;
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
      const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const srcMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);

      let headline = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      const publisher = srcMatch ? decodeXmlEntities(srcMatch[1]) : 'Financial Press';
      const sourceUrl = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
      const publishedAt = pubMatch ? decodeXmlEntities(pubMatch[1]) : new Date().toISOString();

      if (publisher && headline.endsWith(` - ${publisher}`)) {
        headline = headline.slice(0, -(` - ${publisher}`).length).trim();
      }
      if (!headline || !sourceUrl.startsWith('http')) continue;
      results.push({ headline, publisher, sourceUrl, publishedAt, region });
    }
    return results;
  } catch {
    return [];
  }
}

export function hashUrl(url: string): string {
  return crypto.createHash('sha256').update(url.trim().toLowerCase()).digest('hex');
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

/**
 * Fetches real delayed quotes directly from Yahoo Finance chart API (zero Gemini quota burn).
 */
export async function fetchGroundedMarketSnapshot(
  region: 'all' | 'india' | 'global' = 'all'
): Promise<{
  indices: MarketIndexQuote[];
  citations: Citation[];
  note: string;
}> {
  const defs: Array<{ symbol: string; name: string; region: string; currency: string }> =
    region === 'india'
      ? [
          { symbol: '^NSEI', name: 'NIFTY 50', region: 'India', currency: 'INR' },
          { symbol: '^BSESN', name: 'SENSEX', region: 'India', currency: 'INR' },
          { symbol: '^NSEBANK', name: 'NIFTY BANK', region: 'India', currency: 'INR' },
          { symbol: '^CNXIT', name: 'NIFTY IT', region: 'India', currency: 'INR' },
          { symbol: '^NSEMDCP50', name: 'NIFTY MIDCAP 50', region: 'India', currency: 'INR' },
          { symbol: 'INR=X', name: 'USD / INR', region: 'India', currency: 'INR' },
        ]
      : region === 'global'
        ? [
            { symbol: '^GSPC', name: 'S&P 500', region: 'United States', currency: 'USD' },
            { symbol: '^IXIC', name: 'NASDAQ Composite', region: 'United States', currency: 'USD' },
            { symbol: '^DJI', name: 'Dow Jones', region: 'United States', currency: 'USD' },
            { symbol: '^FTSE', name: 'FTSE 100', region: 'Europe', currency: 'GBP' },
            { symbol: '^GDAXI', name: 'DAX', region: 'Europe', currency: 'EUR' },
            { symbol: '^FCHI', name: 'CAC 40', region: 'Europe', currency: 'EUR' },
            { symbol: '^N225', name: 'Nikkei 225', region: 'Asia', currency: 'JPY' },
            { symbol: '^HSI', name: 'Hang Seng', region: 'Asia', currency: 'HKD' },
            { symbol: 'GC=F', name: 'Gold Futures', region: 'Commodities', currency: 'USD' },
            { symbol: 'BZ=F', name: 'Brent Crude', region: 'Commodities', currency: 'USD' },
          ]
        : [
            { symbol: '^NSEI', name: 'NIFTY 50', region: 'India', currency: 'INR' },
            { symbol: '^BSESN', name: 'SENSEX', region: 'India', currency: 'INR' },
            { symbol: '^NSEBANK', name: 'NIFTY BANK', region: 'India', currency: 'INR' },
            { symbol: '^GSPC', name: 'S&P 500', region: 'United States', currency: 'USD' },
            { symbol: '^IXIC', name: 'NASDAQ Composite', region: 'United States', currency: 'USD' },
            { symbol: '^DJI', name: 'Dow Jones', region: 'United States', currency: 'USD' },
            { symbol: '^FTSE', name: 'FTSE 100', region: 'Europe', currency: 'GBP' },
            { symbol: '^GDAXI', name: 'DAX', region: 'Europe', currency: 'EUR' },
            { symbol: '^N225', name: 'Nikkei 225', region: 'Asia', currency: 'JPY' },
            { symbol: '^HSI', name: 'Hang Seng', region: 'Asia', currency: 'HKD' },
            { symbol: 'GC=F', name: 'Gold Futures', region: 'Commodities', currency: 'USD' },
            { symbol: 'BZ=F', name: 'Brent Crude', region: 'Commodities', currency: 'USD' },
            { symbol: 'INR=X', name: 'USD / INR', region: 'India', currency: 'INR' },
          ];

  const settled = await Promise.allSettled(
    defs.map(async (d) => {
      const ohlc = await fetchYahooOhlc(d.symbol, '5d', '1d');
      return {
        symbol: d.symbol,
        name: d.name,
        region: d.region,
        currency: ohlc.currency || d.currency,
        price: ohlc.regularMarketPrice,
        change: ohlc.change,
        changePct: ohlc.changePct,
        status: ohlc.regularMarketPrice !== null ? 'Delayed Feed' : 'Unavailable',
        asOf: ohlc.regularMarketTime
          ? ohlc.regularMarketTime.slice(0, 16).replace('T', ' ') + ' UTC'
          : new Date().toISOString().slice(0, 10),
        sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(d.symbol)}`,
      } satisfies MarketIndexQuote;
    })
  );

  const indices: MarketIndexQuote[] = settled.map((res, idx) => {
    if (res.status === 'fulfilled') return res.value;
    return {
      symbol: defs[idx].symbol,
      name: defs[idx].name,
      region: defs[idx].region,
      currency: defs[idx].currency,
      price: null,
      change: null,
      changePct: null,
      status: 'Unavailable',
      asOf: new Date().toISOString().slice(0, 10),
    };
  });

  return {
    indices,
    citations: [
      {
        title: 'Yahoo Finance Market Data (Delayed)',
        url: 'https://finance.yahoo.com/markets/',
      },
    ],
    note: 'Real delayed exchange quotes fetched directly from Yahoo Finance chart API. Not tick-by-tick real-time execution data.',
  };
}

/**
 * Fetches verified live financial news via Google News RSS and enriches with gemini-helium (no google_search quota burn).
 */
export async function fetchGroundedFinancialNews(params: {
  region?: 'india' | 'global' | 'all';
  category?: string;
}): Promise<
  Array<{
    headline: string;
    summary: string;
    publisher: string;
    sourceUrl: string;
    category: string;
    region: string;
    relatedSymbols: string[];
    sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
    sentimentNote: string;
    importantFacts: string[];
    affectedSectors: string[];
    marketRelevance: string;
    publishedAt: string;
  }>
> {
  const catTerm =
    params.category && params.category !== 'All' ? ` ${params.category}` : '';
  const rssItems: RssNewsItem[] = [];

  if (params.region === 'india') {
    rssItems.push(
      ...(await fetchGoogleNewsRss(`NIFTY OR SENSEX OR RBI OR SEBI${catTerm}`, 'india', 10))
    );
  } else if (params.region === 'global') {
    rssItems.push(
      ...(await fetchGoogleNewsRss(
        `S&P 500 OR Federal Reserve OR NASDAQ OR commodities${catTerm}`,
        'global',
        10
      ))
    );
  } else {
    const [inItems, glItems] = await Promise.all([
      fetchGoogleNewsRss(`NIFTY OR SENSEX OR RBI OR Indian stock market${catTerm}`, 'india', 5),
      fetchGoogleNewsRss(`S&P 500 OR Federal Reserve OR global markets${catTerm}`, 'global', 5),
    ]);
    rssItems.push(...inItems, ...glItems);
  }

  // Deduplicate RSS by URL
  const seen = new Set<string>();
  const uniqueRss = rssItems.filter((item) => {
    if (seen.has(item.sourceUrl)) return false;
    seen.add(item.sourceUrl);
    return true;
  });

  if (uniqueRss.length === 0) return [];

  // Default honest structure straight from verified RSS
  const baseResults = uniqueRss.map((item) => ({
    headline: item.headline.slice(0, 260),
    summary: `Reported by ${item.publisher}. Open the verified publisher link for the full story.`,
    publisher: item.publisher.slice(0, 100),
    sourceUrl: item.sourceUrl,
    category:
      params.category && params.category !== 'All'
        ? params.category
        : item.region === 'india'
          ? 'Indian Markets'
          : 'Global Markets',
    region: item.region,
    relatedSymbols: [] as string[],
    sentiment: 'neutral' as 'positive' | 'negative' | 'neutral' | 'mixed',
    sentimentNote: 'AI interpretation pending or temporarily rate-limited.',
    importantFacts: [] as string[],
    affectedSectors: [] as string[],
    marketRelevance: '',
    publishedAt: item.publishedAt.slice(0, 48),
  }));

  // Optionally enrich with gemini-helium (NO google_search tool needed -> fast & avoids search quota 429)
  if (isAiConfigured()) {
    try {
      const ai = getClient();
      const inputList = uniqueRss.map((r, i) => ({
        index: i,
        headline: r.headline,
        publisher: r.publisher,
        region: r.region,
      }));
      const interaction = await createInteractionResilient(ai, {
        input: `Analyze ONLY the provided real news headlines below. Do NOT invent facts or details not implied by each headline.
Return ONLY a JSON array matching each "index":
[
  {
    "index": 0,
    "summary": "Concise 1-2 sentence neutral summary sticking strictly to what the headline reports",
    "category": "One of: Indian Markets, Global Markets, Company Announcements, Corporate Earnings, IPO News, M&A, RBI Announcements, SEBI Announcements, Federal Reserve, Central Banks, Inflation, Interest Rates, GDP, Employment, Commodities, Forex, Mutual Funds, Technology & AI, Cryptocurrency",
    "relatedSymbols": ["^NSEI"],
    "affectedSectors": ["Banking"],
    "sentiment": "positive | negative | neutral | mixed",
    "sentimentNote": "Brief note expressing uncertainty on how markets may react (AI interpretation, not fact)",
    "marketRelevance": "1-sentence AI interpretation of why investors may monitor this"
  }
]
Headlines:
${JSON.stringify(inputList)}`,
        system_instruction:
          'You classify real financial news headlines cleanly and conservatively. Return valid JSON array only. Never fabricate numbers or claim certainty about market reaction.',
        store: false,
      });

      const enriched = extractJsonBlock<Array<Record<string, unknown>>>(
        interaction.output_text ?? ''
      );
      if (Array.isArray(enriched)) {
        for (const e of enriched) {
          const idx = Number(e?.index);
          if (!Number.isInteger(idx) || idx < 0 || idx >= baseResults.length) continue;
          const rawSent = String(e.sentiment || 'neutral').toLowerCase();
          baseResults[idx].sentiment = (
            rawSent === 'positive' || rawSent === 'negative' || rawSent === 'mixed'
              ? rawSent
              : 'neutral'
          ) as 'positive' | 'negative' | 'neutral' | 'mixed';
          if (typeof e.summary === 'string' && e.summary.trim()) {
            baseResults[idx].summary = e.summary.trim().slice(0, 600);
          }
          if (typeof e.category === 'string' && e.category.trim()) {
            baseResults[idx].category = e.category.trim().slice(0, 60);
          }
          if (typeof e.sentimentNote === 'string' && e.sentimentNote.trim()) {
            baseResults[idx].sentimentNote = e.sentimentNote.trim().slice(0, 260);
          }
          if (typeof e.marketRelevance === 'string' && e.marketRelevance.trim()) {
            baseResults[idx].marketRelevance = e.marketRelevance.trim().slice(0, 280);
          }
          if (Array.isArray(e.relatedSymbols)) {
            baseResults[idx].relatedSymbols = e.relatedSymbols
              .map((s) => String(s).slice(0, 20))
              .slice(0, 5);
          }
          if (Array.isArray(e.affectedSectors)) {
            baseResults[idx].affectedSectors = e.affectedSectors
              .map((s) => String(s).slice(0, 40))
              .slice(0, 5);
          }
        }
      }
    } catch (err) {
      const info = formatGeminiError(err);
      console.warn(`News AI enrichment skipped (${info.status}): ${info.message}`);
    }
  }

  return baseResults;
}

/**
 * Generates session briefings grounded in real Yahoo Finance quotes + real Google News RSS headlines.
 */
export async function generateGroundedBriefing(
  sessionType: 'pre_open' | 'intraday' | 'post_close'
): Promise<{
  title: string;
  summary: string;
  keyPoints: string[];
  citations: Citation[];
}> {
  const ai = getClient();
  const label =
    sessionType === 'pre_open'
      ? 'Pre-Market Opening Briefing'
      : sessionType === 'intraday'
        ? 'Mid-Session Market Briefing'
        : 'Post-Market Closing Briefing';

  const [snapshot, indiaNews, globalNews] = await Promise.all([
    fetchGroundedMarketSnapshot('all'),
    fetchGoogleNewsRss('NIFTY OR SENSEX OR RBI India market', 'india', 5),
    fetchGoogleNewsRss('S&P 500 OR Federal Reserve OR global market', 'global', 5),
  ]);

  const quotesSummary = snapshot.indices
    .filter((i) => i.price !== null)
    .map(
      (i) =>
        `${i.name} (${i.symbol}): ${i.price} ${i.currency} (${i.changePct !== null ? `${i.changePct.toFixed(2)}%` : 'n/a'}, ${i.asOf})`
    )
    .join('\n');

  const headlines = [...indiaNews, ...globalNews];
  const headlinesSummary = headlines
    .map((h) => `- [${h.publisher}] ${h.headline} (${h.publishedAt})`)
    .join('\n');

  const citations: Citation[] = [
    ...snapshot.citations,
    ...headlines.slice(0, 6).map((h) => ({ title: `${h.publisher}: ${h.headline}`, url: h.sourceUrl })),
  ];

  const interaction = await createInteractionResilient(ai, {
    input: `Prepare a concise "${label}" grounded strictly in the real delayed market quotes and verified news headlines provided below.
Return ONLY a JSON object:
{
  "title": "Concise title with date context",
  "summary": "2-3 sentence objective executive summary citing verified facts and noting delayed quote status honestly.",
  "keyPoints": [
    "Fact-grounded bullet 1",
    "Fact-grounded bullet 2",
    "Fact-grounded bullet 3",
    "Fact-grounded bullet 4",
    "Key risk or event to monitor"
  ]
}

Verified Delayed Market Quotes (Yahoo Finance):
${quotesSummary || 'Unavailable'}

Verified Recent Headlines (Google News RSS):
${headlinesSummary || 'Unavailable'}

Never invent numbers or facts not present above.`,
    system_instruction:
      'You prepare evidence-grounded institutional market briefings strictly from the supplied quotes and headlines. Return valid JSON only.',
    store: false,
  });

  const parsed = extractJsonBlock<{ title?: string; summary?: string; keyPoints?: string[] }>(
    interaction.output_text ?? ''
  );

  return {
    title: parsed?.title || label,
    summary: parsed?.summary || (interaction.output_text ?? 'Briefing unavailable.'),
    keyPoints: Array.isArray(parsed?.keyPoints) ? parsed.keyPoints.slice(0, 7) : [],
    citations,
  };
}

export async function runFinmindAssistant(params: {
  persona: 'analyst' | 'tutor' | 'research' | 'portfolio' | 'document';
  explanationLevel: ExplanationLevel;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userMessage: string;
  contextSummary?: string;
  useSearch?: boolean;
}): Promise<{ content: string; citations: Citation[] }> {
  const ai = getClient();

  const personaGuide: Record<typeof params.persona, string> = {
    analyst:
      'You are FINMIND AI, a calm, clear financial market analyst assistant focused on Indian (NSE/BSE, RBI, SEBI) and global markets.',
    tutor:
      'You are FINMIND AI’s Finance Tutor. Teach concepts step by step with concrete Indian and global examples, checking assumptions clearly.',
    research:
      'You are FINMIND AI’s Company Research Assistant. Cover business model, financial strength, valuation context, competition, and key risks honestly.',
    portfolio:
      'You are FINMIND AI’s Portfolio Explanation Assistant. Explain allocation, diversification, concentration (HHI), and risk trade-offs strictly from the user context provided.',
    document:
      'You are FINMIND AI’s Document Intelligence Assistant. Answer strictly using the extracted document text provided and cite exact sections/lines when referencing facts.',
  };

  const levelGuide: Record<ExplanationLevel, string> = {
    simple:
      'Explanation mode: Simple — plain everyday language, zero unexplained jargon, relatable analogy.',
    detailed:
      'Explanation mode: Detailed — structured explanation with key numbers, formula context, and practical takeaways.',
    professional:
      'Explanation mode: Professional — concise institutional-grade financial terminology, ratios, risks, and nuance.',
  };

  const systemInstruction = `${personaGuide[params.persona]}
${levelGuide[params.explanationLevel]}
Transparency rules:
- Always be transparent that you are an AI assistant, never claim to be human.
- Never invent stock prices, news citations, financial statements, or guaranteed returns.
- Clearly distinguish facts from interpretation and note data limitations honestly.
- When answering portfolio/calculation questions, use only the verified figures passed in context.
- Keep responses crisp, structured with clean Markdown headings/bullets, and naturally conversational.${
    params.contextSummary ? `\n\nVerified Workspace Context:\n${params.contextSummary}` : ''
  }`;

  const transcript = [
    ...params.history.slice(-10).map((m) => ({
      type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: m.content }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: params.userMessage }],
    },
  ];

  // Attempt live web search only when requested for analyst/research; cleanly fall back on 429 search quota
  const trySearch =
    params.useSearch !== false && (params.persona === 'analyst' || params.persona === 'research');

  if (trySearch) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: transcript,
        system_instruction: systemInstruction,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      const citations = extractUrlCitations(interaction);
      const content =
        interaction.output_text?.trim() ||
        'I could not generate a complete response right now. Please try rephrasing your question.';
      return { content, citations };
    } catch (err) {
      const info = formatGeminiError(err);
      if (!info.isQuota && !info.isOverloaded) throw err;
      // Transparently fall back to non-search resilient model chain with real Google News RSS context
      console.warn(`Assistant google_search fallback (${info.status}): ${info.message}`);
      const rss = await fetchGoogleNewsRss(params.userMessage.slice(0, 80), 'india', 4);
      const rssContext = rss.length
        ? `\n\nRecent headlines fetched via Google News RSS:\n${rss
            .map((r) => `- [${r.publisher}] ${r.headline} (${r.publishedAt})`)
            .join('\n')}`
        : '';

      const fallback = await createInteractionResilient(ai, {
        input: transcript,
        system_instruction: `${systemInstruction}${rssContext}\nNote: Live web search grounding is currently rate-limited on this API key; explicitly remind the user briefly that live search is unavailable and do not invent live prices.`,
        store: false,
      });
      const content =
        fallback.output_text?.trim() ||
        'I could not generate a complete response right now. Please try rephrasing your question.';
      return {
        content: `> *Live web search grounding is currently rate-limited on the configured API key. Answering from your workspace context, recent headlines, and general financial knowledge.*\n\n${content}`,
        citations: rss.map((r) => ({ title: `${r.publisher}: ${r.headline}`, url: r.sourceUrl })),
      };
    }
  }

  const interaction = await createInteractionResilient(ai, {
    input: transcript,
    system_instruction: systemInstruction,
    store: false,
  });

  return {
    content:
      interaction.output_text?.trim() ||
      'I could not generate a complete response right now. Please try rephrasing your question.',
    citations: extractUrlCitations(interaction),
  };
}

export async function analyzeUploadedDocument(params: {
  title: string;
  docType: string;
  extractedText: string;
}): Promise<{
  summary: string;
  keyMetrics: Array<{ label: string; value: string; citation: string }>;
}> {
  const ai = getClient();
  const truncated = params.extractedText.slice(0, 24000);

  const interaction = await createInteractionResilient(ai, {
    input: `Analyze this uploaded financial document titled "${params.title}" (type: ${params.docType}).
Return ONLY a JSON object:
{
  "summary": "Clear 3-5 sentence executive summary grounded strictly in the provided text, noting any missing details.",
  "keyMetrics": [
    { "label": "Metric or Finding Name", "value": "Exact reported figure or statement", "citation": "Brief verbatim excerpt or section reference from the text" }
  ]
}
Document text:
"""
${truncated}
"""`,
    system_instruction:
      'Extract only facts and figures explicitly present in the uploaded text. Never invent metrics. Return valid JSON only.',
    store: false,
  });

  const parsed = extractJsonBlock<{
    summary?: string;
    keyMetrics?: Array<{ label: string; value: string; citation: string }>;
  }>(interaction.output_text ?? '');

  return {
    summary: parsed?.summary || (interaction.output_text ?? 'Document analyzed.'),
    keyMetrics: Array.isArray(parsed?.keyMetrics) ? parsed.keyMetrics.slice(0, 12) : [],
  };
}

export async function researchCompanyGrounded(symbol: string): Promise<{
  overview: string;
  citations: Citation[];
}> {
  const ai = getClient();
  const cleanSym = symbol.trim();

  // Pull real quote + recent news headlines without burning google_search quota
  const [ohlcResult, rssNews] = await Promise.all([
    fetchYahooOhlc(cleanSym, '3mo', '1d').catch(() => null),
    fetchGoogleNewsRss(`${cleanSym} stock financial results earnings`, 'india', 6),
  ]);

  const quoteContext =
    ohlcResult && ohlcResult.regularMarketPrice !== null
      ? `Verified Delayed Quote (Yahoo Finance):
- Symbol: ${ohlcResult.symbol} (${ohlcResult.name})
- Exchange: ${ohlcResult.exchange} | Currency: ${ohlcResult.currency}
- Last Price: ${ohlcResult.regularMarketPrice} (${ohlcResult.changePct !== null ? `${ohlcResult.changePct.toFixed(2)}% 1D` : 'n/a'})
- As Of: ${ohlcResult.regularMarketTime || 'Latest available'}`
      : `Quote Lookup: No direct Yahoo Finance symbol matched "${cleanSym}". Do not invent stock prices.`;

  const newsContext = rssNews.length
    ? `Recent Verified Headlines (Google News RSS):\n${rssNews
        .map((n) => `- [${n.publisher}] ${n.headline} (${n.publishedAt})`)
        .join('\n')}`
    : 'Recent Headlines: None retrieved.';

  const citations: Citation[] = [];
  if (ohlcResult && ohlcResult.regularMarketPrice !== null) {
    citations.push({
      title: `Yahoo Finance: ${ohlcResult.symbol}`,
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(ohlcResult.symbol)}`,
    });
  }
  for (const n of rssNews.slice(0, 5)) {
    citations.push({ title: `${n.publisher}: ${n.headline}`, url: n.sourceUrl });
  }

  const interaction = await createInteractionResilient(ai, {
    input: `Prepare a structured, evidence-grounded equity research snapshot for "${cleanSym}" (focus on Indian NSE/BSE if applicable, otherwise primary global listing).
Use the verified quote and headline data below where relevant:
${quoteContext}

${newsContext}

Cover:
1. Business Model & Core Segments
2. Latest Quote & Financial Highlights (explicitly state "Not verified from live filing" for any unverified numeric figures)
3. Competitive Position
4. Key Growth Drivers
5. Principal Risks & Uncertainties

Never fabricate numbers, target prices, or buy/sell recommendations.`,
    system_instruction:
      'You are an institutional equity research assistant. Distinguish verified facts from analytical risks. Never issue guaranteed return claims or personalized investment advice.',
    store: false,
  });

  return {
    overview: interaction.output_text?.trim() || 'Research overview unavailable.',
    citations,
  };
}

/**
 * Fetches verified macro/market calendar signals via Google News RSS and extracts structured events via gemini-helium.
 */
export async function fetchEconomicCalendar(countryFocus = 'all'): Promise<{
  events: Array<{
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
  }>;
  citations: Citation[];
}> {
  const ai = getClient();
  const [indiaRss, globalRss] =
    countryFocus === 'India'
      ? [
          await fetchGoogleNewsRss(
            'RBI MPC OR India CPI inflation OR India GDP OR NSE holiday calendar',
            'india',
            10
          ),
          [],
        ]
      : await Promise.all([
          fetchGoogleNewsRss('RBI MPC OR India CPI inflation OR India GDP', 'india', 6),
          fetchGoogleNewsRss(
            'Federal Reserve FOMC OR US CPI OR nonfarm payrolls OR ECB rate decision',
            'global',
            6
          ),
        ]);

  const combined = [...indiaRss, ...globalRss];
  if (combined.length === 0) {
    return { events: [], citations: [] };
  }

  const citations: Citation[] = combined.slice(0, 10).map((r) => ({
    title: `${r.publisher}: ${r.headline}`,
    url: r.sourceUrl,
  }));

  let parsed: { events?: Array<Record<string, unknown>> } | null = null;
  try {
    const interaction = await createInteractionResilient(ai, {
      input: `Extract structured macroeconomic and market calendar events strictly from the verified news headlines below.
Return ONLY a JSON object:
{
  "events": [
    {
      "headlineIndex": 0,
      "title": "Concise event name (e.g. RBI MPC Policy Decision)",
      "country": "India | United States | United Kingdom | European Union | Japan | China | Australia | Canada",
      "currency": "INR | USD | GBP | EUR | JPY | CNY | AUD | CAD",
      "category": "monetary_policy | inflation | gdp | labor | pmi | fiscal | earnings | ipo | dividend | holiday",
      "eventDate": "YYYY-MM-DD (use the exact publication date if no future release date is explicitly named)",
      "eventTime": "TBA",
      "timezone": "IST or EST or UTC",
      "impact": "High | Medium | Low",
      "previousValue": "—",
      "forecastValue": "—",
      "actualValue": "Actual figure ONLY if explicitly stated in headline, else —",
      "revisedValue": "—",
      "status": "pending | released | revised | unavailable",
      "notes": "Factual 1-sentence summary strictly from the headline",
      "aiExplanation": "Plain-language balanced explanation of why investors track this release (do not claim guaranteed bullish/bearish moves)",
      "affectedSectors": ["Banking", "Rate-Sensitive"],
      "relatedSymbols": ["^NSEBANK", "^NSEI"]
    }
  ]
}
CRITICAL: Use "—" for any previous/forecast/actual value not explicitly stated in the headline. Never invent dates or numbers.

Verified Headlines:
${JSON.stringify(
  combined.map((r, i) => ({
    headlineIndex: i,
    headline: r.headline,
    publisher: r.publisher,
    publishedAt: r.publishedAt,
    region: r.region,
  }))
)}`,
      system_instruction:
        'Return valid JSON only extracted conservatively from the supplied headlines. Mark missing actual figures as "—" and status as pending/unavailable when not confirmed released.',
      store: false,
    });
    parsed = extractJsonBlock<{ events?: Array<Record<string, unknown>> }>(
      interaction.output_text ?? ''
    );
  } catch (err) {
    const info = formatGeminiError(err);
    console.warn(`Calendar AI extraction skipped (${info.status}): ${info.message}`);
  }

  if (!parsed?.events?.length) {
    return {
      events: combined.slice(0, 12).map((src) => {
        const pubMs = Date.parse(src.publishedAt);
        const eventDate = Number.isFinite(pubMs)
          ? new Date(pubMs).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        return {
          title: src.headline.slice(0, 140),
          country: src.region === 'india' ? 'India' : 'United States',
          currency: src.region === 'india' ? 'INR' : 'USD',
          category: 'monetary_policy',
          eventDate,
          eventTime: 'TBA',
          timezone: src.region === 'india' ? 'IST' : 'UTC',
          impact: 'Medium' as const,
          previousValue: '—',
          forecastValue: '—',
          actualValue: '—',
          revisedValue: '—',
          status: 'unavailable' as const,
          sourceName: src.publisher,
          sourceUrl: src.sourceUrl,
          notes: src.headline.slice(0, 280),
          aiExplanation: 'AI extraction temporarily unavailable; review the linked verified release.',
          affectedSectors: [],
          relatedSymbols: src.region === 'india' ? ['^NSEI'] : ['^GSPC'],
        };
      }),
      citations,
    };
  }

  const events = Array.isArray(parsed?.events)
    ? parsed.events
        .filter((e) => e && e.title)
        .map((e, idx) => {
          const hIdx = Number(e.headlineIndex);
          const sourceItem =
            Number.isInteger(hIdx) && hIdx >= 0 && hIdx < combined.length
              ? combined[hIdx]
              : combined[idx];
          const impRaw = String(e.impact || 'Medium');
          const impact = (impRaw === 'High' || impRaw === 'Low' ? impRaw : 'Medium') as
            | 'High'
            | 'Medium'
            | 'Low';
          const statusRaw = String(e.status || 'pending').toLowerCase();
          const status = (
            statusRaw === 'released' || statusRaw === 'revised' || statusRaw === 'unavailable'
              ? statusRaw
              : 'pending'
          ) as 'pending' | 'released' | 'revised' | 'unavailable';

          const pubIso = sourceItem ? Date.parse(sourceItem.publishedAt) : NaN;
          const fallbackDate = Number.isFinite(pubIso)
            ? new Date(pubIso).toISOString().slice(0, 10)
            : new Date().toISOString().slice(0, 10);

          return {
            title: String(e.title).slice(0, 140),
            country: String(e.country || 'India').slice(0, 40),
            currency: String(e.currency || '').slice(0, 8),
            category: String(e.category || 'monetary_policy').slice(0, 40),
            eventDate: String(e.eventDate || fallbackDate).slice(0, 40),
            eventTime: String(e.eventTime || 'TBA').slice(0, 24),
            timezone: String(e.timezone || 'IST / UTC').slice(0, 24),
            impact,
            previousValue: String(e.previousValue || '—').slice(0, 48),
            forecastValue: String(e.forecastValue || '—').slice(0, 48),
            actualValue: String(e.actualValue || '—').slice(0, 48),
            revisedValue: String(e.revisedValue || '—').slice(0, 48),
            status,
            sourceName: sourceItem?.publisher || 'Verified News Feed',
            sourceUrl: sourceItem?.sourceUrl || citations[idx]?.url || '',
            notes: String(e.notes || sourceItem?.headline || '').slice(0, 280),
            aiExplanation: String(e.aiExplanation || '').slice(0, 420),
            affectedSectors: Array.isArray(e.affectedSectors)
              ? e.affectedSectors.map((s) => String(s).slice(0, 40)).slice(0, 5)
              : [],
            relatedSymbols: Array.isArray(e.relatedSymbols)
              ? e.relatedSymbols.map((s) => String(s).slice(0, 24)).slice(0, 5)
              : [],
          };
        })
    : [];

  return { events, citations };
}

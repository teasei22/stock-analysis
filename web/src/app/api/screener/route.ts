import { readFile, stat } from 'fs/promises';
import path from 'path';
import { fetchStockData } from '@/lib/fetch';
import { analyze } from '@/lib/analyze';

export const dynamic = 'force-dynamic';

// Cache lives at <repo-root>/data/screener-cache.json
// Next.js CWD = <repo-root>/web, so ../data resolves correctly
const CACHE_PATH  = path.join(process.cwd(), 'public', 'data', 'screener-cache.json');
const MAX_AGE_MS  = 24 * 60 * 60 * 1000; // 24 hours

// Fallback live list when no cache exists yet
const LIVE_TICKERS = [
  'AAPL', 'MSFT', 'NVDA', 'GOOGL', 'META', 'AMZN', 'AVGO', 'ORCL', 'CRM', 'ADBE',
  'TSLA', 'WMT',  'COST', 'HD',    'MCD',  'NKE',  'SBUX',
  'JPM',  'V',    'MA',   'BAC',   'GS',
  'UNH',  'JNJ',  'ABBV', 'LLY',  'MRK',
  'CAT',  'HON',  'GE',
  'XOM',  'CVX',
  'NFLX', 'DIS',
];

const BANK_SECTORS = ['financial services', 'banks', 'insurance', 'banking'];

// ── Cache read ────────────────────────────────────

interface CacheFile {
  updatedAt: string;
  runDurationMs: number;
  total: number;
  succeeded: number;
  failed: number;
  results: unknown[];
}

async function readCache(): Promise<CacheFile | null> {
  try {
    const stats = await stat(CACHE_PATH);
    if (Date.now() - stats.mtimeMs > MAX_AGE_MS) return null; // stale
    const text = await readFile(CACHE_PATH, 'utf-8');
    return JSON.parse(text) as CacheFile;
  } catch {
    return null;
  }
}

// ── Live analysis (streaming NDJSON) ─────────────

async function analyzeOne(ticker: string) {
  try {
    const data     = await fetchStockData(ticker);
    const analysis = analyze(data);
    const { overall, piotroski, altman, magic, summary } = analysis;
    const bank = BANK_SECTORS.some(s => data.profile.sector?.toLowerCase().includes(s));
    return {
      ticker, ok: true as const,
      name:          data.profile.companyName,
      sector:        data.profile.sector ?? '',
      marketCap:     summary.marketCap,
      price:         summary.price,
      rating:        overall.rating,
      score:         overall.score,
      piotroski:     piotroski.score,
      altman:        bank ? null : altman.z,
      earningsYield: magic.earningsYield,
      roic:          magic.roic,
      pe:            summary.peRatio,
      isBank:        bank,
    };
  } catch (err) {
    return { ticker, ok: false as const, error: err instanceof Error ? err.message : '取得失敗' };
  }
}

// ── Route ─────────────────────────────────────────

export async function GET(req: Request) {
  // 1. Try cache first
  const cache = await readCache();

  if (cache) {
    return Response.json(
      {
        cached:    true,
        updatedAt: cache.updatedAt,
        total:     cache.total,
        succeeded: cache.succeeded,
        failed:    cache.failed,
        results:   cache.results,
      },
      {
        headers: {
          'Cache-Control':   'no-store',
          'X-Cache-Updated': cache.updatedAt,
          'X-Total-Tickers': String(cache.total),
        },
      }
    );
  }

  // 2. No cache — stream live analysis of fallback tickers
  const tickers = LIVE_TICKERS;
  const encoder = new TextEncoder();
  let aborted   = false;
  req.signal?.addEventListener('abort', () => { aborted = true; });

  const readable = new ReadableStream({
    async start(ctrl) {
      let idx = 0;
      async function worker() {
        while (!aborted && idx < tickers.length) {
          const i = idx++;
          if (i >= tickers.length) break;
          const row = await analyzeOne(tickers[i]);
          if (!aborted) ctrl.enqueue(encoder.encode(JSON.stringify(row) + '\n'));
          if (!aborted) await new Promise(r => setTimeout(r, 120));
        }
      }
      try {
        await Promise.all(Array.from({ length: Math.min(3, tickers.length) }, worker));
      } finally {
        if (!aborted) ctrl.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      'Content-Type':    'application/x-ndjson; charset=utf-8',
      'X-Cache-Updated': '',
      'X-Total-Tickers': String(tickers.length),
      'Cache-Control':   'no-store',
    },
  });
}

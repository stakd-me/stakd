import { redis } from "@/lib/redis";
import { getMarketChart } from "@/lib/pricing/coingecko";

/**
 * One USD close per UTC day for the last year, per CoinGecko id. Public
 * market data, cached in Redis so a dozen users opening the dashboard cost
 * CoinGecko one request per coin per half-day.
 *
 * This is separate from `price_history`, which holds intraday ticks for a
 * short retention window and cannot reach back to a user's first trade.
 */

export const DAILY_HISTORY_DAYS = 365;
const CACHE_TTL_SECONDS = 12 * 60 * 60;
const EMPTY_TTL_SECONDS = 60 * 60;

/** [YYYY-MM-DD, priceUsd] pairs, oldest first. */
export type DailyCloses = [string, number][];

function cacheKey(id: string): string {
  return `prices:daily:${id}`;
}

/** Keep the last sample of each UTC day. CoinGecko returns daily points past 90 days anyway. */
export function toDailyCloses(prices: [number, number][]): DailyCloses {
  const byDay = new Map<string, number>();
  for (const [ms, price] of prices) {
    if (!Number.isFinite(ms) || !Number.isFinite(price) || price <= 0) continue;
    byDay.set(new Date(ms).toISOString().slice(0, 10), price);
  }
  return [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

async function readCache(id: string): Promise<DailyCloses | null> {
  try {
    const raw = await redis.get(cacheKey(id));
    return raw ? (JSON.parse(raw) as DailyCloses) : null;
  } catch {
    return null;
  }
}

async function writeCache(id: string, closes: DailyCloses): Promise<void> {
  try {
    await redis.set(
      cacheKey(id),
      JSON.stringify(closes),
      "EX",
      closes.length > 0 ? CACHE_TTL_SECONDS : EMPTY_TTL_SECONDS
    );
  } catch {
    // A cache miss next time is the only cost.
  }
}

export async function getDailyCloses(ids: string[]): Promise<Record<string, DailyCloses>> {
  const result: Record<string, DailyCloses> = {};

  // Sequential on purpose: coingecko.ts rate-limits its own fetches, and a
  // burst of parallel misses is what gets the free tier throttled.
  for (const id of ids) {
    const cached = await readCache(id);
    if (cached) {
      result[id] = cached;
      continue;
    }
    try {
      const chart = await getMarketChart(id, DAILY_HISTORY_DAYS);
      const closes = toDailyCloses(chart.prices);
      result[id] = closes;
      await writeCache(id, closes);
    } catch (error) {
      console.warn(
        `daily history for ${id} failed:`,
        error instanceof Error ? error.message : String(error)
      );
      // Not cached: a 429 or a timeout is not "this coin has no history",
      // and caching it would blank the coin for an hour.
      result[id] = [];
    }
  }

  return result;
}

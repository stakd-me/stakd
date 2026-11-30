import type { VaultManualEntry, VaultTransaction } from "@/lib/crypto/vault-types";
import { expandTransactionForBalance } from "@/lib/transactions";
import { costBasisKey, resolveCoingeckoId } from "@/lib/services/cost-basis";
import { toSafeNumber } from "@/lib/num";
import { makeAssetKey } from "@/lib/asset-key";

/**
 * Rebuild what the portfolio was worth on each past day from the transaction
 * log and public daily closes. Runs in the browser: quantities never leave the
 * device, the server only ever sees which coins to price.
 *
 * Snapshots only exist for days the app was open, and none before the first
 * visit; this fills every day back to the first trade (capped at a year,
 * which is as far as the daily feed reaches).
 */

export interface ValueHistoryPoint {
  date: string;
  value: number;
  /** Value per asset (makeAssetKey format, "SYM:coingecko-id"), when rebuilt. */
  breakdown?: Record<string, number>;
}

export interface ValueHistoryResult {
  points: ValueHistoryPoint[];
  /** CoinGecko ids (or symbols, when there is no id) that had no price and were left out. */
  unpriced: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayOf(iso: string): string | null {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

function addDays(day: string, n: number): string {
  return new Date(new Date(`${day}T00:00:00.000Z`).getTime() + n * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

interface Asset {
  symbol: string;
  coingeckoId: string | null;
  qty: number;
}

interface Delta {
  day: string;
  key: string;
  symbol: string;
  coingeckoId: string | null;
  qty: number;
}

/** CoinGecko ids worth fetching closes for: everything ever held except stablecoins. */
export function historyPriceIds(
  transactions: VaultTransaction[],
  manualEntries: VaultManualEntry[],
  stablecoinSymbols: Set<string>
): string[] {
  const ids = new Set<string>();
  const add = (symbol: string, id: string | null | undefined) => {
    if (stablecoinSymbols.has(symbol.toUpperCase())) return;
    const resolved = resolveCoingeckoId(id, symbol);
    if (resolved) ids.add(resolved);
  };
  for (const tx of transactions.flatMap(expandTransactionForBalance)) add(tx.tokenSymbol, tx.coingeckoId);
  for (const entry of manualEntries) add(entry.tokenSymbol, entry.coingeckoId);
  return [...ids].sort();
}

export function reconstructValueHistory(params: {
  transactions: VaultTransaction[];
  manualEntries: VaultManualEntry[];
  stablecoinSymbols: Set<string>;
  closes: Record<string, [string, number][]>;
  /** Today, YYYY-MM-DD (UTC). */
  today: string;
  /** Live total; when given, today's point is pinned to it so the chart ends on the headline figure. */
  currentTotal?: number;
  maxDays?: number;
}): ValueHistoryResult {
  const { stablecoinSymbols, closes, today, currentTotal, maxDays = 365 } = params;

  const deltas: Delta[] = [];
  for (const tx of params.transactions.flatMap(expandTransactionForBalance)) {
    const day = dayOf(tx.transactedAt);
    if (!day) continue;
    const coingeckoId = resolveCoingeckoId(tx.coingeckoId, tx.tokenSymbol);
    const qty = toSafeNumber(tx.quantity);
    const sign = tx.type === "buy" || tx.type === "receive" ? 1 : -1;
    deltas.push({ day, key: costBasisKey(tx.tokenSymbol, coingeckoId), symbol: tx.tokenSymbol, coingeckoId, qty: sign * qty });
  }
  for (const entry of params.manualEntries) {
    const day = dayOf(entry.createdAt);
    if (!day) continue;
    const coingeckoId = resolveCoingeckoId(entry.coingeckoId, entry.tokenSymbol);
    deltas.push({
      day,
      key: costBasisKey(entry.tokenSymbol, coingeckoId),
      symbol: entry.tokenSymbol,
      coingeckoId,
      qty: toSafeNumber(entry.quantity),
    });
  }
  if (deltas.length === 0) return { points: [], unpriced: [] };

  deltas.sort((a, b) => a.day.localeCompare(b.day));
  const earliest = addDays(today, -(maxDays - 1));
  const start = deltas[0].day > earliest ? deltas[0].day : earliest;
  if (start > today) return { points: [], unpriced: [] };

  // Carry-forward price cursors per id.
  const cursors = new Map<string, { series: [string, number][]; i: number; last: number | null }>();
  const priceOn = (id: string, day: string): number | null => {
    let c = cursors.get(id);
    if (!c) {
      c = { series: closes[id] ?? [], i: 0, last: null };
      cursors.set(id, c);
    }
    while (c.i < c.series.length && c.series[c.i][0] <= day) {
      c.last = c.series[c.i][1];
      c.i += 1;
    }
    return c.last;
  };

  const assets = new Map<string, Asset>();
  const unpriced = new Set<string>();
  const points: ValueHistoryPoint[] = [];
  let d = 0;

  for (let day = start; day <= today; day = addDays(day, 1)) {
    while (d < deltas.length && deltas[d].day <= day) {
      const delta = deltas[d];
      const asset = assets.get(delta.key) ?? { symbol: delta.symbol, coingeckoId: delta.coingeckoId, qty: 0 };
      asset.qty += delta.qty;
      assets.set(delta.key, asset);
      d += 1;
    }

    let value = 0;
    const breakdown: Record<string, number> = {};
    for (const asset of assets.values()) {
      if (asset.qty <= 0) continue;
      const isStable = stablecoinSymbols.has(asset.symbol.toUpperCase());
      const price = asset.coingeckoId ? priceOn(asset.coingeckoId, day) : null;
      const assetValue = price !== null ? asset.qty * price : isStable ? asset.qty : null;
      if (assetValue !== null) {
        value += assetValue;
        const key = makeAssetKey(asset.symbol, asset.coingeckoId);
        breakdown[key] = (breakdown[key] ?? 0) + assetValue;
      } else if (!asset.coingeckoId || (closes[asset.coingeckoId] ?? []).length === 0) {
        // Never priced at all. (A coin whose feed starts after the purchase
        // is simply absent until its first close — not reported.)
        unpriced.add(asset.coingeckoId ?? asset.symbol.toUpperCase());
      }
    }

    points.push({ date: `${day}T00:00:00.000Z`, value, breakdown });
  }

  if (currentTotal !== undefined && Number.isFinite(currentTotal) && points.length > 0) {
    const last = points[points.length - 1];
    points[points.length - 1] = { date: new Date().toISOString(), value: currentTotal, breakdown: last.breakdown };
  }

  return { points, unpriced: [...unpriced].sort() };
}

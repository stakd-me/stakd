import type { VaultData } from "@/lib/crypto/vault-types";
import { expandTransactionForBalance } from "@/lib/transactions";
import { lookupPrice } from "@/lib/pricing/price-map";
import { buildStablecoinSymbolSet } from "@/lib/constants/stablecoins";
import { makeAssetKey } from "@/lib/asset-key";
import { averageCost, resolveCoingeckoId, runCostBasis } from "@/lib/services/cost-basis";
import { toSafeNumber } from "@/lib/num";

// ── Types ───────────────────────────────────────────────────────────

export interface PriceData {
  usd: number;
  change24h: number | null;
  updatedAt?: string | null;
}

export interface TokenAllocation {
  symbol: string;
  valueUsd: number;
  percent: number;
  coingeckoId: string | null;
  isStaking: boolean;
  balance: number;
}

export interface PortfolioSummary {
  totalValueUsd: number;
  tokenAllocations: TokenAllocation[];
  symbolValues: Record<string, number>;
}

export interface TokenHolding {
  symbol: string;
  tokenName: string;
  coingeckoId: string | null;
  currentQty: number;
  buyQty: number;
  sellQty: number;
  totalBuyCost: number;
  totalSellRevenue: number;
  totalFees: number;
  avgCostBasis: number;
  avgCostOverrideUsd: number | null;
  investedCostBasis: number;
  currentPrice: number;
  change24h: number | null;
  currentValue: number;
  unrealizedPL: number;
  unrealizedPLPercent: number;
  realizedPL: number;
}

function getHoldingKey(
  symbol: string,
  coingeckoId: string | null | undefined
): string {
  return makeAssetKey(symbol, coingeckoId);
}

function buildCostBasisOverrideMap(vault: VaultData): Map<string, number> {
  const overrides = new Map<string, number>();

  for (const override of vault.costBasisOverrides ?? []) {
    if (
      !override.tokenSymbol ||
      !Number.isFinite(override.avgCostUsd) ||
      override.avgCostUsd < 0
    ) {
      continue;
    }

    overrides.set(
      getHoldingKey(override.tokenSymbol, override.coingeckoId),
      override.avgCostUsd
    );
  }

  return overrides;
}

function getCostBasisOverride(
  overrides: Map<string, number>,
  symbol: string,
  coingeckoId: string | null | undefined
): number | null {
  const exact = overrides.get(getHoldingKey(symbol, coingeckoId));
  return exact ?? null;
}

/**
 * Look up price for a holding. Exchange (symbol-keyed) prices win; the
 * coingeckoId entry is the CoinGecko fallback — see lookupPrice.
 */
function getPrice(
  priceMap: Record<string, PriceData>,
  symbol: string | undefined,
  coingeckoId: string | null | undefined
): PriceData | null {
  return lookupPrice(priceMap, symbol, coingeckoId);
}

// ── Core: compute holdings from vault data + prices ──────────────────

export function getHoldings(
  vault: VaultData,
  priceMap: Record<string, PriceData>
): TokenHolding[] {
  const allTx = vault.transactions.flatMap(expandTransactionForBalance);
  const stablecoinSymbols = buildStablecoinSymbolSet(vault.tokenCategories);
  const costBasisOverrides = buildCostBasisOverrideMap(vault);

  const { ledgers } = runCostBasis(allTx, stablecoinSymbols);
  const holdings: TokenHolding[] = [];

  for (const l of ledgers.values()) {
    const currentQty = l.qty;
    const isStablecoin = stablecoinSymbols.has(l.symbol.toUpperCase());
    const calculatedAvgCostBasis = isStablecoin ? 1 : averageCost(l);
    const avgCostOverrideUsd = getCostBasisOverride(
      costBasisOverrides,
      l.symbol,
      l.coingeckoId
    );
    const avgCostBasis = avgCostOverrideUsd ?? calculatedAvgCostBasis;
    const investedCostBasis = avgCostOverrideUsd !== null
      ? avgCostBasis * Math.max(currentQty + l.sellQty, 0)
      : l.totalInvested;
    const priceData = getPrice(priceMap, l.symbol, l.coingeckoId);
    const currentPrice = toSafeNumber(priceData?.usd);
    const change24h = priceData?.change24h ?? null;

    const currentValue = Math.max(currentQty, 0) * currentPrice;
    // Stablecoins are the unit of account — P&L is not meaningful.
    const unrealizedPL = isStablecoin ? 0 : Math.max(currentQty, 0) * (currentPrice - avgCostBasis);
    // Realized P&L is fixed at each sell's date by the cost-basis engine. An
    // explicit average-cost override is the user saying "my cost was X", so
    // it applies to every sell.
    const realizedPL = isStablecoin
      ? 0
      : avgCostOverrideUsd !== null
        ? l.totalSellRevenue - l.sellQty * avgCostOverrideUsd
        : l.realizedPL;
    const unrealizedPLPercent = isStablecoin ? 0 : (avgCostBasis > 0 && currentQty > 0
      ? ((currentPrice - avgCostBasis) / avgCostBasis) * 100
      : 0);

    holdings.push({
      symbol: l.symbol,
      tokenName: l.tokenName,
      coingeckoId: l.coingeckoId,
      currentQty: Math.max(currentQty, 0),
      buyQty: l.buyQty,
      sellQty: l.sellQty,
      totalBuyCost: l.totalBuyCost,
      totalSellRevenue: l.totalSellRevenue,
      totalFees: l.totalFees,
      avgCostBasis,
      avgCostOverrideUsd,
      investedCostBasis,
      currentPrice,
      change24h,
      currentValue,
      unrealizedPL,
      unrealizedPLPercent,
      realizedPL,
    });
  }

  // Merge manual entries
  for (const entry of vault.manualEntries) {
    const normalizedEntryId = resolveCoingeckoId(entry.coingeckoId, entry.tokenSymbol);
    const existing = holdings.find(
      (h) =>
        h.symbol.toUpperCase() === entry.tokenSymbol.toUpperCase() &&
        (h.coingeckoId ?? "") === (normalizedEntryId ?? "")
    );

    const priceData = getPrice(priceMap, entry.tokenSymbol, normalizedEntryId);
    const currentPrice = toSafeNumber(priceData?.usd);
    const change24h = priceData?.change24h ?? null;
    const entryQty = toSafeNumber(entry.quantity);
    const entryAvgCostOverrideUsd = getCostBasisOverride(
      costBasisOverrides,
      entry.tokenSymbol,
      normalizedEntryId
    );

    if (existing) {
      const isStablecoin = stablecoinSymbols.has(existing.symbol.toUpperCase());
      const existingQty = existing.currentQty;
      const existingCostBasis = existing.avgCostBasis * existingQty;
      const incomingCostBasis =
        entry.costBasisUsd != null && entryQty > 0 ? entry.costBasisUsd : 0;

      // If the incoming manual entry brings its own explicit cost basis, do a proper weighted average
      let newAvgCostBasis: number;

      if (entry.costBasisUsd != null && entryQty > 0) {
        const totalCostBasis = existingCostBasis + incomingCostBasis;
        const totalQty = existingQty + entryQty;
        newAvgCostBasis = totalQty > 0 ? totalCostBasis / totalQty : 0;
      } else {
        // No explicit basis on the manual entry → keep the existing blended avg cost
        newAvgCostBasis = existing.avgCostBasis;
      }

      existing.currentQty += entryQty;
      existing.avgCostBasis = entryAvgCostOverrideUsd ?? newAvgCostBasis;
      existing.avgCostOverrideUsd = entryAvgCostOverrideUsd;
      existing.investedCostBasis = entryAvgCostOverrideUsd !== null
        ? existing.avgCostBasis * Math.max(existing.currentQty + existing.sellQty, 0)
        : existing.investedCostBasis + incomingCostBasis;
      existing.currentValue = existing.currentQty * existing.currentPrice;
      existing.unrealizedPL = isStablecoin
        ? 0
        : existing.currentQty * (existing.currentPrice - existing.avgCostBasis);
      // A manual position adds units now; it must not rewrite what past sells
      // realized. Only an explicit override re-prices them.
      if (isStablecoin) {
        existing.realizedPL = 0;
      } else if (entryAvgCostOverrideUsd !== null) {
        existing.realizedPL = existing.totalSellRevenue - existing.sellQty * entryAvgCostOverrideUsd;
      }
      existing.unrealizedPLPercent = !isStablecoin && existing.avgCostBasis > 0 && existing.currentQty > 0
        ? ((existing.currentPrice - existing.avgCostBasis) / existing.avgCostBasis) * 100
        : 0;
    } else {
      const isStablecoin = stablecoinSymbols.has(entry.tokenSymbol.toUpperCase());
      const currentValue = entryQty * currentPrice;

      // New: respect explicit cost basis on manual entry if provided
      const calculatedManualAvgCost = entry.costBasisUsd != null && entryQty > 0
        ? entry.costBasisUsd / entryQty
        : 0;
      const manualAvgCost = entryAvgCostOverrideUsd ?? calculatedManualAvgCost;
      const investedCostBasis = entryAvgCostOverrideUsd !== null
        ? manualAvgCost * entryQty
        : entry.costBasisUsd ?? 0;

      holdings.push({
        symbol: entry.tokenSymbol,
        tokenName: entry.tokenName,
        coingeckoId: normalizedEntryId,
        currentQty: entryQty,
        buyQty: 0,
        sellQty: 0,
        totalBuyCost: 0,
        totalSellRevenue: 0,
        totalFees: 0,
        avgCostBasis: manualAvgCost,
        avgCostOverrideUsd: entryAvgCostOverrideUsd,
        investedCostBasis,
        currentPrice,
        change24h,
        currentValue,
        unrealizedPL: isStablecoin ? 0 : entryQty * (currentPrice - manualAvgCost),
        unrealizedPLPercent: !isStablecoin && manualAvgCost > 0
          ? ((currentPrice - manualAvgCost) / manualAvgCost) * 100
          : 0,
        realizedPL: 0,
      });
    }
  }

  holdings.sort((a, b) => b.currentValue - a.currentValue);
  return holdings;
}

export interface RealizedTimelinePoint {
  date: string;
  cumulativePL: number;
  symbol: string;
  pl: number;
}

/**
 * Every realized sell in date order with a running total. Reads the same
 * engine as getHoldings, so its last cumulative value equals the sum of the
 * holdings' realizedPL (manual entries realize nothing).
 */
export function getRealizedTimeline(vault: VaultData): {
  timeline: RealizedTimelinePoint[];
  totalRealizedPL: number;
} {
  const allTx = vault.transactions.flatMap(expandTransactionForBalance);
  const stablecoinSymbols = buildStablecoinSymbolSet(vault.tokenCategories);
  const overrides = buildCostBasisOverrideMap(vault);
  const { ledgers, events } = runCostBasis(allTx, stablecoinSymbols);

  let cumulativePL = 0;
  const timeline = events.map((event) => {
    const ledger = ledgers.get(event.key);
    const override = ledger
      ? getCostBasisOverride(overrides, ledger.symbol, ledger.coingeckoId)
      : null;
    const pl = override !== null ? event.proceeds - event.quantity * override : event.pl;
    cumulativePL += pl;
    return { date: event.date, cumulativePL, symbol: event.symbol, pl };
  });

  return { timeline, totalRealizedPL: cumulativePL };
}

/**
 * Portfolio move over the last 24h, from each holding's 24h price change.
 * A coin now worth V after moving c% was worth V / (1 + c/100) a day ago, so
 * its USD move is V − V / (1 + c/100) — not V × c/100, which overstates gains
 * and understates losses. Holdings with no 24h figure are held flat.
 */
export function computeDayChange(holdings: TokenHolding[]): {
  changeUsd: number;
  changePercent: number;
} {
  let now = 0;
  let before = 0;
  for (const h of holdings) {
    if (h.currentValue <= 0) continue;
    now += h.currentValue;
    const c = h.change24h;
    before += c !== null && Number.isFinite(c) && c > -100 ? h.currentValue / (1 + c / 100) : h.currentValue;
  }
  const changeUsd = now - before;
  return { changeUsd, changePercent: before > 0 ? (changeUsd / before) * 100 : 0 };
}

// ── Public API ───────────────────────────────────────────────────────

export function getPortfolioSummary(
  vault: VaultData,
  priceMap: Record<string, PriceData>
): PortfolioSummary {
  return summarizeHoldings(getHoldings(vault, priceMap));
}

/**
 * Derive the summary from already-computed holdings. Use this when holdings
 * are in hand (e.g. usePortfolio) — getHoldings is the expensive full
 * transaction-expansion pass and must not run twice per render.
 */
export function summarizeHoldings(holdings: TokenHolding[]): PortfolioSummary {
  let totalValue = 0;
  const symbolValues: Record<string, number> = {};

  for (const h of holdings) {
    totalValue += h.currentValue;
    const sym = h.symbol.toUpperCase();
    symbolValues[sym] = (symbolValues[sym] || 0) + h.currentValue;
  }

  const tokenAllocations: TokenAllocation[] = holdings
    .filter((h) => h.currentQty > 0)
    .map((h) => ({
      symbol: h.symbol,
      valueUsd: Math.round(h.currentValue * 100) / 100,
      percent: totalValue > 0 ? Math.round((h.currentValue / totalValue) * 10000) / 100 : 0,
      coingeckoId: h.coingeckoId,
      isStaking: false,
      balance: h.currentQty,
    }));

  return {
    totalValueUsd: Math.round(totalValue * 100) / 100,
    tokenAllocations,
    symbolValues,
  };
}

export function getSymbolValues(
  vault: VaultData,
  priceMap: Record<string, PriceData>
): { symbolValues: Record<string, number>; totalValue: number } {
  const summary = getPortfolioSummary(vault, priceMap);
  return { symbolValues: summary.symbolValues, totalValue: summary.totalValueUsd };
}

export function calculatePortfolioTotal(
  vault: VaultData,
  priceMap: Record<string, PriceData>
): number {
  return getPortfolioSummary(vault, priceMap).totalValueUsd;
}

export function getTokenAllocations(
  vault: VaultData,
  priceMap: Record<string, PriceData>
): TokenAllocation[] {
  return getPortfolioSummary(vault, priceMap).tokenAllocations;
}

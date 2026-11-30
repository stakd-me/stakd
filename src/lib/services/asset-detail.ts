import type { VaultData, VaultManualEntry, VaultTransaction } from "@/lib/crypto/vault-types";
import { expandTransactionForBalance } from "@/lib/transactions";
import { buildStablecoinSymbolSet } from "@/lib/constants/stablecoins";
import { costBasisKey, resolveCoingeckoId, runCostBasis, type CostBasisStep } from "@/lib/services/cost-basis";
import { getHoldings, type PriceData, type TokenHolding } from "@/lib/services/portfolio-calculator";
import { toSafeNumber } from "@/lib/num";

/**
 * Everything the token page shows for one asset: the holding as the rest of
 * the app computes it, plus the transaction-by-transaction ledger behind it.
 * Both come from the same cost-basis engine, so the last ledger row's
 * average cost is the holding's average cost.
 */

export interface AssetLedgerRow {
  step: CostBasisStep;
  /** The logged transaction this row came from. For a settlement leg, the trade that paid with this asset. */
  source: VaultTransaction | null;
  pricePerUnit: number;
  totalUsd: number;
  feeUsd: number;
}

export interface AssetDetail {
  key: string;
  holding: TokenHolding;
  /** Newest first. */
  ledger: AssetLedgerRow[];
  manualEntries: VaultManualEntry[];
  isStablecoin: boolean;
  firstActivity: string | null;
}

/** Holdings are keyed by upper-case symbol + resolved CoinGecko id. */
export function assetHref(symbol: string, coingeckoId: string | null): string {
  const base = `/portfolio/asset/${encodeURIComponent(symbol.toUpperCase())}`;
  return coingeckoId ? `${base}?id=${encodeURIComponent(coingeckoId)}` : base;
}

export function getAssetDetail(
  vault: VaultData,
  priceMap: Record<string, PriceData>,
  symbol: string,
  coingeckoId: string | null
): AssetDetail | null {
  const upper = symbol.trim().toUpperCase();
  const holdings = getHoldings(vault, priceMap).filter((h) => h.symbol.toUpperCase() === upper);
  if (holdings.length === 0) return null;
  const holding =
    (coingeckoId ? holdings.find((h) => h.coingeckoId === coingeckoId) : undefined) ??
    [...holdings].sort((a, b) => b.currentValue - a.currentValue)[0];

  const key = costBasisKey(holding.symbol, holding.coingeckoId);
  const stablecoins = buildStablecoinSymbolSet(vault.tokenCategories);
  const { steps } = runCostBasis(vault.transactions.flatMap(expandTransactionForBalance), stablecoins);
  const byId = new Map(vault.transactions.map((tx) => [tx.id, tx]));

  const ledger: AssetLedgerRow[] = steps
    .filter((step) => step.key === key)
    .map((step) => {
      const source = byId.get(step.sourceTransactionId) ?? null;
      let pricePerUnit = 0;
      let totalUsd = 0;
      let feeUsd = 0;
      if (source) {
        if (step.isSettlement && source.settlement) {
          pricePerUnit = toSafeNumber(source.settlement.pricePerUnit);
          totalUsd = toSafeNumber(source.settlement.totalCost);
        } else {
          pricePerUnit = toSafeNumber(source.pricePerUnit);
          totalUsd = toSafeNumber(source.totalCost);
          feeUsd = toSafeNumber(source.fee || "0");
        }
      }
      return { step, source, pricePerUnit, totalUsd, feeUsd };
    })
    .reverse();

  const manualEntries = vault.manualEntries.filter(
    (entry) =>
      entry.tokenSymbol.toUpperCase() === upper &&
      resolveCoingeckoId(entry.coingeckoId, entry.tokenSymbol) === holding.coingeckoId
  );

  const dates = [
    ...ledger.map((row) => row.step.date),
    ...manualEntries.map((entry) => entry.createdAt),
  ].sort();

  return {
    key,
    holding,
    ledger,
    manualEntries,
    isStablecoin: stablecoins.has(upper),
    firstActivity: dates[0] ?? null,
  };
}

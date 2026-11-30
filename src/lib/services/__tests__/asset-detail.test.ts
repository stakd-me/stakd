import { describe, expect, it } from "vitest";
import { createEmptyVault, type VaultTransaction } from "@/lib/crypto/vault-types";
import { assetHref, getAssetDetail } from "@/lib/services/asset-detail";

function tx(id: string, type: VaultTransaction["type"], symbol: string, quantity: number, total: number, day: number, extra: Partial<VaultTransaction> = {}): VaultTransaction {
  const date = new Date(Date.UTC(2026, 0, day)).toISOString();
  return {
    id, tokenSymbol: symbol, tokenName: symbol, chain: "", type,
    quantity: String(quantity), pricePerUnit: String(total / quantity), totalCost: String(total), fee: "1",
    coingeckoId: null, note: null, transactedAt: date, createdAt: date, ...extra,
  };
}

describe("getAssetDetail", () => {
  it("returns the holding and its ledger newest first, ending on the holding's average", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      tx("a", "buy", "BTC", 1, 100, 1),
      tx("b", "buy", "BTC", 1, 300, 2),
      tx("c", "sell", "BTC", 1, 250, 3),
      tx("d", "buy", "ETH", 1, 10, 1),
    ];
    const detail = getAssetDetail(vault, { bitcoin: { usd: 260, change24h: 0 } }, "btc", null);

    expect(detail?.holding.symbol).toBe("BTC");
    expect(detail?.holding.coingeckoId).toBe("bitcoin");
    expect(detail?.ledger.map((r) => r.source?.id)).toEqual(["c", "b", "a"]);
    expect(detail?.ledger[0].step.avgCostAfter).toBeCloseTo(detail!.holding.avgCostBasis, 10);
    expect(detail?.ledger[0].step.realizedPL).toBeCloseTo(250 - 1 - 201, 10);
    expect(detail?.firstActivity).toBe("2026-01-01T00:00:00.000Z");
  });

  it("includes the settlement leg of a trade paid with this asset", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      tx("u", "buy", "USDT", 500, 500, 1),
      tx("t", "buy", "BTC", 1, 100, 2, {
        settlement: { tokenSymbol: "USDT", tokenName: "Tether", coingeckoId: "tether", direction: "out", quantity: "100", pricePerUnit: "1", totalCost: "100" },
      }),
    ];
    const detail = getAssetDetail(vault, {}, "USDT", null);
    expect(detail?.ledger.map((r) => [r.step.type, r.step.isSettlement, r.totalUsd])).toEqual([
      ["sell", true, 100],
      ["buy", false, 500],
    ]);
    expect(detail?.isStablecoin).toBe(true);
  });

  it("returns null for an asset never held", () => {
    expect(getAssetDetail(createEmptyVault(), {}, "BTC", null)).toBeNull();
  });
});

describe("assetHref", () => {
  it("builds the token page link", () => {
    expect(assetHref("btc", "bitcoin")).toBe("/portfolio/asset/BTC?id=bitcoin");
    expect(assetHref("XYZ", null)).toBe("/portfolio/asset/XYZ");
  });
});

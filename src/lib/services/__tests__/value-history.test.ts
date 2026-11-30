import { describe, expect, it } from "vitest";
import type { VaultTransaction } from "@/lib/crypto/vault-types";
import { historyPriceIds, reconstructValueHistory } from "@/lib/services/value-history";
import { toDailyCloses } from "@/lib/pricing/daily-history";

function tx(
  type: VaultTransaction["type"],
  symbol: string,
  coingeckoId: string | null,
  quantity: number,
  day: string
): VaultTransaction {
  return {
    id: `${symbol}-${type}-${day}`,
    tokenSymbol: symbol,
    tokenName: symbol,
    chain: "",
    type,
    quantity: String(quantity),
    pricePerUnit: "0",
    totalCost: "0",
    fee: "0",
    coingeckoId,
    note: null,
    transactedAt: `${day}T12:00:00.000Z`,
    createdAt: `${day}T12:00:00.000Z`,
  };
}

const stables = new Set(["USDT"]);

describe("reconstructValueHistory", () => {
  it("values each day's quantity at that day's close", () => {
    const result = reconstructValueHistory({
      transactions: [tx("buy", "BTC", "bitcoin", 1, "2026-03-01"), tx("sell", "BTC", "bitcoin", 0.5, "2026-03-03")],
      manualEntries: [],
      stablecoinSymbols: stables,
      closes: { bitcoin: [["2026-03-01", 100], ["2026-03-02", 110], ["2026-03-03", 120]] },
      today: "2026-03-04",
    });

    expect(result.points.map((p) => p.value)).toEqual([100, 110, 60, 60]);
    expect(result.points[0].date).toBe("2026-03-01T00:00:00.000Z");
    expect(result.unpriced).toEqual([]);
  });

  it("counts stablecoins at 1 when no close is fetched for them", () => {
    const result = reconstructValueHistory({
      transactions: [tx("receive", "USDT", "tether", 50, "2026-03-01")],
      manualEntries: [],
      stablecoinSymbols: stables,
      closes: {},
      today: "2026-03-02",
    });
    expect(result.points.map((p) => p.value)).toEqual([50, 50]);
  });

  it("reports a coin that has no price at all and leaves it out", () => {
    const result = reconstructValueHistory({
      transactions: [tx("buy", "XYZ", null, 10, "2026-03-01"), tx("buy", "BTC", "bitcoin", 1, "2026-03-01")],
      manualEntries: [],
      stablecoinSymbols: stables,
      closes: { bitcoin: [["2026-03-01", 100]] },
      today: "2026-03-01",
    });
    expect(result.points.map((p) => p.value)).toEqual([100]);
    expect(result.unpriced).toEqual(["XYZ"]);
  });

  it("caps the window and carries holdings bought before it", () => {
    const result = reconstructValueHistory({
      transactions: [tx("buy", "BTC", "bitcoin", 2, "2020-01-01")],
      manualEntries: [],
      stablecoinSymbols: stables,
      closes: { bitcoin: [["2026-02-27", 10], ["2026-03-01", 20]] },
      today: "2026-03-01",
      maxDays: 3,
    });
    expect(result.points.map((p) => [p.date.slice(0, 10), p.value])).toEqual([
      ["2026-02-27", 20],
      ["2026-02-28", 20],
      ["2026-03-01", 40],
    ]);
  });

  it("pins today to the live total", () => {
    const result = reconstructValueHistory({
      transactions: [tx("buy", "BTC", "bitcoin", 1, "2026-03-01")],
      manualEntries: [],
      stablecoinSymbols: stables,
      closes: { bitcoin: [["2026-03-01", 100]] },
      today: "2026-03-02",
      currentTotal: 123,
    });
    expect(result.points.at(-1)?.value).toBe(123);
    expect(result.points[0].value).toBe(100);
  });

  it("returns nothing for an empty log", () => {
    expect(
      reconstructValueHistory({ transactions: [], manualEntries: [], stablecoinSymbols: stables, closes: {}, today: "2026-03-01" }).points
    ).toEqual([]);
  });
});

describe("historyPriceIds", () => {
  it("lists every held coin except stablecoins", () => {
    expect(
      historyPriceIds(
        [tx("buy", "BTC", "bitcoin", 1, "2026-03-01"), tx("buy", "USDT", "tether", 1, "2026-03-01"), tx("buy", "ETH", null, 1, "2026-03-01")],
        [],
        stables
      )
    ).toEqual(["bitcoin", "ethereum"]);
  });
});

describe("toDailyCloses", () => {
  it("keeps the last sample of each UTC day and drops bad points", () => {
    const day1 = Date.UTC(2026, 2, 1);
    expect(
      toDailyCloses([
        [day1 + 1000, 1],
        [day1 + 2000, 2],
        [day1 + 86_400_000, 3],
        [day1 + 2 * 86_400_000, 0],
      ])
    ).toEqual([
      ["2026-03-01", 2],
      ["2026-03-02", 3],
    ]);
  });
});

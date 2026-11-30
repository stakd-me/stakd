import { describe, expect, it } from "vitest";
import { createEmptyVault, type VaultTransaction } from "@/lib/crypto/vault-types";
import { expandTransactionForBalance } from "@/lib/transactions";
import { averageCost, runCostBasis } from "@/lib/services/cost-basis";
import { getHoldings, getRealizedTimeline } from "@/lib/services/portfolio-calculator";

let seq = 0;
function tx(
  type: VaultTransaction["type"],
  quantity: number,
  totalCost: number,
  day: number,
  extra: Partial<VaultTransaction> = {}
): VaultTransaction {
  seq += 1;
  const date = new Date(Date.UTC(2026, 0, day)).toISOString();
  return {
    id: `tx-${seq}`,
    tokenSymbol: "BTC",
    tokenName: "Bitcoin",
    chain: "bitcoin",
    type,
    quantity: String(quantity),
    pricePerUnit: quantity > 0 ? String(totalCost / quantity) : "0",
    totalCost: String(totalCost),
    fee: "0",
    coingeckoId: "bitcoin",
    note: null,
    transactedAt: date,
    createdAt: date,
    ...extra,
  };
}

function run(txs: VaultTransaction[], stables: string[] = []) {
  return runCostBasis(txs.flatMap(expandTransactionForBalance), new Set(stables));
}

function btc(result: ReturnType<typeof run>) {
  const ledger = result.ledgers.get("BTC:bitcoin");
  if (!ledger) throw new Error("no BTC ledger");
  return ledger;
}

describe("cost-basis engine", () => {
  it("fixes a sell's realized P&L at its date; a later buy does not rewrite it", () => {
    const before = run([tx("buy", 1, 100, 1), tx("sell", 1, 150, 2)]);
    const after = run([tx("buy", 1, 100, 1), tx("sell", 1, 150, 2), tx("buy", 1, 300, 3)]);

    expect(btc(before).realizedPL).toBe(50);
    expect(btc(after).realizedPL).toBe(50);
    // The position was closed, so the new average is the new buy alone.
    expect(averageCost(btc(after))).toBe(300);
  });

  it("orders by transaction date, not by entry order", () => {
    // Logged out of order: the 300 buy happened after the sell.
    const result = run([tx("buy", 1, 300, 5), tx("buy", 1, 100, 1), tx("sell", 1, 150, 2)]);
    expect(btc(result).realizedPL).toBe(50);
  });

  it("keeps the average through a partial sell", () => {
    const result = run([tx("buy", 1, 100, 1), tx("buy", 1, 200, 2), tx("sell", 1, 120, 3)]);
    expect(btc(result).realizedPL).toBe(-30);
    expect(averageCost(btc(result))).toBe(150);
    expect(btc(result).qty).toBe(1);
  });

  it("treats a receive without a stated cost as costing the running average", () => {
    const result = run([tx("buy", 1, 100, 1), tx("receive", 1, 0, 2), tx("sell", 1, 150, 3)]);
    expect(btc(result).realizedPL).toBe(50);
    expect(averageCost(btc(result))).toBe(100);
  });

  it("counts a stated receive cost into the average", () => {
    const result = run([
      tx("buy", 1, 100, 1),
      tx("receive", 1, 0, 2, { costBasisUsd: 300 }),
      tx("sell", 1, 250, 3),
    ]);
    expect(btc(result).realizedPL).toBe(50);
  });

  it("does not realize anything on a send", () => {
    const result = run([tx("buy", 2, 200, 1), tx("send", 1, 0, 2)]);
    expect(btc(result).realizedPL).toBe(0);
    expect(result.events).toHaveLength(0);
    expect(averageCost(btc(result))).toBe(100);
  });

  it("nets sell fees out of proceeds and buy fees into cost", () => {
    const result = run([
      tx("buy", 1, 100, 1, { fee: "2" }),
      tx("sell", 1, 150, 2, { fee: "3" }),
    ]);
    expect(btc(result).realizedPL).toBe(45);
  });

  it("buys before sells on the same timestamp", () => {
    const result = run([tx("sell", 1, 150, 1), tx("buy", 1, 100, 1)]);
    expect(btc(result).realizedPL).toBe(50);
  });

  it("emits one realized event per non-stablecoin sell, in date order", () => {
    const result = run(
      [
        tx("buy", 2, 200, 1),
        tx("sell", 1, 150, 3),
        tx("sell", 1, 50, 2),
        tx("buy", 100, 100, 1, { tokenSymbol: "USDT", tokenName: "Tether", coingeckoId: "tether" }),
        tx("sell", 50, 50, 2, { tokenSymbol: "USDT", tokenName: "Tether", coingeckoId: "tether" }),
      ],
      ["USDT"]
    );
    expect(result.events.map((e) => e.pl)).toEqual([-50, 50]);
  });
});

describe("getHoldings realized P&L", () => {
  it("is not changed by a buy that happens after the sell", () => {
    const vault = createEmptyVault();
    vault.transactions = [tx("buy", 1, 100, 1), tx("sell", 1, 150, 2), tx("buy", 1, 300, 3)];
    const [holding] = getHoldings(vault, { bitcoin: { usd: 310, change24h: 0 } });

    expect(holding.realizedPL).toBe(50);
    expect(holding.avgCostBasis).toBe(300);
    expect(holding.unrealizedPL).toBe(10);
  });

  it("is not changed by merging a manual entry with its own cost", () => {
    const vault = createEmptyVault();
    vault.transactions = [tx("buy", 2, 200, 1), tx("sell", 1, 150, 2)];
    vault.manualEntries = [
      {
        id: "m1",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        coingeckoId: "bitcoin",
        quantity: 1,
        note: null,
        costBasisUsd: 500,
        createdAt: "2026-01-03T00:00:00.000Z",
        updatedAt: "2026-01-03T00:00:00.000Z",
      },
    ];
    const [holding] = getHoldings(vault, { bitcoin: { usd: 300, change24h: 0 } });

    expect(holding.realizedPL).toBe(50);
    expect(holding.avgCostBasis).toBe(300);
  });
});

describe("getRealizedTimeline", () => {
  it("ends at the same total the holdings report", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      tx("buy", 2, 200, 1),
      tx("sell", 1, 150, 2),
      tx("buy", 1, 400, 3),
      tx("sell", 1, 100, 4),
      tx("buy", 10, 30, 1, { tokenSymbol: "ETH", tokenName: "Ethereum", coingeckoId: "ethereum" }),
      tx("sell", 5, 40, 5, { tokenSymbol: "ETH", tokenName: "Ethereum", coingeckoId: "ethereum" }),
    ];
    const holdings = getHoldings(vault, {
      bitcoin: { usd: 300, change24h: 0 },
      ethereum: { usd: 5, change24h: 0 },
    });
    const { timeline, totalRealizedPL } = getRealizedTimeline(vault);
    const sum = holdings.reduce((acc, h) => acc + h.realizedPL, 0);

    expect(timeline).toHaveLength(3);
    expect(totalRealizedPL).toBeCloseTo(sum, 10);
  });
});

describe("computeDayChange", () => {
  it("measures the move against yesterday's value", async () => {
    const { computeDayChange } = await import("@/lib/services/portfolio-calculator");
    const base = { currentQty: 1, change24h: null } as const;
    const holdings = [
      { ...base, currentValue: 110, change24h: 10 },
      { ...base, currentValue: 90, change24h: -10 },
      { ...base, currentValue: 50, change24h: null },
    ] as unknown as Parameters<typeof computeDayChange>[0];
    const { changeUsd, changePercent } = computeDayChange(holdings);

    // 110 was 100 (+10); 90 was 100 (−10); 50 flat.
    expect(changeUsd).toBeCloseTo(0, 10);
    expect(changePercent).toBeCloseTo(0, 10);

    const up = computeDayChange([{ ...base, currentValue: 110, change24h: 10 }] as never);
    expect(up.changeUsd).toBeCloseTo(10, 10);
    expect(up.changePercent).toBeCloseTo(10, 10);
  });
});

describe("cost-basis steps", () => {
  it("records the position after every transaction", () => {
    const result = run([tx("buy", 1, 100, 1), tx("buy", 1, 200, 2), tx("sell", 1, 180, 3), tx("send", 1, 0, 4)]);
    expect(
      result.steps.map((s) => [s.type, s.qtyAfter, s.avgCostAfter, s.realizedPL])
    ).toEqual([
      ["buy", 1, 100, null],
      ["buy", 2, 150, null],
      ["sell", 1, 150, 30],
      ["send", 0, 0, null],
    ]);
  });
});

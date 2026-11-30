import { createEmptyVault } from "@/lib/crypto/vault-types";
import type { TokenHolding } from "@/lib/services/portfolio-calculator";
import { computeDrawdownAndVolatility, computePortfolioReport, mergeDailyHistory } from "@/lib/services/reporting";
import {
  buildTradeSettlement,
  createVaultTransaction,
} from "@/lib/transactions";

function makeHolding(overrides: Partial<TokenHolding>): TokenHolding {
  return {
    symbol: "BTC",
    tokenName: "Bitcoin",
    coingeckoId: "bitcoin",
    currentQty: 1,
    buyQty: 1,
    sellQty: 0,
    totalBuyCost: 1000,
    totalSellRevenue: 0,
    totalFees: 0,
    avgCostBasis: 1000,
    avgCostOverrideUsd: null,
    investedCostBasis: 1000,
    currentPrice: 1200,
    change24h: 3,
    currentValue: 1200,
    unrealizedPL: 200,
    unrealizedPLPercent: 20,
    realizedPL: 0,
    ...overrides,
  };
}

function makeBreakdown(
  items: Array<{ symbol: string; coingeckoId: string; valueUsd: number }>
): string {
  return JSON.stringify(
    items.map((item) => ({
      symbol: item.symbol,
      coingeckoId: item.coingeckoId,
      valueUsd: item.valueUsd,
      percent: 0,
    }))
  );
}

describe("computePortfolioReport", () => {
  it("computes weekly report metrics and activity", () => {
    const vault = createEmptyVault();
    vault.portfolioSnapshots = [
      {
        id: "s1",
        totalValueUsd: 1000,
        breakdown: "[]",
        snapshotAt: "2026-03-01T00:00:00.000Z",
      },
      {
        id: "s2",
        totalValueUsd: 1100,
        breakdown: "[]",
        snapshotAt: "2026-03-03T00:00:00.000Z",
      },
      {
        id: "s3",
        totalValueUsd: 1200,
        breakdown: "[]",
        snapshotAt: "2026-03-04T00:00:00.000Z",
      },
    ];
    vault.transactions = [
      {
        id: "t1",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "0.1",
        pricePerUnit: "1000",
        totalCost: "100",
        fee: "10",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-03T12:00:00.000Z",
        createdAt: "2026-03-03T12:00:00.000Z",
      },
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [makeHolding({})],
      currentTotalValueUsd: 1200,
      period: "weekly",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    expect(report.window.startIso).toBe("2026-03-02T00:00:00.000Z");
    expect(report.window.label).toBe("W10 2026");
    expect(report.summary.startValueUsd).toBe(1000);
    expect(report.summary.endValueUsd).toBe(1200);
    expect(report.summary.netFlowUsd).toBe(110);
    expect(report.summary.externalNetFlowUsd).toBe(0);
    expect(report.summary.tradingTurnoverUsd).toBe(100);
    expect(report.summary.pnlUsd).toBe(90);
    expect(report.dataQuality.level).toBe("exact");
    expect(report.activity.transactionCount).toBe(1);
    expect(report.activity.buyVolumeUsd).toBe(100);
    expect(report.activity.totalFeesUsd).toBe(10);
  });

  it("uses previous to-date windows for comparisons", () => {
    const report = computePortfolioReport({
      vault: createEmptyVault(),
      holdings: [],
      currentTotalValueUsd: 0,
      period: "monthly",
      referenceDate: new Date("2026-03-20T12:00:00.000Z"),
    });

    expect(report.window.startIso).toBe("2026-03-01T00:00:00.000Z");
    expect(report.window.previousStartIso).toBe("2026-02-01T00:00:00.000Z");
    expect(report.window.previousEndIso).toBe("2026-02-20T12:00:00.000Z");
  });

  it("anchors start to the first in-window snapshot when earlier snapshot is missing", () => {
    const vault = createEmptyVault();
    vault.portfolioSnapshots = [
      {
        id: "s2",
        totalValueUsd: 1100,
        breakdown: "[]",
        snapshotAt: "2026-03-03T00:00:00.000Z",
      },
      {
        id: "s3",
        totalValueUsd: 1200,
        breakdown: "[]",
        snapshotAt: "2026-03-04T00:00:00.000Z",
      },
    ];
    vault.transactions = [
      {
        id: "t1",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "0.1",
        pricePerUnit: "1000",
        totalCost: "100",
        fee: "10",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-03T12:00:00.000Z",
        createdAt: "2026-03-03T12:00:00.000Z",
      },
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [makeHolding({})],
      currentTotalValueUsd: 1200,
      period: "weekly",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    expect(report.summary.startValueUsd).toBe(1100);
    expect(report.summary.endValueUsd).toBe(1200);
    expect(report.summary.netFlowUsd).toBe(110);
    expect(report.summary.pnlUsd).toBe(-10);
  });

  it("estimates start value from pre-period holdings when snapshots are missing", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      {
        id: "pre-buy-btc",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "10",
        pricePerUnit: "100",
        totalCost: "1000",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2025-12-15T00:00:00.000Z",
        createdAt: "2025-12-15T00:00:00.000Z",
      },
      {
        id: "q1-sell-btc",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "sell",
        quantity: "2",
        pricePerUnit: "120",
        totalCost: "240",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-02-01T00:00:00.000Z",
        createdAt: "2026-02-01T00:00:00.000Z",
      },
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [
        makeHolding({
          symbol: "BTC",
          coingeckoId: "bitcoin",
          currentQty: 8,
          currentPrice: 120,
          currentValue: 960,
          unrealizedPL: 160,
          unrealizedPLPercent: 20,
        }),
      ],
      currentTotalValueUsd: 960,
      period: "quarterly",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    expect(report.summary.startValueUsd).toBe(1000);
    expect(report.summary.endValueUsd).toBe(960);
    expect(report.summary.netFlowUsd).toBe(-240);
    expect(report.summary.pnlUsd).toBe(200);
  });

  it("estimates amount for legacy send/receive rows with zero price", () => {
    const vault = createEmptyVault();
    vault.portfolioSnapshots = [
      {
        id: "m1",
        totalValueUsd: 1000,
        breakdown: makeBreakdown([{ symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 1000 }]),
        snapshotAt: "2026-03-01T00:00:00.000Z",
      },
      {
        id: "m2",
        totalValueUsd: 900,
        breakdown: makeBreakdown([{ symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 900 }]),
        snapshotAt: "2026-03-04T00:00:00.000Z",
      },
    ];
    vault.transactions = [
      {
        id: "legacy-send",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "send",
        quantity: "1",
        pricePerUnit: "0",
        totalCost: "0",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-02T00:00:00.000Z",
        createdAt: "2026-03-02T00:00:00.000Z",
      },
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [
        makeHolding({
          symbol: "BTC",
          coingeckoId: "bitcoin",
          currentQty: 9,
          currentPrice: 100,
          currentValue: 900,
          unrealizedPL: 0,
          unrealizedPLPercent: 0,
        }),
      ],
      currentTotalValueUsd: 900,
      period: "monthly",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    expect(report.summary.startValueUsd).toBe(1000);
    expect(report.summary.endValueUsd).toBe(900);
    expect(report.summary.netFlowUsd).toBe(0);
    expect(report.summary.pnlUsd).toBe(-100);
    expect(report.activity.unknownAmountTransactionCount).toBe(1);
    expect(report.dataQuality.level).toBe("incomplete");
  });

  it("computes concentration risk snapshot from current holdings", () => {
    const vault = createEmptyVault();
    const holdings = [
      makeHolding({
        symbol: "BTC",
        currentValue: 700,
        unrealizedPL: 120,
        unrealizedPLPercent: 20,
      }),
      makeHolding({
        symbol: "ETH",
        tokenName: "Ethereum",
        coingeckoId: "ethereum",
        currentValue: 300,
        unrealizedPL: -30,
        unrealizedPLPercent: -10,
      }),
    ];

    const report = computePortfolioReport({
      vault,
      holdings,
      currentTotalValueUsd: 1000,
      period: "monthly",
      referenceDate: new Date("2026-03-04T00:00:00.000Z"),
    });

    expect(report.risk.activeAssets).toBe(2);
    expect(report.risk.topConcentrationSymbol).toBe("BTC");
    expect(report.risk.topConcentrationPercent).toBe(70);
    expect(report.topHoldings).toHaveLength(2);
  });

  it("computes best/worst performer by period return (to-date)", () => {
    const vault = createEmptyVault();
    vault.portfolioSnapshots = [
      {
        id: "s1",
        totalValueUsd: 1000,
        breakdown: makeBreakdown([
          { symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 600 },
          { symbol: "ETH", coingeckoId: "ethereum", valueUsd: 400 },
        ]),
        snapshotAt: "2026-03-01T00:00:00.000Z",
      },
      {
        id: "s2",
        totalValueUsd: 1050,
        breakdown: makeBreakdown([
          { symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 700 },
          { symbol: "ETH", coingeckoId: "ethereum", valueUsd: 350 },
        ]),
        snapshotAt: "2026-03-04T00:00:00.000Z",
      },
    ];
    vault.transactions = [
      {
        id: "seed-btc",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "0.6",
        pricePerUnit: "1000",
        totalCost: "600",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-02-20T00:00:00.000Z",
        createdAt: "2026-02-20T00:00:00.000Z",
      },
      {
        id: "seed-eth",
        tokenSymbol: "ETH",
        tokenName: "Ethereum",
        chain: "",
        type: "receive",
        quantity: "1",
        pricePerUnit: "400",
        totalCost: "400",
        fee: "0",
        coingeckoId: "ethereum",
        note: null,
        transactedAt: "2026-02-20T00:00:00.000Z",
        createdAt: "2026-02-20T00:00:00.000Z",
      },
      {
        id: "buy-btc",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "0.05",
        pricePerUnit: "1000",
        totalCost: "50",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-02T00:00:00.000Z",
        createdAt: "2026-03-02T00:00:00.000Z",
      },
      {
        id: "sell-eth",
        tokenSymbol: "ETH",
        tokenName: "Ethereum",
        chain: "",
        type: "sell",
        quantity: "0.05",
        pricePerUnit: "1000",
        totalCost: "50",
        fee: "0",
        coingeckoId: "ethereum",
        note: null,
        transactedAt: "2026-03-03T00:00:00.000Z",
        createdAt: "2026-03-03T00:00:00.000Z",
      },
    ];

    const holdings = [
      makeHolding({
        symbol: "BTC",
        tokenName: "Bitcoin",
        coingeckoId: "bitcoin",
        currentValue: 700,
      }),
      makeHolding({
        symbol: "ETH",
        tokenName: "Ethereum",
        coingeckoId: "ethereum",
        currentValue: 350,
      }),
    ];

    const report = computePortfolioReport({
      vault,
      holdings,
      currentTotalValueUsd: 1050,
      period: "monthly",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    expect(report.bestPerformer?.symbol).toBe("BTC");
    expect(report.bestPerformer?.returnPercent).toBeCloseTo(7.69, 2);
    expect(report.bestPerformer?.pnlUsd).toBe(50);
    expect(report.bestPerformer?.heldDays).toBe(13);
    expect(report.bestPerformer?.pnlPerHeldDayUsd).toBeCloseTo(3.85, 2);
    expect(report.bestPerformer?.annualizedReturnPercent).toBeGreaterThan(0);
    expect(report.worstPerformer?.symbol).toBe("ETH");
    expect(report.worstPerformer?.returnPercent).toBeCloseTo(0, 2);
    expect(report.worstPerformer?.pnlUsd).toBe(0);
    expect(report.worstPerformer?.heldDays).toBe(13);
  });

  it("handles empty data without crashes", () => {
    const report = computePortfolioReport({
      vault: createEmptyVault(),
      holdings: [],
      currentTotalValueUsd: 0,
      period: "yearly",
      referenceDate: new Date("2026-03-04T00:00:00.000Z"),
    });

    expect(report.summary.startValueUsd).toBe(0);
    expect(report.summary.endValueUsd).toBe(0);
    expect(report.summary.pnlUsd).toBe(0);
    expect(report.activity.transactionCount).toBe(0);
    expect(report.risk.activeAssets).toBe(0);
    expect(report.timeline.length).toBeGreaterThanOrEqual(1);
  });

  it("supports all-time period from earliest known activity", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      {
        id: "old-buy",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "1",
        pricePerUnit: "100",
        totalCost: "100",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2021-01-10T00:00:00.000Z",
        createdAt: "2021-01-10T00:00:00.000Z",
      },
      {
        id: "recent-buy",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "1",
        pricePerUnit: "200",
        totalCost: "200",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-01-10T00:00:00.000Z",
        createdAt: "2026-01-10T00:00:00.000Z",
      },
    ];
    vault.portfolioSnapshots = [
      {
        id: "s-old",
        totalValueUsd: 120,
        breakdown: makeBreakdown([{ symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 120 }]),
        snapshotAt: "2021-01-11T00:00:00.000Z",
      },
      {
        id: "s-now",
        totalValueUsd: 500,
        breakdown: makeBreakdown([{ symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 500 }]),
        snapshotAt: "2026-03-04T00:00:00.000Z",
      },
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [
        makeHolding({
          symbol: "BTC",
          coingeckoId: "bitcoin",
          currentQty: 2,
          currentPrice: 250,
          currentValue: 500,
          unrealizedPL: 200,
          unrealizedPLPercent: 66.67,
        }),
      ],
      currentTotalValueUsd: 500,
      period: "all-time",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    expect(report.window.label).toBe("All-time");
    expect(report.window.startIso).toBe("2021-01-10T00:00:00.000Z");
    expect(report.previousSummary.pnlUsd).toBe(0);
    expect(report.summary.startValueUsd).toBe(100);
    expect(report.summary.endValueUsd).toBe(500);
    expect(report.summary.netFlowUsd).toBe(200);
    expect(report.summary.pnlUsd).toBe(200);
  });

  it("marks estimated quality when historical price inference is used", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      {
        id: "legacy-buy-missing-price",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "1",
        pricePerUnit: "0",
        totalCost: "0",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-02T00:00:00.000Z",
        createdAt: "2026-03-02T00:00:00.000Z",
      },
      {
        id: "recent-buy-known-price",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "1",
        pricePerUnit: "100",
        totalCost: "100",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-04T00:00:00.000Z",
        createdAt: "2026-03-04T00:00:00.000Z",
      },
    ];
    vault.portfolioSnapshots = [
      {
        id: "s-start",
        totalValueUsd: 0,
        breakdown: "[]",
        snapshotAt: "2026-03-01T00:00:00.000Z",
      },
      {
        id: "s-end",
        totalValueUsd: 200,
        breakdown: makeBreakdown([{ symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 200 }]),
        snapshotAt: "2026-03-05T00:00:00.000Z",
      },
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [
        makeHolding({
          symbol: "BTC",
          coingeckoId: "bitcoin",
          currentQty: 2,
          currentPrice: 100,
          currentValue: 200,
          unrealizedPL: 0,
          unrealizedPLPercent: 0,
        }),
      ],
      currentTotalValueUsd: 200,
      period: "monthly",
      referenceDate: new Date("2026-03-05T12:00:00.000Z"),
    });

    expect(report.activity.estimatedAmountTransactionCount).toBeGreaterThan(0);
    expect(report.dataQuality.level).toBe("estimated");
  });

  it("does not double-count settlement legs in trading activity", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      createVaultTransaction({
        id: "buy-btc-settled",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: 1,
        pricePerUnit: 69000,
        fee: 25,
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-03T12:00:00.000Z",
        createdAt: "2026-03-03T12:00:00.000Z",
        settlement: buildTradeSettlement({
          settlement: {
            tokenSymbol: "USDT",
            tokenName: "Tether",
            coingeckoId: "tether",
          },
          type: "buy",
          totalCost: 69000,
          fee: 25,
          pricePerUnit: 1,
        }),
      }),
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [
        makeHolding({
          symbol: "BTC",
          coingeckoId: "bitcoin",
          currentQty: 1,
          currentPrice: 69000,
          currentValue: 69000,
          totalBuyCost: 69025,
          avgCostBasis: 69025,
          unrealizedPL: -25,
          unrealizedPLPercent: 0,
        }),
        makeHolding({
          symbol: "USDT",
          tokenName: "Tether",
          coingeckoId: "tether",
          currentQty: 30975,
          buyQty: 100000,
          sellQty: 69025,
          totalBuyCost: 100000,
          totalSellRevenue: 69025,
          totalFees: 0,
          avgCostBasis: 1,
          currentPrice: 1,
          currentValue: 30975,
          unrealizedPL: 0,
          unrealizedPLPercent: 0,
          realizedPL: 0,
        }),
      ],
      currentTotalValueUsd: 99975,
      period: "weekly",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    expect(report.activity.transactionCount).toBe(1);
    expect(report.activity.buyVolumeUsd).toBe(69000);
    expect(report.activity.totalFeesUsd).toBe(25);
    expect(report.summary.tradingTurnoverUsd).toBe(69000);
    // Paid from USDT already held: value moved between holdings, no new money.
    expect(report.summary.netFlowUsd).toBe(0);
  });

  it("does not book a settled buy as a loss", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      createVaultTransaction({
        id: "usdt-in", tokenSymbol: "USDT", tokenName: "Tether", chain: "", type: "buy",
        quantity: 1000, pricePerUnit: 1, fee: 0, coingeckoId: "tether", note: null,
        transactedAt: "2026-03-02T12:00:00.000Z", createdAt: "2026-03-02T12:00:00.000Z",
      }),
      createVaultTransaction({
        id: "btc-settled", tokenSymbol: "BTC", tokenName: "Bitcoin", chain: "", type: "buy",
        quantity: 0.01, pricePerUnit: 50000, fee: 1, coingeckoId: "bitcoin", note: null,
        transactedAt: "2026-03-03T12:00:00.000Z", createdAt: "2026-03-03T12:00:00.000Z",
        settlement: buildTradeSettlement({
          settlement: { tokenSymbol: "USDT", tokenName: "Tether", coingeckoId: "tether" },
          type: "buy", totalCost: 500, fee: 1, pricePerUnit: 1,
        }),
      }),
    ];
    const report = computePortfolioReport({
      vault,
      holdings: [
        makeHolding({ symbol: "BTC", coingeckoId: "bitcoin", currentQty: 0.01, currentPrice: 50000, currentValue: 500 }),
        makeHolding({ symbol: "USDT", tokenName: "Tether", coingeckoId: "tether", currentQty: 499, currentPrice: 1, currentValue: 499 }),
      ],
      currentTotalValueUsd: 999,
      period: "all-time",
      referenceDate: new Date("2026-03-04T18:00:00.000Z"),
    });

    // 1000 came in (as opening capital or flow); 999 is left; the only cost is the fee.
    expect(report.summary.startValueUsd + report.summary.netFlowUsd).toBeCloseTo(1000, 2);
    expect(report.summary.pnlUsd).toBeCloseTo(-1, 2);
  });

  it("keeps bridge identity: start + capital net flow + pnl = end", () => {
    const vault = createEmptyVault();
    vault.transactions = [
      {
        id: "buy-btc",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "buy",
        quantity: "1",
        pricePerUnit: "100",
        totalCost: "100",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-02T00:00:00.000Z",
        createdAt: "2026-03-02T00:00:00.000Z",
      },
      {
        id: "sell-btc",
        tokenSymbol: "BTC",
        tokenName: "Bitcoin",
        chain: "",
        type: "sell",
        quantity: "0.5",
        pricePerUnit: "120",
        totalCost: "60",
        fee: "0",
        coingeckoId: "bitcoin",
        note: null,
        transactedAt: "2026-03-03T00:00:00.000Z",
        createdAt: "2026-03-03T00:00:00.000Z",
      },
    ];
    vault.portfolioSnapshots = [
      {
        id: "s-start",
        totalValueUsd: 100,
        breakdown: makeBreakdown([{ symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 100 }]),
        snapshotAt: "2026-03-01T00:00:00.000Z",
      },
      {
        id: "s-end",
        totalValueUsd: 60,
        breakdown: makeBreakdown([{ symbol: "BTC", coingeckoId: "bitcoin", valueUsd: 60 }]),
        snapshotAt: "2026-03-04T00:00:00.000Z",
      },
    ];

    const report = computePortfolioReport({
      vault,
      holdings: [
        makeHolding({
          symbol: "BTC",
          coingeckoId: "bitcoin",
          currentQty: 0.5,
          currentPrice: 120,
          currentValue: 60,
          unrealizedPL: 10,
          unrealizedPLPercent: 20,
        }),
      ],
      currentTotalValueUsd: 60,
      period: "monthly",
      referenceDate: new Date("2026-03-04T12:00:00.000Z"),
    });

    const lhs =
      report.summary.startValueUsd +
      report.summary.capitalNetFlowUsd +
      report.summary.pnlUsd;
    expect(Math.abs(lhs - report.summary.endValueUsd)).toBeLessThanOrEqual(0.01);
  });
});

describe("computeDrawdownAndVolatility", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 2, n)).toISOString();

  it("does not read a deposit as a gain or a withdrawal as a drawdown", () => {
    const points = [
      { date: day(1), value: 1000 },
      { date: day(2), value: 2000 }, // +1000 deposited, prices flat
      { date: day(3), value: 1500 }, // −500 withdrawn, prices flat
    ];
    const flows = [
      { timestamp: Date.parse(day(2)) - 1, amountUsd: 1000 },
      { timestamp: Date.parse(day(3)) - 1, amountUsd: -500 },
    ];
    const result = computeDrawdownAndVolatility(points, flows);
    expect(result.maxDrawdownPercent).toBe(0);
    expect(result.annualizedVolatilityPercent).toBe(0);
  });

  it("measures a real fall on the time-weighted index", () => {
    const points = [
      { date: day(1), value: 1000 },
      { date: day(2), value: 800 }, // −20% market move
      { date: day(3), value: 1800 }, // +1000 deposited, flat
    ];
    const flows = [{ timestamp: Date.parse(day(3)) - 1, amountUsd: 1000 }];
    expect(computeDrawdownAndVolatility(points, flows).maxDrawdownPercent).toBe(20);
  });
});

describe("mergeDailyHistory", () => {
  it("keeps snapshots only before the first daily point", () => {
    const snap = (iso: string, value: number) => ({ timestamp: Date.parse(iso), date: iso, value, breakdownValues: {} });
    const merged = mergeDailyHistory(
      [snap("2025-01-01T00:00:00.000Z", 1), snap("2026-03-02T05:00:00.000Z", 999)],
      [
        { date: "2026-03-01T00:00:00.000Z", value: 10 },
        { date: "2026-03-02T00:00:00.000Z", value: 11, breakdown: { "BTC:bitcoin": 11 } },
      ]
    );
    expect(merged.map((p) => p.value)).toEqual([1, 10, 11]);
    expect(merged[2].breakdownValues).toEqual({ "BTC:bitcoin": 11 });
  });

  it("ignores a daily series too short to use", () => {
    const snaps = [{ timestamp: 1, date: "x", value: 5, breakdownValues: {} }];
    expect(mergeDailyHistory(snaps, [{ date: "2026-03-01T00:00:00.000Z", value: 1 }])).toBe(snaps);
  });
});

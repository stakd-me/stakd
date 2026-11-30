import { describe, expect, it } from "vitest";
import {
  assetBetas,
  closeOn,
  computeBtcBenchmark,
  computeSinceVisit,
  goalProgress,
  stressTest,
} from "@/lib/services/insights";

const p = (day: string, value: number, breakdown: Record<string, number>) => ({
  date: `${day}T00:00:00.000Z`,
  value,
  breakdown,
});

describe("closeOn", () => {
  it("carries the last close forward and returns null before the series", () => {
    const s: [string, number][] = [["2026-01-02", 10], ["2026-01-05", 12]];
    expect(closeOn(s, "2026-01-01")).toBeNull();
    expect(closeOn(s, "2026-01-02")).toBe(10);
    expect(closeOn(s, "2026-01-04")).toBe(10);
    expect(closeOn(s, "2026-02-01")).toBe(12);
  });
});

describe("computeBtcBenchmark", () => {
  const closes = {
    bitcoin: [["2026-03-01", 100], ["2026-03-02", 100], ["2026-03-03", 120]] as [string, number][],
    ethereum: [["2026-03-01", 10], ["2026-03-02", 11], ["2026-03-03", 11]] as [string, number][],
  };

  it("moves with BTC and adds deposits, ignoring the portfolio's own market moves", () => {
    const points = [
      p("2026-03-01", 100, { "ETH:ethereum": 100 }),
      p("2026-03-02", 110, { "ETH:ethereum": 110 }),
      // 50 USDT deposited; ETH flat; BTC +20%.
      p("2026-03-03", 160, { "ETH:ethereum": 110, "USDT:tether": 50 }),
    ];
    const result = computeBtcBenchmark(points, closes) ?? [];
    expect(result).toHaveLength(3);
    [100, 100, 170].forEach((v, i) => expect(result[i]).toBeCloseTo(v, 6));
  });

  it("uses live prices for the last point", () => {
    const points = [p("2026-03-01", 100, { "BTC:bitcoin": 100 }), p("2026-03-02", 150, { "BTC:bitcoin": 100 })];
    // BTC live at 150: the whole move is market, no flow.
    expect(computeBtcBenchmark(points, closes, { bitcoin: 150 })).toEqual([100, 150]);
  });

  it("returns null without BTC closes", () => {
    expect(computeBtcBenchmark([p("2026-03-01", 1, {})], {})).toBeNull();
  });
});

describe("assetBetas", () => {
  it("measures a coin that moves twice as much as BTC", () => {
    const btc: [string, number][] = [];
    const alt: [string, number][] = [];
    let b = 100;
    let a = 100;
    for (let i = 0; i < 40; i += 1) {
      const r = (i % 2 === 0 ? 1 : -1) * 0.01 * ((i % 5) + 1);
      b *= 1 + r;
      a *= 1 + 2 * r;
      btc.push([`d${String(i).padStart(3, "0")}`, b]);
      alt.push([`d${String(i).padStart(3, "0")}`, a]);
    }
    const betas = assetBetas({ bitcoin: btc, alt });
    expect(betas.bitcoin).toBe(1);
    expect(betas.alt).toBeCloseTo(2, 5);
  });

  it("returns null with too little history", () => {
    const short: [string, number][] = Array.from({ length: 30 }, (_, i) => [`d${i}`, 100 + i]);
    expect(assetBetas({ bitcoin: short, alt: short.slice(0, 5) }).alt).toBeNull();
  });
});

describe("stressTest", () => {
  it("drops BTC by the shock, alts by shock × beta, and holds stablecoins", () => {
    const result = stressTest({
      items: [
        { symbol: "BTC", coingeckoId: "bitcoin", value: 1000 },
        { symbol: "ETH", coingeckoId: "ethereum", value: 500 },
        { symbol: "XYZ", coingeckoId: "xyz", value: 100 },
        { symbol: "USDT", coingeckoId: "tether", value: 400 },
      ],
      stablecoins: new Set(["USDT"]),
      drop: 0.2,
      betas: { ethereum: 1.5 },
    });
    expect(result.fromBtc).toBeCloseTo(200);
    // ETH 500 × 0.3 + XYZ 100 × 0.26 (fallback 1.3)
    expect(result.fromAlts).toBeCloseTo(176);
    expect(result.after).toBeCloseTo(2000 - 376);
    expect(result.measured).toBe(true);
  });

  it("never loses more than a whole position", () => {
    const result = stressTest({
      items: [{ symbol: "XYZ", coingeckoId: "xyz", value: 100 }],
      stablecoins: new Set(),
      drop: 0.8,
      betas: { xyz: 3 },
    });
    expect(result.loss).toBe(100);
  });
});

describe("computeSinceVisit", () => {
  it("compares today with the value on the visit day and finds the biggest mover", () => {
    const result = computeSinceVisit({
      points: [p("2026-03-01", 100, {}), p("2026-03-02", 120, {}), p("2026-03-03", 130, {})],
      closes: { ethereum: [["2026-03-02", 10]], solana: [["2026-03-02", 100]] },
      since: "2026-03-02T15:00:00.000Z",
      currentTotal: 150,
      items: [
        { symbol: "ETH", coingeckoId: "ethereum", currentPrice: 11, value: 50 },
        { symbol: "SOL", coingeckoId: "solana", currentPrice: 80, value: 50 },
      ],
      stablecoins: new Set(),
    });
    expect(result?.change).toBe(30);
    expect(result?.changePercent).toBeCloseTo(25);
    expect(result?.topMover).toEqual({ symbol: "SOL", changePercent: expect.closeTo(-20, 5) });
  });

  it("returns null when the visit predates the history", () => {
    expect(
      computeSinceVisit({
        points: [p("2026-03-05", 1, {})],
        closes: {},
        since: "2026-03-01T00:00:00.000Z",
        currentTotal: 1,
        items: [],
        stablecoins: new Set(),
      })
    ).toBeNull();
  });
});

describe("goalProgress", () => {
  it("reports percent, gap and the monthly pace to arrive on time", () => {
    const g = goalProgress(45_000, 60_000, "2027-12-01", new Date("2026-12-01T00:00:00Z"));
    expect(g).toEqual({ percent: 75, toGo: 15_000, monthsLeft: 12, perMonth: 1250 });
  });

  it("caps at 100% and ignores a past date", () => {
    expect(goalProgress(70, 50, "2020-01-01", new Date())).toEqual({
      percent: 100,
      toGo: 0,
      monthsLeft: null,
      perMonth: null,
    });
    expect(goalProgress(1, 0, null, new Date())).toBeNull();
  });
});

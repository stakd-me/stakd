import { describe, expect, it } from "vitest";
import { evaluateAlertRules, rulesNearTrigger, type AlertRule } from "@/lib/alert-rules";

const base = { holdingsPL: {}, fearGreedValue: null, marketPhase: null, stablecoinPercent: 50, totalValueUsd: 1000 };

describe("price-target rules", () => {
  const below: AlertRule = { id: "r1", type: "price-target", enabled: true, asset: "eth", direction: "below", price: 2900, note: "buy 0.5" };
  const above: AlertRule = { id: "r2", type: "price-target", enabled: true, asset: "SOL", direction: "above", price: 150 };

  it("fires once the price crosses the target and carries the note", () => {
    const alerts = evaluateAlertRules([below, above], { ...base, prices: { ETH: 2850, SOL: 140 } });
    expect(alerts.map((a) => a.ruleId)).toEqual(["r1"]);
    expect(alerts[0].suggestedAction).toEqual({ key: "alertEngine.priceTargetNote", params: { note: "buy 0.5" } });
  });

  it("stays quiet without a live price", () => {
    expect(evaluateAlertRules([below], { ...base, prices: {} })).toEqual([]);
  });
});

describe("rulesNearTrigger", () => {
  it("ranks fired rules first, then by how close they are", () => {
    const rules: AlertRule[] = [
      { id: "far", type: "price-target", enabled: true, asset: "SOL", direction: "above", price: 150 },
      { id: "near", type: "price-target", enabled: true, asset: "ETH", direction: "below", price: 2900 },
      { id: "tp", type: "take-profit", enabled: true, asset: "BTC", thresholdPercent: 100 },
      { id: "off", type: "price-target", enabled: false, asset: "ETH", direction: "below", price: 1 },
    ];
    const result = rulesNearTrigger(rules, { ETH: 2948, SOL: 138.25 }, { BTC: { unrealizedPLPercent: 120 } });
    expect(result.map((r) => r.ruleId)).toEqual(["tp", "near", "far"]);
    expect(result[1].remaining).toBeCloseTo(1.63, 2);
    expect(result[1].progress).toBeCloseTo(1 - 1.628 / 20, 2);
    expect(result[0]).toMatchObject({ fired: true, progress: 1, remaining: 0 });
  });
});

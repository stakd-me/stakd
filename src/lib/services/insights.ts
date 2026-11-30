import type { ValueHistoryPoint } from "@/lib/services/value-history";

/**
 * The dashboard's derived figures: a "what if you had only held BTC"
 * benchmark, per-asset betas against BTC, a BTC-drop stress test, the change
 * since your last visit and progress towards a goal. All pure, all computed in
 * the browser from the vault and public daily closes.
 */

export const BTC_ID = "bitcoin";

export type DailyCloses = Record<string, [string, number][]>;

/** The close on `day`, or the last one before it. */
export function closeOn(series: [string, number][] | undefined, day: string): number | null {
  if (!series || series.length === 0) return null;
  let lo = 0;
  let hi = series.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid][0] <= day) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found >= 0 ? series[found][1] : null;
}

/** `SYM:coingecko-id` → the id, or null. */
function idOfKey(key: string): string | null {
  const i = key.indexOf(":");
  const id = i >= 0 ? key.slice(i + 1) : "";
  return id.length > 0 ? id : null;
}

function dayOf(point: ValueHistoryPoint): string {
  return point.date.slice(0, 10);
}

/**
 * What the portfolio would be worth had it been all BTC from the first point
 * on, with every later deposit and withdrawal also going into (or out of) BTC.
 *
 * A day's external flow is the change in value the market does not explain:
 * V(d) − V(d−1) − Σ value(asset, d−1) × (price ratio − 1). That flow is then
 * added to the BTC-only portfolio, which otherwise just moves with BTC.
 *
 * Returns one value per point, or null when there is no BTC price series.
 */
export function computeBtcBenchmark(
  points: ValueHistoryPoint[],
  closes: DailyCloses,
  livePrices: Record<string, number> = {}
): number[] | null {
  const btc = closes[BTC_ID];
  if (!btc || btc.length === 0 || points.length === 0) return null;

  const lastIndex = points.length - 1;
  const priceAt = (id: string, index: number): number | null => {
    if (index === lastIndex && livePrices[id] > 0) return livePrices[id];
    return closeOn(closes[id], dayOf(points[index]));
  };
  const ratio = (id: string | null, index: number): number => {
    if (!id) return 1;
    const now = priceAt(id, index);
    const before = priceAt(id, index - 1);
    return now && before ? now / before : 1;
  };

  const out: number[] = [points[0].value];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    let marketMove = 0;
    for (const [key, value] of Object.entries(prev.breakdown ?? {})) {
      marketMove += value * (ratio(idOfKey(key), i) - 1);
    }
    const flow = points[i].value - prev.value - marketMove;
    out.push(Math.max(0, out[i - 1] * ratio(BTC_ID, i) + flow));
  }
  return out;
}

/**
 * Each asset's beta to BTC from daily returns over the last `days` closes.
 * Null when there are fewer than 20 overlapping days.
 */
export function assetBetas(closes: DailyCloses, days = 90): Record<string, number | null> {
  const btc = closes[BTC_ID];
  const out: Record<string, number | null> = {};
  if (!btc || btc.length < 21) return out;
  const btcByDay = new Map(btc.slice(-(days + 1)).map(([d, p]) => [d, p]));

  for (const [id, series] of Object.entries(closes)) {
    if (id === BTC_ID) {
      out[id] = 1;
      continue;
    }
    const xs: number[] = [];
    const ys: number[] = [];
    const recent = series.slice(-(days + 1));
    for (let i = 1; i < recent.length; i += 1) {
      const [day, price] = recent[i];
      const [prevDay, prevPrice] = recent[i - 1];
      const b = btcByDay.get(day);
      const bPrev = btcByDay.get(prevDay);
      if (!b || !bPrev || !price || !prevPrice) continue;
      xs.push(b / bPrev - 1);
      ys.push(price / prevPrice - 1);
    }
    if (xs.length < 20) {
      out[id] = null;
      continue;
    }
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
    const my = ys.reduce((s, v) => s + v, 0) / ys.length;
    let cov = 0;
    let varX = 0;
    for (let i = 0; i < xs.length; i += 1) {
      cov += (xs[i] - mx) * (ys[i] - my);
      varX += (xs[i] - mx) ** 2;
    }
    out[id] = varX > 0 ? Math.min(Math.max(cov / varX, 0), 3) : null;
  }
  return out;
}

export interface StressItem {
  symbol: string;
  coingeckoId: string | null;
  value: number;
}

export interface StressResult {
  before: number;
  after: number;
  loss: number;
  fromBtc: number;
  fromAlts: number;
  /** Value-weighted beta of the non-BTC, non-stable holdings. */
  altBeta: number;
  /** True when at least one alt's beta came from its own price history. */
  measured: boolean;
}

/**
 * BTC falls by `drop` (0.2 = 20%). Each other coin falls by drop × its beta
 * (capped at 100%), stablecoins hold. Betas come from `assetBetas`; coins
 * without enough history use `fallbackBeta`.
 */
export function stressTest(params: {
  items: StressItem[];
  stablecoins: Set<string>;
  drop: number;
  betas: Record<string, number | null>;
  fallbackBeta?: number;
}): StressResult {
  const { items, stablecoins, drop, betas, fallbackBeta = 1.3 } = params;
  let before = 0;
  let fromBtc = 0;
  let fromAlts = 0;
  let altValue = 0;
  let altBetaWeighted = 0;
  let measured = false;

  for (const item of items) {
    if (!(item.value > 0)) continue;
    before += item.value;
    if (stablecoins.has(item.symbol.toUpperCase())) continue;
    if (item.coingeckoId === BTC_ID) {
      fromBtc += item.value * drop;
      continue;
    }
    const beta = item.coingeckoId ? betas[item.coingeckoId] : null;
    if (typeof beta === "number") measured = true;
    const b = typeof beta === "number" ? beta : fallbackBeta;
    fromAlts += item.value * Math.min(drop * b, 1);
    altValue += item.value;
    altBetaWeighted += item.value * b;
  }

  const loss = fromBtc + fromAlts;
  return {
    before,
    after: before - loss,
    loss,
    fromBtc,
    fromAlts,
    altBeta: altValue > 0 ? altBetaWeighted / altValue : fallbackBeta,
    measured,
  };
}

export interface SinceVisit {
  change: number;
  changePercent: number;
  topMover: { symbol: string; changePercent: number } | null;
}

/**
 * How the portfolio and its biggest price mover changed since `since`.
 * Null when the visit falls before the history starts.
 */
export function computeSinceVisit(params: {
  points: ValueHistoryPoint[];
  closes: DailyCloses;
  since: string;
  currentTotal: number;
  items: { symbol: string; coingeckoId: string | null; currentPrice: number; value: number }[];
  stablecoins: Set<string>;
}): SinceVisit | null {
  const { points, closes, since, currentTotal, items, stablecoins } = params;
  const day = since.slice(0, 10);
  if (points.length === 0 || dayOf(points[0]) > day) return null;
  let then: ValueHistoryPoint | null = null;
  for (const point of points) {
    if (dayOf(point) <= day) then = point;
    else break;
  }
  if (!then || !(then.value > 0)) return null;

  let topMover: SinceVisit["topMover"] = null;
  for (const item of items) {
    if (!item.coingeckoId || stablecoins.has(item.symbol.toUpperCase()) || !(item.value > 0)) continue;
    const before = closeOn(closes[item.coingeckoId], day);
    if (!before || !(item.currentPrice > 0)) continue;
    const pct = (item.currentPrice / before - 1) * 100;
    if (!topMover || Math.abs(pct) > Math.abs(topMover.changePercent)) {
      topMover = { symbol: item.symbol, changePercent: pct };
    }
  }

  const change = currentTotal - then.value;
  return { change, changePercent: (change / then.value) * 100, topMover };
}

export interface GoalProgress {
  percent: number;
  toGo: number;
  /** Whole months from today to the target date; null with no date or a past one. */
  monthsLeft: number | null;
  /** Growth needed per month to arrive on time; null without monthsLeft. */
  perMonth: number | null;
}

export function goalProgress(value: number, goal: number, targetDate: string | null, today: Date): GoalProgress | null {
  if (!(goal > 0)) return null;
  const toGo = Math.max(goal - value, 0);
  let monthsLeft: number | null = null;
  if (targetDate) {
    const target = new Date(targetDate);
    if (Number.isFinite(target.getTime()) && target > today) {
      monthsLeft = Math.max(
        1,
        (target.getUTCFullYear() - today.getUTCFullYear()) * 12 + (target.getUTCMonth() - today.getUTCMonth())
      );
    }
  }
  return {
    percent: Math.min((value / goal) * 100, 100),
    toGo,
    monthsLeft,
    perMonth: monthsLeft ? toGo / monthsLeft : null,
  };
}

/** The last `count` daily closes, for a sparkline. */
export function sparkline(series: [string, number][] | undefined, count = 8): number[] {
  return (series ?? []).slice(-count).map(([, price]) => price);
}

import type { BalanceImpactTransaction } from "@/lib/transactions";
import { BINANCE_SYMBOL_TO_COINGECKO_ID } from "@/lib/pricing/binance-symbol-resolver";
import { normalizeCoingeckoId } from "@/lib/asset-key";
import { toSafeNumber } from "@/lib/num";

/**
 * The one cost-basis engine. Holdings, the realized-P&L timeline and every
 * other figure that depends on "what did the units I hold cost me" read this,
 * so the dashboard, the portfolio table and the history page cannot disagree.
 *
 * Method: moving average, applied in transaction-date order. A sell realizes
 * `proceeds − qty × average cost at that moment`; later buys never rewrite an
 * earlier sell's result. Units received without a stated cost are assumed to
 * have cost the running average (they neither dilute nor raise it), matching
 * how the app has always treated them for unrealized P&L.
 */

export function resolveCoingeckoId(
  coingeckoId: string | null | undefined,
  symbol: string
): string | null {
  const normalized = normalizeCoingeckoId(coingeckoId);
  if (normalized) return normalized;
  return BINANCE_SYMBOL_TO_COINGECKO_ID[symbol.trim().toUpperCase()] ?? null;
}

export function costBasisKey(symbol: string, coingeckoId: string | null): string {
  return `${symbol.toUpperCase()}:${coingeckoId ?? ""}`;
}

export interface CostBasisLedger {
  key: string;
  symbol: string;
  tokenName: string;
  coingeckoId: string | null;
  /** Units held now (can go negative if the log oversells; callers clamp). */
  qty: number;
  /** Units whose cost is known; `pool / basisQty` is the running average. */
  basisQty: number;
  /** Cost of the known-cost units still held. */
  pool: number;
  buyQty: number;
  receiveQty: number;
  sellQty: number;
  sendQty: number;
  /** Buy cost including fees. */
  totalBuyCost: number;
  /** Sell proceeds net of fees. */
  totalSellRevenue: number;
  totalFees: number;
  /** Every dollar ever put in: buys plus receives with a stated cost. */
  totalInvested: number;
  realizedPL: number;
}

export interface RealizedEvent {
  date: string;
  key: string;
  symbol: string;
  quantity: number;
  proceeds: number;
  costBasis: number;
  pl: number;
  isSettlement: boolean;
}

/** The position right after one transaction, for a per-asset ledger view. */
export interface CostBasisStep {
  /** Balance-impact id (a settlement leg is `<txId>:settlement`). */
  id: string;
  sourceTransactionId: string;
  key: string;
  date: string;
  type: BalanceImpactTransaction["type"];
  quantity: number;
  qtyAfter: number;
  avgCostAfter: number;
  /** Set on sells of non-stablecoins. */
  realizedPL: number | null;
  isSettlement: boolean;
}

export interface CostBasisResult {
  ledgers: Map<string, CostBasisLedger>;
  /** One entry per balance-impact transaction, in processing order. */
  steps: CostBasisStep[];
  /** Realized sells in date order; stablecoin legs are left out. */
  events: RealizedEvent[];
}

export function averageCost(ledger: CostBasisLedger): number {
  return ledger.basisQty > 0 ? ledger.pool / ledger.basisQty : 0;
}

function txTime(tx: BalanceImpactTransaction): number {
  const t = new Date(tx.transactedAt).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Date order; on a tie, inflows before outflows so a same-instant buy funds the sell. */
function compareTx(a: BalanceImpactTransaction, b: BalanceImpactTransaction): number {
  const dt = txTime(a) - txTime(b);
  if (dt !== 0) return dt;
  const rank = (tx: BalanceImpactTransaction) =>
    tx.type === "buy" || tx.type === "receive" ? 0 : 1;
  const dr = rank(a) - rank(b);
  if (dr !== 0) return dr;
  return (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
}

export function runCostBasis(
  transactions: BalanceImpactTransaction[],
  stablecoinSymbols: Set<string>
): CostBasisResult {
  const ledgers = new Map<string, CostBasisLedger>();
  const events: RealizedEvent[] = [];
  const steps: CostBasisStep[] = [];
  const sorted = [...transactions].sort(compareTx);

  for (const tx of sorted) {
    const coingeckoId = resolveCoingeckoId(tx.coingeckoId, tx.tokenSymbol);
    const key = costBasisKey(tx.tokenSymbol, coingeckoId);
    let l = ledgers.get(key);
    if (!l) {
      l = {
        key,
        symbol: tx.tokenSymbol,
        tokenName: tx.tokenName,
        coingeckoId,
        qty: 0,
        basisQty: 0,
        pool: 0,
        buyQty: 0,
        receiveQty: 0,
        sellQty: 0,
        sendQty: 0,
        totalBuyCost: 0,
        totalSellRevenue: 0,
        totalFees: 0,
        totalInvested: 0,
        realizedPL: 0,
      };
      ledgers.set(key, l);
    }

    const qty = toSafeNumber(tx.quantity);
    const cost = toSafeNumber(tx.totalCost);
    const fee = toSafeNumber(tx.fee || "0");
    const isStablecoin = stablecoinSymbols.has(tx.tokenSymbol.toUpperCase());
    l.totalFees += fee;
    const ledger = l;
    const record = (realizedPL: number | null) =>
      steps.push({
        id: tx.id,
        sourceTransactionId: tx.sourceTransactionId,
        key,
        date: tx.transactedAt,
        type: tx.type,
        quantity: qty,
        qtyAfter: ledger.qty,
        avgCostAfter: isStablecoin ? 1 : averageCost(ledger),
        realizedPL,
        isSettlement: tx.isSettlement,
      });

    if (tx.type === "buy") {
      l.qty += qty;
      l.basisQty += qty;
      l.pool += cost + fee;
      l.buyQty += qty;
      l.totalBuyCost += cost + fee;
      l.totalInvested += cost + fee;
      record(null);
      continue;
    }

    if (tx.type === "receive") {
      l.qty += qty;
      l.receiveQty += qty;
      if (
        typeof tx.costBasisUsd === "number" &&
        Number.isFinite(tx.costBasisUsd) &&
        tx.costBasisUsd >= 0
      ) {
        l.basisQty += qty;
        l.pool += tx.costBasisUsd;
        l.totalInvested += tx.costBasisUsd;
      }
      record(null);
      continue;
    }

    // sell or send: units leave at the running average.
    const avg = isStablecoin ? 1 : averageCost(l);
    const fraction = l.qty > 0 ? Math.min(qty / l.qty, 1) : 1;
    l.pool = Math.max(0, l.pool - l.pool * fraction);
    l.basisQty = Math.max(0, l.basisQty - l.basisQty * fraction);
    l.qty -= qty;
    if (l.qty <= 1e-12) {
      // Fully closed: the next buy starts a fresh average.
      l.pool = 0;
      l.basisQty = 0;
    }

    if (tx.type === "send") {
      l.sendQty += qty;
      record(null);
      continue;
    }

    const proceeds = cost - fee;
    l.sellQty += qty;
    l.totalSellRevenue += proceeds;
    if (isStablecoin) {
      record(null);
      continue;
    }

    const costBasis = qty * avg;
    const pl = proceeds - costBasis;
    l.realizedPL += pl;
    events.push({
      date: tx.transactedAt,
      key,
      symbol: tx.tokenSymbol.toUpperCase(),
      quantity: qty,
      proceeds,
      costBasis,
      pl,
      isSettlement: tx.isSettlement,
    });
    record(pl);
  }

  return { ledgers, events, steps };
}

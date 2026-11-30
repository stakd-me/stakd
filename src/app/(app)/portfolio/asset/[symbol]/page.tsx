"use client";

import { Suspense, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Minus, Plus, SearchX } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { CardSectionHeader } from "@/components/ui/card-section-header";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Metric, MetricBand } from "@/components/ui/metric";
import { PageHeader } from "@/components/ui/page-header";
import { PriceFlash } from "@/components/ui/price-flash";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { TxTypeChip } from "@/components/portfolio/tx-type-chip";
import { TX_TYPE_LABEL_KEYS } from "@/components/portfolio/tx-type-styles";
import type { TradeMarker } from "@/components/charts/asset-price-chart";
import { ThesisCard } from "@/components/asset/thesis-card";
import { QuickAlertCard } from "@/components/asset/quick-alert-card";
import { NoteCell } from "@/components/asset/note-cell";
import { apiFetch } from "@/lib/api-client";
import { useVaultStore } from "@/lib/store";
import { usePrices } from "@/hooks/use-prices";
import { usePortfolio } from "@/hooks/use-portfolio";
import { usePrivacy } from "@/hooks/use-privacy";
import { useTranslation } from "@/hooks/use-translation";
import { useNow } from "@/hooks/use-now";
import { getAssetDetail, type AssetLedgerRow } from "@/lib/services/asset-detail";
import {
  cn,
  formatCrypto,
  formatPercent,
  formatSignedUsd,
  formatUsd,
  formatUsdPrice,
} from "@/lib/utils";

const AssetPriceChart = dynamic(
  () => import("@/components/charts/asset-price-chart").then((m) => ({ default: m.AssetPriceChart })),
  { ssr: false, loading: () => <ChartSkeleton /> }
);

type Range = "90d" | "1y";
const RANGE_DAYS: Record<Range, number> = { "90d": 90, "1y": 365 };

function signTone(value: number): "positive" | "negative" | "neutral" {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "neutral";
}

function moneyClass(value: number): string {
  if (value > 0) return "text-status-positive";
  if (value < 0) return "text-status-negative";
  return "text-text-secondary";
}

function useDailyCloses(coingeckoId: string | null, enabled: boolean) {
  return useQuery<[string, number][]>({
    queryKey: ["prices-daily-one", coingeckoId],
    enabled: enabled && Boolean(coingeckoId),
    staleTime: 60 * 60 * 1000,
    retry: 1,
    queryFn: async () => {
      const res = await apiFetch(`/api/prices/daily?ids=${encodeURIComponent(coingeckoId ?? "")}`);
      if (!res.ok) throw new Error("Failed to fetch daily prices");
      const data: { closes: Record<string, [string, number][]> } = await res.json();
      return data.closes?.[coingeckoId ?? ""] ?? [];
    },
  });
}

/**
 * One asset, end to end: what is held and what it cost, the price with the
 * user's own trades on it, and the ledger that produced every figure above.
 */
function AssetPage() {
  const params = useParams<{ symbol: string }>();
  const searchParams = useSearchParams();
  const symbol = decodeURIComponent(params.symbol ?? "").toUpperCase();
  const requestedId = searchParams.get("id");

  const { t, formatDate } = useTranslation();
  const { mask } = usePrivacy();
  const vault = useVaultStore((s) => s.vault);
  const { priceMap, isLoading } = usePrices();
  const { totals } = usePortfolio();
  const [range, setRange] = useState<Range>("1y");

  const detail = useMemo(
    () => getAssetDetail(vault, priceMap, symbol, requestedId),
    [vault, priceMap, symbol, requestedId]
  );

  const coingeckoId = detail?.holding.coingeckoId ?? null;
  const closesQuery = useDailyCloses(coingeckoId, Boolean(detail) && !detail?.isStablecoin);

  const target = useMemo(
    () => vault.rebalanceTargets.find((x) => x.tokenSymbol.toUpperCase() === symbol)?.targetPercent ?? null,
    [vault.rebalanceTargets, symbol]
  );

  const closes = useMemo(() => {
    const all = closesQuery.data ?? [];
    return all.slice(-RANGE_DAYS[range]);
  }, [closesQuery.data, range]);

  const markers = useMemo((): TradeMarker[] => {
    if (!detail) return [];
    return detail.ledger
      .filter((row) => row.pricePerUnit > 0)
      .map((row) => ({
        day: new Date(row.step.date).toISOString().slice(0, 10),
        direction: row.step.type === "buy" || row.step.type === "receive" ? ("in" as const) : ("out" as const),
        price: row.pricePerUnit,
        quantity: row.step.quantity,
        label: t(TX_TYPE_LABEL_KEYS[row.step.type]),
      }));
  }, [detail, t]);

  const columns = useMemo((): DataTableColumn<AssetLedgerRow>[] => {
    const settlementNote = (row: AssetLedgerRow) => {
      if (!row.step.isSettlement || !row.source) return null;
      return t(row.step.type === "sell" ? "asset.settlementOut" : "asset.settlementIn", {
        symbol: row.source.tokenSymbol.toUpperCase(),
      });
    };
    return [
      {
        key: "date",
        header: t("common.date"),
        align: "left",
        mobile: "identity",
        cell: (row) => (
          <span className="font-mono text-num-sm font-normal tabular text-text-secondary">
            {formatDate(new Date(row.step.date), { year: "numeric", month: "short", day: "numeric" })}
          </span>
        ),
      },
      {
        key: "type",
        header: t("portfolio.type"),
        align: "left",
        mobile: "meta",
        cell: (row) => <TxTypeChip type={row.step.type} />,
      },
      {
        key: "qty",
        header: t("portfolio.quantity"),
        mobile: "primary",
        cell: (row) => {
          const out = row.step.type === "sell" || row.step.type === "send";
          return (
            <span className="text-text-primary">
              {out ? "−" : "+"}
              {mask(formatCrypto(row.step.quantity))}
            </span>
          );
        },
      },
      {
        key: "price",
        header: t("portfolio.price"),
        mobile: "meta",
        cell: (row) => (row.pricePerUnit > 0 ? formatUsdPrice(row.pricePerUnit) : <span className="text-text-faint">—</span>),
      },
      {
        key: "amount",
        header: t("asset.amount"),
        mobile: "hidden",
        cell: (row) => (row.totalUsd > 0 ? mask(formatUsd(row.totalUsd)) : <span className="text-text-faint">—</span>),
      },
      {
        key: "fee",
        header: t("portfolio.fees"),
        mobile: "hidden",
        cell: (row) => (row.feeUsd > 0 ? mask(formatUsd(row.feeUsd)) : <span className="text-text-faint">—</span>),
      },
      {
        key: "held",
        header: t("asset.qtyAfter"),
        mobile: "hidden",
        cell: (row) => mask(formatCrypto(Math.max(row.step.qtyAfter, 0))),
      },
      {
        key: "avg",
        header: t("asset.avgAfter"),
        mobile: "meta",
        mobileLabel: t("portfolio.avgCost"),
        cell: (row) => (row.step.avgCostAfter > 0 ? formatUsdPrice(row.step.avgCostAfter) : <span className="text-text-faint">—</span>),
      },
      {
        key: "realized",
        header: t("asset.realized"),
        mobile: "meta",
        cell: (row) =>
          row.step.realizedPL === null ? (
            <span className="text-text-faint">—</span>
          ) : (
            <span className={moneyClass(row.step.realizedPL)}>{mask(formatSignedUsd(row.step.realizedPL))}</span>
          ),
      },
      {
        key: "note",
        header: t("common.note"),
        align: "left",
        mobile: "note",
        className: "font-sans text-caption text-text-muted",
        cell: (row) => {
          const settlement = settlementNote(row);
          if (settlement || !row.source) return <span className="block max-w-56 truncate">{settlement ?? ""}</span>;
          return <NoteCell transactionId={row.source.id} note={row.source.note} />;
        },
      },
    ];
  }, [t, formatDate, mask]);

  if (isLoading && !detail) {
    return <ChartSkeleton />;
  }

  if (!detail) {
    return (
      <div className="space-y-6">
        <BackLink />
        <EmptyState
          title={t("asset.notFound")}
          description={t("asset.notFoundHelp")}
          icon={<SearchX className="h-5 w-5" />}
          action={
            <Link href="/portfolio" className={buttonVariants({ size: "sm" })}>
              {t("portfolio.title")}
            </Link>
          }
        />
      </div>
    );
  }

  const { holding } = detail;
  const share = totals.totalValue > 0 ? (holding.currentValue / totals.totalValue) * 100 : 0;
  const vsCost =
    holding.avgCostBasis > 0 && holding.currentPrice > 0
      ? ((holding.currentPrice - holding.avgCostBasis) / holding.avgCostBasis) * 100
      : null;
  const isClosed = holding.currentQty <= 0;

  const addHref = (type: "buy" | "sell") => {
    const q = new URLSearchParams({ type, symbol: holding.symbol, name: holding.tokenName });
    if (holding.coingeckoId) q.set("id", holding.coingeckoId);
    if (holding.currentPrice > 0) q.set("price", String(holding.currentPrice));
    return `/portfolio/add?${q.toString()}`;
  };

  const chartSummary =
    closes.length > 0
      ? t("asset.chartSummary", {
          count: closes.length,
          start: closes[0][0],
          end: closes[closes.length - 1][0],
          trades: markers.filter((m) => m.day >= closes[0][0]).length,
        })
      : "";

  return (
    <div className="space-y-6">
      <BackLink />
      <PageHeader
        eyebrow={t("asset.eyebrow")}
        title={holding.symbol}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{holding.tokenName}</span>
            {detail.firstActivity ? (
              <span className="font-mono text-num-sm tabular text-text-muted">
                {t("asset.since", {
                  date: formatDate(new Date(detail.firstActivity), { year: "numeric", month: "short", day: "numeric" }),
                })}
              </span>
            ) : null}
            {isClosed ? (
              <span className="rounded-sm border border-border-subtle px-1.5 text-meta text-text-muted">
                {t("asset.closed")}
              </span>
            ) : null}
          </span>
        }
        actions={
          <>
            <Link href={addHref("buy")} className={buttonVariants({ variant: "accent" })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("portfolio.addBuy")}
            </Link>
            {!isClosed ? (
              <Link href={addHref("sell")} className={buttonVariants({ variant: "outline" })}>
                <Minus className="h-4 w-4" aria-hidden="true" />
                {t("portfolio.addSell")}
              </Link>
            ) : null}
          </>
        }
      />

      <MetricBand>
        <Metric
          label={t("asset.holding")}
          value={mask(formatCrypto(holding.currentQty))}
          sub={
            target !== null
              ? t("asset.shareWithTarget", {
                  percent: formatPercent(share, { digits: 1 }),
                  target: formatPercent(target, { digits: 1 }),
                })
              : t("asset.shareOf", { percent: formatPercent(share, { digits: 1 }) })
          }
        />
        <Metric
          label={t("portfolio.value")}
          value={<PriceFlash value={holding.currentValue}>{mask(formatUsd(holding.currentValue))}</PriceFlash>}
          sub={
            <>
              {formatUsdPrice(holding.currentPrice)}
              {holding.change24h !== null ? (
                <span className={cn("ml-2", moneyClass(holding.change24h))}>
                  {formatPercent(holding.change24h, { digits: 2, signed: true })}
                </span>
              ) : null}
            </>
          }
        />
        <Metric
          label={t("asset.avgCost")}
          value={holding.avgCostBasis > 0 ? formatUsdPrice(holding.avgCostBasis) : "—"}
          sub={
            holding.avgCostOverrideUsd !== null
              ? t("asset.costOverride")
              : vsCost !== null && !detail.isStablecoin
                ? t("asset.vsCost", { percent: formatPercent(vsCost, { digits: 1, signed: true }) })
                : t("asset.invested", { amount: mask(formatUsd(holding.investedCostBasis)) })
          }
          subTone={holding.avgCostOverrideUsd === null && vsCost !== null && !detail.isStablecoin ? signTone(vsCost) : "muted"}
        />
        <Metric
          label={t("portfolio.unrealizedPL")}
          value={mask(formatSignedUsd(holding.unrealizedPL))}
          tone={signTone(holding.unrealizedPL)}
          sub={`${t("portfolio.realizedPL")}: ${mask(formatSignedUsd(holding.realizedPL))}`}
          subTone={signTone(holding.realizedPL)}
        />
      </MetricBand>

      <PositionFacts
        currentPrice={holding.currentPrice}
        currentQty={holding.currentQty}
        avgCost={holding.avgCostBasis}
        totalValue={totals.totalValue}
        target={target}
        firstActivity={detail.firstActivity}
        ledger={detail.ledger}
        isStablecoin={detail.isStablecoin}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.9fr)_minmax(320px,1fr)]">
      <div className="min-w-0">
      {!detail.isStablecoin ? (
        <Card>
          <CardSectionHeader
            title={t("asset.priceChart")}
            actions={
              <div role="group" aria-label={t("dashboard.timeRangeSelector")} className="flex gap-0.5 rounded-xl border border-border bg-bg-input p-1">
                {(Object.keys(RANGE_DAYS) as Range[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    aria-pressed={range === r}
                    className={cn(
                      "h-8 rounded-md px-2.5 font-mono text-num-sm uppercase transition-colors duration-[120ms] ease-out max-md:h-10",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
                      range === r ? "bg-bg-muted text-text-primary" : "text-text-subtle hover:bg-bg-hover hover:text-text-secondary"
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            }
          />
          <CardContent className="space-y-3">
            {closesQuery.isLoading ? (
              <ChartSkeleton />
            ) : closes.length > 1 ? (
              <>
                <AccessibleChartFrame title={t("asset.priceChart")} summary={chartSummary}>
                  <AssetPriceChart closes={closes} markers={markers} avgCost={holding.avgCostBasis} />
                </AccessibleChartFrame>
                <ul className="flex flex-wrap gap-x-5 gap-y-1 text-caption text-text-secondary" aria-hidden="true">
                  <li className="flex items-center gap-1.5">
                    <span className="h-[3px] w-4 rounded-full bg-chart-series-1" />
                    {t("asset.price")}
                  </li>
                  {holding.avgCostBasis > 0 ? (
                    <li className="flex items-center gap-1.5">
                      <span className="w-4 border-t border-dashed border-text-primary" />
                      {t("asset.avgCost")}
                    </li>
                  ) : null}
                  <li className="flex items-center gap-1.5">
                    <span className="text-text-primary">▲</span>
                    {t("asset.legendIn")}
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="text-text-primary">▽</span>
                    {t("asset.legendOut")}
                  </li>
                </ul>
              </>
            ) : (
              <p className="py-6 text-body text-text-muted">{t("asset.noPriceHistory")}</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      </div>
      <aside className="flex min-w-0 flex-col gap-5">
        <ThesisCard assetKey={detail.key} symbol={holding.symbol} />
        {!detail.isStablecoin ? (
          <QuickAlertCard symbol={holding.symbol} currentPrice={holding.currentPrice} avgCost={holding.avgCostBasis} />
        ) : null}
      </aside>
      </div>

      <Card>
        <CardSectionHeader title={t("asset.ledger")} subtitle={t("asset.ledgerHelp")} />
        <CardContent className="px-0">
          <DataTable
            caption={t("asset.ledger")}
            columns={columns}
            rows={detail.ledger}
            rowKey={(row) => row.step.id}
            empty={<p className="px-5 py-4 text-body text-text-muted">{t("asset.noTransactions")}</p>}
          />
        </CardContent>
      </Card>

      {detail.manualEntries.length > 0 ? (
        <Card>
          <CardSectionHeader title={t("asset.manualEntries")} subtitle={t("asset.manualEntriesHelp")} />
          <CardContent className="px-0">
            <ul>
              {detail.manualEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-faint px-5 py-2.5 last:border-b-0"
                >
                  <span className="font-mono text-num-sm tabular text-text-secondary">
                    {formatDate(new Date(entry.createdAt), { year: "numeric", month: "short", day: "numeric" })}
                  </span>
                  <span className="text-caption text-text-muted">{entry.note ?? ""}</span>
                  <span className="font-mono text-num-md tabular text-text-primary">
                    +{mask(formatCrypto(entry.quantity))}
                    {entry.costBasisUsd != null ? (
                      <span className="ml-2 text-num-sm text-text-muted">{mask(formatUsd(entry.costBasisUsd))}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

/**
 * The position in context: what holding exactly the target would mean, how
 * far the price is from breaking even, how long it has been held, and the
 * best and worst buy against today's price.
 */
function PositionFacts({
  currentPrice,
  currentQty,
  avgCost,
  totalValue,
  target,
  firstActivity,
  ledger,
  isStablecoin,
}: {
  currentPrice: number;
  currentQty: number;
  avgCost: number;
  totalValue: number;
  target: number | null;
  firstActivity: string | null;
  ledger: AssetLedgerRow[];
  isStablecoin: boolean;
}) {
  const { t, formatDate } = useTranslation();
  const { mask } = usePrivacy();
  const now = useNow(60 * 60 * 1000);
  if (isStablecoin || !(currentPrice > 0) || currentQty <= 0) return null;

  const buys = ledger.filter((row) => row.step.type === "buy" && row.pricePerUnit > 0);
  const byReturn = buys
    .map((row) => ({ row, pct: (currentPrice / row.pricePerUnit - 1) * 100 }))
    .sort((a, b) => b.pct - a.pct);
  const best = byReturn[0] ?? null;
  const worst = byReturn.length > 1 ? byReturn[byReturn.length - 1] : null;
  const atTarget = target !== null && totalValue > 0 ? (totalValue * target) / 100 / currentPrice : null;
  const heldDays = firstActivity ? Math.max(0, Math.floor((now - new Date(firstActivity).getTime()) / 86_400_000)) : null;
  const breakEven = avgCost > 0 ? (avgCost / currentPrice - 1) * 100 : null;
  const pctClass = (v: number) => (v > 0 ? "text-status-positive" : v < 0 ? "text-status-negative" : "text-text-primary");
  const shortDate = (iso: string) => formatDate(new Date(iso), { year: "numeric", month: "short", day: "numeric" });

  const facts: { label: string; value: React.ReactNode; sub?: React.ReactNode }[] = [];
  if (atTarget !== null) {
    const diff = atTarget - currentQty;
    facts.push({
      label: t("asset.atTarget", { target: formatPercent(target ?? 0, { digits: 0 }) }),
      value: mask(formatCrypto(atTarget, 4)),
      sub: t(diff < 0 ? "asset.sellToTarget" : "asset.buyToTarget", { qty: mask(formatCrypto(Math.abs(diff), 4)) }),
    });
  }
  if (breakEven !== null) {
    facts.push({
      label: t("asset.breakEven"),
      value: breakEven > 0 ? formatPercent(breakEven, { digits: 1, signed: true }) : t("asset.inProfit"),
      sub: formatUsdPrice(avgCost),
    });
  }
  if (heldDays !== null && firstActivity) {
    facts.push({ label: t("asset.heldFor"), value: t("asset.days", { count: heldDays }), sub: shortDate(firstActivity) });
  }
  if (best) {
    facts.push({
      label: t("asset.bestBuy"),
      value: <span className={pctClass(best.pct)}>{formatPercent(best.pct, { digits: 1, signed: true })}</span>,
      sub: `${shortDate(best.row.step.date)} · ${formatUsdPrice(best.row.pricePerUnit)}`,
    });
  }
  if (worst) {
    facts.push({
      label: t("asset.worstBuy"),
      value: <span className={pctClass(worst.pct)}>{formatPercent(worst.pct, { digits: 1, signed: true })}</span>,
      sub: `${shortDate(worst.row.step.date)} · ${formatUsdPrice(worst.row.pricePerUnit)}`,
    });
  }
  if (facts.length === 0) return null;

  return (
    <Card className="grid grid-cols-2 gap-x-6 gap-y-4 py-4 sm:grid-cols-3 lg:grid-cols-5">
      {facts.map((fact) => (
        <div key={fact.label} className="min-w-0">
          <p className="text-meta text-text-subtle">{fact.label}</p>
          <p className="mt-1 font-mono text-num-lg tabular text-text-primary">{fact.value}</p>
          {fact.sub ? <p className="mt-0.5 truncate font-mono text-num-sm tabular text-text-subtle">{fact.sub}</p> : null}
        </div>
      ))}
    </Card>
  );
}

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link
      href="/portfolio"
      className="inline-flex items-center gap-1.5 text-caption text-text-muted transition-colors duration-[120ms] ease-out hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      {t("portfolio.title")}
    </Link>
  );
}

export default function AssetDetailPage() {
  return (
    <Suspense fallback={<ChartSkeleton />}>
      <AssetPage />
    </Suspense>
  );
}

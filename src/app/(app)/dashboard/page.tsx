"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { LayoutGrid, List, Plus, TrendingUp, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { EmptyState } from "@/components/ui/empty-state";
import { PriceFlash } from "@/components/ui/price-flash";
import { CardSectionHeader } from "@/components/ui/card-section-header";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { ActionInbox } from "@/components/dashboard/action-inbox";
import { AllocationStrip, buildStripSegments } from "@/components/dashboard/allocation-strip";
import { HoldingsTable, type HoldingRow } from "@/components/dashboard/holdings-table";
import { HoldingsTiles } from "@/components/dashboard/holdings-tiles";
import { StressTestCard } from "@/components/dashboard/stress-test-card";
import { GoalCard } from "@/components/dashboard/goal-card";
import { NearTriggerCard } from "@/components/dashboard/near-trigger-card";
import { SinceVisitCard } from "@/components/dashboard/since-visit-card";
import { buildStablecoinSymbolSet } from "@/lib/constants/stablecoins";
import { computeBtcBenchmark } from "@/lib/services/insights";
import { cn, formatPercent, formatSignedUsd, formatTimeAgo, formatUsd } from "@/lib/utils";
import { useNow } from "@/hooks/use-now";
import { useTranslation } from "@/hooks/use-translation";
import { useMarketSignal } from "@/hooks/use-market-signal";
import { useAlertEngine } from "@/hooks/use-alert-engine";
import { usePortfolio } from "@/hooks/use-portfolio";
import { usePrices } from "@/hooks/use-prices";
import { useAnalytics } from "@/hooks/use-analytics";
import { useValueHistory } from "@/hooks/use-value-history";
import { useVaultStore } from "@/lib/store";
import { useDashboardAlerts } from "@/hooks/use-dashboard-alerts";
import { useCategoryBreakdown } from "@/hooks/use-category-breakdown";
import { usePrivacy } from "@/hooks/use-privacy";

const PortfolioLineChart = dynamic(
  () => import("@/components/charts/portfolio-line").then((m) => ({ default: m.PortfolioLineChart })),
  { ssr: false }
);
const CategoryBarChart = dynamic(
  () => import("@/components/charts/category-bar").then((m) => ({ default: m.CategoryBarChart })),
  { ssr: false }
);

type TimeRange = "7d" | "30d" | "90d" | "1y" | "all";

const DAY = 24 * 60 * 60 * 1000;
const TIME_RANGES: { value: TimeRange; ms: number | null }[] = [
  { value: "7d", ms: 7 * DAY },
  { value: "30d", ms: 30 * DAY },
  { value: "90d", ms: 90 * DAY },
  { value: "1y", ms: 365 * DAY },
  { value: "all", ms: null },
];

const TOP_HOLDINGS = 9;
const VIEW_KEY = "pos:holdingsView";

function readView(): "tiles" | "table" {
  try {
    return window.localStorage.getItem(VIEW_KEY) === "table" ? "table" : "tiles";
  } catch {
    return "tiles";
  }
}

/**
 * The dashboard answers, in order: what is it worth and how is it doing
 * (the band), what should I do (the inbox — above every chart), what is it
 * made of and is that what I meant (allocation and holdings), and how did
 * it get here (history).
 */
export default function DashboardPage() {
  const { mask } = usePrivacy();
  const { t } = useTranslation();
  const [timeRange, setTimeRange] = useState<TimeRange>("90d");
  const [view, setView] = useState<"tiles" | "table">(() => (typeof window === "undefined" ? "tiles" : readView()));
  const chooseView = (next: "tiles" | "table") => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
  };

  const { holdings, breakdown, totals, history: snapshotHistory, lastPriceUpdate, isLoading } = usePortfolio();
  const { priceMap } = usePrices();
  const analytics = useAnalytics(holdings);
  const { data: marketSignal } = useMarketSignal();
  const vault = useVaultStore((s) => s.vault);

  const {
    alerts: ruleAlerts,
    dismiss: dismissAlert,
  } = useAlertEngine({
    alertRulesJson: vault.settings.alertRules,
    breakdown,
    totalValueUsd: totals.totalValue,
    tokenCategories: vault.tokenCategories,
    marketSignal: marketSignal ?? undefined,
  });

  const {
    alerts: portfolioAlerts,
    targetBySymbol,
    concentrationThresholdPercent,
  } = useDashboardAlerts({
    vault,
    priceMap,
    breakdown,
    marketPhase: marketSignal?.composite.phase ?? null,
    t,
  });

  const totalValue = totals.totalValue;
  const valueHistory = useValueHistory(snapshotHistory, totalValue);
  const categoryBreakdown = useCategoryBreakdown(vault.tokenCategories, breakdown, totalValue);
  const stablecoins = useMemo(() => buildStablecoinSymbolSet(vault.tokenCategories), [vault.tokenCategories]);

  const now = useNow(30_000);
  const isPriceStale = !lastPriceUpdate || now - new Date(lastPriceUpdate).getTime() > 60_000;

  const holdZone = useMemo(() => {
    const parsed = parseFloat(vault.settings.holdZonePercent || "5");
    return Number.isFinite(parsed) ? parsed : 5;
  }, [vault.settings.holdZonePercent]);

  // Strip and table share one colour assignment: the strip's order.
  const segments = useMemo(
    () =>
      buildStripSegments(
        breakdown.map((b) => ({ key: b.holdingKey, symbol: b.symbol, value: b.value })),
        t("dashboard.others")
      ),
    [breakdown, t]
  );
  const holdingRows = useMemo((): HoldingRow[] => {
    const colorByKey = new Map(segments.map((s) => [s.key, s.color]));
    const othersColor = segments.find((s) => s.key === "__others")?.color ?? "var(--chart-series-8)";
    return [...breakdown]
      .sort((a, b) => b.value - a.value)
      .slice(0, TOP_HOLDINGS)
      .map((b) => ({
        ...b,
        swatch: colorByKey.get(b.holdingKey) ?? othersColor,
        target: targetBySymbol.get(b.symbol.toUpperCase()) ?? null,
      }));
  }, [breakdown, segments, targetBySymbol]);
  const hiddenHoldings = Math.max(0, breakdown.length - holdingRows.length);
  const showTargets = targetBySymbol.size > 0;

  const rangePoints = useMemo(() => {
    const range = TIME_RANGES.find((r) => r.value === timeRange);
    const points = valueHistory.points;
    if (!range?.ms || points.length === 0) return points;
    const cutoff = now - range.ms;
    const filtered = points.filter((p) => new Date(p.date).getTime() >= cutoff);
    return filtered.length > 1 ? filtered : points;
  }, [valueHistory.points, timeRange, now]);

  const benchmark = useMemo(() => {
    if (valueHistory.source !== "rebuilt") return null;
    const live: Record<string, number> = {};
    for (const b of breakdown) if (b.coingeckoId && b.currentPrice > 0) live[b.coingeckoId] = b.currentPrice;
    return computeBtcBenchmark(rangePoints, valueHistory.closes, live);
  }, [rangePoints, valueHistory.closes, valueHistory.source, breakdown]);

  const rangeChange = useMemo(() => {
    if (rangePoints.length < 2) return null;
    const first = rangePoints[0].value;
    const last = rangePoints[rangePoints.length - 1].value;
    const bench = benchmark?.[benchmark.length - 1] ?? null;
    return {
      percent: first > 0 ? ((last - first) / first) * 100 : null,
      benchPercent: bench !== null && benchmark && benchmark[0] > 0 ? ((bench - benchmark[0]) / benchmark[0]) * 100 : null,
      vsBench: bench !== null ? last - bench : null,
    };
  }, [rangePoints, benchmark]);

  const historySummary = useMemo(() => {
    if (rangePoints.length === 0) return "";
    const first = rangePoints[0];
    const last = rangePoints[rangePoints.length - 1];
    return t("dashboard.historyChartSummary", {
      count: rangePoints.length,
      start: new Date(first.date).toLocaleDateString(),
      end: new Date(last.date).toLocaleDateString(),
      latest: mask(formatUsd(last.value)),
    });
  }, [rangePoints, t, mask]);

  const categorySummary = useMemo(() => {
    if (categoryBreakdown.length === 0) return "";
    const largest = categoryBreakdown[0];
    return t("dashboard.categoryChartSummary", {
      count: categoryBreakdown.length,
      category: largest.category,
      percent: largest.percent.toFixed(1),
    });
  }, [categoryBreakdown, t]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  const hasHoldings = breakdown.length > 0;
  const totalPL = totals.totalPL;
  const dayUsd = totals.change24hUsd;
  const tone = (v: number) =>
    v > 0 ? "bg-status-positive-soft text-status-positive" : v < 0 ? "bg-status-negative-soft text-status-negative" : "bg-bg-hover text-text-tertiary";
  const textTone = (v: number | null) =>
    v === null ? "text-text-tertiary" : v > 0 ? "text-status-positive" : v < 0 ? "text-status-negative" : "text-text-tertiary";

  return (
    <div className="space-y-5">
      <h1 className="sr-only">{t("dashboard.title")}</h1>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(340px,1fr)]">
        {/* Hero: what it is worth, how it got here */}
        <Card className="flex min-w-0 flex-col gap-5 p-5 md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <p className="text-meta text-text-subtle">{t("dashboard.totalValue")}</p>
              <p className="font-mono text-num-xl tabular text-text-primary sm:text-num-2xl">
                <PriceFlash value={totalValue}>{mask(formatUsd(totalValue))}</PriceFlash>
              </p>
              <div className="flex flex-wrap gap-2">
                <span className={cn("inline-flex h-7 items-center gap-1 rounded-full px-2.5 font-mono text-num-sm tabular", tone(dayUsd))}>
                  {mask(formatSignedUsd(dayUsd))} · {formatPercent(totals.change24h, { signed: true })}
                  <span className="font-sans text-caption">{t("insights.today")}</span>
                </span>
                <span className={cn("inline-flex h-7 items-center gap-1 rounded-full px-2.5 font-mono text-num-sm tabular", tone(totalPL))}>
                  {mask(formatSignedUsd(totalPL))} · {formatPercent(analytics.totalReturnPercent, { signed: true })}
                  <span className="font-sans text-caption">{t("insights.allTime")}</span>
                </span>
                <span className="inline-flex h-7 items-center gap-1 rounded-full bg-bg-hover px-2.5 font-mono text-num-sm tabular text-text-tertiary">
                  <span className="font-sans text-caption">{t("portfolio.realizedPL")}</span>
                  {mask(formatSignedUsd(totals.totalRealizedPL))}
                </span>
              </div>
              {isPriceStale && lastPriceUpdate ? (
                <p className="text-caption text-status-warning">
                  {t("dashboard.pricesStale", { time: formatTimeAgo(new Date(lastPriceUpdate), now) })}
                </p>
              ) : (
                <p className="text-caption text-text-subtle">
                  {t("dashboard.totalInvested")}: <span className="font-mono tabular">{mask(formatUsd(analytics.totalInvested))}</span>
                  {" · "}
                  {t("portfolio.unrealizedPL")}:{" "}
                  <span className={cn("font-mono tabular", textTone(totals.totalUnrealizedPL))}>
                    {mask(formatSignedUsd(totals.totalUnrealizedPL))}
                  </span>
                </p>
              )}
            </div>
            <div
              role="group"
              aria-label={t("dashboard.timeRangeSelector")}
              className="flex gap-0.5 rounded-xl border border-border bg-bg-input p-1"
            >
              {TIME_RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setTimeRange(r.value)}
                  aria-pressed={timeRange === r.value}
                  className={cn(
                    "h-8 rounded-md px-2.5 font-mono text-num-sm uppercase transition-colors duration-[120ms] ease-out max-md:h-10",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
                    timeRange === r.value
                      ? "bg-bg-muted text-text-primary"
                      : "text-text-subtle hover:bg-bg-hover hover:text-text-secondary"
                  )}
                >
                  {r.value === "all" ? t("common.allTime") : r.value}
                </button>
              ))}
            </div>
          </div>

          {rangePoints.length > 0 ? (
            <div className="flex grow flex-col gap-3">
              <AccessibleChartFrame summary={historySummary} className="flex grow flex-col">
                <PortfolioLineChart data={rangePoints} benchmark={benchmark} className="relative h-64 md:h-72 xl:h-auto xl:min-h-72 xl:grow" />
              </AccessibleChartFrame>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-caption text-text-tertiary">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-[3px] w-4 rounded-full bg-chart-series-1" aria-hidden="true" />
                  {t("insights.you")}
                  {rangeChange?.percent != null ? (
                    <span className={cn("font-mono tabular", textTone(rangeChange.percent))}>
                      {formatPercent(rangeChange.percent, { digits: 1, signed: true })}
                    </span>
                  ) : null}
                </span>
                {rangeChange?.benchPercent != null ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 border-t-2 border-dashed border-chart-tick" aria-hidden="true" />
                    {t("charts.btcOnly")}
                    <span className={cn("font-mono tabular", textTone(rangeChange.benchPercent))}>
                      {formatPercent(rangeChange.benchPercent, { digits: 1, signed: true })}
                    </span>
                  </span>
                ) : null}
                {rangeChange?.vsBench != null ? (
                  <span>
                    {t(rangeChange.vsBench >= 0 ? "insights.aheadOfBtc" : "insights.behindBtc", {
                      amount: mask(formatUsd(Math.abs(rangeChange.vsBench))),
                    })}
                  </span>
                ) : null}
                {valueHistory.points.length > 0 ? (
                  <span className="text-text-subtle">
                    {valueHistory.source === "rebuilt" ? t("dashboard.historyRebuilt") : t("dashboard.historySnapshots")}
                  </span>
                ) : null}
              </div>
              {valueHistory.unpriced.length > 0 ? (
                <p className="text-caption text-text-subtle">
                  {t("dashboard.historyUnpriced", { symbols: valueHistory.unpriced.join(", ") })}
                </p>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title={t("dashboard.noHistoryYet")}
              description={t("dashboard.historyEmptyHelp")}
              icon={<TrendingUp className="h-5 w-5" />}
            />
          )}
        </Card>

        {/* What to do, what changed */}
        <div className="flex min-w-0 flex-col gap-5">
          {hasHoldings ? (
            <ActionInbox
              ruleAlerts={ruleAlerts}
              onDismissRule={dismissAlert}
              portfolioAlerts={portfolioAlerts}
              concentrationLimit={concentrationThresholdPercent}
            />
          ) : (
            <Card className="flex flex-col gap-3">
              <h2 className="text-heading text-text-primary">{t("dashboard.addTransactionsToSee")}</h2>
              <p className="text-body text-text-secondary">{t("dashboard.allocationEmptyHelp")}</p>
              <Link href="/portfolio/add" className={cn(buttonVariants({ variant: "accent" }), "self-start")}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("portfolio.addTransaction")}
              </Link>
            </Card>
          )}
          {hasHoldings ? (
            <SinceVisitCard
              points={valueHistory.points}
              closes={valueHistory.closes}
              breakdown={breakdown}
              totalValue={totalValue}
              stablecoins={stablecoins}
            />
          ) : null}
        </div>
      </div>

      {hasHoldings ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          <StressTestCard breakdown={breakdown} closes={valueHistory.closes} stablecoins={stablecoins} />
          <GoalCard totalValue={totalValue} />
          <NearTriggerCard alertRulesJson={vault.settings.alertRules} breakdown={breakdown} />
        </div>
      ) : null}

      {hasHoldings ? (
        <section aria-labelledby="holdings-heading" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="holdings-heading" className="text-display-sm text-text-primary">
              {t("dashboard.allocation")}
            </h2>
            <span className="text-caption text-text-subtle">
              {breakdown.length} {t("dashboard.assets").toLowerCase()}
            </span>
            <span className="grow" />
            <div role="group" aria-label={t("insights.viewLabel")} className="flex gap-0.5 rounded-xl border border-border bg-bg-card p-1">
              {(["tiles", "table"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => chooseView(v)}
                  aria-pressed={view === v}
                  aria-label={v === "tiles" ? t("insights.viewTiles") : t("insights.viewTable")}
                  title={v === "tiles" ? t("insights.viewTiles") : t("insights.viewTable")}
                  className={cn(
                    "flex h-8 w-9 items-center justify-center rounded-md transition-colors duration-[120ms] ease-out max-md:h-10 max-md:w-11",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
                    view === v ? "bg-bg-muted text-text-primary" : "text-text-subtle hover:bg-bg-hover"
                  )}
                >
                  {v === "tiles" ? <LayoutGrid className="h-4 w-4" aria-hidden="true" /> : <List className="h-4 w-4" aria-hidden="true" />}
                </button>
              ))}
            </div>
            <Link href="/portfolio" className={buttonVariants({ variant: "outline", size: "sm" })}>
              {hiddenHoldings > 0
                ? t("dashboard.viewAllHoldings", { count: breakdown.length })
                : t("portfolio.title")}
            </Link>
          </div>
          <Card>
            <AllocationStrip segments={segments} />
          </Card>
          {view === "tiles" ? (
            <HoldingsTiles rows={holdingRows} closes={valueHistory.closes} holdZone={holdZone} />
          ) : (
            <Card className="px-0 py-4">
              <HoldingsTable rows={holdingRows} holdZone={holdZone} showTargets={showTargets} />
            </Card>
          )}
        </section>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              title={t("dashboard.addTransactionsToSee")}
              description={t("dashboard.allocationEmptyHelp")}
              icon={<Wallet className="h-5 w-5" />}
              action={
                <Link href="/portfolio/add" className={buttonVariants({ size: "sm" })}>
                  {t("portfolio.addTransaction")}
                </Link>
              }
            />
          </CardContent>
        </Card>
      )}

      {categoryBreakdown.length > 0 ? (
        <Card>
          <CardSectionHeader title={t("dashboard.categoryBreakdown")} />
          <CardContent>
            <AccessibleChartFrame title={t("dashboard.categoryBreakdown")} summary={categorySummary}>
              <CategoryBarChart data={categoryBreakdown} allocationLabel={t("dashboard.allocationPercent")} />
            </AccessibleChartFrame>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

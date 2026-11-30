"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Plus, TrendingUp, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Metric, MetricBand } from "@/components/ui/metric";
import { PriceFlash } from "@/components/ui/price-flash";
import { CardSectionHeader } from "@/components/ui/card-section-header";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { ActionInbox } from "@/components/dashboard/action-inbox";
import { AllocationStrip, buildStripSegments } from "@/components/dashboard/allocation-strip";
import { HoldingsTable, type HoldingRow } from "@/components/dashboard/holdings-table";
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

const TOP_HOLDINGS = 8;

function signTone(value: number): "positive" | "negative" | "neutral" {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "neutral";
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("dashboard.subtitle")}
        title={t("dashboard.title")}
        actions={
          <Link href="/portfolio/add" className={buttonVariants({ variant: "accent" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("portfolio.addTransaction")}
          </Link>
        }
      />

      <MetricBand>
        <Metric
          label={t("dashboard.totalValue")}
          value={<PriceFlash value={totalValue}>{mask(formatUsd(totalValue))}</PriceFlash>}
          sub={
            isPriceStale && lastPriceUpdate
              ? t("dashboard.pricesStale", { time: formatTimeAgo(new Date(lastPriceUpdate), now) })
              : `${t("dashboard.totalInvested")}: ${mask(formatUsd(analytics.totalInvested))}`
          }
          subTone={isPriceStale ? "warning" : "muted"}
        />
        <Metric
          label={t("dashboard.totalPL")}
          value={<PriceFlash value={totalPL}>{mask(formatSignedUsd(totalPL))}</PriceFlash>}
          tone={signTone(totalPL)}
          sub={`${formatPercent(analytics.totalReturnPercent, { signed: true })} ${t("dashboard.simpleROI")}`}
          subTone={signTone(analytics.totalReturnPercent)}
        />
        <Metric
          label={t("portfolio.unrealizedPL")}
          value={mask(formatSignedUsd(totals.totalUnrealizedPL))}
          tone={signTone(totals.totalUnrealizedPL)}
          sub={`${t("portfolio.realizedPL")}: ${mask(formatSignedUsd(totals.totalRealizedPL))}`}
          subTone={signTone(totals.totalRealizedPL)}
        />
        <Metric
          label={t("dashboard.dayChangeLabel")}
          value={<PriceFlash value={dayUsd}>{mask(formatSignedUsd(dayUsd))}</PriceFlash>}
          tone={signTone(dayUsd)}
          sub={formatPercent(totals.change24h, { signed: true })}
          subTone={signTone(totals.change24h)}
        />
      </MetricBand>

      {hasHoldings ? (
        <ActionInbox
          ruleAlerts={ruleAlerts}
          onDismissRule={dismissAlert}
          portfolioAlerts={portfolioAlerts}
          concentrationLimit={concentrationThresholdPercent}
        />
      ) : null}

      {hasHoldings ? (
        <Card>
          <CardSectionHeader
            title={t("dashboard.allocation")}
            subtitle={`${breakdown.length} ${t("dashboard.assets").toLowerCase()}`}
            actions={
              <Link href="/portfolio" className={buttonVariants({ variant: "outline", size: "sm" })}>
                {hiddenHoldings > 0
                  ? t("dashboard.viewAllHoldings", { count: breakdown.length })
                  : t("portfolio.title")}
              </Link>
            }
          />
          <CardContent className="space-y-5 px-0">
            <div className="px-5">
              <AllocationStrip segments={segments} />
            </div>
            <HoldingsTable rows={holdingRows} holdZone={holdZone} showTargets={showTargets} />
          </CardContent>
        </Card>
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

      <div
        className={cn(
          "grid grid-cols-1 gap-4",
          categoryBreakdown.length > 0 && "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
        )}
      >
        <Card>
          <CardSectionHeader
            title={t("dashboard.portfolioHistory")}
            subtitle={
              valueHistory.points.length > 0
                ? valueHistory.source === "rebuilt"
                  ? t("dashboard.historyRebuilt")
                  : t("dashboard.historySnapshots")
                : undefined
            }
            actions={
              <div role="group" aria-label={t("dashboard.timeRangeSelector")} className="flex flex-wrap gap-1">
                {TIME_RANGES.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setTimeRange(r.value)}
                    aria-pressed={timeRange === r.value}
                    className={cn(
                      "h-control-sm px-2 font-mono text-caption font-semibold transition-colors duration-[120ms] ease-out max-md:min-h-control-lg max-md:px-3",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg-page",
                      timeRange === r.value
                        ? "bg-accent text-accent-ink"
                        : "text-text-muted hover:bg-bg-hover hover:text-text-secondary"
                    )}
                  >
                    {r.value === "all" ? t("common.allTime") : r.value}
                  </button>
                ))}
              </div>
            }
          />
          <CardContent className="space-y-2">
            {rangePoints.length > 0 ? (
              <AccessibleChartFrame summary={historySummary}>
                <PortfolioLineChart data={rangePoints} />
              </AccessibleChartFrame>
            ) : (
              <EmptyState
                title={t("dashboard.noHistoryYet")}
                description={t("dashboard.historyEmptyHelp")}
                icon={<TrendingUp className="h-5 w-5" />}
              />
            )}
            {valueHistory.unpriced.length > 0 ? (
              <p className="text-caption text-text-muted">
                {t("dashboard.historyUnpriced", { symbols: valueHistory.unpriced.join(", ") })}
              </p>
            ) : null}
          </CardContent>
        </Card>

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
    </div>
  );
}

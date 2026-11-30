"use client";

import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { AnalyticsNavigation } from "@/components/analytics/analytics-navigation";
import { Metric, MetricBand } from "@/components/ui/metric";
import { CardSectionHeader } from "@/components/ui/card-section-header";
import dynamic from "next/dynamic";

const PortfolioLineChart = dynamic(
  () => import("@/components/charts/portfolio-line").then((m) => ({ default: m.PortfolioLineChart })),
  { ssr: false }
);
const RealizedPlLineChart = dynamic(
  () => import("@/components/charts/realized-pl-line").then((m) => ({ default: m.RealizedPlLineChart })),
  { ssr: false }
);
import { formatSignedUsd, formatUsd } from "@/lib/utils";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/hooks/use-translation";
import { useVaultStore } from "@/lib/store";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useValueHistory } from "@/hooks/use-value-history";
import { getRealizedTimeline } from "@/lib/services/portfolio-calculator";
import Link from "next/link";
import { usePrivacy } from "@/hooks/use-privacy";

export default function HistoryPage() {
  const { mask } = usePrivacy();
  const { t, formatDate } = useTranslation();
  const vault = useVaultStore((s) => s.vault);
  const { history: snapshotHistory, totals, isLoading } = usePortfolio();
  const valueHistory = useValueHistory(snapshotHistory, totals.totalValue);
  const snapshots = vault.portfolioSnapshots;

  const plData = useMemo(() => getRealizedTimeline(vault), [vault]);
  const chartData = valueHistory.points;

  const peak = useMemo(
    () => chartData.reduce<{ date: string; value: number } | null>(
      (best, point) => (!best || point.value > best.value ? point : best),
      null
    ),
    [chartData]
  );
  const recentSnapshots = useMemo(() => [...snapshots].reverse().slice(0, 10), [snapshots]);
  const remainingSnapshotsCount = Math.max(0, snapshots.length - recentSnapshots.length);

  const valueChartSummary = useMemo(() => {
    if (chartData.length === 0) return "";
    const firstPoint = chartData[0];
    const lastPoint = chartData[chartData.length - 1];
    return t("history.valueChartSummary", {
      count: chartData.length,
      start: new Date(firstPoint.date).toLocaleDateString(),
      end: new Date(lastPoint.date).toLocaleDateString(),
      latest: mask(formatUsd(lastPoint.value)),
    });
  }, [chartData, t, mask]);
  const realizedChartSummary = useMemo(() => {
    if (plData.timeline.length === 0) return "";
    const lastPoint = plData.timeline[plData.timeline.length - 1];
    return t("history.realizedChartSummary", {
      count: plData.timeline.length,
      date: new Date(lastPoint.date).toLocaleDateString(),
      latest: mask(formatUsd(lastPoint.cumulativePL)),
    });
  }, [plData.timeline, t, mask]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("history.title")} description={t("history.subtitle")} />
        <ChartSkeleton />
      </div>
    );
  }

  const realizedTone = plData.totalRealizedPL > 0 ? "positive" : plData.totalRealizedPL < 0 ? "negative" : "neutral";

  return (
    <div className="space-y-6">
      <PageHeader title={t("history.title")} description={t("history.subtitle")} />

      <AnalyticsNavigation />

      <MetricBand columns={3}>
        <Metric label={t("dashboard.totalValue")} value={mask(formatUsd(totals.totalValue))} />
        <Metric
          label={t("history.peakValue")}
          value={peak ? mask(formatUsd(peak.value)) : "—"}
          sub={peak ? formatDate(new Date(peak.date), { year: "numeric", month: "short", day: "numeric" }) : undefined}
        />
        <Metric
          label={t("history.realizedPLTimeline")}
          value={mask(formatSignedUsd(plData.totalRealizedPL))}
          tone={realizedTone}
          sub={t("history.sellsCount", { count: plData.timeline.length })}
        />
      </MetricBand>

      <Card>
        <CardSectionHeader
          title={t("history.valueOverTime")}
          subtitle={
            chartData.length > 0
              ? valueHistory.source === "rebuilt"
                ? t("dashboard.historyRebuilt")
                : t("dashboard.historySnapshots")
              : undefined
          }
        />
        <CardContent className="space-y-2">
          {chartData.length > 0 ? (
            <AccessibleChartFrame summary={valueChartSummary}>
              <PortfolioLineChart data={chartData} />
            </AccessibleChartFrame>
          ) : (
            <EmptyState
              title={t("history.noHistoryYet")}
              description={t("history.noHistoryHelp")}
              action={
                <Link href="/portfolio/add" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {t("portfolio.addTransaction")}
                </Link>
              }
              className="py-8"
            />
          )}
          {valueHistory.unpriced.length > 0 ? (
            <p className="text-caption text-text-muted">
              {t("dashboard.historyUnpriced", { symbols: valueHistory.unpriced.join(", ") })}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardSectionHeader title={t("history.realizedPLTimeline")} />
        <CardContent>
          {plData.timeline.length > 0 ? (
            <AccessibleChartFrame summary={realizedChartSummary}>
              <RealizedPlLineChart
                timeline={plData.timeline}
                totalRealizedPL={plData.totalRealizedPL}
                cumulativeLabel={t("history.cumulativePL")}
              />
            </AccessibleChartFrame>
          ) : (
            <EmptyState
              title={t("history.noRealizedPLYet")}
              description={t("history.noRealizedPLHelp")}
              className="py-8"
            />
          )}
        </CardContent>
      </Card>

      {recentSnapshots.length > 0 ? (
        <Card>
          <CardSectionHeader title={t("history.snapshots")} subtitle={t("history.recordedSnapshotsHelp")} />
          <CardContent className="px-0">
            <ul>
              {recentSnapshots.map((snapshot) => (
                <li
                  key={snapshot.id}
                  className="flex items-baseline justify-between gap-4 border-b border-border-faint px-5 py-2 last:border-b-0"
                >
                  <span className="font-mono text-num-sm tabular text-text-muted">
                    {formatDate(new Date(snapshot.snapshotAt), {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="font-mono text-num-md tabular text-text-primary">
                    {mask(formatUsd(snapshot.totalValueUsd))}
                  </span>
                </li>
              ))}
            </ul>
            {remainingSnapshotsCount > 0 ? (
              <p className="px-5 py-2 text-caption text-text-muted">
                {t("common.more", { count: remainingSnapshotsCount.toString() })}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

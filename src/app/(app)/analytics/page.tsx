"use client";

import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { AnalyticsNavigation } from "@/components/analytics/analytics-navigation";
import { StatusPill } from "@/components/ui/status-pill";
import { Metric, MetricBand } from "@/components/ui/metric";
import { CardSectionHeader } from "@/components/ui/card-section-header";
import dynamic from "next/dynamic";

const PortfolioLineChart = dynamic(
  () => import("@/components/charts/portfolio-line").then((m) => ({ default: m.PortfolioLineChart })),
  { ssr: false }
);
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { useVaultStore } from "@/lib/store";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useValueHistory } from "@/hooks/use-value-history";
import { useTranslation } from "@/hooks/use-translation";
import {
  type PortfolioPeriodReport,
  type ReportPeriod,
  computePortfolioReport,
} from "@/lib/services/reporting";
import { cn, formatPercent, formatPoints, formatSignedUsd, formatUsd } from "@/lib/utils";
import { roundTo } from "@/lib/num";
import Link from "next/link";
import { Download } from "lucide-react";
import { usePrivacy } from "@/hooks/use-privacy";

const PERIOD_OPTIONS: ReportPeriod[] = [
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
  "all-time",
];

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

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}


function toCsv(report: PortfolioPeriodReport): string {
  const rows: string[][] = [
    ["Report Label", report.window.label],
    ["Generated At", report.generatedAt],
    ["Window Start", report.window.startIso],
    ["Window End", report.window.endIso],
    ["Start Value USD", String(report.summary.startValueUsd)],
    ["End Value USD", String(report.summary.endValueUsd)],
    ["Capital Net Flow USD", String(report.summary.capitalNetFlowUsd)],
    ["External Net Flow USD", String(report.summary.externalNetFlowUsd)],
    ["Trading Turnover USD", String(report.summary.tradingTurnoverUsd)],
    ["Net Flow USD (Legacy Alias)", String(report.summary.netFlowUsd)],
    ["PnL USD", String(report.summary.pnlUsd)],
    ["Return Percent (Modified Dietz)", String(report.summary.returnPercent)],
    ["Simple Return Percent", String(report.summary.simpleReturnPercent)],
    ["Reconciliation Gap USD", String(report.summary.reconciliationGapUsd)],
    ["Max Drawdown Percent", String(report.summary.maxDrawdownPercent)],
    [
      "Annualized Volatility Percent",
      String(report.summary.annualizedVolatilityPercent),
    ],
    ["Transactions", String(report.activity.transactionCount)],
    [
      "Estimated Amount Transactions",
      String(report.activity.estimatedAmountTransactionCount),
    ],
    [
      "Unknown Amount Transactions",
      String(report.activity.unknownAmountTransactionCount),
    ],
    ["Buy Volume USD", String(report.activity.buyVolumeUsd)],
    ["Sell Volume USD", String(report.activity.sellVolumeUsd)],
    ["Receive Volume USD", String(report.activity.receiveVolumeUsd)],
    ["Send Volume USD", String(report.activity.sendVolumeUsd)],
    ["Total Fees USD", String(report.activity.totalFeesUsd)],
    ["Active Assets", String(report.risk.activeAssets)],
    ["Top Concentration Symbol", report.risk.topConcentrationSymbol ?? ""],
    ["Top Concentration Percent", String(report.risk.topConcentrationPercent)],
    ["Herfindahl Index", String(report.risk.herfindahlIndex)],
    ["Diversification Score", String(report.risk.diversificationScore)],
  ];

  rows.push([]);
  rows.push([
    "Top Holding Symbol",
    "Value USD",
    "Percent",
    "Held Days",
    "Unrealized PnL USD",
    "Unrealized PnL Per Held Day USD",
    "Unrealized PnL Percent",
  ]);

  for (const row of report.topHoldings) {
    rows.push([
      row.symbol,
      String(row.valueUsd),
      String(row.percent),
      String(row.heldDays),
      String(row.unrealizedPLUsd),
      String(row.unrealizedPnlPerHeldDayUsd),
      String(row.unrealizedPLPercent),
    ]);
  }

  return rows
    .map((row) =>
      row
        .map((field) =>
          field.includes(",") || field.includes('"') || field.includes("\n")
            ? `"${field.replace(/"/g, '""')}"`
            : field
        )
        .join(",")
    )
    .join("\n");
}

export default function ReportsPage() {
  const { mask } = usePrivacy();
  const [period, setPeriod] = useState<ReportPeriod>("monthly");
  const { t } = useTranslation();
  const vault = useVaultStore((s) => s.vault);
  const { holdings, totals, history: snapshotHistory, isLoading } = usePortfolio();
  const valueHistory = useValueHistory(snapshotHistory, totals.totalValue);
  const dailyHistory = valueHistory.source === "rebuilt" ? valueHistory.points : undefined;
  const periodLabels: Record<ReportPeriod, string> = {
    weekly: t("reports.periodWeek"),
    monthly: t("reports.periodMonth"),
    quarterly: t("reports.periodQuarter"),
    yearly: t("reports.periodYear"),
    "all-time": t("reports.periodAllTime"),
  };
  const dataQualityLabels: Record<PortfolioPeriodReport["dataQuality"]["level"], string> = {
    exact: t("reports.dataQualityExact"),
    estimated: t("reports.dataQualityEstimated"),
    incomplete: t("reports.dataQualityIncomplete"),
  };

  const report = useMemo(
    () =>
      computePortfolioReport({
        vault,
        holdings,
        currentTotalValueUsd: totals.totalValue,
        period,
        dailyHistory,
      }),
    [vault, holdings, totals.totalValue, period, dailyHistory]
  );

  const reportTimeline = useMemo(
    () => report.timeline.map((point) => ({ date: point.date, value: point.value })),
    [report.timeline]
  );

  const returnDelta = roundTo(
    report.summary.returnPercent - report.previousSummary.returnPercent,
    2
  );
  const pnlDelta = roundTo(
    report.summary.pnlUsd - report.previousSummary.pnlUsd,
    2
  );
  const showPreviousComparison = period !== "all-time";
  const reconciledEnd = roundTo(
    report.summary.startValueUsd + report.summary.capitalNetFlowUsd + report.summary.pnlUsd,
    2
  );
  const reconciliationGapAbs = Math.abs(report.summary.reconciliationGapUsd);
  const timelineChartSummary = useMemo(() => {
    if (reportTimeline.length === 0) return "";
    const firstPoint = reportTimeline[0];
    const lastPoint = reportTimeline[reportTimeline.length - 1];
    return t("reports.timelineChartSummary", {
      count: reportTimeline.length,
      start: new Date(firstPoint.date).toLocaleDateString(),
      end: new Date(lastPoint.date).toLocaleDateString(),
      latest: mask(formatUsd(lastPoint.value)),
    });
  }, [reportTimeline, t, mask]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  const qualityTone = report.dataQuality.level === "incomplete" ? "warning" : "neutral";
  const hasGap = reconciliationGapAbs > 0.01;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={report.window.label}
        title={t("reports.title")}
        description={t("reports.subtitle")}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              triggerDownload(
                `portfolio-report-${report.period}-${report.window.label}.csv`,
                toCsv(report),
                "text/csv;charset=utf-8"
              )
            }
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t("reports.exportCsv")}
          </Button>
        }
      />

      <AnalyticsNavigation />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={t("reports.periodSelector")}
          className="inline-flex max-w-full overflow-x-auto border border-border"
        >
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setPeriod(option)}
              aria-pressed={period === option}
              className={cn(
                "whitespace-nowrap border-r border-border-subtle px-3 py-1.5 font-mono text-num-sm last:border-r-0 max-md:min-h-control-lg",
                "transition-colors duration-[120ms] ease-out",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
                period === option
                  ? "bg-ink text-text-inverse"
                  : "text-text-muted hover:bg-bg-hover hover:text-text-primary"
              )}
            >
              {periodLabels[option]}
            </button>
          ))}
        </div>
        <StatusPill tone={qualityTone} title={report.dataQuality.notes.join(" ")}>
          {t("reports.dataQuality")}: {dataQualityLabels[report.dataQuality.level]}
        </StatusPill>
      </div>

      <MetricBand>
        <Metric
          label={t("reports.periodPL")}
          value={mask(formatSignedUsd(report.summary.pnlUsd))}
          tone={signTone(report.summary.pnlUsd)}
          sub={
            showPreviousComparison
              ? `${t("reports.previousPnlDelta")}: ${mask(formatSignedUsd(pnlDelta))}`
              : undefined
          }
        />
        <Metric
          label={t("reports.return")}
          value={formatPercent(report.summary.returnPercent, { signed: true })}
          tone={signTone(report.summary.returnPercent)}
          sub={
            showPreviousComparison
              ? `${t("reports.deltaVsPreviousToDate")}: ${formatPoints(returnDelta)}`
              : `${t("reports.simple")}: ${formatPercent(report.summary.simpleReturnPercent, { signed: true })}`
          }
        />
        <Metric
          label={t("reports.maxDrawdown")}
          value={formatPercent(-report.summary.maxDrawdownPercent, { signed: true })}
          tone={report.summary.maxDrawdownPercent > 0 ? "negative" : "neutral"}
          sub={`${t("reports.volatility")}: ${formatPercent(report.summary.annualizedVolatilityPercent, { digits: 1 })}`}
        />
        <Metric
          label={t("reports.endValue")}
          value={mask(formatUsd(report.summary.endValueUsd))}
          sub={`${t("reports.startValue")}: ${mask(formatUsd(report.summary.startValueUsd))}`}
        />
      </MetricBand>

      <div
        className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border border-border px-5 py-3 font-mono text-num-sm tabular text-text-secondary"
        aria-label={t("reports.reconciliation")}
      >
        <span className="font-mono text-meta uppercase text-text-muted">{t("reports.reconciliation")}</span>
        <span>
          {t("reports.startValue")} {mask(formatUsd(report.summary.startValueUsd))}
        </span>
        <span>
          + {t("reports.capitalNetFlow")} {mask(formatSignedUsd(report.summary.capitalNetFlowUsd))}
        </span>
        <span>
          + {t("reports.periodPL")} {mask(formatSignedUsd(report.summary.pnlUsd))}
        </span>
        <span className="text-text-primary">= {mask(formatUsd(reconciledEnd))}</span>
        {hasGap ? (
          <span className="text-status-warning">
            {t("reports.reportedEnd")} {mask(formatUsd(report.summary.endValueUsd))} · {t("reports.gap")}{" "}
            {mask(formatSignedUsd(report.summary.reconciliationGapUsd))}
          </span>
        ) : null}
      </div>

      <Card>
        <CardSectionHeader title={t("reports.portfolioValueTimeline")} />
        <CardContent>
          {reportTimeline.length > 1 ? (
            <AccessibleChartFrame title={t("reports.portfolioValueTimeline")} summary={timelineChartSummary}>
              <PortfolioLineChart data={reportTimeline} />
            </AccessibleChartFrame>
          ) : (
            <EmptyState
              title={t("reports.timelineEmpty")}
              description={t("reports.timelineEmptyDesc")}
              className="py-8"
            />
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardSectionHeader title={t("reports.activity")} />
          <CardContent className="px-0">
            <FigureList
              rows={[
                [t("reports.transactions"), String(report.activity.transactionCount)],
                [t("reports.buyVolume"), mask(formatUsd(report.activity.buyVolumeUsd))],
                [t("reports.sellVolume"), mask(formatUsd(report.activity.sellVolumeUsd))],
                [t("reports.receiveVolume"), mask(formatUsd(report.activity.receiveVolumeUsd))],
                [t("reports.sendVolume"), mask(formatUsd(report.activity.sendVolumeUsd))],
                [t("reports.tradingTurnover"), mask(formatUsd(report.summary.tradingTurnoverUsd))],
                [t("reports.externalNetFlow"), mask(formatSignedUsd(report.summary.externalNetFlowUsd))],
                [t("reports.totalFees"), mask(formatUsd(report.activity.totalFeesUsd))],
                ...(report.activity.estimatedAmountTransactionCount > 0
                  ? [[t("reports.estimatedAmountTransactions"), String(report.activity.estimatedAmountTransactionCount)] as [string, string]]
                  : []),
                ...(report.activity.unknownAmountTransactionCount > 0
                  ? [[t("reports.unknownAmountTransactions"), String(report.activity.unknownAmountTransactionCount)] as [string, string]]
                  : []),
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardSectionHeader title={t("reports.riskSnapshot")} />
          <CardContent className="px-0">
            <FigureList
              rows={[
                [t("reports.activeAssets"), String(report.risk.activeAssets)],
                [
                  t("reports.topConcentration"),
                  report.risk.topConcentrationSymbol
                    ? `${report.risk.topConcentrationSymbol} ${formatPercent(report.risk.topConcentrationPercent, { digits: 1 })}`
                    : t("reports.notAvailable"),
                ],
                [t("reports.herfindahlIndex"), report.risk.herfindahlIndex.toFixed(4)],
                [t("reports.diversificationScore"), report.risk.diversificationScore.toFixed(2)],
              ]}
            />
            <div className="grid grid-cols-1 border-t border-border-subtle sm:grid-cols-2">
              <Leader label={t("reports.bestPerformer")} leader={report.bestPerformer} />
              <Leader label={t("reports.worstPerformer")} leader={report.worstPerformer} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardSectionHeader
          title={t("reports.topHoldings")}
          actions={
            <Link href="/portfolio" className={buttonVariants({ variant: "outline", size: "sm" })}>
              {t("portfolio.title")}
            </Link>
          }
        />
        <CardContent className="px-0">
          {report.topHoldings.length === 0 ? (
            <EmptyState
              title={t("reports.noActiveHoldings")}
              description={t("reports.noActiveHoldingsDesc")}
              className="py-8"
            />
          ) : (
            <DataTable
              caption={t("reports.topHoldings")}
              rows={report.topHoldings}
              rowKey={(holding) => holding.symbol}
              columns={[
                {
                  key: "token",
                  header: t("reports.token"),
                  align: "left",
                  mobile: "identity",
                  cell: (holding) => holding.symbol,
                },
                {
                  key: "value",
                  header: t("reports.value"),
                  mobile: "primary",
                  cell: (holding) => mask(formatUsd(holding.valueUsd)),
                },
                {
                  key: "weight",
                  header: t("reports.weight"),
                  mobile: "meta",
                  cell: (holding) => formatPercent(holding.percent, { digits: 1 }),
                },
                {
                  key: "held",
                  header: t("reports.held"),
                  mobile: "hidden",
                  cell: (holding) => (holding.heldDays > 0 ? `${holding.heldDays}d` : "—"),
                },
                {
                  key: "pl",
                  header: t("reports.unrealizedPL"),
                  mobile: "meta",
                  cell: (holding) => (
                    <span className={moneyClass(holding.unrealizedPLUsd)}>
                      {mask(formatSignedUsd(holding.unrealizedPLUsd))}
                    </span>
                  ),
                },
                {
                  key: "plPerDay",
                  header: t("reports.unrealizedPLPerDay"),
                  mobile: "hidden",
                  cell: (holding) => (
                    <span className={moneyClass(holding.unrealizedPnlPerHeldDayUsd)}>
                      {mask(formatSignedUsd(holding.unrealizedPnlPerHeldDayUsd))}
                    </span>
                  ),
                },
                {
                  key: "return",
                  header: t("reports.return"),
                  mobile: "meta",
                  cell: (holding) => (
                    <span className={moneyClass(holding.unrealizedPLPercent)}>
                      {formatPercent(holding.unrealizedPLPercent, { signed: true })}
                    </span>
                  ),
                },
              ]}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Label/value rows divided by rules: a dense list of figures without a card per figure. */
function FigureList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-border-faint">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 px-5 py-2">
          <dt className="text-body text-text-secondary">{label}</dt>
          <dd className="font-mono text-num-md tabular text-text-primary">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Leader({ label, leader }: { label: string; leader: PortfolioPeriodReport["bestPerformer"] }) {
  const { t } = useTranslation();
  const { mask } = usePrivacy();
  return (
    <div className="px-5 py-3 sm:[&+&]:border-l sm:[&+&]:border-border-subtle">
      <div className="font-mono text-meta uppercase text-text-muted">{label}</div>
      {leader ? (
        <>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-body font-semibold text-text-primary">{leader.symbol}</span>
            <span className={cn("font-mono text-num-md tabular", moneyClass(leader.returnPercent))}>
              {formatPercent(leader.returnPercent, { signed: true })}
            </span>
            <span className={cn("font-mono text-num-sm tabular", moneyClass(leader.pnlUsd))}>
              {mask(formatSignedUsd(leader.pnlUsd))}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-num-sm tabular text-text-muted">
            {t("reports.held")} {leader.heldDays}d · {t("reports.annualized")}{" "}
            {formatPercent(leader.annualizedReturnPercent, { signed: true })}
          </div>
        </>
      ) : (
        <div className="mt-1 text-body text-text-muted">{t("reports.notAvailable")}</div>
      )}
    </div>
  );
}

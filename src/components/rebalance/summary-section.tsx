"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBanner } from "@/components/ui/status-banner";
import { Metric, MetricBand } from "@/components/ui/metric";
import { useTranslation } from "@/hooks/use-translation";
import { formatPercent, formatPoints, formatUsd } from "@/lib/utils";
import type { RebalanceSummary } from "@/components/rebalance/types";
import { Activity, CheckCircle2, ShieldAlert } from "lucide-react";
import { usePrivacy } from "@/hooks/use-privacy";

interface SummarySectionProps {
  summary: RebalanceSummary;
  hasConcentrationRisk: boolean;
  concentrationThresholdLabel: string;
  hasTargetedSuggestions: boolean;
}

export function SummarySection({
  summary,
  hasConcentrationRisk,
  concentrationThresholdLabel,
  hasTargetedSuggestions,
}: SummarySectionProps) {
  const { mask } = usePrivacy();
  const { t } = useTranslation();

  if (summary.isWellBalanced) {
    return (
      <StatusBanner
        tone={hasConcentrationRisk ? "warning" : "info"}
        heading={
          hasConcentrationRisk
            ? t("rebalance.onTargetButConcentration")
            : t("rebalance.wellBalanced")
        }
        icon={
          hasConcentrationRisk ? (
            <ShieldAlert className="h-5 w-5" />
          ) : (
            <CheckCircle2 className="h-5 w-5" />
          )
        }
        contentClassName="space-y-0"
      >
        <p className="text-body text-text-muted">
          {hasConcentrationRisk
            ? t("rebalance.concentrationThresholdExceeded", {
                threshold: concentrationThresholdLabel,
              })
            : t("rebalance.portfolioDriftBelow", {
                drift: summary.portfolioDrift.toFixed(1),
                threshold: summary.driftThresholdPercent,
              })}
        </p>
      </StatusBanner>
    );
  }

  if (!hasTargetedSuggestions) {
    return null;
  }

  return (
    <Card className="p-0">
      <CardHeader className="mb-0 border-b border-border px-5 py-3">
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-4 w-4" aria-hidden="true" />
          {t("rebalance.summary")}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4">
        <MetricBand columns={5} className="[&>*]:bg-bg-input [&>*]:shadow-none">
          <Metric
            size="md"
            label={t("rebalance.totalTrades")}
            value={summary.tradeCount}
            sub={`${summary.sellCount} ${t("rebalance.sells")}, ${summary.buyCount} ${t("rebalance.buys")}`}
          />
          <Metric
            size="md"
            label={t("rebalance.totalVolume")}
            value={mask(formatUsd(summary.totalVolume))}
          />
          <Metric
            size="md"
            label={t("rebalance.estFees")}
            value={mask(formatUsd(summary.totalEstimatedFees))}
          />
          <Metric
            size="md"
            label={t("rebalance.portfolioDrift")}
            value={formatPoints(summary.portfolioDrift, 1, false)}
          />
          <Metric
            size="md"
            label={t("rebalance.efficiency")}
            value={formatPercent(summary.portfolioEfficiency, { digits: 1 })}
          />
        </MetricBand>
      </CardContent>
    </Card>
  );
}

"use client";

import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import { useLastVisit } from "@/hooks/use-last-visit";
import { computeSinceVisit, type DailyCloses } from "@/lib/services/insights";
import type { ValueHistoryPoint } from "@/lib/services/value-history";
import type { PortfolioBreakdownItem } from "@/hooks/use-portfolio";
import { cn, formatPercent, formatSignedUsd, formatTimeAgo } from "@/lib/utils";

/** What moved while you were away. Hidden on a first visit. */
export function SinceVisitCard({
  points,
  closes,
  breakdown,
  totalValue,
  stablecoins,
}: {
  points: ValueHistoryPoint[];
  closes: DailyCloses;
  breakdown: PortfolioBreakdownItem[];
  totalValue: number;
  stablecoins: Set<string>;
}) {
  const { t } = useTranslation();
  const { mask } = usePrivacy();
  const lastVisit = useLastVisit();

  const result = useMemo(
    () =>
      lastVisit
        ? computeSinceVisit({
            points,
            closes,
            since: lastVisit,
            currentTotal: totalValue,
            items: breakdown.map((b) => ({
              symbol: b.symbol,
              coingeckoId: b.coingeckoId,
              currentPrice: b.currentPrice,
              value: b.value,
            })),
            stablecoins,
          })
        : null,
    [lastVisit, points, closes, totalValue, breakdown, stablecoins]
  );

  if (!lastVisit || !result) return null;
  const tone = (v: number) => (v > 0 ? "text-status-positive" : v < 0 ? "text-status-negative" : "text-text-primary");

  return (
    <Card className="flex flex-col gap-1.5 py-4">
      <span className="text-meta text-text-subtle">
        {t("insights.sinceVisit", { time: formatTimeAgo(new Date(lastVisit)) })}
      </span>
      <span className={cn("font-mono text-num-lg tabular", tone(result.change))}>
        {mask(formatSignedUsd(result.change))}{" "}
        <span className="text-num-sm">{formatPercent(result.changePercent, { digits: 1, signed: true })}</span>
      </span>
      {result.topMover ? (
        <span className="text-caption text-text-secondary">
          {t("insights.topMover", { symbol: result.topMover.symbol })}{" "}
          <span className={cn("font-mono tabular", tone(result.topMover.changePercent))}>
            {formatPercent(result.topMover.changePercent, { digits: 1, signed: true })}
          </span>
        </span>
      ) : null}
    </Card>
  );
}

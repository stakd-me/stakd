"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";
import { parseAlertRules, rulesNearTrigger } from "@/lib/alert-rules";
import type { PortfolioBreakdownItem } from "@/hooks/use-portfolio";
import { cn, formatPercent, formatPoints, formatUsdPrice } from "@/lib/utils";

const MAX_ROWS = 4;

/**
 * Your own price and take-profit alerts, ranked by how close they are to
 * firing — so a level you set weeks ago is in view before it is crossed.
 */
export function NearTriggerCard({
  alertRulesJson,
  breakdown,
}: {
  alertRulesJson: string | undefined;
  breakdown: PortfolioBreakdownItem[];
}) {
  const { t } = useTranslation();

  const rows = useMemo(() => {
    const prices: Record<string, number> = {};
    const pl: Record<string, { unrealizedPLPercent: number }> = {};
    for (const b of breakdown) {
      const symbol = b.symbol.toUpperCase();
      if (b.currentPrice > 0) prices[symbol] = b.currentPrice;
      pl[symbol] = { unrealizedPLPercent: b.unrealizedPLPercent };
    }
    return rulesNearTrigger(parseAlertRules(alertRulesJson), prices, pl).slice(0, MAX_ROWS);
  }, [alertRulesJson, breakdown]);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-heading text-text-primary">{t("insights.nearTitle")}</h2>
        <Link href="/settings#alert-rules" className="text-caption font-medium text-accent hover:underline">
          {t("insights.allAlerts")}
        </Link>
      </div>
      {rows.length === 0 ? (
        <div className="flex grow flex-col items-start justify-between gap-3">
          <p className="text-body text-text-secondary">{t("insights.nearEmpty")}</p>
          <Link href="/settings#alert-rules" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Bell className="h-4 w-4" aria-hidden="true" />
            {t("insights.addPriceAlert")}
          </Link>
        </div>
      ) : (
        <ul className="space-y-3.5">
          {rows.map((row) => {
            const label =
              row.ruleType === "price-target"
                ? t(row.direction === "below" ? "insights.ruleBelow" : "insights.ruleAbove", {
                    asset: row.asset,
                    price: formatUsdPrice(row.target),
                  })
                : t("insights.ruleTakeProfit", { asset: row.asset, percent: String(row.target) });
            const remaining = row.fired
              ? t("insights.fired")
              : row.ruleType === "price-target"
                ? formatPercent(row.remaining, { digits: 1 })
                : formatPoints(row.remaining, 0, false);
            const close = row.fired || row.progress >= 0.75;
            return (
              <li key={row.ruleId} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-body font-medium text-text-primary">{label}</span>
                  <span className={cn("shrink-0 font-mono text-num-sm tabular", close ? "text-status-warning" : "text-text-tertiary")}>
                    {remaining}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-bg-hover" aria-hidden="true">
                  <div
                    className={cn("h-1.5 rounded-full", close ? "bg-status-warning" : "bg-text-subtle")}
                    style={{ width: `${Math.max(row.progress * 100, 3)}%` }}
                  />
                </div>
                {row.note ? <p className="truncate text-caption text-text-subtle">“{row.note}”</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

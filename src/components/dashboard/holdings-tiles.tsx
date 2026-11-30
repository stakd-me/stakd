"use client";

import Link from "next/link";
import { Sparkline } from "@/components/charts/sparkline";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import { assetHref } from "@/lib/services/asset-detail";
import { sparkline, type DailyCloses } from "@/lib/services/insights";
import type { HoldingRow } from "@/components/dashboard/holdings-table";
import { cn, formatCrypto, formatPercent, formatUsd } from "@/lib/utils";

/**
 * Holdings as tiles: value, return, a week of price and a bar of share
 * against target, so drift is visible without reading a column.
 */
export function HoldingsTiles({
  rows,
  closes,
  holdZone,
}: {
  rows: HoldingRow[];
  closes: DailyCloses;
  holdZone: number;
}) {
  const { t } = useTranslation();
  const { mask } = usePrivacy();

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((row) => {
        const drift = row.target !== null ? row.percent - row.target : null;
        const outside = drift !== null && Math.abs(drift) > holdZone;
        const pl = row.unrealizedPLPercent;
        const scale = Math.max(row.percent, row.target ?? 0, 1) * 1.15;
        return (
          <li key={row.holdingKey}>
            <Link
              href={assetHref(row.symbol, row.coingeckoId)}
              className={cn(
                "flex h-full flex-col gap-3 rounded-lg border border-border bg-bg-card p-4 shadow-card",
                "transition-colors duration-[120ms] ease-out hover:border-text-dim hover:bg-bg-hover/40",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              )}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-caption font-bold"
                  style={{ backgroundColor: `color-mix(in srgb, ${row.swatch} 18%, transparent)`, color: row.swatch }}
                  aria-hidden="true"
                >
                  {row.symbol.slice(0, 1)}
                </span>
                <span className="flex min-w-0 grow flex-col">
                  <span className="truncate text-body font-semibold text-text-primary">{row.symbol}</span>
                  <span className="truncate font-mono text-num-sm tabular text-text-subtle">
                    {mask(formatCrypto(row.quantity))}
                  </span>
                </span>
                {row.coingeckoId ? <Sparkline values={sparkline(closes[row.coingeckoId], 8)} /> : null}
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-num-lg tabular text-text-primary">{mask(formatUsd(row.value))}</span>
                {row.avgCost > 0 ? (
                  <span
                    className={cn(
                      "font-mono text-num-sm tabular",
                      pl > 0 ? "text-status-positive" : pl < 0 ? "text-status-negative" : "text-text-subtle"
                    )}
                  >
                    {formatPercent(pl, { digits: 1, signed: true })}
                  </span>
                ) : null}
              </div>
              <div className="relative h-1.5 rounded-full bg-bg-hover" aria-hidden="true">
                <div
                  className={cn("h-1.5 rounded-full", outside ? "bg-status-warning" : "bg-text-subtle")}
                  style={{ width: `${Math.min((row.percent / scale) * 100, 100)}%` }}
                />
                {row.target !== null ? (
                  <span
                    className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-text-primary"
                    style={{ left: `${Math.min((row.target / scale) * 100, 100)}%` }}
                  />
                ) : null}
              </div>
              <span className={cn("font-mono text-num-sm tabular", outside ? "text-status-warning" : "text-text-subtle")}>
                {row.target !== null
                  ? t(outside ? (drift! > 0 ? "insights.shareOver" : "insights.shareUnder") : "insights.shareInRange", {
                      share: formatPercent(row.percent, { digits: 1 }),
                      target: formatPercent(row.target, { digits: 0 }),
                    })
                  : t("insights.shareOnly", { share: formatPercent(row.percent, { digits: 1 }) })}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

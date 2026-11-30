"use client";

import { useMemo } from "react";
import Link from "next/link";
import { assetHref } from "@/lib/services/asset-detail";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import type { PortfolioBreakdownItem } from "@/hooks/use-portfolio";
import { cn, formatPercent, formatPoints, formatSignedUsd, formatUsd, formatUsdPrice } from "@/lib/utils";

export interface HoldingRow extends PortfolioBreakdownItem {
  /** Strip colour for this row, so table and bar agree. */
  swatch: string;
  /** Target share, when the user has set one for this symbol. */
  target: number | null;
}

interface HoldingsTableProps {
  rows: HoldingRow[];
  /** Hold-zone width in points; drift beyond it is a crossed threshold. */
  holdZone: number;
  showTargets: boolean;
}

function signTone(value: number): string {
  if (value > 0) return "text-status-positive";
  if (value < 0) return "text-status-negative";
  return "text-text-secondary";
}

/**
 * Top holdings with share, target and drift side by side, so the question
 * "am I where I meant to be" is answered on the dashboard rather than on
 * the rebalance page. Replaces a stack of boxed rows.
 */
export function HoldingsTable({ rows, holdZone, showTargets }: HoldingsTableProps) {
  const { t } = useTranslation();
  const { mask } = usePrivacy();

  const columns = useMemo(() => {
    const cols: DataTableColumn<HoldingRow>[] = [
      {
        key: "token",
        header: t("portfolio.token"),
        align: "left",
        mobile: "identity",
        cell: (row) => (
          <span className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: row.swatch }} aria-hidden="true" />
            <Link href={assetHref(row.symbol, row.coingeckoId)} className="hover:text-accent hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
              {row.symbol}
            </Link>
            <span className="hidden truncate text-caption font-normal text-text-muted lg:inline">{row.tokenName}</span>
          </span>
        ),
      },
      {
        key: "price",
        header: t("portfolio.price"),
        mobile: "hidden",
        cell: (row) => formatUsdPrice(row.currentPrice),
      },
      {
        key: "change",
        header: "24h",
        mobile: "meta",
        cell: (row) =>
          row.change24h === null ? (
            <span className="text-text-faint">—</span>
          ) : (
            <span className={signTone(row.change24h)}>{formatPercent(row.change24h, { digits: 1, signed: true })}</span>
          ),
      },
      {
        key: "value",
        header: t("portfolio.value"),
        mobile: "primary",
        cell: (row) => <span className="text-text-primary">{mask(formatUsd(row.value))}</span>,
      },
      {
        key: "share",
        header: t("dashboard.share"),
        mobile: "meta",
        cell: (row) => (
          <span className="inline-flex items-center justify-end gap-2">
            {showTargets ? (
              <span className="relative hidden h-1.5 w-16 bg-bg-inset md:inline-block" aria-hidden="true">
                <span
                  className="absolute inset-y-0 left-0"
                  style={{ width: `${Math.min(row.percent, 100)}%`, backgroundColor: row.swatch }}
                />
                {row.target !== null ? (
                  <span
                    className="absolute -inset-y-0.5 w-px bg-text-primary"
                    style={{ left: `${Math.min(row.target, 100)}%` }}
                  />
                ) : null}
              </span>
            ) : null}
            {formatPercent(row.percent, { digits: 1 })}
          </span>
        ),
      },
    ];

    if (showTargets) {
      cols.push(
        {
          key: "target",
          header: t("dashboard.target"),
          mobile: "hidden",
          cell: (row) =>
            row.target === null ? <span className="text-text-faint">—</span> : formatPercent(row.target, { digits: 1 }),
        },
        {
          key: "drift",
          header: t("dashboard.drift"),
          mobile: "meta",
          cell: (row) => {
            if (row.target === null) return <span className="text-text-faint">—</span>;
            const drift = row.percent - row.target;
            return (
              <span className={cn(Math.abs(drift) > holdZone ? "text-status-warning" : "text-text-secondary")}>
                {formatPoints(drift)}
              </span>
            );
          },
        }
      );
    }

    cols.push({
      key: "pl",
      header: t("portfolio.unrealizedPL"),
      mobile: "meta",
      mobileLabel: t("dashboard.unrealizedShort"),
      cell: (row) => (
        <span className={cn("inline-flex flex-wrap gap-x-1.5 md:justify-end", signTone(row.unrealizedPL))}>
          <span className="whitespace-nowrap">{mask(formatSignedUsd(row.unrealizedPL))}</span>
          <span className="whitespace-nowrap text-num-sm">
            {formatPercent(row.unrealizedPLPercent, { digits: 1, signed: true })}
          </span>
        </span>
      ),
    });

    return cols;
  }, [t, mask, showTargets, holdZone]);

  return (
    <DataTable
      caption={t("dashboard.holdings")}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.holdingKey}
    />
  );
}
